import {
  conditionNumber,
  frobeniusNorm,
  inverseMatrix,
  multiply,
  subtract,
  transpose,
  type Matrix,
} from './linalg';
import {
  floatToExactRational,
  normalizeRational,
  rationalAbs,
  rationalAdd,
  rationalCompare,
  rationalDivide,
  rationalMultiply,
  rationalSubtract,
  rationalToFloatUpper,
  type ExactRational,
} from './exactRational';

export interface MatrixVerification {
  absoluteError: number;
  relativeError: number;
  passes: boolean;
}

export interface SolverDiagnostics {
  absoluteResidual: number;
  relativeResidual: number;
  scaledResidual: number;
  conditionNumber: number;
  conditionWarning: 'none' | 'sensitive' | 'ill-conditioned';
}

export interface ForwardErrorEstimate {
  relativeEstimate: number;
  conditionNumber: number;
  inputUncertaintyA: number;
  inputUncertaintyB: number;
  machineRoundoff: number;
  available: boolean;
  reason: string | null;
}

export interface RigorousResidualBound {
  upperBound: number;
  componentBounds: { lower: number; upper: number }[];
  available: boolean;
  reason: string | null;
}

export interface ExactForwardErrorBound {
  upperBound: number;
  available: boolean;
  reason: string | null;
}

export interface RigorousInputForwardBound {
  upperBound: number;
  contractionUpper: number;
  residualNormUpper: number;
  solutionBoxes: { lower: number; upper: number }[];
  available: boolean;
  reason: string | null;
}

export function calculateSolverDiagnostics(
  matrixA: Matrix,
  rhs: number[],
  solution: number[]
): SolverDiagnostics {
  const solutionMatrix = solution.map((value) => [value]);
  const rhsMatrix = rhs.map((value) => [value]);
  const ax = multiply(matrixA, solutionMatrix);
  const residual = subtract(ax, rhsMatrix);
  const absoluteResidual = frobeniusNorm(residual);
  const rhsNorm = frobeniusNorm(rhsMatrix);
  const axNorm = frobeniusNorm(ax);
  const matrixNorm = frobeniusNorm(matrixA);
  const solutionNorm = frobeniusNorm(solutionMatrix);
  const relativeScale = Math.max(rhsNorm, axNorm);
  const scaledScale = matrixNorm * solutionNorm + rhsNorm;
  const cond = conditionNumber(matrixA);
  const conditionWarning =
    !Number.isFinite(cond) || cond >= 1e12
      ? 'ill-conditioned'
      : cond >= 1e8
        ? 'sensitive'
        : 'none';

  return {
    absoluteResidual,
    relativeResidual:
      relativeScale === 0 ? absoluteResidual : absoluteResidual / relativeScale,
    scaledResidual:
      scaledScale === 0 ? absoluteResidual : absoluteResidual / scaledScale,
    conditionNumber: cond,
    conditionWarning,
  };
}

const float64 = new Float64Array(1);
const float64View = new DataView(float64.buffer);

function nextDown(value: number): number {
  if (Number.isNaN(value) || value === Number.NEGATIVE_INFINITY) return value;
  if (value === 0) return -Number.MIN_VALUE;
  float64[0] = value;
  const bits = float64View.getBigUint64(0, true);
  float64View.setBigUint64(0, value > 0 ? bits - 1n : bits + 1n, true);
  return float64[0];
}

function nextUp(value: number): number {
  if (Number.isNaN(value) || value === Number.POSITIVE_INFINITY) return value;
  if (value === 0) return Number.MIN_VALUE;
  float64[0] = value;
  const bits = float64View.getBigUint64(0, true);
  float64View.setBigUint64(0, value > 0 ? bits + 1n : bits - 1n, true);
  return float64[0];
}

function outwardMultiply(a: number, b: number): { lower: number; upper: number } {
  const exact = a * b;
  if (!Number.isFinite(exact)) {
    return { lower: Number.NEGATIVE_INFINITY, upper: Number.POSITIVE_INFINITY };
  }
  return { lower: nextDown(exact), upper: nextUp(exact) };
}

