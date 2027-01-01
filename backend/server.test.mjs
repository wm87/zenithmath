import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateInputBound } from './server.mjs';
import { exactForwardBound } from './server-exact.mjs';

test('input Krawczyk returns a verified contraction and solution boxes', () => {
  const result = calculateInputBound({
    matrixA: [[1, 0], [0, 2]],
    rhs: [1, 4],
    approximateSolution: [1, 2],
    inputUncertaintyA: 1e-12,
    inputUncertaintyB: 1e-12,
    leastSquares: false,
  });
  assert.equal(result.available, true);
  assert.equal(result.solutionBoxes.length, 2);
  assert.ok(result.contractionUpper < 1);
});

test('input Krawczyk rejects singular midpoint systems', () => {
  const result = calculateInputBound({
    matrixA: [[1, 2], [2, 4]],
    rhs: [3, 6],
    approximateSolution: [0.6, 1.2],
    inputUncertaintyA: 0,
    inputUncertaintyB: 0,
    leastSquares: false,
  });
  assert.equal(result.available, false);
});

test('exact forward endpoint solves exact represented values', () => {
  const result = exactForwardBound({
    matrixA: [[1, 0], [0, 2]],
    rhs: [1, 4],
    approximateSolution: [1, 2],
    leastSquares: false,
  });
  assert.equal(result.available, true);
  assert.equal(result.upperBound, 0);
});

test('exact forward endpoint rejects malformed payload shapes', () => {
  const result = exactForwardBound({
    matrixA: [[1, 2], [2, 4]],
    rhs: [3, 6],
    approximateSolution: [0.6, 1.2],
    leastSquares: false,
  });
  assert.equal(result.available, false);
});
