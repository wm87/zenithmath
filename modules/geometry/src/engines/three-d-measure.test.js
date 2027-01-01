import assert from 'node:assert/strict';
import test from 'node:test';
import { angle3D, distance3D, solidVolume3D, triangleArea3D } from './three-d-measure.js';

test('measures 3D distances, angles and triangle areas', () => {
  assert.equal(distance3D({ x: 0, y: 0, z: 0 }, { x: 1, y: 2, z: 2 }), 3);
  assert.equal(angle3D({ x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }), 90);
  assert.equal(triangleArea3D({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }), .5);
});

test('measures a cuboid volume', () => {
  const solid = { kind: 'cuboid' };
  const points = [
    { x: 0, y: 0, z: 0 }, { x: 2, y: 0, z: 0 },
    { x: 0, y: 3, z: 0 }, { x: 0, y: 0, z: 4 },
  ];
  assert.equal(solidVolume3D(solid, points), 24);
});

test('measures volume of an extruded polygon mesh', () => {
  const points = [
    { x: 0, y: 0, z: 0 }, { x: 2, y: 0, z: 0 },
    { x: 2, y: 1, z: 0 }, { x: 0, y: 1, z: 0 },
    { x: 0, y: 0, z: 3 }, { x: 2, y: 0, z: 3 },
    { x: 2, y: 1, z: 3 }, { x: 0, y: 1, z: 3 },
  ];
  const solid = {
    kind: 'polyhedron',
    faces: [[3,2,1,0],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]],
  };
  assert.equal(solidVolume3D(solid, points), 6);
});

test('rejects an open polyhedron mesh when measuring volume', () => {
  const points = [
    { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 },
    { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 },
  ];
  assert.throws(() => solidVolume3D({
    kind: 'polyhedron',
    faces: [[0, 2, 1], [0, 1, 3], [1, 2, 3], [0, 2, 1]],
  }, points), /geschlossen/);
});
