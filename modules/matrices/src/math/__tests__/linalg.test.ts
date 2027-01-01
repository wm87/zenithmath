import { describe, it, expect } from 'vitest';
import {
  adjugate,
  add,
  cholesky,
  conditionNumber,
  complexEigenDecomposition,
  determinant,
  eigenDecomposition,
  formatNum,
  frobeniusNorm,
  formatMetric,
  hadamard,
  identity,
  infNorm,
  inverseMatrix,
  isOrthogonal,
  isSymmetric,
  kronecker,
  luDecomposition,
  matrixExp,
  matrixPower,
  multiply,
  numericalRank,
  oneNorm,
  qrHouseholder,
  rref,
  scale,
  subtract,
  solveLinearSystem,
  solveMatrixLeastSquares,
  solveMatrixSystem,
  solveLeastSquares,
  solvePseudoInverse,
  singularValueDecomposition,
  toLatex,
  toMatlab,
  toNumPy,
  trace,
  transpose,
  zeros,
} from '../linalg';

const EPS = 1e-10;

describe('ZenithMath – Numerische Invarianten', () => {
  const A = [
    [4, 3, 2],
    [3, 2, 1],
    [2, 1, 3],
  ];

  const SPD = [
    [4, 1, 1],
    [1, 3, 0],
    [1, 0, 2],
  ];

  it('berechnet Determinante exakt', () => {
    expect(determinant(A)).toBeCloseTo(-3, 10);
    expect(determinant(identity(4))).toBeCloseTo(1, 12);
    expect(determinant([[0, 2, 1], [1, 0, 3], [4, 5, 6]])).toBe(17);
  });

  it('verifiziert A * A⁻¹ = I', () => {
    const inv = inverseMatrix(A);
    if (inv === null) throw new Error('Die Testmatrix muss invertierbar sein.');
    expect(frobeniusNorm(subtract(multiply(A, inv), identity(3)))).toBeLessThan(EPS);
  });

  it('verifiziert A * adj(A) = det(A) * I', () => {
    const det = determinant(A);
    const lhs = multiply(A, adjugate(A));
    const rhs = identity(3).map((r) => r.map((v) => v * det));
    expect(frobeniusNorm(subtract(lhs, rhs))).toBeLessThan(EPS);
  });

  it('verifiziert PA = LU', () => {
    const { P, L, U } = luDecomposition(A);
    expect(frobeniusNorm(subtract(multiply(P, A), multiply(L, U)))).toBeLessThan(EPS);
  });

  it('verifiziert Householder QR', () => {
    const { Q, R } = qrHouseholder(A);
    expect(frobeniusNorm(subtract(multiply(transpose(Q), Q), identity(3)))).toBeLessThan(EPS);
    expect(frobeniusNorm(subtract(multiply(Q, R), A))).toBeLessThan(EPS);
  });

  it('verifiziert Cholesky LLᵀ für SPD-Matrizen', () => {
    const L = cholesky(SPD);
    if (L === null) throw new Error('Die Testmatrix muss positiv definit sein.');
    expect(frobeniusNorm(subtract(multiply(L, transpose(L)), SPD))).toBeLessThan(EPS);
  });

  it('computes real and complex eigenpairs for symmetric and general real matrices', () => {
    const symmetricPairs = eigenDecomposition([[2, 1], [1, 2]]);
    const symmetricValues = symmetricPairs.map((pair) => pair.value.real).sort((a, b) => a - b);
    expect(symmetricValues[0]).toBeCloseTo(1, 12);
    expect(symmetricValues[1]).toBeCloseTo(3, 12);
    expect(symmetricPairs.every((pair) => pair.value.imaginary === 0)).toBe(true);
    expect(Math.max(...symmetricPairs.map((pair) => pair.relativeResidual))).toBeLessThan(EPS);

    const nonsymmetricPairs = eigenDecomposition([[2, 1], [0, 3]]);
    expect(nonsymmetricPairs.map((pair) => pair.value.real).sort((a, b) => a - b)).toEqual([2, 3]);
    expect(Math.max(...nonsymmetricPairs.map((pair) => pair.relativeResidual))).toBeLessThan(EPS);

    const complexPairs = eigenDecomposition([[0, -1], [1, 0]]);
    expect(complexPairs.map((pair) => pair.value)).toEqual([
      { real: 0, imaginary: 1 },
      { real: 0, imaginary: -1 },
    ]);
    expect(Math.max(...complexPairs.map((pair) => pair.relativeResidual))).toBeLessThan(EPS);
    expect(complexPairs.every((pair) =>
      Math.abs(Math.hypot(...pair.vector.real, ...pair.vector.imaginary) - 1) < EPS
    )).toBe(true);

    const zeroPairs = eigenDecomposition([[0, 0], [0, 0]]);
    expect(zeroPairs.map((pair) => pair.value)).toEqual([
      { real: 0, imaginary: 0 },
      { real: 0, imaginary: 0 },
    ]);
    expect(zeroPairs[0]?.vector.real).toEqual([1, 0]);

    const largePairs = eigenDecomposition([[1e308, 0], [0, 1e308]]);
    expect(largePairs[0]?.value.real).toBe(1e308);
    expect(largePairs[0]?.relativeResidual).toBe(0);
    expect(() => eigenDecomposition([[1e308, 1e308], [1e308, 1e308]]))
      .toThrow(/nichtendliche Eigenwerte/);

    expect(() => eigenDecomposition([[1, 2, 3], [4, 5, 6]])).toThrow(/quadratische Matrix/);
    expect(() => eigenDecomposition([])).toThrow(/quadratische Matrix/);
    const oversized = Array.from({ length: 129 }, (_, row) =>
      Array.from({ length: 129 }, (_, column) => Number(row === column))
    );
    expect(() => eigenDecomposition(oversized)).toThrow(/128 × 128/);
  });

  it('computes complex-matrix eigenvalues and verifies complex eigenvector residuals', () => {
    const real = [[1, 2], [0, 3]];
    const imaginary = [[1, 0], [0, -2]];
    const pairs = complexEigenDecomposition({ real, imaginary });
    const values = pairs.map(({ value }) => value)
      .sort((left, right) => left.real - right.real);
    expect(values[0]?.real).toBeCloseTo(1, 10);
    expect(values[0]?.imaginary).toBeCloseTo(1, 10);
    expect(values[1]?.real).toBeCloseTo(3, 10);
    expect(values[1]?.imaginary).toBeCloseTo(-2, 10);
    expect(Math.max(...pairs.map(({ relativeResidual }) => relativeResidual))).toBeLessThan(EPS);

    for (const pair of pairs) {
      const { real: lambdaReal, imaginary: lambdaImaginary } = pair.value;
      const { real: vectorReal, imaginary: vectorImaginary } = pair.vector;
      for (let row = 0; row < real.length; row++) {
        let productReal = 0;
        let productImaginary = 0;
        for (let column = 0; column < real.length; column++) {
          productReal += (real[row]?.[column] ?? 0) * (vectorReal[column] ?? 0) -
            (imaginary[row]?.[column] ?? 0) * (vectorImaginary[column] ?? 0);
          productImaginary += (real[row]?.[column] ?? 0) * (vectorImaginary[column] ?? 0) +
            (imaginary[row]?.[column] ?? 0) * (vectorReal[column] ?? 0);
        }
        expect(productReal).toBeCloseTo(
          lambdaReal * (vectorReal[row] ?? 0) - lambdaImaginary * (vectorImaginary[row] ?? 0),
          9,
        );
        expect(productImaginary).toBeCloseTo(
          lambdaReal * (vectorImaginary[row] ?? 0) + lambdaImaginary * (vectorReal[row] ?? 0),
          9,
        );
      }
    }

    const scalarPair = complexEigenDecomposition({ real: [[2]], imaginary: [[3]] })[0];
    expect(scalarPair?.value).toEqual({ real: 2, imaginary: 3 });
    const realRotationPairs = complexEigenDecomposition({
      real: [[0, -1], [1, 0]],
      imaginary: [[0, 0], [0, 0]],
    });
    expect(realRotationPairs.map(({ value }) => value.imaginary).sort((a, b) => a - b))
      .toEqual([-1, 1]);
    const repeatedComplexPairs = complexEigenDecomposition({
      real: [[1, 0], [0, 1]],
      imaginary: [[2, 0], [0, 2]],
    });
    expect(repeatedComplexPairs).toHaveLength(2);
    expect(repeatedComplexPairs.every(({ value }) =>
      Math.abs(value.real - 1) < EPS && Math.abs(value.imaginary - 2) < EPS
    )).toBe(true);
    const repeatedPairs = complexEigenDecomposition({
      real: [[2, 0], [0, 2]],
      imaginary: [[0, 0], [0, 0]],
    });
    expect(repeatedPairs).toHaveLength(2);
    const firstRepeated = repeatedPairs[0];
    const secondRepeated = repeatedPairs[1];
    if (!firstRepeated || !secondRepeated) throw new Error('Zwei Eigenpaare werden erwartet.');
    expect(Math.abs(
      (firstRepeated.vector.real[0] ?? 0) * (secondRepeated.vector.real[0] ?? 0) +
      (firstRepeated.vector.real[1] ?? 0) * (secondRepeated.vector.real[1] ?? 0)
    )).toBeLessThan(EPS);
    expect(() => complexEigenDecomposition({ real: [[1, 0], [0, 1]], imaginary: [[0]] }))
      .toThrow(/gleich große/);
    expect(() => complexEigenDecomposition({
      real: [[1, 1], [0, 1]],
      imaginary: [[0, 0], [0, 0]],
    })).toThrow(/unabhängige Eigenvektoren/);
  });

  it('validates complex-matrix dimensions, values, limits, and representable spectra', () => {
    const zeroPairs = complexEigenDecomposition({
      real: [[0, 0], [0, 0]],
      imaginary: [[0, 0], [0, 0]],
    });
    expect(zeroPairs.map(({ value }) => value)).toEqual([
      { real: 0, imaginary: 0 },
      { real: 0, imaginary: 0 },
    ]);
    expect(() => complexEigenDecomposition({ real: [], imaginary: [] }))
      .toThrow(/quadratische/);
    expect(() => complexEigenDecomposition({
      real: [[1, 0], [0, 1]],
      imaginary: [[0, 0]],
    })).toThrow(/gleich große/);
    expect(() => complexEigenDecomposition({
      real: [[1, 0], [0, 1]],
      imaginary: [[0], [0]],
    })).toThrow(/gleich große/);
    expect(() => complexEigenDecomposition({
      real: [[Number.NaN]],
      imaginary: [[0]],
    })).toThrow(/endliche Zahlen/);
    expect(() => complexEigenDecomposition({
      real: [[1]],
      imaginary: [[Number.POSITIVE_INFINITY]],
    })).toThrow(/endliche Zahlen/);
    const oversizedReal = Array.from({ length: 65 }, (_, row) =>
      Array.from({ length: 65 }, (_, column) => Number(row === column))
    );
    expect(() => complexEigenDecomposition({
      real: oversizedReal,
      imaginary: oversizedReal.map((row) => row.map(() => 0)),
    })).toThrow(/64 × 64/);
    expect(() => complexEigenDecomposition({
      real: [[1e308, 1e308], [1e308, 1e308]],
      imaginary: [[0, 0], [0, 0]],
    })).toThrow(/nichtendliche Eigenwerte/);
  });

  it('berechnet Rang korrekt über RREF', () => {
    expect(rref(A).rank).toBe(3);
    expect(rref([[1, 2], [2, 4]]).rank).toBe(1);
  });

  it('berechnet die Matrix-Exponentialfunktion mit Skalierung und Quadrierung', () => {
    const matrix = [
      [4, 1, -1],
      [1, 3, 0],
      [-1, 0, 2],
    ];
    const expected = [
      [95.809, 45.7816, -32.7698],
      [45.7816, 37.0156, -13.0118],
      [-32.7698, -13.0118, 17.2576],
    ];

    expect(frobeniusNorm(subtract(matrixExp(matrix), expected))).toBeLessThan(1e-3);
  });

  it('exportiert Matrizen zeilenweise für MATLAB und NumPy', () => {
    const matrix = [[1, 2], [3, 4]];

    expect(toMatlab(matrix)).toBe('A = [\n    1 2;\n    3 4\n];');
    expect(toNumPy(matrix)).toBe(
      'import numpy as np\n\nA = np.array([\n    [1, 2],\n    [3, 4]\n], dtype=np.float64)'
    );
  });

  it('exportiert volle IEEE-754-Präzision und wissenschaftliche LaTeX-Werte', () => {
    const matrix = [[1 / 3, 1e-20, -1.2345678901234567, 1e21]];

    expect(toNumPy(matrix)).toContain('[0.3333333333333333, 1e-20, -1.2345678901234567, 1e+21]');
    expect(toMatlab(matrix)).toContain('0.3333333333333333 1e-20 -1.2345678901234567 1e+21');
    expect(toLatex(matrix)).toContain(
      '0.3333333333333333 & 1 \\times 10^{-20} & -1.2345678901234567 & 1 \\times 10^{21}'
    );
    expect(() => toNumPy([[Number.NaN]])).toThrow(/endliche Zahlen/);
  });

  it('berechnet elementweise und rechteckige Matrixoperationen', () => {
    const left = [[1, 2, 3], [4, 5, 6]];
    const right = [[6, 5, 4], [3, 2, 1]];

    expect(add(left, right)).toEqual([[7, 7, 7], [7, 7, 7]]);
    expect(subtract(left, right)).toEqual([[-5, -3, -1], [1, 3, 5]]);
    expect(hadamard(left, right)).toEqual([[6, 10, 12], [12, 10, 6]]);
    expect(transpose(left)).toEqual([[1, 4], [2, 5], [3, 6]]);
    expect(multiply(left, transpose(right))).toEqual([[28, 10], [73, 28]]);
    expect(kronecker([[1, 2]], [[0, 3], [4, 5]])).toEqual([
      [0, 3, 0, 6],
      [4, 5, 8, 10],
    ]);
  });

  it('returns correct norms, trace, and formatting for rectangular matrices', () => {
    const matrix = [[-1, 2, -3], [4, -5, 6]];

    expect(trace(matrix)).toBe(-6);
    expect(oneNorm(matrix)).toBe(9);
    expect(infNorm(matrix)).toBe(15);
    expect(formatNum(-0)).toBe('0');
    expect(formatNum(1 / 3)).toBe('0.3333');
    expect(formatMetric(1e-12)).toBe('1.000e-12');
    expect(formatMetric(1.2345678)).toBe('1.2346');
    expect(zeros(2, 3)).toEqual([[0, 0, 0], [0, 0, 0]]);
  });

  it('remains accurate for small-scale invertible matrices', () => {
    const matrix = [[1e-20, 0], [0, 2e-20]];
    const inverse = inverseMatrix(matrix);
    if (inverse === null) throw new Error('Die Testmatrix muss invertierbar sein.');

    expect(determinant(matrix)).toBeCloseTo(2e-40, 50);
    expect(determinant(matrix)).toBeLessThan(1e-10);
    expect(rref(matrix).rank).toBe(2);
    expect(inverse).toEqual([[1e20, 0], [0, 5e19]]);
    expect(solveLinearSystem(matrix, [1e-20, 4e-20])).toEqual([1, 2]);
  });

  it('solves pivoted systems and rejects a mismatched right-hand side', () => {
    const matrix = [[0, 2], [1, 3]];
    const solution = solveLinearSystem(matrix, [4, 7]);
    const { P, L, U } = luDecomposition(matrix);
    if (solution === null) throw new Error('Die Testmatrix muss lösbar sein.');

    expect(solution).toEqual([1, 2]);
    expect(multiply(P, matrix)).toEqual(multiply(L, U));
    expect(multiply(matrix, solution.map((value) => [value]))).toEqual([[4], [7]]);
    expect(() => solveLinearSystem(matrix, [4])).toThrow(/Länge/);
    expect(() => solveLinearSystem(matrix, [Number.NaN, 1])).toThrow(/endliche Zahlen/);
    expect(solveLinearSystem([[1, 2], [2, 4]], [3, 6])).toBeNull();
    expect(inverseMatrix([[1, 2], [2, 4]])).toBeNull();
  });

  it('solves full-column-rank least-squares systems and rejects rank-deficient systems', () => {
    const matrix = [[1, 0], [0, 1], [1, 1]];
    const solution = solveLeastSquares(matrix, [1, 2, 4]);
    if (solution === null) throw new Error('Die Testmatrix muss voller Spaltenrang sein.');

    expect(solution[0]).toBeCloseTo(4 / 3, 12);
    expect(solution[1]).toBeCloseTo(7 / 3, 12);
    const residual = frobeniusNorm(
      subtract(multiply(matrix, solution.map((value) => [value])), [[1], [2], [4]])
    );
    expect(residual).toBeCloseTo(Math.sqrt(1 / 3), 12);
    expect(solveLeastSquares([[1, 2], [2, 4], [3, 6]], [1, 2, 3])).toBeNull();
    expect(solveLeastSquares([[1, 2, 3], [4, 5, 6]], [1, 2])).toBeNull();
    expect(() => solveLeastSquares(matrix, [1])).toThrow(/Länge/);
  });

  it('solves multiple right-hand sides from one square system with a shared factorization', () => {
    const matrix = [[3, 1], [1, 2]];
    const rightHandSides = [[9, 1], [8, 0]];

    const solution = solveMatrixSystem(matrix, rightHandSides);
    expect(solution?.[0]?.[0]).toBeCloseTo(2, 14);
    expect(solution?.[0]?.[1]).toBeCloseTo(0.4, 14);
    expect(solution?.[1]?.[0]).toBeCloseTo(3, 14);
    expect(solution?.[1]?.[1]).toBeCloseTo(-0.2, 14);
    expect(solveMatrixSystem([[0, 2], [1, 1]], [[4], [3]])).toEqual([[1], [2]]);
    expect(solveMatrixSystem([[1, 2], [2, 4]], rightHandSides)).toBeNull();
    expect(() => solveMatrixSystem(matrix, [[1], [2], [3]])).toThrow(/Zeilenzahl/);
    expect(() => solveMatrixSystem(matrix, [[], []])).toThrow(/mindestens eine rechte Seite/);
    expect(() => solveMatrixSystem(matrix, [[1, Number.NaN], [2, 3]])).toThrow(/endliche Zahlen/);
    expect(() => solveMatrixSystem([[1e-308]], [[1e308]])).toThrow(/IEEE-754/);
  });

  it('solves overdetermined and underdetermined matrix systems with minimum-norm least squares', () => {
    const tallMatrix = [[1, 0], [0, 1], [1, 1]];
    const tallRightHandSides = [[1, 2], [2, 1], [4, 3]];
    const tallSolution = solveMatrixLeastSquares(tallMatrix, tallRightHandSides);

    expect(tallSolution[0]?.[0]).toBeCloseTo(4 / 3, 12);
    expect(tallSolution[1]?.[0]).toBeCloseTo(7 / 3, 12);
    expect(tallSolution[0]?.[1]).toBeCloseTo(2, 12);
    expect(tallSolution[1]?.[1]).toBeCloseTo(1, 12);
    expect(frobeniusNorm(subtract(multiply(tallMatrix, tallSolution), tallRightHandSides)))
      .toBeCloseTo(Math.sqrt(1 / 3), 12);

    const wideSolution = solveMatrixLeastSquares([[1, 2, 3], [4, 5, 6]], [[1], [2]]);
    expect(wideSolution[0]?.[0]).toBeCloseTo(-1 / 18, 12);
    expect(wideSolution[1]?.[0]).toBeCloseTo(1 / 9, 12);
    expect(wideSolution[2]?.[0]).toBeCloseTo(5 / 18, 12);

    const rankDeficientSolution = solveMatrixLeastSquares(
      [[1, 2], [2, 4], [3, 6]],
      [[1], [2], [3]]
    );
    expect(rankDeficientSolution[0]?.[0]).toBeCloseTo(1 / 5, 12);
    expect(rankDeficientSolution[1]?.[0]).toBeCloseTo(2 / 5, 12);
    expect(frobeniusNorm(subtract(
      multiply([[1, 2], [2, 4], [3, 6]], rankDeficientSolution),
      [[1], [2], [3]]
    ))).toBeCloseTo(0, 12);

    expect(() => solveMatrixLeastSquares(tallMatrix, [[1], [2]])).toThrow(/Zeilenzahl/);
    expect(() => solveMatrixLeastSquares(tallMatrix, [[1], [2], [Number.NaN]])).toThrow(/endliche Zahlen/);
    expect(() => solveMatrixLeastSquares([], [])).toThrow(/mindestens eine Zeile/);
  });

  it('computes singular values and pseudoinverse solutions for rank-deficient systems', () => {
    const rankDeficient = [[1, 2], [2, 4], [3, 6]];
    const svd = singularValueDecomposition(rankDeficient);
    expect(svd.singularValues[0]).toBeCloseTo(Math.sqrt(70), 12);
    expect(svd.singularValues[1]).toBeCloseTo(0, 12);
    const rankDeficientSolution = solvePseudoInverse(rankDeficient, [1, 2, 3]);
    expect(rankDeficientSolution[0]).toBeCloseTo(0.2, 12);
    expect(rankDeficientSolution[1]).toBeCloseTo(0.4, 12);
    const wideSolution = solvePseudoInverse([[1, 2, 3], [4, 5, 6]], [1, 2]);
    expect(wideSolution[0]).toBeCloseTo(-1 / 18, 12);
    expect(wideSolution[1]).toBeCloseTo(1 / 9, 12);
    expect(wideSolution[2]).toBeCloseTo(5 / 18, 12);
    const wideMatrix = [[1, 2, 3], [4, 5, 6]];
    const wideSvd = singularValueDecomposition(wideMatrix);
    expect(wideSvd.U).toHaveLength(2);
    expect(wideSvd.U[0]).toHaveLength(2);
    expect(wideSvd.V).toHaveLength(3);
    expect(wideSvd.V[0]).toHaveLength(2);
    const wideReconstruction = multiply(
      multiply(
        wideSvd.U,
        wideSvd.singularValues.map((value, row) =>
          wideSvd.singularValues.map((_, column) => row === column ? value : 0)
        )
      ),
      transpose(wideSvd.V)
    );
    expect(frobeniusNorm(subtract(wideReconstruction, wideMatrix))).toBeLessThan(1e-12);
    const squareSingularSolution = solvePseudoInverse([[1, 2], [2, 4]], [3, 6]);
    expect(squareSingularSolution[0]).toBeCloseTo(0.6, 12);
    expect(squareSingularSolution[1]).toBeCloseTo(1.2, 12);
    expect(() => solvePseudoInverse(rankDeficient, [1])).toThrow(/Länge/);
  });

  it('resolves small singular directions without forming a squared-condition Gram matrix', () => {
    const matrix = [
      [1, 1],
      [1, 1 + 1e-8],
      [1, 1 - 1e-8],
    ];
    const { U, singularValues, V } = singularValueDecomposition(matrix);
    const reconstructed = matrix.map((_, row) =>
      Array.from({ length: matrix[0]?.length ?? 0 }, (_, column) =>
        singularValues.reduce(
          (sum, singularValue, index) =>
            sum + (U[row]?.[index] ?? 0) * singularValue * (V[column]?.[index] ?? 0),
          0,
        ),
      ),
    );

    expect(singularValues[1]).toBeGreaterThan(1e-9);
    expect(frobeniusNorm(subtract(reconstructed, matrix))).toBeLessThan(1e-12);
  });

  it('surfaces a non-convergent Jacobi SVD instead of returning an unchecked factorization', () => {
    const originalHypot = Math.hypot;
    try {
      Math.hypot = () => Number.NaN;
      expect(() => singularValueDecomposition([[1, 1], [1, 2]])).toThrow(/konvergierte nicht/);
    } finally {
      Math.hypot = originalHypot;
    }
  });

  it('handles equal Gram eigenvalues and completes zero singular-vector bases', () => {
    const equalGram = singularValueDecomposition([[1, 1], [1, 1]]);
    expect(equalGram.singularValues[0]).toBeCloseTo(2, 12);
    expect(equalGram.singularValues[1]).toBeCloseTo(0, 12);

    const zero = singularValueDecomposition([[0, 0], [0, 0]]);
    expect(zero.singularValues).toEqual([0, 0]);
    expect(zero.U).toEqual(identity(2));

    const completed = singularValueDecomposition([[0, 0], [1, 0], [0, 0]]);
    expect(completed.U[0]?.[1]).toBeCloseTo(1, 12);
    expect(completed.U[1]?.[1]).toBeCloseTo(0, 12);
    expect(completed.U[2]?.[1]).toBeCloseTo(0, 12);
  });

  it('reports SVD rank and condition number across scales and rank deficiencies', () => {
    expect(numericalRank([[1, 0], [0, 1]])).toBe(2);
    expect(numericalRank([[1, 2], [2, 4]])).toBe(1);
    expect(conditionNumber([[1, 0], [0, 1]])).toBe(1);
    expect(conditionNumber([[1, 2], [2, 4]])).toBe(Number.POSITIVE_INFINITY);
    expect(conditionNumber(scale([[1, 0], [0, 2]], 1e-200))).toBe(2);
    expect(conditionNumber(scale([[1, 0], [0, 2]], 1e200))).toBe(2);
  });

  it('checks symmetry for Cholesky and matrix shapes', () => {
    expect(cholesky([[2, 1], [0, 2]])).toBeNull();
    expect(cholesky([[1, 2], [2, 1]])).toBeNull();
    expect(isSymmetric([[1, 1e-20], [0, 1]])).toBe(true);
    expect(() => add([[1, 2], [3]], [[1, 2], [3, 4]])).toThrow(/rechteckig/);
    expect(() => multiply([[1, 2], [3]], [[1], [2]])).toThrow(/rechteckig/);
    expect(() => matrixPower([[1, 2]], 2)).toThrow(/quadratische/);
    expect(() => matrixPower([[1, 2], [3, 4]], 1.5)).toThrow(/ganze Zahl/);
    expect(() => identity(1.5)).toThrow(/sichere Ganzzahl/);
    expect(() => zeros(2, -1)).toThrow(/sichere Ganzzahl/);
    expect(() => scale([[1]], Number.POSITIVE_INFINITY)).toThrow(/Skalierungsfaktor/);
  });

  it('preserves rank and QR reconstruction when matrix scale is tiny', () => {
    for (const factor of [1e-200, 1e-20, 1, 1e200]) {
      const matrix = scale([[1, 2], [3, 4]], factor);
      const { Q, R } = qrHouseholder(matrix);

      expect(rref(matrix).rank).toBe(2);
      expect(frobeniusNorm(subtract(multiply(Q, R), matrix)) / factor).toBeLessThan(EPS);
      expect(isOrthogonal(Q)).toBe(true);
    }

    const rectangular = [[1, 2], [3, 4], [5, 7]];
    const { Q, R } = qrHouseholder(rectangular);
    expect(Q).toHaveLength(3);
    expect(R).toHaveLength(3);
    expect(R[0]).toHaveLength(2);
    expect(frobeniusNorm(subtract(multiply(Q, R), rectangular))).toBeLessThan(EPS);
    expect(isOrthogonal(Q)).toBe(true);
  });

  it('preserves decomposition and inverse invariants across deterministic sizes', () => {
    for (const size of [2, 3, 4, 5]) {
      const matrix = Array.from({ length: size }, (_, i) =>
        Array.from(
          { length: size },
          (_, j) => (i === j ? size + 1 : ((i * 7 + j * 3) % 11 - 5) / 4)
        )
      );
      const matrixNorm = frobeniusNorm(matrix);
      const { P, L, U } = luDecomposition(matrix);
      const { Q, R } = qrHouseholder(matrix);
      const inverse = inverseMatrix(matrix);
      if (inverse === null) {
        throw new Error(`Testmatrix der Größe ${String(size)} muss invertierbar sein.`);
      }

      expect(frobeniusNorm(subtract(multiply(P, matrix), multiply(L, U))) / matrixNorm)
        .toBeLessThan(EPS);
      expect(frobeniusNorm(subtract(multiply(Q, R), matrix)) / matrixNorm)
        .toBeLessThan(EPS);
      expect(frobeniusNorm(subtract(multiply(transpose(Q), Q), identity(size))))
        .toBeLessThan(EPS);
      expect(frobeniusNorm(subtract(multiply(matrix, inverse), identity(size))))
        .toBeLessThan(EPS);
    }
  });

  it('validates exponents and handles negative matrix powers', () => {
    expect(matrixPower([[2, 0], [0, 4]], -1)).toEqual([[0.5, 0], [0, 0.25]]);
    expect(matrixPower([[1, 2], [2, 4]], -1)).toBeNull();
    const largeExponential = matrixExp([[700]])[0]?.[0];
    if (largeExponential === undefined) throw new Error('Das Ergebnis muss ein Skalar enthalten.');
    expect(largeExponential / Math.exp(700)).toBeCloseTo(1, 10);
    expect(() => matrixExp([[Number.NaN]])).toThrow(/endliche Zahlen/);
    expect(() => matrixExp([[1, 2]])).toThrow(/quadratische/);
  });

  it('keeps norm evaluation finite near the IEEE-754 limit', () => {
    const norm = frobeniusNorm([[1e308, 1e308]]);

    expect(Number.isFinite(norm)).toBe(true);
    expect(norm / 1e308).toBeCloseTo(Math.SQRT2, 12);
  });

  it('handles nilpotent and scaled matrix exponentials', () => {
    expect(matrixExp([[0, 1], [0, 0]])).toEqual([[1, 1], [0, 1]]);
    expect(matrixExp([[5]])[0]?.[0]).toBeCloseTo(Math.exp(5), 10);
  });
});
