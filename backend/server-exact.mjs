import {
  abs,
  add,
  compare,
  divide,
  fromFloat,
  multiply,
  normalize,
  subtract,
  toFloatUpper,
} from './exactRational.mjs';

function exactGaussianSolve(matrix, rhs) {
  const n = matrix.length;
  const augmented = matrix.map((row, i) =>
    row.concat([rhs[i] ?? normalize(0n, 1n)])
  );
  for (let column = 0; column < n; column++) {
    let pivotRow = column;
    while (pivotRow < n && augmented[pivotRow]?.[column]?.numerator === 0n) {
      pivotRow++;
    }
    if (pivotRow === n) return null;
    [augmented[column], augmented[pivotRow]] = [
      augmented[pivotRow] ?? [],
      augmented[column] ?? [],
    ];
    const pivot = augmented[column]?.[column];
    if (!pivot) return null;
    for (let row = column + 1; row < n; row++) {
      const factor = divide(
        augmented[row]?.[column] ?? normalize(0n, 1n),
        pivot
      );
      for (let j = column; j <= n; j++) {
        const current =
          augmented[row]?.[j] ?? normalize(0n, 1n);
        const pivotValue =
          augmented[column]?.[j] ?? normalize(0n, 1n);
        const target = augmented[row];
        if (!target) return null;
        target[j] = subtract(current, multiply(factor, pivotValue));
      }
    }
  }
  const solution = Array.from({ length: n }, () => normalize(0n, 1n));
  for (let row = n - 1; row >= 0; row--) {
    let value = augmented[row]?.[n] ?? normalize(0n, 1n);
    for (let column = row + 1; column < n; column++) {
      value = subtract(
        value,
        multiply(
          augmented[row]?.[column] ?? normalize(0n, 1n),
          solution[column] ?? normalize(0n, 1n)
        )
      );
    }
    const pivot = augmented[row]?.[row];
    if (!pivot) return null;
    solution[row] = divide(value, pivot);
  }
  return solution;
}

export function exactForwardBound(body) {
  const { matrixA, rhs, approximateSolution, leastSquares } = body;
  const rows = matrixA.length;
  const cols = matrixA[0]?.length ?? 0;
  let exactA = matrixA.map((row) => row.map(fromFloat));
  let exactB = rhs.map(fromFloat);
  if (leastSquares) {
    if (rows < cols) {
      return { available: false, reason: 'Least Squares requires rows >= cols.' };
    }
    exactA = Array.from({ length: cols }, (_, i) =>
      Array.from({ length: cols }, (_, j) => {
        let sum = normalize(0n, 1n);
        for (let k = 0; k < rows; k++) {
          sum = add(
            sum,
            multiply(
              fromFloat(matrixA[k]?.[i] ?? 0),
              fromFloat(matrixA[k]?.[j] ?? 0)
            )
          );
        }
        return sum;
      })
    );
    exactB = Array.from({ length: cols }, (_, i) => {
      let sum = normalize(0n, 1n);
      for (let k = 0; k < rows; k++) {
        sum = add(
          sum,
          multiply(
            fromFloat(matrixA[k]?.[i] ?? 0),
            fromFloat(rhs[k] ?? 0)
          )
        );
      }
      return sum;
    });
  } else if (rows !== cols || rhs.length !== rows || approximateSolution.length !== cols) {
    return { available: false, reason: 'Direct system requires a square matrix.' };
  }
  const exactSolution = exactGaussianSolve(exactA, exactB);
  if (exactSolution === null) {
    return { available: false, reason: 'Exact system is singular or rank deficient.' };
  }
  let maximum = normalize(0n, 1n);
  for (let i = 0; i < approximateSolution.length; i++) {
    const difference = subtract(
      exactSolution[i] ?? normalize(0n, 1n),
      fromFloat(approximateSolution[i] ?? 0)
    );
    const absolute = abs(difference);
    if (compare(absolute, maximum) > 0) maximum = absolute;
  }
  return {
    available: true,
    reason: null,
    upperBound: toFloatUpper(maximum),
  };
}
