export function multiplyRowRange(left, right, rows, inner, columns, startRow, endRow) {
  if (!(left instanceof Float64Array) || !(right instanceof Float64Array) ||
    !Number.isInteger(rows) || !Number.isInteger(inner) || !Number.isInteger(columns) ||
    !Number.isInteger(startRow) || !Number.isInteger(endRow) ||
    rows < 1 || inner < 1 || columns < 1 || startRow < 0 || endRow > rows || endRow <= startRow ||
    left.length !== rows * inner || right.length !== inner * columns) {
    throw new RangeError('Ungültiger Matrixbereich für den parallelen Worker.');
  }
  const result = new Float64Array((endRow - startRow) * columns);
  for (let row = startRow; row < endRow; row++) {
    for (let column = 0; column < columns; column++) {
      let value = 0;
      for (let index = 0; index < inner; index++) {
        value += left[row * inner + index] * right[index * columns + column];
      }
      result[(row - startRow) * columns + column] = value;
    }
  }
  return result;
}
