import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addVector3D,
  crossVector3D,
  dotVector3D,
  lengthVector3D,
  linePlaneIntersection,
  planeDistancePoint3D,
  planeFromThreePoints,
  subtractVector3D,
  unitVector3D,
} from './vector3d.js';

test('vector addition, subtraction, dot, cross and length', () => {
  const first = { x: 1, y: 2, z: 3 };
  const second = { x: 4, y: -1, z: 2 };
  assert.deepEqual(addVector3D(first, second), { x: 5, y: 1, z: 5 });
  assert.deepEqual(subtractVector3D(first, second), { x: -3, y: 3, z: 1 });
  assert.equal(dotVector3D(first, second), 8);
  assert.deepEqual(crossVector3D(first, second), { x: 7, y: 10, z: -9 });
  assert.ok(Math.abs(lengthVector3D(first) - Math.sqrt(14)) < 1e-12);
  assert.ok(Math.abs(lengthVector3D(unitVector3D(first)) - 1) < 1e-12);
});

test('creates a plane and computes point distance and line intersection', () => {
  const plane = planeFromThreePoints(
    { x: 0, y: 0, z: 0 },
    { x: 1, y: 0, z: 0 },
    { x: 0, y: 1, z: 0 },
  );
  assert.deepEqual(plane.normal, { x: 0, y: 0, z: 1 });
  assert.equal(planeDistancePoint3D(plane, { x: 2, y: 3, z: 4 }), 4);
  const point = linePlaneIntersection(
    { x: 0, y: 0, z: 2 },
    { x: 0, y: 0, z: -2 },
    plane,
  );
  assert.deepEqual(point, { x: 0, y: 0, z: 0 });
});
