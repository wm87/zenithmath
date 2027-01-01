import assert from 'node:assert/strict';
import test from 'node:test';
import { regularPolygonVertices } from './regular-polygon.js';

test('creates equally spaced vertices at a constant radius', () => {
  const center = { x: 2, y: -3 };
  const vertices = regularPolygonVertices(center, { x: 5, y: -3 }, 6);

  assert.equal(vertices.length, 6);
  vertices.forEach((vertex) => {
    assert.ok(Math.abs(Math.hypot(vertex.x - center.x, vertex.y - center.y) - 3) < 1e-10);
  });
  assert.deepEqual(vertices[0], { x: 5, y: -3 });
  assert.ok(Math.abs(vertices[3].x - (-1)) < 1e-10);
  assert.ok(Math.abs(vertices[3].y - (-3)) < 1e-10);
});

test('rejects invalid side counts and coordinates', () => {
  assert.throws(() => regularPolygonVertices({ x: 0, y: 0 }, { x: 1, y: 0 }, 2), RangeError);
  assert.throws(() => regularPolygonVertices({ x: 0, y: 0 }, { x: 1, y: 0 }, 33), RangeError);
  assert.throws(() => regularPolygonVertices({ x: 0, y: 0 }, { x: 1, y: 0 }, 3.5), RangeError);
  assert.throws(() => regularPolygonVertices({ x: Infinity, y: 0 }, { x: 1, y: 0 }, 3), TypeError);
});

test('allows a construction to collapse to its center while a defining point is dragged', () => {
  assert.deepEqual(regularPolygonVertices({ x: 2, y: 3 }, { x: 2, y: 3 }, 3), [
    { x: 2, y: 3 }, { x: 2, y: 3 }, { x: 2, y: 3 },
  ]);
});