function outwardAdd(a: number, b: number): { lower: number; upper: number } {
  const exact = a + b;
  if (!Number.isFinite(exact)) {
    return { lower: Number.NEGATIVE_INFINITY, upper: Number.POSITIVE_INFINITY };
  }
  return { lower: nextDown(exact), upper: nextUp(exact) };
}

function intervalMultiply(
  left: { lower: number; upper: number },
  right: { lower: number; upper: number }
): { lower: number; upper: number } {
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

function intervalAdd(
  left: { lower: number; upper: number },
  right: { lower: number; upper: number }
): { lower: number; upper: number } {
  const lower = outwardAdd(left.lower, right.lower);
  const upper = outwardAdd(left.upper, right.upper);
  return { lower: lower.lower, upper: upper.upper };
}

function intervalSubtract(
  left: { lower: number; upper: number },
  right: { lower: number; upper: number }
): { lower: number; upper: number } {
  return intervalAdd(left, { lower: -right.upper, upper: -right.lower });
}

function intervalFromRelative(value: number, uncertainty: number): {
  lower: number;
  upper: number;
} {
  const lowerFactor = 1 - uncertainty;
  const upperFactor = 1 + uncertainty;
  const lowerProduct = outwardMultiply(value, lowerFactor);
  const upperProduct = outwardMultiply(value, upperFactor);
  return {
    lower: Math.min(lowerProduct.lower, upperProduct.lower),
    upper: Math.max(lowerProduct.upper, upperProduct.upper),
  };
}

function intervalMatrixPoint(matrix: Matrix): {
  lower: number;
  upper: number;
}[][] {
  return matrix.map((row) =>
    row.map((value) => ({ lower: value, upper: value }))
  );
}

function intervalVectorPoint(vector: number[]): {
  lower: number;
  upper: number;
}[] {
  return vector.map((value) => ({ lower: value, upper: value }));
}

function intervalMatrixMultiply(
  left: { lower: number; upper: number }[][],
  right: { lower: number; upper: number }[][],
): { lower: number; upper: number }[][] {
  const rows = left.length;
  const inner = right.length;
  const cols = right[0]?.length ?? 0;
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, column) => {
      let sum = { lower: 0, upper: 0 };
      for (let k = 0; k < inner; k++) {
        const leftValue = left[row]?.[k] ?? { lower: 0, upper: 0 };
        const rightValue = right[k]?.[column] ?? { lower: 0, upper: 0 };
        sum = intervalAdd(sum, intervalMultiply(leftValue, rightValue));
      }
      return sum;
    })
  );
}

function intervalVectorMultiply(
  matrix: { lower: number; upper: number }[][],
  vector: { lower: number; upper: number }[],
): { lower: number; upper: number }[] {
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

function intervalMatrixTranspose(
  matrix: { lower: number; upper: number }[][],
): { lower: number; upper: number }[][] {
  const rows = matrix.length;
  const cols = matrix[0]?.length ?? 0;
  return Array.from({ length: cols }, (_, row) =>
    Array.from({ length: rows }, (_, column) =>
      matrix[column]?.[row] ?? { lower: 0, upper: 0 }
    )
  );
}

function intervalMatrixNormUpper(
  matrix: { lower: number; upper: number }[][],
): number {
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

function intervalVectorNormUpper(
  vector: { lower: number; upper: number }[],
): number {
  let norm = 0;
  for (const value of vector) {
    norm = Math.max(norm, Math.abs(value.lower), Math.abs(value.upper));
  }
  return norm;
}

function intervalIdentitySubtract(
  matrix: { lower: number; upper: number }[][],
): { lower: number; upper: number }[][] {
  const size = matrix.length;
  return Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, column) => {
      const value = matrix[row]?.[column] ?? { lower: 0, upper: 0 };
      return row === column
        ? intervalSubtract({ lower: 1, upper: 1 }, value)
        : { lower: -value.upper, upper: -value.lower };
    })
  );
}

function intervalVectorSubtract(
  left: { lower: number; upper: number }[],
  right: { lower: number; upper: number }[],
): { lower: number; upper: number }[] {
  return left.map((value, index) =>
    intervalSubtract(value, right[index] ?? { lower: 0, upper: 0 })
  );
}

