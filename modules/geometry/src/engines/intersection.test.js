import assert from 'node:assert/strict';
import test from 'node:test';
import { circleCircleIntersections, lineCircleIntersections, lineLineIntersection } from './intersection.js';

test('finds a line-line intersection', () => {
  const points = lineLineIntersection(
    { from: { x: -1, y: 0 }, to: { x: 1, y: 0 } },
    { from: { x: 0, y: -1 }, to: { x: 0, y: 1 } },
  );
  assert.deepEqual(points, [{ x: 0, y: 0 }]);
});

test('reports parallel lines as no intersection', () => {
  assert.deepEqual(lineLineIntersection(
    { from: { x: 0, y: 0 }, to: { x: 1, y: 0 } },
    { from: { x: 0, y: 1 }, to: { x: 1, y: 1 } },
  ), []);
});

test('finds two line-circle intersections and a tangent point', () => {
  const line = { from: { x: -3, y: 0 }, to: { x: 3, y: 0 } };
  const circle = { center: { x: 0, y: 0 }, radius: 2 };
  assert.deepEqual(lineCircleIntersections(line, circle), [{ x: -2, y: 0 }, { x: 2, y: 0 }]);
  assert.deepEqual(lineCircleIntersections(
    { from: { x: 0, y: -3 }, to: { x: 0, y: 3 } },
    { center: { x: 2, y: 0 }, radius: 2 },
  ), [{ x: 0, y: 0 }]);
});

test('finds two circle-circle intersections, a tangent, and no overlap', () => {
  const first = { center: { x: 0, y: 0 }, radius: 2 };
  assert.deepEqual(circleCircleIntersections(first, {
    center: { x: 2, y: 0 }, radius: 2,
  }), [{ x: 1, y: Math.sqrt(3) }, { x: 1, y: -Math.sqrt(3) }]);
  assert.deepEqual(circleCircleIntersections(first, {
    center: { x: 4, y: 0 }, radius: 2,
  }), [{ x: 2, y: 0 }]);
  assert.deepEqual(circleCircleIntersections(first, {
    center: { x: 0, y: 0 }, radius: 2,
  }), []);
  assert.deepEqual(circleCircleIntersections(first, {
    center: { x: 10, y: 0 }, radius: 2,
  }), []);
});
