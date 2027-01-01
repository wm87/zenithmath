import { EigenvalueDecomposition, Matrix as DenseMatrix } from 'ml-matrix';

export type Matrix = number[][];

export interface ComplexMatrix {
  real: Matrix;
  imaginary: Matrix;
}

export const EPS = 1e-12;

export interface ComplexComponent {
  real: number;
  imaginary: number;
}

export interface ComplexEigenpair {
  value: ComplexComponent;
  vector: {
    real: number[];
    imaginary: number[];
  };
  relativeResidual: number;
}

export function matrixDimensions(M: Matrix): { rows: number; cols: number } {
  return matrixShape(M);
}

export function getCell(M: Matrix, r: number, c: number): number {
  return M[r]?.[c] ?? 0;
}

export function cloneMatrix(M: Matrix): Matrix {
  return M.map((row) => [...row]);
}

function matrixShape(M: Matrix, name = 'Matrix'): { rows: number; cols: number } {
  const cols = M[0]?.length ?? 0;
  if (M.some((row) => row.length !== cols)) {
    throw new Error(`${name} muss rechteckig sein.`);
  }
  if (M.some((row) => row.some((value) => !Number.isFinite(value)))) {
    throw new Error(`${name} darf nur endliche Zahlen enthalten.`);
  }
  return { rows: M.length, cols };
}

function squareSize(M: Matrix, message: string): number {
  const { rows, cols } = matrixShape(M);
  if (rows === 0 || rows !== cols) throw new Error(message);
  return rows;
}