export function calculateRigorousResidualBound(
  matrixA: Matrix,
  rhs: number[],
  solution: number[]
): RigorousResidualBound {
  const rows = matrixA.length;
  const cols = matrixA[0]?.length ?? 0;
  if (
    rhs.length !== rows ||
    solution.length !== cols ||
    matrixA.some((row) => row.length !== cols) ||
    matrixA.some((row) => row.some((value) => !Number.isFinite(value))) ||
    rhs.some((value) => !Number.isFinite(value)) ||
    solution.some((value) => !Number.isFinite(value))
  ) {
    return {
      upperBound: Number.POSITIVE_INFINITY,
      componentBounds: [],
      available: false,
      reason: 'Intervall-Residualgrenze erfordert passende Formen und ausschließlich endliche Zahlen.',
    };
  }


  const componentBounds: { lower: number; upper: number }[] = [];
  for (let row = 0; row < rows; row++) {
    let interval = { lower: 0, upper: 0 };
    for (let column = 0; column < cols; column++) {
      const coefficient = matrixA[row]?.[column] ?? 0;
      const product = intervalMultiply(
        { lower: coefficient, upper: coefficient },
        { lower: solution[column] ?? 0, upper: solution[column] ?? 0 }
      );
      interval = intervalAdd(interval, product);
    }
    const rhsValue = rhs[row] ?? 0;
    const residual = intervalAdd(
      interval,
      { lower: -rhsValue, upper: -rhsValue }
    );
    if (!Number.isFinite(residual.lower) || !Number.isFinite(residual.upper)) {
      return {
        upperBound: Number.POSITIVE_INFINITY,
        componentBounds,
        available: false,
        reason: 'Intervall-Residualgrenze ist wegen Überlauf oder nicht endlicher Zwischenwerte nicht verfügbar.',
      };
    }
    componentBounds.push(residual);
  }
  const upperBound = Math.max(
    ...componentBounds.map((bound) =>
      Math.max(Math.abs(bound.lower), Math.abs(bound.upper))
    )
  );
  return {
    upperBound,
    componentBounds,
    available: true,
    reason: null,
  };
}

