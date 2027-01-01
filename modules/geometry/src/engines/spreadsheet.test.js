import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateCell } from './spreadsheet.js';

test('cell references preserve negative values inside powers', () => {
  const grid = [['x', 'x²'], ['-2', '=A2^2']];
  assert.deepEqual(evaluateCell(grid, 1, 1), { value: 4, error: null });
});

test('negative range aggregates remain grouped in larger expressions', () => {
  const grid = [['-2'], ['-4'], ['=SUM(A1:A2)^2']];
  assert.deepEqual(evaluateCell(grid, 2, 0), { value: 36, error: null });
});

test('range aggregates ignore empty and text cells where appropriate', () => {
  const grid = [
    ['Hinweis', ''],
    ['2', '=A2+1'],
    ['', 'Text'],
    ['=COUNT(A1:B3)', '=AVERAGE(A1:B3)'],
  ];
  assert.deepEqual(evaluateCell(grid, 3, 0), { value: 2, error: null });
  assert.deepEqual(evaluateCell(grid, 3, 1), { value: 2.5, error: null });
});

test('cyclic references return a visible formula error', () => {
  const grid = [['=B1', '=A1']];
  const result = evaluateCell(grid, 0, 0);
  assert.equal(result.value, '#FEHLER');
  assert.match(result.error, /Zirkelbezug/);
});
