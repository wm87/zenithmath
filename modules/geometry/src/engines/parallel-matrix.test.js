import test from 'node:test';
import assert from 'node:assert/strict';
import { multiplyRowRange } from './parallel-matrix-kernel.js';
import { multiplyMatricesParallel } from './parallel-matrix.js';
import { multiplyMatricesGpu } from './gpu-matrix.js';

test('multiplies independent row ranges with the serial kernel order', () => {
  const left = new Float64Array([1, 2, 3, 4, 5, 6]);
  const right = new Float64Array([7, 8, 9, 10, 11, 12]);
  const firstRows = multiplyRowRange(left, right, 2, 3, 2, 0, 1);
  const secondRows = multiplyRowRange(left, right, 2, 3, 2, 1, 2);
  assert.deepEqual([...firstRows], [58, 64]);
  assert.deepEqual([...secondRows], [139, 154]);
});

test('rejects invalid row partitions and matrix buffers', () => {
  assert.throws(() => multiplyRowRange(new Float64Array(2), new Float64Array(2), 2, 2, 1, 0, 1), /Ungültiger Matrixbereich/);
  assert.throws(() => multiplyRowRange(new Float64Array(4), new Float64Array(4), 2, 2, 2, 1, 1), /Ungültiger Matrixbereich/);
});

test('validates matrix dimensions and worker count before starting parallel work', async () => {
  await assert.rejects(() => multiplyMatricesParallel([[1]], [[1]]), /mindestens 2 Ergebniszeilen/);
  await assert.rejects(() => multiplyMatricesParallel([[1, 2], [3, 4]], [[1], [2]], 1), /2 bis 8 Worker/);
  await assert.rejects(() => multiplyMatricesParallel([[1, 2], [3, 4]], [[1, 2, 3]], 2), /nicht kompatibel/);
});

test('reports unavailable WebGPU instead of silently switching to CPU', async () => {
  await assert.rejects(
    () => multiplyMatricesGpu([[1, 2], [3, 4]], [[1, 2], [3, 4]]),
    /WebGPU wird von diesem Browser nicht unterstützt/,
  );
});