export function calculateRigorousInputForwardBound(
  matrixA: Matrix,
  rhs: number[],
  approximateSolution: number[],
  inputUncertaintyA: number,
  inputUncertaintyB: number,
  leastSquares: boolean
): RigorousInputForwardBound {
  if (
    !Number.isFinite(inputUncertaintyA) ||
    inputUncertaintyA < 0 ||
    !Number.isFinite(inputUncertaintyB) ||
    inputUncertaintyB < 0
  ) {
    return {
      upperBound: Number.POSITIVE_INFINITY,
      contractionUpper: Number.POSITIVE_INFINITY,
      residualNormUpper: Number.POSITIVE_INFINITY,
      solutionBoxes: [],
      available: false,
      reason: 'Unsicherheiten müssen endliche, nichtnegative Zahlen sein.',
    };
  }
  const rows = matrixA.length;
  const cols = matrixA[0]?.length ?? 0;
  if (
    matrixA.some((row) => row.length !== cols) ||
    matrixA.some((row) => row.some((value) => !Number.isFinite(value))) ||
    rhs.some((value) => !Number.isFinite(value)) ||
    approximateSolution.some((value) => !Number.isFinite(value)) ||
    rhs.length !== rows ||
    approximateSolution.length !== cols
  ) {
    return {
      upperBound: Number.POSITIVE_INFINITY,
      contractionUpper: Number.POSITIVE_INFINITY,
      residualNormUpper: Number.POSITIVE_INFINITY,
      solutionBoxes: [],
      available: false,
      reason: 'Intervall-Vorwärtsschranke erfordert passende Formen und endliche Zahlen.',
    };
  }
  if (leastSquares && rows < cols) {
    return {
      upperBound: Number.POSITIVE_INFINITY,
      contractionUpper: Number.POSITIVE_INFINITY,
      residualNormUpper: Number.POSITIVE_INFINITY,
      solutionBoxes: [],
      available: false,
      reason: 'Least Squares erfordert Zeilen >= Spalten.',
    };
  }
  if (!leastSquares && rows !== cols) {
    return {
      upperBound: Number.POSITIVE_INFINITY,
      contractionUpper: Number.POSITIVE_INFINITY,
      residualNormUpper: Number.POSITIVE_INFINITY,
      solutionBoxes: [],
      available: false,
      reason: 'Die Intervall-Vorwärtsschranke unterstützt direkte Systeme nur für quadratische Matrizen.',
    };
  }

  const intervalA = matrixA.map((row) =>
    row.map((value) => intervalFromRelative(value, inputUncertaintyA))
  );
  const intervalB = rhs.map((value) =>
    intervalFromRelative(value, inputUncertaintyB)
  );
  if (
    intervalA.some((row) =>
      row.some((value) => !Number.isFinite(value.lower) || !Number.isFinite(value.upper))
    ) ||
    intervalB.some((value) => !Number.isFinite(value.lower) || !Number.isFinite(value.upper))
  ) {
    return {
      upperBound: Number.POSITIVE_INFINITY,
      contractionUpper: Number.POSITIVE_INFINITY,
      residualNormUpper: Number.POSITIVE_INFINITY,
      solutionBoxes: [],
      available: false,
      reason: 'Die Unsicherheitsintervalle sind wegen Überlauf nicht endlich.',
    };
  }

  let normalA = intervalA;
  let normalB = intervalB;
  let midpointNormalA = matrixA;
  if (leastSquares) {
    normalA = intervalMatrixMultiply(
      intervalMatrixTranspose(intervalA),
      intervalA
    );
    normalB = intervalVectorMultiply(
      intervalMatrixTranspose(intervalA),
      intervalB
    );
    midpointNormalA = multiply(transpose(matrixA), matrixA);
  }
  const inverse = inverseMatrix(midpointNormalA);
  if (inverse === null) {
    return {
      upperBound: Number.POSITIVE_INFINITY,
      contractionUpper: Number.POSITIVE_INFINITY,
      residualNormUpper: Number.POSITIVE_INFINITY,
      solutionBoxes: [],
      available: false,
      reason: 'Die Mittelpunktsnormalgleichung ist singulär oder rangdefizient.',
    };
  }
  const inverseInterval = intervalMatrixPoint(inverse);
  const normalAInterval = normalA;
  const normalBInterval = normalB;
  const approximateVector = intervalVectorPoint(approximateSolution);
  const normalAx0 = intervalVectorMultiply(normalAInterval, approximateVector);
  const residual = intervalVectorSubtract(normalBInterval, normalAx0);
  const inverseResidual = intervalVectorMultiply(inverseInterval, residual);
  const residualNormUpper = intervalVectorNormUpper(inverseResidual);
  const inverseNormalA = intervalMatrixMultiply(inverseInterval, normalAInterval);
  const contraction = intervalIdentitySubtract(inverseNormalA);
  const contractionUpper = intervalMatrixNormUpper(contraction);
  if (
    !Number.isFinite(residualNormUpper) ||
    !Number.isFinite(contractionUpper) ||
    contractionUpper >= 1
  ) {
    return {
      upperBound: Number.POSITIVE_INFINITY,
      contractionUpper,
      residualNormUpper,
      solutionBoxes: [],
      available: false,
      reason:
        contractionUpper >= 1
          ? 'Die Intervall-Kontraktion ist >= 1; keine eindeutige Vorwärtsschranke.'
          : 'Die Intervall-Kontraktion oder das Residuum ist nicht endlich.',
    };
  }
  const upperBound = residualNormUpper / (1 - contractionUpper);
  return {
    upperBound,
    contractionUpper,
    residualNormUpper,
    solutionBoxes: approximateSolution.map((value) => ({
      lower: value - upperBound,
      upper: value + upperBound,
    })),
    available: true,
    reason: null,
  };
}

