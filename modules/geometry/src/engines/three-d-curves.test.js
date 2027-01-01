import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cubicBezierGrid,
  tensorBezierSurface,
  createNurbsCurve,
  sampleNurbsCurve,
  createNurbsSurface,
  sampleNurbsSurface,
} from './three-d-curves.js';

test('samples a cubic Bezier curve at endpoints and subdivisions', () => {
  const points = [
    { x: 0, y: 0, z: 0 }, { x: 1, y: 2, z: 0 },
    { x: 2, y: 2, z: 0 }, { x: 3, y: 0, z: 0 },
  ];
  const curve = cubicBezierGrid(points, 4);
  assert.equal(curve.length, 5);
  assert.deepEqual(curve[0], points[0]);
  assert.deepEqual(curve[4], points[3]);
});

test('creates a finite 4x4 tensor Bezier surface', () => {
  const grid = Array.from({ length: 4 }, (_, row) =>
    Array.from({ length: 4 }, (_, column) => ({
      x: column - 1.5,
      y: row - 1.5,
      z: column * row / 4,
    })));
  const surface = tensorBezierSurface(grid, 4, 4);
  assert.equal(surface.vertices.length, 25);
  assert.equal(surface.indices.length, 32);
  assert.ok(surface.vertices.every((point) =>
    ['x', 'y', 'z'].every((axis) => Number.isFinite(point[axis]))));
});

test('samples a rational cubic NURBS curve', () => {
  const points = [
    { x: 0, y: 0, z: 0 }, { x: 1, y: 2, z: 0 },
    { x: 2, y: 2, z: 0 }, { x: 3, y: 0, z: 0 },
  ];
  const curve = createNurbsCurve(points, 3);
  const samples = sampleNurbsCurve(curve, 8);
  assert.equal(samples.length, 9);
  assert.ok(samples.every((point) => point.length === 3));
  assert.ok(samples.every((coords) => coords.every(Number.isFinite)));
});

test('samples a rational 4x4 NURBS surface', () => {
  const grid = Array.from({ length: 4 }, (_, row) =>
    Array.from({ length: 4 }, (_, column) => ({
      x: column - 1.5,
      y: row - 1.5,
      z: row * column / 4,
      w: 1,
    })));
  const surface = createNurbsSurface(grid, 3, 3);
  const mesh = sampleNurbsSurface(surface, 4, 4);
  assert.equal(mesh.vertices.length, 25);
  assert.equal(mesh.indices.length, 32);
});