function validateDimension(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${name} muss eine nichtnegative sichere Ganzzahl sein.`);
  }
  return value;
}

function getRow(M: Matrix, index: number): number[] {
  const row = M[index];
  if (!row) throw new RangeError(`Matrix row index ${String(index)} is out of bounds.`);
  return row;
}

function setCell(M: Matrix, row: number, column: number, value: number): void {
  const target = getRow(M, row);
  if (column < 0 || column >= target.length) {
    throw new RangeError(`Matrix column index ${String(column)} is out of bounds.`);
  }
  target[column] = value;
}

function matrixTolerance(M: Matrix): number {
  const { rows, cols } = matrixShape(M);
  return EPS * Math.max(rows, cols, 1) * matrixMaxAbs(M);
}

function matrixMaxAbs(M: Matrix): number {
  let max = 0;
  for (const row of M) {
    for (const value of row) max = Math.max(max, Math.abs(value));
  }
  return max;
}

export function identity(n: number): Matrix {
  validateDimension(n, 'Die Matrixdimension');
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))
  );
}

export function zeros(rows: number, cols: number): Matrix {
  validateDimension(rows, 'Die Zeilenzahl');
  validateDimension(cols, 'Die Spaltenzahl');
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
}

export function transpose(M: Matrix): Matrix {
  const { rows, cols } = matrixShape(M);
  return Array.from({ length: cols }, (_, j) =>
    Array.from({ length: rows }, (_, i) => getCell(M, i, j))
  );
}

export function add(A: Matrix, B: Matrix): Matrix {
  const { rows, cols } = matrixShape(A, 'A');
  const shapeB = matrixShape(B, 'B');
  if (rows !== shapeB.rows || cols !== shapeB.cols) {
    throw new Error('Dimensionen stimmen für die Addition nicht überein.');
  }
  return Array.from({ length: rows }, (_, i) =>
    Array.from({ length: cols }, (_, j) => getCell(A, i, j) + getCell(B, i, j))
  );
}

export function subtract(A: Matrix, B: Matrix): Matrix {
  const { rows, cols } = matrixShape(A, 'A');
  const shapeB = matrixShape(B, 'B');
  if (rows !== shapeB.rows || cols !== shapeB.cols) {
    throw new Error('Dimensionen stimmen für die Subtraktion nicht überein.');
  }
  return Array.from({ length: rows }, (_, i) =>
    Array.from({ length: cols }, (_, j) => getCell(A, i, j) - getCell(B, i, j))
  );
}

export function scale(M: Matrix, s: number): Matrix {
  matrixShape(M);
  if (!Number.isFinite(s)) throw new Error('Der Skalierungsfaktor muss endlich sein.');
  return M.map((row) => row.map((v) => v * s));
}

export function multiply(A: Matrix, B: Matrix): Matrix {
  const shapeA = matrixShape(A, 'A');
  const shapeB = matrixShape(B, 'B');
  const { rows: m, cols: k } = shapeA;
  const { rows: rowsB, cols: n } = shapeB;
  if (k !== rowsB) {
    throw new Error('Dimensionen stimmen für die Multiplikation nicht überein.');
  }
  const C = zeros(m, n);
  for (let i = 0; i < m; i++) {
    const rowC = getRow(C, i);
    for (let p = 0; p < k; p++) {
      const aip = getCell(A, i, p);
      if (aip === 0) continue;
      for (let j = 0; j < n; j++) {
        rowC[j] = (rowC[j] ?? 0) + aip * getCell(B, p, j);
      }
    }
  }
  return C;
}

export function hadamard(A: Matrix, B: Matrix): Matrix {
  const { rows, cols } = matrixShape(A, 'A');
  const shapeB = matrixShape(B, 'B');
  if (rows !== shapeB.rows || cols !== shapeB.cols) {
    throw new Error('Dimensionen stimmen für das Hadamard-Produkt nicht überein.');
  }
  return Array.from({ length: rows }, (_, i) =>
    Array.from({ length: cols }, (_, j) => getCell(A, i, j) * getCell(B, i, j))
  );
}

export function kronecker(A: Matrix, B: Matrix): Matrix {
  const { rows: m, cols: n } = matrixShape(A, 'A');
  const { rows: p, cols: q } = matrixShape(B, 'B');
  const K = zeros(m * p, n * q);
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) {
      const aij = getCell(A, i, j);
      for (let r = 0; r < p; r++) {
        for (let c = 0; c < q; c++) {
          setCell(K, i * p + r, j * q + c, aij * getCell(B, r, c));
        }
      }
    }
  }
  return K;
}

export function trace(M: Matrix): number {
  const { rows, cols } = matrixShape(M);
  const n = Math.min(rows, cols);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += getCell(M, i, i);
  return sum;
}

export function frobeniusNorm(M: Matrix): number {
  matrixShape(M);
  let norm = 0;
  for (const row of M) {
    for (const val of row) norm = Math.hypot(norm, val);
  }
  return norm;
}

export function oneNorm(M: Matrix): number {
  const { rows, cols } = matrixShape(M);
  let maxSum = 0;
  for (let j = 0; j < cols; j++) {
    let colSum = 0;
    for (let i = 0; i < rows; i++) colSum += Math.abs(getCell(M, i, j));
    if (colSum > maxSum) maxSum = colSum;
  }
  return maxSum;
}

export function infNorm(M: Matrix): number {
  matrixShape(M);
  let maxSum = 0;
  for (const row of M) {
    const rowSum = row.reduce((acc, v) => acc + Math.abs(v), 0);
    if (rowSum > maxSum) maxSum = rowSum;
  }
  return maxSum;
}

export function luDecomposition(A: Matrix): { P: Matrix; L: Matrix; U: Matrix; swaps: number } {
  const n = squareSize(A, 'LU-Zerlegung erfordert eine quadratische Matrix.');
  const U = cloneMatrix(A);
  const L = identity(n);
  const P = identity(n);
  let swaps = 0;

  for (let k = 0; k < n; k++) {
    let pivotRow = k;
    let maxVal = Math.abs(getCell(U, k, k));
    for (let i = k + 1; i < n; i++) {
      const val = Math.abs(getCell(U, i, k));
      if (val > maxVal) {
        maxVal = val;
        pivotRow = i;
      }
    }

    if (pivotRow !== k) {
      const tmpU = getRow(U, k);
      U[k] = getRow(U, pivotRow);
      U[pivotRow] = tmpU;

      const tmpP = getRow(P, k);
      P[k] = getRow(P, pivotRow);
      P[pivotRow] = tmpP;

      for (let j = 0; j < k; j++) {
        const tmpL = getCell(L, k, j);
        setCell(L, k, j, getCell(L, pivotRow, j));
        setCell(L, pivotRow, j, tmpL);
      }
      swaps++;
    }

    const pivot = getCell(U, k, k);
    if (pivot === 0) continue;

    for (let i = k + 1; i < n; i++) {
      const factor = getCell(U, i, k) / pivot;
      setCell(L, i, k, factor);
      for (let j = k; j < n; j++) {
        setCell(U, i, j, getCell(U, i, j) - factor * getCell(U, k, j));
      }
    }
  }
  return { P, L, U, swaps };
}

export function determinant(A: Matrix): number {
  const n = squareSize(A, 'Determinante erfordert eine quadratische Matrix.');
  if (n === 1) return getCell(A, 0, 0);
  if (n === 2) {
    return getCell(A, 0, 0) * getCell(A, 1, 1) - getCell(A, 0, 1) * getCell(A, 1, 0);
  }
  const { U, swaps } = luDecomposition(A);
  let det = swaps % 2 === 0 ? 1 : -1;
  for (let i = 0; i < n; i++) det *= getCell(U, i, i);
  return det;
}

export function inverseMatrix(A: Matrix): Matrix | null {
  const n = squareSize(A, 'Inverse erfordert eine quadratische Matrix.');
  const tolerance = matrixTolerance(A);
  const M = cloneMatrix(A);
  const inv = identity(n);

  for (let i = 0; i < n; i++) {
    let pivotRow = i;
    let maxVal = Math.abs(getCell(M, i, i));
    for (let r = i + 1; r < n; r++) {
      const val = Math.abs(getCell(M, r, i));
      if (val > maxVal) {
        maxVal = val;
        pivotRow = r;
      }
    }
    if (maxVal <= tolerance) return null;

    if (pivotRow !== i) {
      const tmpM = getRow(M, i);
      M[i] = getRow(M, pivotRow);
      M[pivotRow] = tmpM;

      const tmpInv = getRow(inv, i);
      inv[i] = getRow(inv, pivotRow);
      inv[pivotRow] = tmpInv;
    }

    const pivot = getCell(M, i, i);
    for (let j = 0; j < n; j++) {
      setCell(M, i, j, getCell(M, i, j) / pivot);
      setCell(inv, i, j, getCell(inv, i, j) / pivot);
    }

    for (let k = 0; k < n; k++) {
      if (k === i) continue;
      const factor = getCell(M, k, i);
      for (let j = 0; j < n; j++) {
        setCell(M, k, j, getCell(M, k, j) - factor * getCell(M, i, j));
        setCell(inv, k, j, getCell(inv, k, j) - factor * getCell(inv, i, j));
      }
    }
  }
  return inv;
}

export function adjugate(A: Matrix): Matrix {
  const n = squareSize(A, 'Adjunkte erfordert eine quadratische Matrix.');
  if (n === 1) return [[1]];

  const cofactors = zeros(n, n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const minor: Matrix = [];
      for (let r = 0; r < n; r++) {
        if (r === i) continue;
        const row: number[] = [];
        for (let c = 0; c < n; c++) {
          if (c === j) continue;
          row.push(getCell(A, r, c));
        }
        minor.push(row);
      }
      const sign = (i + j) % 2 === 0 ? 1 : -1;
      setCell(cofactors, i, j, sign * determinant(minor));
    }
  }
  return transpose(cofactors);
}

export function qrHouseholder(A: Matrix): { Q: Matrix; R: Matrix } {
  const { rows: m, cols: n } = matrixShape(A);
  const tolerance = matrixTolerance(A);
  const R = cloneMatrix(A);
  const Q = identity(m);

  const steps = Math.min(m, n);
  for (let k = 0; k < steps; k++) {
    let normX = 0;
    for (let i = k; i < m; i++) {
      normX = Math.hypot(normX, getCell(R, i, k));
    }
    if (normX <= tolerance) continue;

    const rkk = getCell(R, k, k);
    const alpha = rkk >= 0 ? -normX : normX;
    const v = new Array<number>(m - k).fill(0);
    v[0] = rkk - alpha;
    for (let i = k + 1; i < m; i++) {
      v[i - k] = getCell(R, i, k);
    }

    let vNorm = 0;
    for (const val of v) vNorm = Math.hypot(vNorm, val);
    if (vNorm <= tolerance) continue;
    for (let i = 0; i < v.length; i++) v[i] = (v[i] ?? 0) / vNorm;

    for (let j = k; j < n; j++) {
      let dot = 0;
      for (let i = k; i < m; i++) {
        dot += (v[i - k] ?? 0) * getCell(R, i, j);
      }
      const s = 2 * dot;
      for (let i = k; i < m; i++) {
        setCell(R, i, j, getCell(R, i, j) - s * (v[i - k] ?? 0));
      }
    }

    for (let i = 0; i < m; i++) {
      let dot = 0;
      for (let j = k; j < m; j++) {
        dot += getCell(Q, i, j) * (v[j - k] ?? 0);
      }
      const s = 2 * dot;
      for (let j = k; j < m; j++) {
        setCell(Q, i, j, getCell(Q, i, j) - s * (v[j - k] ?? 0));
      }
    }
  }
  return { Q, R };
}

function completeOrthonormalColumns(U: Matrix, start: number, rows: number): void {
  const columns = U[0]?.length ?? 0;
  for (let column = start; column < columns; column++) {
    let bestCandidate: number[] | null = null;
    let bestNorm = -1;
    for (let canonical = 0; canonical < rows; canonical++) {
      const candidate: number[] = Array.from(
        { length: rows },
        (_, row) => (row === canonical ? 1 : 0)
      );
      for (let basisColumn = 0; basisColumn < column; basisColumn++) {
        let dot = 0;
        for (let row = 0; row < rows; row++) {
          dot += (candidate[row] ?? 0) * getCell(U, row, basisColumn);
        }
        for (let row = 0; row < rows; row++) {
          candidate[row] = (candidate[row] ?? 0) - dot * getCell(U, row, basisColumn);
        }
      }
      let norm = 0;
      for (const value of candidate) norm = Math.hypot(norm, value);
      if (norm > bestNorm) {
        bestNorm = norm;
        bestCandidate = candidate;
      }
    }
    if (bestCandidate === null || bestNorm <= EPS) {
      throw new Error('Die orthonormale SVD-Basis konnte nicht vervollständigt werden.');
    }
    for (let row = 0; row < rows; row++) {
      setCell(U, row, column, (bestCandidate[row] ?? 0) / bestNorm);
    }
  }
}

function svdTall(A: Matrix): { U: Matrix; singularValues: number[]; V: Matrix } {
  const { rows, cols } = matrixShape(A, 'A');
  const maxAbs = matrixMaxAbs(A);
  const orthogonalized =
    maxAbs === 0
      ? zeros(rows, cols)
      : A.map((row) => row.map((value) => value / maxAbs));
  const V = identity(cols);
  const convergenceTolerance = Number.EPSILON * Math.max(rows, cols) * 4;
  const maxSweeps = Math.max(20, 50 * cols);
  let converged = false;

  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let changed = false;
    for (let p = 0; p < cols - 1; p++) {
      for (let q = p + 1; q < cols; q++) {
        let normP = 0;
        let normQ = 0;
        let product = 0;
        for (let row = 0; row < rows; row++) {
          const valueP = getCell(orthogonalized, row, p);
          const valueQ = getCell(orthogonalized, row, q);
          normP += valueP * valueP;
          normQ += valueQ * valueQ;
          product += valueP * valueQ;
        }
        if (normP === 0 || normQ === 0 ||
          Math.abs(product) <= convergenceTolerance * Math.sqrt(normP * normQ)) {
          continue;
        }

        const tau = (normQ - normP) / (2 * product);
        const t = (tau >= 0 ? 1 : -1) / (Math.abs(tau) + Math.hypot(1, tau));
        const c = 1 / Math.hypot(1, t);
        const s = t * c;
        for (let row = 0; row < rows; row++) {
          const valueP = getCell(orthogonalized, row, p);
          const valueQ = getCell(orthogonalized, row, q);
          setCell(orthogonalized, row, p, c * valueP - s * valueQ);
          setCell(orthogonalized, row, q, s * valueP + c * valueQ);
        }
        for (let row = 0; row < cols; row++) {
          const valueP = getCell(V, row, p);
          const valueQ = getCell(V, row, q);
          setCell(V, row, p, c * valueP - s * valueQ);
          setCell(V, row, q, s * valueP + c * valueQ);
        }
        changed = true;
      }
    }
    if (!changed) {
      converged = true;
      break;
    }
  }
  if (!converged) throw new Error('Die einseitige Jacobi-SVD konvergierte nicht.');

  const columnNorms = Array.from({ length: cols }, (_, column) => {
    let norm = 0;
    for (let row = 0; row < rows; row++) {
      norm = Math.hypot(norm, getCell(orthogonalized, row, column));
    }
    return norm;
  });
  const order = Array.from({ length: cols }, (_, index) => index).sort(
    (left, right) => (columnNorms[right] ?? 0) - (columnNorms[left] ?? 0)
  );
  const singularValues = order.map((index) => (columnNorms[index] ?? 0) * maxAbs);
  const sigmaMax = singularValues[0] ?? 0;
  const tolerance = EPS * Math.max(rows, cols) * sigmaMax;
  const U = zeros(rows, cols);

  for (let sortedColumn = 0; sortedColumn < cols; sortedColumn++) {
    const column = order[sortedColumn] ?? 0;
    const sigma = singularValues[sortedColumn] ?? 0;
    const scaledSigma = columnNorms[column] ?? 0;
    if (sigma <= tolerance || scaledSigma === 0) continue;
    for (let row = 0; row < rows; row++) {
      setCell(U, row, sortedColumn, getCell(orthogonalized, row, column) / scaledSigma);
    }
  }
  const firstZero = singularValues.findIndex((value) => value <= tolerance);
  completeOrthonormalColumns(U, firstZero < 0 ? rows : firstZero, rows);
  const sortedV = Array.from({ length: cols }, (_, row) =>
    order.map((column) => getCell(V, row, column))
  );
  return { U, singularValues, V: sortedV };
}

export function singularValueDecomposition(A: Matrix): {
  U: Matrix;
  singularValues: number[];
  V: Matrix;
} {
  const { rows, cols } = matrixShape(A, 'A');
  if (rows < cols) {
    const transposed = svdTall(transpose(A));
    return {
      U: transposed.V,
      singularValues: transposed.singularValues,
      V: transposed.U,
    };
  }
  return svdTall(A);
}

export function eigenDecomposition(A: Matrix): ComplexEigenpair[] {
  const { rows, cols } = matrixShape(A, 'A');
  if (rows === 0 || rows !== cols) {
    throw new Error('Die Eigenwertzerlegung erfordert eine nichtleere quadratische Matrix.');
  }
  if (rows > 128) {
    throw new RangeError('Die Eigenwertzerlegung ist auf Matrizen bis 128 × 128 begrenzt.');
  }
  const matrixScale = matrixMaxAbs(A);
  if (matrixScale === 0) {
    return Array.from({ length: rows }, (_, index) => ({
      value: { real: 0, imaginary: 0 },
      vector: {
        real: Array.from({ length: rows }, (_, row) => Number(row === index)),
        imaginary: Array.from({ length: rows }, () => 0),
      },
      relativeResidual: 0,
    }));
  }
  const scaledMatrix = A.map((row) => row.map((value) => value / matrixScale));
  const exactlySymmetric = scaledMatrix.every((row, i) =>
    row.every((value, j) => value === scaledMatrix[j]?.[i])
  );
  const decomposition = new EigenvalueDecomposition(
    new DenseMatrix(scaledMatrix),
    { assumeSymmetric: exactlySymmetric },
  );
  const scaledRealEigenvalues = decomposition.realEigenvalues;
  const scaledImaginaryEigenvalues = decomposition.imaginaryEigenvalues;
  const vectors = decomposition.eigenvectorMatrix.to2DArray();
  const matrixNorm = frobeniusNorm(scaledMatrix);

  return scaledRealEigenvalues.map((scaledReal, index) => {
    const scaledImaginary = scaledImaginaryEigenvalues[index];
    if (!Number.isFinite(scaledReal) || scaledImaginary === undefined ||
        !Number.isFinite(scaledImaginary)) {
      throw new Error('Die Eigenwertzerlegung lieferte nichtendliche Eigenwerte.');
    }
    const real = scaledReal * matrixScale;
    const imaginary = scaledImaginary * matrixScale;
    if (!Number.isFinite(real) || !Number.isFinite(imaginary)) {
      throw new Error('Die Eigenwertzerlegung lieferte nichtendliche Eigenwerte.');
    }
    let realColumn = index;
    let imaginaryColumn: number | null = null;
    let imaginarySign = 1;
    if (imaginary > 0) {
      imaginaryColumn = index + 1;
      const partnerReal = scaledRealEigenvalues[index + 1];
      const partnerImaginary = scaledImaginaryEigenvalues[index + 1];
      if (partnerReal === undefined || partnerImaginary === undefined ||
          partnerImaginary >= 0 ||
          Math.abs(partnerReal - scaledReal) > EPS * Math.max(1, Math.abs(scaledReal))) {
        throw new Error('Die komplexen Eigenwerte sind kein konjugiertes Paar.');
      }
    } else if (imaginary < 0) {
      realColumn = index - 1;
      imaginaryColumn = index;
      imaginarySign = -1;
      const conjugateReal = scaledRealEigenvalues[realColumn];
      if (realColumn < 0 || conjugateReal === undefined ||
          Math.abs(conjugateReal - scaledReal) > EPS * Math.max(1, Math.abs(scaledReal))) {
        throw new Error('Die komplexen Eigenwerte sind kein konjugiertes Paar.');
      }
    }
    if (imaginaryColumn !== null && imaginaryColumn >= cols) {
      throw new Error('Die komplexen Eigenvektoren sind unvollständig.');
    }
    const vectorReal = Array.from({ length: rows }, (_, row) => vectors[row]?.[realColumn] ?? 0);
    const vectorImaginary = Array.from({ length: rows }, (_, row) =>
      imaginaryColumn === null ? 0 : imaginarySign * (vectors[row]?.[imaginaryColumn] ?? 0)
    );
    const vectorNorm = Math.hypot(...vectorReal, ...vectorImaginary);
    if (!Number.isFinite(vectorNorm) || vectorNorm === 0) {
      throw new Error('Die Eigenvektorzerlegung lieferte einen ungültigen Eigenvektor.');
    }
    const normalizedReal = vectorReal.map((value) => value / vectorNorm);
    const normalizedImaginary = vectorImaginary.map((value) => value / vectorNorm);
    let residualSquared = 0;
    for (let row = 0; row < rows; row++) {
      let productReal = 0;
      let productImaginary = 0;
      for (let column = 0; column < cols; column++) {
        productReal += getCell(scaledMatrix, row, column) * (normalizedReal[column] ?? 0);
        productImaginary += getCell(scaledMatrix, row, column) * (normalizedImaginary[column] ?? 0);
      }
      const expectedReal =
        scaledReal * (normalizedReal[row] ?? 0) - scaledImaginary * (normalizedImaginary[row] ?? 0);
      const expectedImaginary =
        scaledImaginary * (normalizedReal[row] ?? 0) + scaledReal * (normalizedImaginary[row] ?? 0);
      residualSquared += (productReal - expectedReal) ** 2 + (productImaginary - expectedImaginary) ** 2;
    }
    const relativeResidual = Math.sqrt(residualSquared) /
      Math.max(1, matrixNorm + Math.hypot(scaledReal, scaledImaginary));
    if (!Number.isFinite(relativeResidual)) {
      throw new Error('Die Eigenvektorresiduum konnte nicht endlich ausgewertet werden.');
    }
    return {
      value: { real, imaginary },
      vector: { real: normalizedReal, imaginary: normalizedImaginary },
      relativeResidual,
    };
  });
}

export function complexEigenDecomposition(A: ComplexMatrix): ComplexEigenpair[] {
  const realShape = matrixShape(A.real, 'Realteil');
  const imaginaryShape = matrixShape(A.imaginary, 'Imaginärteil');
  if (realShape.rows === 0 || realShape.rows !== realShape.cols ||
      imaginaryShape.rows !== realShape.rows || imaginaryShape.cols !== realShape.cols) {
    throw new Error('Die komplexe Eigenwertzerlegung erfordert gleich große, nichtleere quadratische Real- und Imaginärteile.');
  }
  const size = realShape.rows;
  if (size > 64) {
    throw new RangeError('Die komplexe Eigenwertzerlegung ist auf Matrizen bis 64 × 64 begrenzt.');
  }
  const matrixScale = Math.max(matrixMaxAbs(A.real), matrixMaxAbs(A.imaginary));
  if (matrixScale === 0) {
    return Array.from({ length: size }, (_, index) => ({
      value: { real: 0, imaginary: 0 },
      vector: {
        real: Array.from({ length: size }, (_, row) => Number(row === index)),
        imaginary: Array(size).fill(0),
      },
      relativeResidual: 0,
    }));
  }
  const real = A.real.map((row) => row.map((value) => value / matrixScale));
  const imaginary = A.imaginary.map((row) => row.map((value) => value / matrixScale));
  const block: Matrix = Array.from({ length: 2 * size }, () => Array<number>(2 * size).fill(0));
  let matrixNorm = 0;
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const realValue = getCell(real, row, column);
      const imaginaryValue = getCell(imaginary, row, column);
      const topBlockRow = getRow(block, row);
      const bottomBlockRow = getRow(block, row + size);
      topBlockRow[column] = realValue;
      topBlockRow[column + size] = -imaginaryValue;
      bottomBlockRow[column] = imaginaryValue;
      bottomBlockRow[column + size] = realValue;
      matrixNorm = Math.hypot(matrixNorm, realValue, imaginaryValue);
    }
  }
  const blockPairs = eigenDecomposition(block);
  const candidates: ComplexEigenpair[] = [];
  const residualFor = (
    lambdaReal: number,
    lambdaImaginary: number,
    vectorReal: number[],
    vectorImaginary: number[],
  ) => {
    let residualSquared = 0;
    for (let row = 0; row < size; row++) {
      let productReal = 0;
      let productImaginary = 0;
      for (let column = 0; column < size; column++) {
        const matrixReal = getCell(real, row, column);
        const matrixImaginary = getCell(imaginary, row, column);
        const vectorRe = vectorReal[column] ?? 0;
        const vectorIm = vectorImaginary[column] ?? 0;
        productReal += matrixReal * vectorRe - matrixImaginary * vectorIm;
        productImaginary += matrixReal * vectorIm + matrixImaginary * vectorRe;
      }
      const vectorRe = vectorReal[row] ?? 0;
      const vectorIm = vectorImaginary[row] ?? 0;
      const expectedReal = lambdaReal * vectorRe - lambdaImaginary * vectorIm;
      const expectedImaginary = lambdaImaginary * vectorRe + lambdaReal * vectorIm;
      residualSquared += (productReal - expectedReal) ** 2 +
        (productImaginary - expectedImaginary) ** 2;
    }
    return Math.sqrt(residualSquared) /
      Math.max(1, matrixNorm + Math.hypot(lambdaReal, lambdaImaginary));
  };
  for (const pair of blockPairs) {
    const lambdaReal = pair.value.real;
    const lambdaImaginary = pair.value.imaginary;
    if (!Number.isFinite(lambdaReal * matrixScale) ||
        !Number.isFinite(lambdaImaginary * matrixScale)) {
      throw new Error('Die komplexe Eigenwertzerlegung lieferte nichtendliche Eigenwerte.');
    }
    const vectorReal = Array.from({ length: size }, (_, row) =>
      (pair.vector.real[row] ?? 0) - (pair.vector.imaginary[row + size] ?? 0));
    const vectorImaginary = Array.from({ length: size }, (_, row) =>
      (pair.vector.imaginary[row] ?? 0) + (pair.vector.real[row + size] ?? 0));
    const vectorNorm = Math.hypot(...vectorReal, ...vectorImaginary);
    if (!Number.isFinite(vectorNorm) || vectorNorm <= Number.EPSILON * size * 100) continue;
    const normalizedReal = vectorReal.map((value) => value / vectorNorm);
    const normalizedImaginary = vectorImaginary.map((value) => value / vectorNorm);
    const relativeResidual = residualFor(
      lambdaReal, lambdaImaginary, normalizedReal, normalizedImaginary,
    );
    if (Number.isFinite(relativeResidual) && relativeResidual <= 1e-7) {
      candidates.push({
        value: { real: lambdaReal, imaginary: lambdaImaginary },
        vector: { real: normalizedReal, imaginary: normalizedImaginary },
        relativeResidual,
      });
    }
  }

  const eigenpairs: ComplexEigenpair[] = [];
  for (const candidate of candidates) {
    const sameValue = eigenpairs.filter((pair) => {
      const realDifference = pair.value.real / matrixScale - candidate.value.real;
      const imaginaryDifference = pair.value.imaginary / matrixScale - candidate.value.imaginary;
      return Math.hypot(realDifference, imaginaryDifference) <=
        1e-9 * Math.max(1, Math.hypot(candidate.value.real, candidate.value.imaginary));
    });
    const realVector = [...candidate.vector.real];
    const imaginaryVector = [...candidate.vector.imaginary];
    for (const pair of sameValue) {
      let projectionReal = 0;
      let projectionImaginary = 0;
      for (let index = 0; index < size; index++) {
        const basisReal = pair.vector.real[index] ?? 0;
        const basisImaginary = pair.vector.imaginary[index] ?? 0;
        const valueReal = realVector[index] ?? 0;
        const valueImaginary = imaginaryVector[index] ?? 0;
        projectionReal += basisReal * valueReal + basisImaginary * valueImaginary;
        projectionImaginary += basisReal * valueImaginary - basisImaginary * valueReal;
      }
      for (let index = 0; index < size; index++) {
        const basisReal = pair.vector.real[index] ?? 0;
        const basisImaginary = pair.vector.imaginary[index] ?? 0;
        realVector[index] = (realVector[index] ?? 0) -
          (basisReal * projectionReal - basisImaginary * projectionImaginary);
        imaginaryVector[index] = (imaginaryVector[index] ?? 0) -
          (basisReal * projectionImaginary + basisImaginary * projectionReal);
      }
    }
    const independentNorm = Math.hypot(...realVector, ...imaginaryVector);
    if (!Number.isFinite(independentNorm) || independentNorm <= 1e-8) continue;
    const normalizedReal = realVector.map((value) => value / independentNorm);
    const normalizedImaginary = imaginaryVector.map((value) => value / independentNorm);
    const relativeResidual = residualFor(
      candidate.value.real, candidate.value.imaginary, normalizedReal, normalizedImaginary,
    );
    if (!Number.isFinite(relativeResidual) || relativeResidual > 1e-7) continue;
    eigenpairs.push({
      value: {
        real: candidate.value.real * matrixScale,
        imaginary: candidate.value.imaginary * matrixScale,
      },
      vector: { real: normalizedReal, imaginary: normalizedImaginary },
      relativeResidual,
    });
  }
  if (eigenpairs.length !== size) {
    throw new RangeError(
      'Die komplexe Eigenwertzerlegung konnte nicht genügend unabhängige Eigenvektoren bestimmen; die Matrix kann defekt oder numerisch schlecht konditioniert sein.',
    );
  }
  return eigenpairs;
}

export function pseudoinverse(A: Matrix): Matrix {
  const { rows, cols } = matrixShape(A, 'A');
  const { U, singularValues, V } = singularValueDecomposition(A);
  const sigmaMax = singularValues[0] ?? 0;
  const tolerance = EPS * Math.max(rows, cols) * sigmaMax;
  const pinv = zeros(cols, rows);
  const k = Math.min(rows, cols);

  for (let index = 0; index < k; index++) {
    const sigma = singularValues[index] ?? 0;
    if (sigma <= tolerance) continue;
    for (let row = 0; row < cols; row++) {
      for (let column = 0; column < rows; column++) {
        setCell(
          pinv,
          row,
          column,
          getCell(pinv, row, column) + getCell(V, row, index) * getCell(U, column, index) / sigma
        );
      }
    }
  }
  return pinv;
}

export function numericalRank(A: Matrix): number {
  const { rows, cols } = matrixShape(A, 'A');
  const singularValues = singularValueDecomposition(A).singularValues;
  const sigmaMax = singularValues[0] ?? 0;
  if (sigmaMax === 0) return 0;
  const tolerance = EPS * Math.max(rows, cols) * sigmaMax;
  return singularValues.filter((value) => value > tolerance).length;
}

export function conditionNumber(A: Matrix): number {
  const { rows, cols } = matrixShape(A, 'A');
  const singularValues = singularValueDecomposition(A).singularValues;
  const sigmaMax = singularValues[0] ?? 0;
  if (sigmaMax === 0) return Number.POSITIVE_INFINITY;
  const tolerance = EPS * Math.max(rows, cols) * sigmaMax;
  const sigmaMin = singularValues[Math.min(rows, cols) - 1] ?? 0;
  return sigmaMin <= tolerance ? Number.POSITIVE_INFINITY : sigmaMax / sigmaMin;
}

export function solvePseudoInverse(A: Matrix, b: number[]): number[] {
  const { rows } = matrixShape(A, 'A');
  if (b.length !== rows) {
    throw new Error('Die rechte Seite muss dieselbe Länge wie die Zeilenzahl haben.');
  }
  if (b.some((value) => !Number.isFinite(value))) {
    throw new Error('Die rechte Seite darf nur endliche Zahlen enthalten.');
  }
  return multiply(pseudoinverse(A), b.map((value) => [value])).map(
    (row) => row[0] ?? 0
  );
}

export function cholesky(A: Matrix): Matrix | null {
  const { rows: n, cols } = matrixShape(A);
  if (n === 0 || n !== cols) return null;
  const tolerance = matrixTolerance(A);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (Math.abs(getCell(A, i, j) - getCell(A, j, i)) > tolerance) return null;
    }
  }
  const L = zeros(n, n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = 0;
      for (let k = 0; k < j; k++) {
        sum += getCell(L, i, k) * getCell(L, j, k);
      }
      if (i === j) {
        const val = getCell(A, i, i) - sum;
        if (val <= 0) return null;
        setCell(L, i, j, Math.sqrt(val));
      } else {
        setCell(L, i, j, (getCell(A, i, j) - sum) / getCell(L, j, j));
      }
    }
  }
  return L;
}

export function matrixPower(A: Matrix, k: number): Matrix | null {
  const n = squareSize(A, 'Matrixpotenz erfordert eine quadratische Matrix.');
  if (!Number.isInteger(k)) {
    throw new Error('Der Matrixexponent muss eine ganze Zahl sein.');
  }
  if (k === 0) return identity(n);
  if (k < 0) {
    const inv = inverseMatrix(A);
    return inv ? matrixPower(inv, -k) : null;
  }
  let res = identity(n);
  let base = cloneMatrix(A);
  let exp = k;
  while (exp > 0) {
    if (exp % 2 === 1) res = multiply(res, base);
    base = multiply(base, base);
    exp = Math.floor(exp / 2);
  }
  return res;
}

export function matrixExp(A: Matrix, terms = 18): Matrix {
  const n = squareSize(A, 'Matrix-Exponentialfunktion erfordert eine quadratische Matrix.');
  if (!Number.isInteger(terms) || terms < 0) {
    throw new Error('Die Anzahl der Reihen-Terme muss eine nichtnegative ganze Zahl sein.');
  }
  const maxAbs = matrixMaxAbs(A);
  let maxScaledRowSum = 0;
  if (maxAbs > 0) {
    for (const row of A) {
      const scaledRowSum = row.reduce((sum, value) => sum + Math.abs(value) / maxAbs, 0);
      maxScaledRowSum = Math.max(maxScaledRowSum, scaledRowSum);
    }
  }
  const log2Norm =
    maxAbs === 0 ? Number.NEGATIVE_INFINITY : Math.log2(maxAbs) + Math.log2(maxScaledRowSum);
  const squarings = Math.max(0, Math.ceil(log2Norm));
  const scaledA = scale(A, 2 ** -squarings);
  let result = identity(n);
  let term = identity(n);
  for (let k = 1; k <= terms; k++) {
    term = scale(multiply(term, scaledA), 1 / k);
    result = add(result, term);
  }
  for (let i = 0; i < squarings; i++) {
    result = multiply(result, result);
  }
  return result;
}

export function rref(A: Matrix): { matrix: Matrix; rank: number; pivots: number[] } {
  const M = cloneMatrix(A);
  const { rows, cols } = matrixShape(A);
  const tolerance = matrixTolerance(A);
  let lead = 0;
  const pivots: number[] = [];

  for (let r = 0; r < rows; r++) {
    if (lead >= cols) break;
    let pivotRow = r;
    let maxPivot = Math.abs(getCell(M, r, lead));
    for (let i = r + 1; i < rows; i++) {
      const candidate = Math.abs(getCell(M, i, lead));
      if (candidate > maxPivot) {
        maxPivot = candidate;
        pivotRow = i;
      }
    }
    if (maxPivot <= tolerance) {
      lead++;
      r--;
      continue;
    }
    const tmp = getRow(M, pivotRow);
    M[pivotRow] = getRow(M, r);
    M[r] = tmp;

    const lv = getCell(M, r, lead);
    for (let j = 0; j < cols; j++) {
      setCell(M, r, j, getCell(M, r, j) / lv);
    }
    for (let k = 0; k < rows; k++) {
      if (k === r) continue;
      const factor = getCell(M, k, lead);
      for (let j = 0; j < cols; j++) {
        setCell(M, k, j, getCell(M, k, j) - factor * getCell(M, r, j));
      }
    }
    pivots.push(lead);
    lead++;
  }
  return { matrix: M, rank: pivots.length, pivots };
}

export function solveLinearSystem(A: Matrix, b: number[]): number[] | null {
  const n = squareSize(A, 'Lösen erfordert eine quadratische Matrix.');
  if (b.length !== n) {
    throw new Error('Die rechte Seite muss dieselbe Länge wie die Matrixdimension haben.');
  }
  if (b.some((value) => !Number.isFinite(value))) {
    throw new Error('Die rechte Seite darf nur endliche Zahlen enthalten.');
  }
  const { L, U, P } = luDecomposition(A);
  const tolerance = matrixTolerance(A);
  const permutedB = multiply(P, b.map((value) => [value])).map((row) => row[0] ?? 0);
  const y = new Array<number>(n).fill(0);
  const x = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    let value = permutedB[i] ?? 0;
    for (let j = 0; j < i; j++) value -= getCell(L, i, j) * (y[j] ?? 0);
    y[i] = value;
  }
  for (let i = n - 1; i >= 0; i--) {
    let value = y[i] ?? 0;
    for (let j = i + 1; j < n; j++) value -= getCell(U, i, j) * (x[j] ?? 0);
    const pivot = getCell(U, i, i);
    if (Math.abs(pivot) <= tolerance) return null;
    x[i] = value / pivot;
  }
  return x;
}

export function solveMatrixSystem(A: Matrix, B: Matrix): Matrix | null {
  const n = squareSize(A, 'Lösen erfordert eine quadratische Matrix.');
  const { rows, cols } = matrixShape(B, 'B');
  if (rows !== n || cols === 0) {
    throw new Error('B muss dieselbe Zeilenzahl wie A und mindestens eine rechte Seite haben.');
  }
  const { L, U, P } = luDecomposition(A);
  const tolerance = matrixTolerance(A);
  const permutedB = multiply(P, B);
  const y = zeros(n, cols);
  const x = zeros(n, cols);

  for (let row = 0; row < n; row++) {
    for (let rhs = 0; rhs < cols; rhs++) {
      let value = getCell(permutedB, row, rhs);
      for (let column = 0; column < row; column++) {
        value -= getCell(L, row, column) * getCell(y, column, rhs);
      }
      setCell(y, row, rhs, value);
    }
  }
  for (let row = n - 1; row >= 0; row--) {
    const pivot = getCell(U, row, row);
    if (Math.abs(pivot) <= tolerance) return null;
    for (let rhs = 0; rhs < cols; rhs++) {
      let value = getCell(y, row, rhs);
      for (let column = row + 1; column < n; column++) {
        value -= getCell(U, row, column) * getCell(x, column, rhs);
      }
      const solution = value / pivot;
      if (!Number.isFinite(solution)) {
        throw new RangeError('Die Lösungswerte liegen außerhalb des darstellbaren IEEE-754-Bereichs.');
      }
      setCell(x, row, rhs, solution);
    }
  }
  return x;
}

export function solveMatrixLeastSquares(A: Matrix, B: Matrix): Matrix {
  const { rows } = matrixShape(A, 'A');
  if (rows === 0) throw new Error('A muss mindestens eine Zeile und eine Spalte enthalten.');
  const { rows: rightHandSideRows, cols } = matrixShape(B, 'B');
  if (rightHandSideRows !== rows || cols === 0) {
    throw new Error('B muss dieselbe Zeilenzahl wie A und mindestens eine rechte Seite haben.');
  }
  const solution = multiply(pseudoinverse(A), B);
  matrixShape(solution, 'X');
  return solution;
}

export function solveLeastSquares(A: Matrix, b: number[]): number[] | null {
  const { rows, cols } = matrixShape(A, 'A');
  if (b.length !== rows) {
    throw new Error('Die rechte Seite muss dieselbe Länge wie die Zeilenzahl haben.');
  }
  if (b.some((value) => !Number.isFinite(value))) {
    throw new Error('Die rechte Seite darf nur endliche Zahlen enthalten.');
  }
  if (rows < cols || rref(A).rank !== cols) return null;

  const { Q, R } = qrHouseholder(A);
  const qtb = multiply(transpose(Q), b.map((value) => [value])).map(
    (row) => row[0] ?? 0
  );
  const r1 = R.slice(0, cols).map((row) => row.slice(0, cols));
  return solveLinearSystem(r1, qtb.slice(0, cols));
}

export function isSymmetric(A: Matrix): boolean {
  const { rows: n, cols } = matrixShape(A);
  if (n !== cols) return false;
  const tolerance = matrixTolerance(A);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (Math.abs(getCell(A, i, j) - getCell(A, j, i)) > tolerance) return false;
    }
  }
  return true;
}

export function isOrthogonal(A: Matrix): boolean {
  const { rows: n, cols } = matrixShape(A);
  if (n !== cols) return false;
  return frobeniusNorm(subtract(multiply(transpose(A), A), identity(n))) < 1e-8;
}

function formatRoundTripNumber(value: number): string {
  return Object.is(value, -0) ? '0' : String(value);
}

function formatLatexNumber(value: number): string {
  const [mantissa, exponent] = formatRoundTripNumber(value).split('e');
  if (exponent === undefined) return mantissa ?? '0';
  return `${mantissa ?? '0'} \\times 10^{${String(Number(exponent))}}`;
}

export function toLatex(M: Matrix): string {
  matrixShape(M);
  const body = M.map((row) =>
    row.map(formatLatexNumber).join(' & ')
  ).join(' \\\\ \n  ');
  return `\\begin{bmatrix}
  ${body}
\\end{bmatrix}`;
}

export function toNumPy(M: Matrix): string {
  matrixShape(M);
  const body = M.map((row) => `[${row.map(formatRoundTripNumber).join(', ')}]`).join(',\n    ');
  return `import numpy as np

A = np.array([
    ${body}
], dtype=np.float64)`;
}

export function toMatlab(M: Matrix): string {
  matrixShape(M);
  const body = M.map((row) => `    ${row.map(formatRoundTripNumber).join(' ')}`).join(';\n');
  return `A = [
${body}
];`;
}

export function formatMetric(value: number): string {
  if (!Number.isFinite(value)) return String(value);
  const magnitude = Math.abs(value);
  if (value !== 0 && (magnitude < 1e-4 || magnitude >= 1e8)) {
    return value.toExponential(3);
  }
  return value.toFixed(4);
}

export function formatNum(value: number): string {
  if (Math.abs(value) < 1e-10) return '0';
  return Number.isInteger(value) ? String(value) : value.toFixed(4);
}
