import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizePoint3D, projectPoint3D } from './vector3d.js';

test('normalizes valid 3D points and rejects invalid coordinates', () => {
  assert.deepEqual(normalizePoint3D({ x: 1, y: -2, z: 3 }), { x: 1, y: -2, z: 3 });
  assert.throws(() => normalizePoint3D({ x: 1, y: NaN, z: 3 }), /3D-Punkt/);
  assert.throws(() => normalizePoint3D({ x: 1001, y: 0, z: 0 }), /3D-Punkt/);
});

test('projects origin to canvas center and keeps depth', () => {
  const point = projectPoint3D(
    { x: 0, y: 0, z: 0 },
    { azimuth: 0, elevation: 0, zoom: 1 },
    5,
    600,
    400,
  );
  assert.deepEqual(point, { x: 300, y: 200, depth: 0 });
});
