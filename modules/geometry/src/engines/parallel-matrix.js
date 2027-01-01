import { multiplyMatrices, validateMatrix } from './script.js';

let workerPool = [];
let poolSize = 0;
let nextJobId = 1;
let activeJob = null;
let queueTail = Promise.resolve();

function stopWorkerPool() {
  workerPool.forEach((worker) => worker.terminate());
  workerPool = [];
  poolSize = 0;
}

function failActiveJob(error) {
  if (!activeJob) {
    stopWorkerPool();
    return;
  }
  const { reject } = activeJob;
  activeJob = null;
  stopWorkerPool();
  reject(error instanceof Error ? error : new Error(String(error)));
}

function ensureWorkerPool(count) {
  if (poolSize === count) return;
  stopWorkerPool();
  const createdWorkers = [];
  try {
    for (let index = 0; index < count; index++) {
      const worker = new Worker(new URL('./parallel-matrix.worker.js', import.meta.url), { type: 'module' });
      createdWorkers.push(worker);
      worker.onmessage = ({ data }) => {
        if (!activeJob || data.jobId !== activeJob.id) return;
        if (data.error) {
          failActiveJob(new Error(data.error));
          return;
        }
        const { expectedRanges, results, resolve, workerCount, columns } = activeJob;
        const expected = expectedRanges[index];
        if (data.workerIndex !== index || data.startRow !== expected.startRow ||
          data.endRow !== expected.endRow || !(data.buffer instanceof ArrayBuffer) ||
          data.buffer.byteLength !== (expected.endRow - expected.startRow) * columns * Float64Array.BYTES_PER_ELEMENT) {
          failActiveJob(new Error('Ein paralleler Worker lieferte einen ungültigen Ergebnisbereich.'));
          return;
        }
        if (results[index]) {
          failActiveJob(new Error('Ein paralleler Worker lieferte denselben Ergebnisbereich mehrfach.'));
          return;
        }
        results[index] = data;
        if (results.filter(Boolean).length !== workerCount) return;
        const { rows } = activeJob;
        const output = new Float64Array(rows * columns);
        for (const result of results) {
          output.set(new Float64Array(result.buffer), result.startRow * columns);
        }
        activeJob = null;
        resolve(Array.from({ length: rows }, (_, row) =>
          Array.from(output.subarray(row * columns, (row + 1) * columns))));
      };
      worker.onerror = (event) => {
        event.preventDefault();
        failActiveJob(new Error(event.message || 'Paralleler Matrix-Worker fehlgeschlagen.'));
      };
    }
    workerPool = createdWorkers;
    poolSize = count;
  } catch (error) {
    createdWorkers.forEach((worker) => worker.terminate());
    stopWorkerPool();
    throw error;
  }
}

function executeWithWorkerPool(left, right, dimensions, workerCount) {
  ensureWorkerPool(workerCount);
  const { rows, inner, columns } = dimensions;
  return new Promise((resolve, reject) => {
    const id = nextJobId++;
    const expectedRanges = workerPool.map((_, index) => ({
      startRow: Math.floor(index * rows / workerCount),
      endRow: Math.floor((index + 1) * rows / workerCount),
    }));
    activeJob = { id, rows, columns, workerCount, expectedRanges, results: [], resolve, reject };
    try {
      workerPool.forEach((worker, index) => {
        const { startRow, endRow } = expectedRanges[index];
        const leftCopy = left.slice();
        const rightCopy = right.slice();
        worker.postMessage({
          jobId: id,
          workerIndex: index,
          left: leftCopy.buffer,
          right: rightCopy.buffer,
          rows,
          inner,
          columns,
          startRow,
          endRow,
        }, [leftCopy.buffer, rightCopy.buffer]);
      });
    } catch (error) {
      failActiveJob(error);
    }
  });
}

export async function multiplyMatricesParallel(leftSource, rightSource, requestedWorkers) {
  const left = validateMatrix(leftSource);
  const right = validateMatrix(rightSource);
  if (left[0].length !== right.length) {
    throw new RangeError('Die Matrizen sind für eine parallele Multiplikation nicht kompatibel.');
  }
  const dimensions = { rows: left.length, inner: right.length, columns: right[0].length };
  const inputValueCount = dimensions.rows * dimensions.inner +
    dimensions.inner * dimensions.columns + dimensions.rows * dimensions.columns;
  if (dimensions.rows < 2 || inputValueCount > 300000) {
    throw new RangeError('Parallele Matrixmultiplikation benötigt mindestens 2 Ergebniszeilen und höchstens 300.000 Eingabe-/Ergebniswerte.');
  }
  const availableWorkers = typeof navigator === 'undefined' ? 2 : navigator.hardwareConcurrency || 2;
  const workerCount = requestedWorkers === undefined
    ? Math.min(8, availableWorkers, dimensions.rows)
    : requestedWorkers;
  if (!Number.isInteger(workerCount) || workerCount < 2 || workerCount > 8 || workerCount > dimensions.rows) {
    throw new RangeError('Die parallele Berechnung benötigt 2 bis 8 Worker, höchstens einen pro Ergebniszeile.');
  }
  if (typeof Worker === 'undefined') {
    throw new Error('Web Worker werden in dieser Umgebung nicht unterstützt.');
  }

  const leftFlat = new Float64Array(left.flat());
  const rightFlat = new Float64Array(right.flat());
  const previous = queueTail;
  let releaseQueue;
  queueTail = new Promise((resolve) => { releaseQueue = resolve; });
  return previous.then(() => executeWithWorkerPool(leftFlat, rightFlat, dimensions, workerCount))
    .finally(releaseQueue);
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

export async function benchmarkMatrixMultiplication(size, workerCount) {
  if (!Number.isInteger(size) || size < 16 || size > 256) {
    throw new RangeError('Der Matrixbenchmark akzeptiert Größen von 16 bis 256.');
  }
  const left = Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, column) => ((row * 17 + column * 13 + 3) % 101) / 101));
  const right = Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, column) => ((row * 11 + column * 19 + 7) % 103) / 103));
  const expected = multiplyMatrices(left, right);
  const warmupStart = performance.now();
  const warmupResult = await multiplyMatricesParallel(left, right, workerCount);
  const workerWarmupMilliseconds = performance.now() - warmupStart;
  const warmupError = maximumDifference(warmupResult, expected);
  if (warmupError > 1e-10) {
    throw new Error(`Paralleles Ergebnis weicht um ${warmupError} vom seriellen Ergebnis ab.`);
  }

  const serialTimes = [];
  const parallelTimes = [];
  let actual = warmupResult;
  for (let repetition = 0; repetition < 3; repetition++) {
    const serialStart = performance.now();
    const serialResult = multiplyMatrices(left, right);
    serialTimes.push(performance.now() - serialStart);
    const parallelStart = performance.now();
    actual = await multiplyMatricesParallel(left, right, workerCount);
    parallelTimes.push(performance.now() - parallelStart);
    const error = maximumDifference(actual, serialResult);
    if (error > 1e-10) {
      throw new Error(`Paralleles Ergebnis weicht um ${error} vom seriellen Ergebnis ab.`);
    }
  }
  const serialMilliseconds = median(serialTimes);
  const parallelMilliseconds = median(parallelTimes);
  return {
    size,
    workerCount,
    workerWarmupMilliseconds,
    serialMilliseconds,
    parallelMilliseconds,
    speedup: serialMilliseconds / parallelMilliseconds,
    maximumAbsoluteError: maximumDifference(actual, expected),
    verified: true,
  };
}

if (typeof window !== 'undefined') window.addEventListener('pagehide', stopWorkerPool, { once: true });
