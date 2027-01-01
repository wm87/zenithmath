import assert from 'node:assert/strict';
import test from 'node:test';
import { angleDegrees, angleSweep } from './angle.js';

test('measures 0, 90, and 180 degree angles', () => {
  const vertex = { x: 0, y: 0 };
  assert.equal(angleDegrees({ x: 1, y: 0 }, vertex, { x: 2, y: 0 }), 0);
  assert.equal(angleDegrees({ x: 1, y: 0 }, vertex, { x: 0, y: 1 }), 90);
  assert.equal(angleDegrees({ x: 1, y: 0 }, vertex, { x: -1, y: 0 }), 180);
});

test('chooses the smaller clockwise or counter-clockwise sweep', () => {
  assert.deepEqual(angleSweep(0, Math.PI / 2), { start: 0, sweep: Math.PI / 2, direction: 1 });
  assert.deepEqual(angleSweep(0, Math.PI * 1.5), { start: 0, sweep: Math.PI / 2, direction: -1 });
});