function exactGaussianSolve(
  A: ExactRational[][],
  b: ExactRational[]
): ExactRational[] | null {
  const n = A.length;
  const augmented = A.map((row, i) =>
    row.concat([b[i] ?? normalizeRational(0n, 1n)])
  );
  for (let column = 0; column < n; column++) {
    let pivotRow = column;
    while (
      pivotRow < n &&
      augmented[pivotRow]?.[column]?.numerator === 0n
    ) pivotRow++;
    if (pivotRow === n) return null;
    const tmp = augmented[column];
    augmented[column] = augmented[pivotRow] ?? [];
    augmented[pivotRow] = tmp ?? [];
    const pivot = augmented[column]?.[column];
    if (!pivot) return null;
    for (let row = column + 1; row < n; row++) {
      const factor = rationalDivide(
        augmented[row]?.[column] ?? normalizeRational(0n, 1n),
        pivot
      );
      for (let j = column; j <= n; j++) {
        const current =
          augmented[row]?.[j] ?? normalizeRational(0n, 1n);
        const pivotValue =
          augmented[column]?.[j] ?? normalizeRational(0n, 1n);
        const target = augmented[row];
        if (!target) return null;
        target[j] = rationalSubtract(
          current,
          rationalMultiply(factor, pivotValue)
        );
      }
    }
  }
  const solution = Array.from({ length: n }, () =>
    normalizeRational(0n, 1n)
  );
  for (let row = n - 1; row >= 0; row--) {
    let value = augmented[row]?.[n] ?? normalizeRational(0n, 1n);
    for (let column = row + 1; column < n; column++) {
      value = rationalSubtract(
        value,
        rationalMultiply(
          augmented[row]?.[column] ?? normalizeRational(0n, 1n),
          solution[column] ?? normalizeRational(0n, 1n)
        )
      );
    }
    const pivot = augmented[row]?.[row];
    if (!pivot) return null;
    solution[row] = rationalDivide(value, pivot);
  }
  return solution;
}

export function calculateExactForwardErrorBound(
  matrixA: Matrix,
  rhs: number[],
  approximateSolution: number[],
  leastSquares: boolean
): ExactForwardErrorBound {
  const rows = matrixA.length;
  const cols = matrixA[0]?.length ?? 0;
  if (
    matrixA.some((row) => row.length !== cols) ||
    matrixA.some((row) => row.some((value) => !Number.isFinite(value))) ||
    rhs.some((value) => !Number.isFinite(value)) ||
    approximateSolution.some((value) => !Number.isFinite(value))
  ) {
    return {
      upperBound: Number.POSITIVE_INFINITY,
      available: false,
      reason: 'Eingaben müssen endlich und rechteckig sein.',
    };
  }
  let exactA = matrixA.map((row) => row.map(floatToExactRational));
  let exactB = rhs.map(floatToExactRational);
  if (leastSquares) {
    if (rows < cols) {
      return {
        upperBound: Number.POSITIVE_INFINITY,
        available: false,
        reason: 'Least Squares erfordert Zeilen >= Spalten.',
      };
    }
    exactA = Array.from({ length: cols }, (_, i) =>
      Array.from({ length: cols }, (_, j) => {
        let sum = normalizeRational(0n, 1n);
        for (let k = 0; k < rows; k++) {
          sum = rationalAdd(
            sum,
            rationalMultiply(
              floatToExactRational(matrixA[k]?.[i] ?? 0),
              floatToExactRational(matrixA[k]?.[j] ?? 0)
            )
          );
        }
        return sum;
      })
    );
    exactB = Array.from({ length: cols }, (_, i) => {
      let sum = normalizeRational(0n, 1n);
      for (let k = 0; k < rows; k++) {
        sum = rationalAdd(
          sum,
          rationalMultiply(
            floatToExactRational(matrixA[k]?.[i] ?? 0),
            floatToExactRational(rhs[k] ?? 0)
          )
        );
      }
      return sum;
    });
  } else if (
    rows !== cols ||
    rhs.length !== rows ||
    approximateSolution.length !== cols
  ) {
    return {
      upperBound: Number.POSITIVE_INFINITY,
      available: false,
      reason: 'Direkte Systeme erfordern eine quadratische Matrix und passende Vektoren.',
    };
  }
  const exactSolution = exactGaussianSolve(exactA, exactB);
  if (exactSolution === null) {
    return {
      upperBound: Number.POSITIVE_INFINITY,
      available: false,
      reason: 'Das exakte System ist singulär oder rangdefizient.',
    };
  }
  let maximum = normalizeRational(0n, 1n);
  for (let i = 0; i < approximateSolution.length; i++) {
    const difference = rationalSubtract(
      exactSolution[i] ?? normalizeRational(0n, 1n),
      floatToExactRational(approximateSolution[i] ?? 0)
    );
    const absolute = rationalAbs(difference);
    if (rationalCompare(absolute, maximum) > 0) maximum = absolute;
  }
  return {
    upperBound: rationalToFloatUpper(maximum),
    available: true,
    reason: null,
  };
}

