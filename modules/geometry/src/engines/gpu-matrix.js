import { multiplyMatrices, validateMatrix } from './script.js';

let gpuContextPromise;

const shader = `
struct Dimensions {
  rows: u32,
  inner: u32,
  columns: u32,
  padding: u32,
}

@group(0) @binding(0) var<storage, read> left: array<f32>;
@group(0) @binding(1) var<storage, read> right: array<f32>;
@group(0) @binding(2) var<storage, read_write> output: array<f32>;
@group(0) @binding(3) var<uniform> dimensions: Dimensions;

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  let column = id.x;
  let row = id.y;
  if (row >= dimensions.rows || column >= dimensions.columns) {
    return;
  }
  var total = 0.0;
  for (var index = 0u; index < dimensions.inner; index = index + 1u) {
    total = total + left[row * dimensions.inner + index] *
      right[index * dimensions.columns + column];
  }
  output[row * dimensions.columns + column] = total;
}
`;

async function getGpuContext() {
  if (!globalThis.navigator?.gpu) {
    throw new Error('WebGPU wird von diesem Browser nicht unterstützt.');
  }
  if (!gpuContextPromise) {
    gpuContextPromise = (async () => {
      const adapter = await navigator.gpu.requestAdapter();
      if (!adapter) throw new Error('Kein kompatibler WebGPU-Adapter verfügbar.');
      const device = await adapter.requestDevice();
      device.lost.then(() => {
        gpuContextPromise = null;
      });
      const module = device.createShaderModule({ code: shader });
      const pipeline = await device.createComputePipelineAsync({
        layout: 'auto',
        compute: { module, entryPoint: 'main' },
      });
      return { device, pipeline };
    })().catch((error) => {
      gpuContextPromise = null;
      throw error;
    });
  }
  return gpuContextPromise;
}

export async function multiplyMatricesGpu(leftSource, rightSource) {
  const left = validateMatrix(leftSource);
  const right = validateMatrix(rightSource);
  if (left[0].length !== right.length) {
    throw new RangeError('Die Matrizen sind für eine GPU-Multiplikation nicht kompatibel.');
  }
  const rows = left.length;
  const inner = right.length;
  const columns = right[0].length;
  if (rows * inner + inner * columns + rows * columns > 300000) {
    throw new RangeError('GPU-Matrixmultiplikation ist auf höchstens 300.000 Eingabe-/Ergebniswerte begrenzt.');
  }
  const leftValues = new Float32Array(left.flat());
  const rightValues = new Float32Array(right.flat());
  if (leftValues.some((value) => !Number.isFinite(value)) ||
    rightValues.some((value) => !Number.isFinite(value))) {
    throw new RangeError('WebGPU unterstützt in dieser Stufe nur Werte, die als endliche 32-Bit-Gleitkommazahlen darstellbar sind.');
  }
  const { device, pipeline } = await getGpuContext();
  const resultLength = rows * columns;
  const resultBytes = resultLength * Float32Array.BYTES_PER_ELEMENT;
  const buffers = [];
  try {
    const makeBuffer = (size, usage) => {
      const buffer = device.createBuffer({ size, usage });
      buffers.push(buffer);
      return buffer;
    };
    const leftBuffer = makeBuffer(
      leftValues.byteLength,
      GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    );
    const rightBuffer = makeBuffer(
      rightValues.byteLength,
      GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    );
    const resultBuffer = makeBuffer(
      resultBytes,
      GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    );
    const dimensionsBuffer = makeBuffer(
      16,
      GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    );
    const readbackBuffer = makeBuffer(resultBytes, GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ);
    device.queue.writeBuffer(leftBuffer, 0, leftValues);
    device.queue.writeBuffer(rightBuffer, 0, rightValues);
    device.queue.writeBuffer(dimensionsBuffer, 0, new Uint32Array([rows, inner, columns, 0]));
    const bindGroup = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: leftBuffer } },
        { binding: 1, resource: { buffer: rightBuffer } },
        { binding: 2, resource: { buffer: resultBuffer } },
        { binding: 3, resource: { buffer: dimensionsBuffer } },
      ],
    });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.dispatchWorkgroups(Math.ceil(columns / 8), Math.ceil(rows / 8));
    pass.end();
    encoder.copyBufferToBuffer(resultBuffer, 0, readbackBuffer, 0, resultBytes);
    device.queue.submit([encoder.finish()]);
    await readbackBuffer.mapAsync(GPUMapMode.READ);
    const result = new Float32Array(readbackBuffer.getMappedRange()).slice();
    readbackBuffer.unmap();
    if (result.some((value) => !Number.isFinite(value))) {
      throw new RangeError('WebGPU lieferte nichtendliche Matrixwerte.');
    }
    return Array.from({ length: rows }, (_, row) =>
      Array.from(result.subarray(row * columns, (row + 1) * columns)));
  } finally {
    buffers.forEach((buffer) => buffer.destroy());
  }
}

function maximumDifference(left, right) {
  let maximum = 0;
  for (let row = 0; row < left.length; row++) {
    for (let column = 0; column < left[row].length; column++) {
      maximum = Math.max(maximum, Math.abs(left[row][column] - right[row][column]));
    }
  }
  return maximum;
}

function median(values) {
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.floor(sorted.length / 2)];
}

export async function benchmarkGpuMatrixMultiplication(size) {
  if (!Number.isInteger(size) || size < 16 || size > 256) {
    throw new RangeError('Der GPU-Matrixbenchmark akzeptiert Größen von 16 bis 256.');
  }
  const left = Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, column) => ((row * 17 + column * 13 + 3) % 101) / 101));
  const right = Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, column) => ((row * 11 + column * 19 + 7) % 103) / 103));
  const expected = multiplyMatrices(left, right);
  const warmupStart = performance.now();
  const warmupResult = await multiplyMatricesGpu(left, right);
  const gpuWarmupMilliseconds = performance.now() - warmupStart;
  const warmupError = maximumDifference(warmupResult, expected);
  if (warmupError > 1e-3) {
    throw new Error(`GPU-Ergebnis weicht um ${warmupError} vom seriellen Ergebnis ab.`);
  }

  const serialTimes = [];
  const gpuTimes = [];
  let actual = warmupResult;
  for (let repetition = 0; repetition < 3; repetition++) {
    const serialStart = performance.now();
    const serialResult = multiplyMatrices(left, right);
    serialTimes.push(performance.now() - serialStart);
    const gpuStart = performance.now();
    actual = await multiplyMatricesGpu(left, right);
    gpuTimes.push(performance.now() - gpuStart);
    const error = maximumDifference(actual, serialResult);
    if (error > 1e-3) {
      throw new Error(`GPU-Ergebnis weicht um ${error} vom seriellen Ergebnis ab.`);
    }
  }
  const serialMilliseconds = median(serialTimes);
  const gpuMilliseconds = median(gpuTimes);
  return {
    size,
    gpuWarmupMilliseconds,
    serialMilliseconds,
    gpuMilliseconds,
    speedup: serialMilliseconds / gpuMilliseconds,
    maximumAbsoluteError: maximumDifference(actual, expected),
    verified: true,
  };
}
