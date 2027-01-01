const MAX_DIMENSION = 6;

function finiteMatrix(value) {
  if (
    !Array.isArray(value) ||
    value.length < 1 ||
    value.length > MAX_DIMENSION
  ) return false;
  const cols = value[0]?.length;
  return (
    Number.isSafeInteger(cols) &&
    cols >= 1 &&
    cols <= MAX_DIMENSION &&
    value.every(
      (row) =>
        Array.isArray(row) &&
        row.length === cols &&
        row.every((item) => typeof item === 'number' && Number.isFinite(item))
    )
  );
}

function finiteVector(value, length) {
  return (
    Array.isArray(value) &&
    value.length === length &&
    value.every((item) => typeof item === 'number' && Number.isFinite(item))
  );
}

function transpose(matrix) {
  const rows = matrix.length;
  const cols = matrix[0]?.length ?? 0;
  return Array.from({ length: cols }, (_, row) =>
    Array.from({ length: rows }, (_, column) => matrix[column]?.[row] ?? 0)
  );
}

function multiply(left, right) {
  const rows = left.length;
  const inner = right.length;
  const cols = right[0]?.length ?? 0;
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, column) => {
      let sum = 0;
      for (let k = 0; k < inner; k++) {
        sum += (left[row]?.[k] ?? 0) * (right[k]?.[column] ?? 0);
      }
      return sum;
    })
  );
}

function inverse(matrix) {
  const n = matrix.length;
  const augmented = matrix.map((row, i) =>
    row.concat(Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)))
  );
  for (let column = 0; column < n; column++) {
    let pivotRow = column;
    let max = Math.abs(augmented[column]?.[column] ?? 0);
    for (let row = column + 1; row < n; row++) {
      const candidate = Math.abs(augmented[row]?.[column] ?? 0);
      if (candidate > max) {
        max = candidate;
        pivotRow = row;
      }
    }
    if (max === 0) return null;
    [augmented[column], augmented[pivotRow]] = [
      augmented[pivotRow] ?? [],
      augmented[column] ?? [],
    ];
    const pivot = augmented[column]?.[column] ?? 0;
    const pivotRowValues = augmented[column];
    if (!pivotRowValues) return null;
    for (let j = 0; j < 2 * n; j++) {
      pivotRowValues[j] = (pivotRowValues[j] ?? 0) / pivot;
    }
    for (let row = 0; row < n; row++) {
      if (row === column) continue;
      const factor = augmented[row]?.[column] ?? 0;
      const targetRow = augmented[row];
      if (!targetRow) return null;
      for (let j = 0; j < 2 * n; j++) {
        targetRow[j] =
          (targetRow[j] ?? 0) - factor * (pivotRowValues[j] ?? 0);
      }
    }
  }
  return augmented.map((row) => row.slice(n));
}

function intervalFromRelative(value, uncertainty) {
  const lower = outwardMultiply(value, 1 - uncertainty);
  const upper = outwardMultiply(value, 1 + uncertainty);
  return {
    lower: Math.min(lower.lower, upper.lower),
    upper: Math.max(lower.upper, upper.upper),
  };
}

function intervalMultiply(left, right) {
  const products = [
    outwardMultiply(left.lower, right.lower),
    outwardMultiply(left.lower, right.upper),
    outwardMultiply(left.upper, right.lower),
    outwardMultiply(left.upper, right.upper),
  ];
  return {
    lower: Math.min(...products.map((value) => value.lower)),
    upper: Math.max(...products.map((value) => value.upper)),
  };
}

function intervalAdd(left, right) {
  const lower = outwardAdd(left.lower, right.lower);
  const upper = outwardAdd(left.upper, right.upper);
  return {
    lower: lower.lower,
    upper: upper.upper,
  };
}

function nextDown(value) {
  if (Number.isNaN(value) || value === Number.NEGATIVE_INFINITY) return value;
  if (value === 0) return -Number.MIN_VALUE;
  const buffer = new ArrayBuffer(8);
  const view = new DataView(buffer);
  view.setFloat64(0, value, true);
  const bits = view.getBigUint64(0, true);
  view.setBigUint64(0, value > 0 ? bits - 1n : bits + 1n, true);
  return view.getFloat64(0, true);
}

function nextUp(value) {
  if (Number.isNaN(value) || value === Number.POSITIVE_INFINITY) return value;
  if (value === 0) return Number.MIN_VALUE;
  const buffer = new ArrayBuffer(8);
  const view = new DataView(buffer);
  view.setFloat64(0, value, true);
  const bits = view.getBigUint64(0, true);
  view.setBigUint64(0, value > 0 ? bits + 1n : bits - 1n, true);
  return view.getFloat64(0, true);
}

function outwardMultiply(a, b) {
  const exact = a * b;
  if (!Number.isFinite(exact)) {
    return { lower: Number.NEGATIVE_INFINITY, upper: Number.POSITIVE_INFINITY };
  }
  return { lower: nextDown(exact), upper: nextUp(exact) };
}

function outwardAdd(a, b) {
  const exact = a + b;
  if (!Number.isFinite(exact)) {
    return { lower: Number.NEGATIVE_INFINITY, upper: Number.POSITIVE_INFINITY };
  }
  return { lower: nextDown(exact), upper: nextUp(exact) };
}

function intervalSubtract(left, right) {
  return intervalAdd(left, { lower: -right.upper, upper: -right.lower });
}

