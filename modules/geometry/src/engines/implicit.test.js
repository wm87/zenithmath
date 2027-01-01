import assert from 'node:assert/strict';
import test from 'node:test';
import { traceImplicitContours } from './implicit.js';

test('traces an implicit circle as connected local contour segments', () => {
  const segments = traceImplicitContours((x, y) => x * x + y * y - 1, -2, 2, -2, 2, 200, 200, 8);
  assert.ok(segments.length > 40);
  for (const [first, second] of segments) {
    for (const point of [first, second]) {
      const x = -2 + point.x / 200 * 4;
      const y = 2 - point.y / 200 * 4;
      assert.ok(Math.abs(x * x + y * y - 1) < 0.2);
    }
  }
});

test('traces a straight implicit line and skips expressions without a contour', () => {
  const line = traceImplicitContours((x) => x, -1, 1, -1, 1, 100, 100, 10);
  assert.ok(line.length >= 10);
  assert.ok(line.every(([first, second]) => Math.abs(first.x - 50) < 1e-8 && Math.abs(second.x - 50) < 1e-8));
  assert.deepEqual(traceImplicitContours((x, y) => x * x + y * y + 1, -2, 2, -2, 2, 100, 100), []);
});

test('rejects invalid graph ranges and limits sample density', () => {
  assert.throws(() => traceImplicitContours(() => 0, 1, 1, -1, 1, 100, 100), /Ungültiger Definitionsbereich/);
  const large = traceImplicitContours((x) => x, -1, 1, -1, 1, 5000, 5000, 1);
  assert.ok(large.length <= 100_000);
});
