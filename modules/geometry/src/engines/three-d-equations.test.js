import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePlaneEquation } from './three-d-equations.js';

test('parses plane equations with signs, omitted coefficients, and constants on both sides', () => {
  assert.deepEqual(parsePlaneEquation('2x - y + z = 4'), {
    normal: { x: 2, y: -1, z: 1 },
    constant: 4,
    point: { x: 8 / 6, y: -4 / 6, z: 4 / 6 },
  });
  assert.deepEqual(parsePlaneEquation('x + y + z - 2 = 1'), {
    normal: { x: 1, y: 1, z: 1 },
    constant: 3,
    point: { x: 1, y: 1, z: 1 },
  });
});

test('rejects nonlinear, ambiguous, and degenerate plane equations', () => {
  assert.throws(() => parsePlaneEquation('x*y=2'), /Ungültiger linearer Term/);
  assert.throws(() => parsePlaneEquation('x+y'), /genau einem Gleichheitszeichen/);
  assert.throws(() => parsePlaneEquation('4=4'), /keine eindeutige Ebene/);
});