function intervalMatrixMultiply(left, right) {
  const rows = left.length;
  const inner = right.length;
  const cols = right[0]?.length ?? 0;
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, column) => {
      let sum = { lower: 0, upper: 0 };
      for (let k = 0; k < inner; k++) {
        sum = intervalAdd(
          sum,
          intervalMultiply(
            left[row]?.[k] ?? { lower: 0, upper: 0 },
            right[k]?.[column] ?? { lower: 0, upper: 0 }
          )
        );
      }
      return sum;
    })
  );
}

function intervalVectorMultiply(matrix, vector) {
  return matrix.map((row) => {
    let sum = { lower: 0, upper: 0 };
    for (let column = 0; column < row.length; column++) {
      sum = intervalAdd(
        sum,
        intervalMultiply(
          row[column] ?? { lower: 0, upper: 0 },
          vector[column] ?? { lower: 0, upper: 0 }
        )
      );
    }
    return sum;
  });
}

function intervalTranspose(matrix) {
  const rows = matrix.length;
  const cols = matrix[0]?.length ?? 0;
  return Array.from({ length: cols }, (_, row) =>
    Array.from({ length: rows }, (_, column) =>
      matrix[column]?.[row] ?? { lower: 0, upper: 0 }
    )
  );
}

function intervalVectorNorm(vector) {
  let norm = 0;
  for (const value of vector) {
    norm = Math.max(norm, Math.abs(value.lower), Math.abs(value.upper));
  }
  return norm;
}

function intervalMatrixNorm(matrix) {
  let norm = 0;
  for (const row of matrix) {
    let rowSum = 0;
    for (const value of row) {
      rowSum += Math.max(Math.abs(value.lower), Math.abs(value.upper));
    }
    norm = Math.max(norm, rowSum);
  }
  return norm;
}

export function calculateInputBound(body) {
  const {
    matrixA,
    rhs,
    approximateSolution,
    inputUncertaintyA,
    inputUncertaintyB,
    leastSquares,
  } = body;
  if (
    !finiteMatrix(matrixA) ||
    !finiteVector(rhs, matrixA.length) ||
    !finiteVector(approximateSolution, matrixA[0]?.length ?? 0) ||
    typeof inputUncertaintyA !== 'number' ||
    typeof inputUncertaintyB !== 'number' ||
    !Number.isFinite(inputUncertaintyA) ||
    !Number.isFinite(inputUncertaintyB) ||
    inputUncertaintyA < 0 ||
    inputUncertaintyB < 0 ||
    typeof leastSquares !== 'boolean'
  ) {
    throw new Error('Invalid input-forward verification payload.');
  }

  const rows = matrixA.length;
  const cols = matrixA[0]?.length ?? 0;
  if ((!leastSquares && rows !== cols) || (leastSquares && rows < cols)) {
    throw new Error('Unsupported system shape.');
  }

  const intervalA = matrixA.map((row) =>
    row.map((value) => intervalFromRelative(value, inputUncertaintyA))
  );
  const intervalB = rhs.map((value) =>
    intervalFromRelative(value, inputUncertaintyB)
  );
  let normalA = intervalA;
  let normalB = intervalB;
  let midpointNormalA = matrixA;
  if (leastSquares) {
    normalA = intervalMatrixMultiply(intervalTranspose(intervalA), intervalA);
    normalB = intervalVectorMultiply(intervalTranspose(intervalA), intervalB);
    midpointNormalA = multiply(transpose(matrixA), matrixA);
  }
  const inverseMatrix = inverse(midpointNormalA);
  if (inverseMatrix === null) {
    return {
      available: false,
      reason: 'Midpoint normal equation is singular or rank deficient.',
      contractionUpper: Number.POSITIVE_INFINITY,
      residualNormUpper: Number.POSITIVE_INFINITY,
      upperBound: Number.POSITIVE_INFINITY,
      solutionBoxes: [],
    };
  }
  const inverseInterval = inverseMatrix.map((row) =>
    row.map((value) => ({ lower: value, upper: value }))
  );
  const approximateVector = approximateSolution.map((value) => ({
    lower: value,
    upper: value,
  }));
  const normalAx0 = intervalVectorMultiply(normalA, approximateVector);
  const residual = normalB.map((value, index) =>
    intervalSubtract(value, normalAx0[index] ?? { lower: 0, upper: 0 })
  );
  const inverseResidual = intervalVectorMultiply(inverseInterval, residual);
  const residualNormUpper = intervalVectorNorm(inverseResidual);
  const inverseNormalA = intervalMatrixMultiply(inverseInterval, normalA);
  const contraction = inverseNormalA.map((row, rowIndex) =>
    row.map((value, column) => ({
      lower:
        rowIndex === column
          ? 1 - value.upper
          : -value.upper,
      upper:
        rowIndex === column
          ? 1 - value.lower
          : -value.lower,
    }))
  );
  const contractionUpper = intervalMatrixNorm(contraction);
  if (!Number.isFinite(contractionUpper) || contractionUpper >= 1) {
    return {
      available: false,
      reason: 'Interval contraction is not below one.',
      contractionUpper,
      residualNormUpper,
      upperBound: Number.POSITIVE_INFINITY,
      solutionBoxes: [],
    };
  }
  const upperBound = residualNormUpper / (1 - contractionUpper);
  return {
    available: true,
    reason: null,
    contractionUpper,
    residualNormUpper,
    upperBound,
    solutionBoxes: approximateSolution.map((value) => ({
      lower: value - upperBound,
      upper: value + upperBound,
    })),
  };
}
