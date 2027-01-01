import assert from 'node:assert/strict';
import test from 'node:test';
import { OrthographicCamera, Vector3 } from 'three';
import { configureThreeDCamera, createSurfaceGeometry } from './three-d-renderer.js';
import { projectPoint3D } from './vector3d.js';

test('creates a finite GPU surface mesh for a sampled function', () => {
  const geometry = createSurfaceGeometry((x, y) => x - y, 1, 4);
  const positions = geometry.getAttribute('position');
  const colors = geometry.getAttribute('color');
  const indices = geometry.getIndex();

  assert.equal(positions.count, 25);
  assert.equal(colors.count, positions.count);
  assert.equal(indices.count, 96);
  assert.ok([...positions.array].every(Number.isFinite));
  assert.ok([...colors.array].every(Number.isFinite));
  geometry.dispose();
});

test('leaves holes where the function is undefined', () => {
  const geometry = createSurfaceGeometry((x) => x === 0 ? Number.NaN : x, 1, 4);

  assert.equal(geometry.getIndex().count, 48);
  geometry.dispose();
});

test('keeps GPU point projection aligned with existing 3D construction picking', () => {
  const state = { azimuth: -.65, elevation: .62, zoom: 1.2 };
  const camera = new OrthographicCamera();
  configureThreeDCamera(camera, state, 5, 754, 550);

  for (const point of [{ x: 1, y: 2, z: 3 }, { x: -2, y: 1, z: 0 }]) {
    const projected = new Vector3(point.x, point.y, point.z).project(camera);
    const expected = projectPoint3D(point, state, 5, 754, 550);
    assert.ok(Math.abs((projected.x + 1) * 754 / 2 - expected.x) < 1e-9);
    assert.ok(Math.abs((1 - projected.y) * 550 / 2 - expected.y) < 1e-9);
  }
});
