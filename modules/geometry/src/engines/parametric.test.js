import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleParametricCurve } from './parametric.js';

test('samples parametric coordinates over the closed interval endpoints', () => {
  const points = sampleParametricCurve((t) => ({ x: Math.cos(t), y: Math.sin(t) }), 0, Math.PI * 2, 32);
  assert.equal(points.length, 33);
  assert.ok(Math.abs(points[0].x - 1) < 1e-12);
  assert.ok(Math.abs(points[0].y) < 1e-12);
  assert.ok(Math.abs(points.at(-1).x - 1) < 1e-12);
  assert.ok(Math.abs(points.at(-1).y) < 1e-12);
});

test('breaks paths at non-finite evaluations', () => {
  const points = sampleParametricCurve((t) => t === 0.5 ? { x: NaN, y: 1 } : { x: t, y: t }, 0, 1, 4);
  assert.equal(points[2], null);
  assert.ok(points[1]);
  assert.ok(points[3]);
});

test('rejects invalid intervals and excessive sampling', () => {
  assert.throws(() => sampleParametricCurve(() => ({ x: 0, y: 0 }), 1, 1), /Ungültiger Definitionsbereich/);
  assert.throws(() => sampleParametricCurve(() => ({ x: 0, y: 0 }), 0, 1, 2401), /Ungültiger Definitionsbereich/);
});