export function calculateForwardErrorEstimate(
  matrixA: Matrix,
  rhs: number[],
  solution: number[],
  inputUncertaintyA: number,
  inputUncertaintyB: number,
  leastSquares: boolean
): ForwardErrorEstimate {
  if (
    !Number.isFinite(inputUncertaintyA) ||
    inputUncertaintyA < 0 ||
    !Number.isFinite(inputUncertaintyB) ||
    inputUncertaintyB < 0
  ) {
    throw new RangeError('Die relative Eingabeunsicherheit muss eine endliche, nichtnegative Zahl sein.');
  }

  const cond = conditionNumber(matrixA);
  const machineRoundoff = 2 ** -52;
  if (!Number.isFinite(cond)) {
    return {
      relativeEstimate: Number.POSITIVE_INFINITY,
      conditionNumber: cond,
      inputUncertaintyA,
      inputUncertaintyB,
      machineRoundoff,
      available: false,
      reason: 'Keine Vorwärtsfehlerschätzung: A ist singulär oder nicht voller Rang.',
    };
  }
  const inputFactor = machineRoundoff + inputUncertaintyA + inputUncertaintyB;
  let relativeEstimate: number;
  if (leastSquares) {
    const solutionMatrix = solution.map((value) => [value]);
    const rhsMatrix = rhs.map((value) => [value]);
    const residualNorm = frobeniusNorm(
      subtract(multiply(matrixA, solutionMatrix), rhsMatrix)
    );
    const matrixNorm = frobeniusNorm(matrixA);
    const solutionNorm = frobeniusNorm(solutionMatrix);
    const residualTerm =
      matrixNorm === 0 || solutionNorm === 0
        ? 0
        : (cond ** 2 * residualNorm) / (matrixNorm * solutionNorm);
    relativeEstimate = cond * inputFactor + residualTerm;
  } else {
    const denominator = 1 - cond * inputUncertaintyA;
    if (denominator <= 0) {
      return {
        relativeEstimate: Number.POSITIVE_INFINITY,
        conditionNumber: cond,
        inputUncertaintyA,
        inputUncertaintyB,
        machineRoundoff,
        available: false,
        reason: 'Die Eingabeunsicherheit übersteigt den Gültigkeitsbereich der ersten Ordnung.',
      };
    }
    relativeEstimate = (cond * inputFactor) / denominator;
  }
  return {
    relativeEstimate,
    conditionNumber: cond,
    inputUncertaintyA,
    inputUncertaintyB,
    machineRoundoff,
    available: true,
    reason: null,
  };
}

export function verifyMatrixEquality(
  actual: Matrix,
  expected: Matrix,
  tolerance = 1e-9
): MatrixVerification {
  if (!Number.isFinite(tolerance) || tolerance < 0) {
    throw new RangeError('Die Verifikationstoleranz muss eine endliche, nichtnegative Zahl sein.');
  }

  const absoluteError = frobeniusNorm(subtract(actual, expected));
  const referenceScale = Math.max(frobeniusNorm(actual), frobeniusNorm(expected));
  const relativeError = referenceScale === 0 ? absoluteError : absoluteError / referenceScale;

  return {
    absoluteError,
    relativeError,
    passes:
      Number.isFinite(absoluteError) &&
      Number.isFinite(referenceScale) &&
      Number.isFinite(relativeError) &&
      relativeError <= tolerance,
  };
}
