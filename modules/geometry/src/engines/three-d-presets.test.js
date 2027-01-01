import assert from 'node:assert/strict';
import test from 'node:test';
import { THREE_D_PRESETS, createThreeDPreset } from './three-d-presets.js';

test('offers a documented set of industrial 3D quick starts', () => {
  assert.ok(THREE_D_PRESETS.length >= 8);
  assert.ok(THREE_D_PRESETS.every((preset) =>
    typeof preset.id === 'string' && typeof preset.name === 'string' && preset.description));
});

test('creates valid presets for bodies, surfaces and sections', () => {
  for (const preset of THREE_D_PRESETS) {
    const result = createThreeDPreset(preset.id);
    assert.ok(Array.isArray(result.points));
    assert.ok(result.points.length >= 1);
  }
  const cuboid = createThreeDPreset('cuboid');
  assert.equal(cuboid.solids[0].kind, 'cuboid');
  assert.equal(cuboid.points.length, 4);
  const nurbs = createThreeDPreset('nurbs');
  assert.equal(nurbs.nurbsSurfaces[0].pointIds.length, 16);
});

test('rejects unknown quick starts', () => {
  assert.throws(() => createThreeDPreset('unknown'), /Unbekannter/);
});
