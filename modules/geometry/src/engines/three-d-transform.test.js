import assert from 'node:assert/strict';
import test from 'node:test';
import { reflectPoint, rotatePoint, scalePoint, translatePoint } from './three-d-transform.js';

test('translates, scales and reflects points', () => {
  assert.deepEqual(translatePoint({ x: 1, y: 2, z: 3 }, { x: 4, y: -1, z: 2 }), { x: 5, y: 1, z: 5 });
  assert.deepEqual(scalePoint({ x: 2, y: -3, z: 4 }, 2), { x: 4, y: -6, z: 8 });
  assert.deepEqual(reflectPoint({ x: 1, y: 2, z: 3 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }), { x: 1, y: 2, z: -3 });
});

test('rotates a point around an axis', () => {
  const rotated = rotatePoint(
    { x: 1, y: 0, z: 0 },
    { x: 0, y: 0, z: 0 },
    { x: 0, y: 0, z: 1 },
    Math.PI / 2,
  );
  assert.ok(Math.abs(rotated.x) < 1e-12);
  assert.ok(Math.abs(rotated.y - 1) < 1e-12);
  assert.ok(Math.abs(rotated.z) < 1e-12);
});
