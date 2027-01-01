import { evaluateAlgebra, parseAlgebra } from './algebra.js';

const CELL_REFERENCE = /\b([A-Z]{1,3})(\d{1,4})\b/gi;
const RANGE_AGGREGATE = /\b(SUM|AVERAGE|MIN|MAX|COUNT)\(([A-Z]{1,3}\d{1,4}):([A-Z]{1,3}\d{1,4})\)/gi;

export function columnName(index) {
  let value = index + 1;
  let result = '';
  while (value > 0) {
    const remainder = (value - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    value = Math.floor((value - 1) / 26);
  }
  return result;
}

function parseReference(reference) {
  const match = /^([A-Z]{1,3})(\d{1,4})$/i.exec(reference);
  if (!match) throw new Error(`Ungültiger Zellbezug: ${reference}`);
  const letters = match[1].toUpperCase();
  let column = 0;
  for (const letter of letters) column = column * 26 + letter.charCodeAt(0) - 64;
  const row = Number(match[2]) - 1;
  if (row < 0 || row > 999 || column > 702) throw new RangeError('Der Zellbezug liegt außerhalb des unterstützten Tabellenbereichs.');
  return { row, column: column - 1 };
}

function cellAt(grid, row, column) {
  return grid[row]?.[column] ?? '';
}

function numericValue(grid, reference, stack) {
  const { row, column } = parseReference(reference);
  const key = `${row}:${column}`;
  if (stack.has(key)) throw new Error(`Zirkelbezug bei ${reference}.`);
  const raw = String(cellAt(grid, row, column)).trim();
  if (!raw) return 0;
  if (!raw.startsWith('=')) {
    const number = Number(raw.replace(',', '.'));
    return Number.isFinite(number) ? number : 0;
  }
  const nextStack = new Set(stack);
  nextStack.add(key);
  return evaluateFormula(raw.slice(1), grid, nextStack);
}

function rangeCells(grid, start, end, stack) {
  const first = parseReference(start);
  const last = parseReference(end);
  const rowStart = Math.min(first.row, last.row);
  const rowEnd = Math.max(first.row, last.row);
  const columnStart = Math.min(first.column, last.column);
  const columnEnd = Math.max(first.column, last.column);
  if ((rowEnd - rowStart + 1) * (columnEnd - columnStart + 1) > 500) {
    throw new RangeError('Eine Formel darf höchstens 500 Tabellenzellen auf einmal auswerten.');
  }
  const cells = [];
  for (let row = rowStart; row <= rowEnd; row++) {
    for (let column = columnStart; column <= columnEnd; column++) {
      const raw = String(cellAt(grid, row, column)).trim();
      const reference = `${columnName(column)}${row + 1}`;
      cells.push({
        value: numericValue(grid, reference, stack),
        numeric: raw.startsWith('=') || (raw !== '' && Number.isFinite(Number(raw.replace(',', '.')))),
      });
    }
  }
  return cells;
}

function evaluateFormula(source, grid, stack) {
  let formula = source.trim();
  if (!formula) throw new Error('Nach dem Gleichheitszeichen fehlt ein Ausdruck.');
  formula = formula.replace(RANGE_AGGREGATE, (_match, name, start, end) => {
    const cells = rangeCells(grid, start, end, stack);
    const values = cells.map((cell) => cell.value);
    const numericValues = cells.filter((cell) => cell.numeric).map((cell) => cell.value);
    if (name.toUpperCase() === 'COUNT') return `(${numericValues.length})`;
    const total = values.reduce((sum, value) => sum + value, 0);
    if (name.toUpperCase() === 'SUM') return `(${total})`;
    if (!numericValues.length) throw new Error(`${name.toUpperCase()} benötigt mindestens einen Zahlenwert.`);
    if (name.toUpperCase() === 'AVERAGE') {
      return `(${numericValues.reduce((sum, value) => sum + value, 0) / numericValues.length})`;
    }
    if (name.toUpperCase() === 'MIN') return `(${Math.min(...numericValues)})`;
    return `(${Math.max(...numericValues)})`;
  });
  formula = formula.replace(CELL_REFERENCE, (reference) => `(${numericValue(grid, reference, stack)})`);
  const expression = parseAlgebra(formula);
  if (containsVariable(expression)) {
    throw new Error('Tabellenformeln müssen mit Zellbezügen berechenbar sein.');
  }
  const result = evaluateAlgebra(expression);
  if (!Number.isFinite(result)) throw new Error('Die Formel ergibt keine endliche Zahl.');
  return result;
}

function containsVariable(node) {
  if (node.type === 'variable') return true;
  if (node.type === 'unary' || node.type === 'call') return containsVariable(node.argument);
  return node.type === 'binary' && (containsVariable(node.left) || containsVariable(node.right));
}

export function evaluateCell(grid, row, column) {
  const raw = String(cellAt(grid, row, column)).trim();
  if (!raw) return { value: '', error: null };
  if (!raw.startsWith('=')) return { value: raw, error: null };
  try {
    const value = numericValue(grid, `${columnName(column)}${row + 1}`, new Set());
    return { value, error: null };
  } catch (error) {
    return { value: '#FEHLER', error: error.message };
  }
}

export function evaluateRange(grid, row, column, rowCount, columnCount) {
  return Array.from({ length: rowCount }, (_, rowOffset) =>
    Array.from({ length: columnCount }, (_, columnOffset) =>
      evaluateCell(grid, row + rowOffset, column + columnOffset)
    )
  );
}
