import assert from 'node:assert/strict';
import test from 'node:test';
import { findFunctionIntersections } from './function-intersections.js';

test('finds multiple crossings and returns coordinates on both functions', () => {
  const intersections = findFunctionIntersections(
    (x) => x * x,
    (x) => 1,
    -2,
    2,
  );
  assert.equal(intersections.length, 2);
  assert.ok(Math.abs(intersections[0].x + 1) < 1e-9);
  assert.ok(Math.abs(intersections[1].x - 1) < 1e-9);
  assert.ok(intersections.every(({ x, y }) => Math.abs(x * x - y) < 1e-9 && Math.abs(y - 1) < 1e-9));
});

test('finds tangent contacts and skips intervals with undefined samples', () => {
  const tangent = findFunctionIntersections((x) => (x - 0.123) ** 2, () => 0, -1, 1);
  assert.equal(tangent.length, 1);
  assert.ok(Math.abs(tangent[0].x - 0.123) < 1e-6);
  const separated = findFunctionIntersections((x) => 1 / x, () => 0, -1, 1);
  assert.deepEqual(separated, []);
  assert.deepEqual(findFunctionIntersections((x) => x * x, (x) => x * x, -2, 2), []);
});

test('rejects invalid ranges and sampling limits', () => {
  assert.throws(() => findFunctionIntersections(() => 0, () => 1, 1, 1), /Ungültiger Bereich/);
  assert.throws(() => findFunctionIntersections(() => 0, () => 1, -1, 1, 1, 20_001), /Ungültiger Bereich/);
});
