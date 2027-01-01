import {
  add,
  determinant,
  inverseMatrix,
  multiply,
  subtract,
  transpose,
  type Matrix,
} from './linalg';

export type MatrixOperation =
  | 'add'
  | 'subtract'
  | 'multiply'
  | 'transposeA'
  | 'transposeB'
  | 'inverseA'
  | 'inverseB'
  | 'determinantA'
  | 'determinantB';

export type CalculationOutcome =
  | { kind: 'matrix'; value: Matrix }
  | { kind: 'scalar'; value: number }
  | { kind: 'error'; message: string };

export interface CalculationRecord {
  id: number;
  operation: MatrixOperation;
  outcome: CalculationOutcome;
}

export const MATRIX_OPERATION_LABELS: Record<MatrixOperation, string> = {
  add: 'A + B',
  subtract: 'A − B',
  multiply: 'A × B',
  transposeA: 'Aᵀ',
  transposeB: 'Bᵀ',
  inverseA: 'A⁻¹',
  inverseB: 'B⁻¹',
  determinantA: 'det(A)',
  determinantB: 'det(B)',
};

function isFiniteMatrix(matrix: Matrix): boolean {
  return matrix.every((row) => row.every(Number.isFinite));
}

function matrixOutcome(matrix: Matrix): CalculationOutcome {
  return isFiniteMatrix(matrix)
    ? { kind: 'matrix', value: matrix }
    : {
        kind: 'error',
        message: 'Das Ergebnis liegt außerhalb des darstellbaren IEEE-754-Bereichs.',
      };
}

function scalarOutcome(value: number): CalculationOutcome {
  return Number.isFinite(value)
    ? { kind: 'scalar', value }
    : {
        kind: 'error',
        message: 'Das Ergebnis liegt außerhalb des darstellbaren IEEE-754-Bereichs.',
      };
}

export function calculateMatrixOperation(
  operation: MatrixOperation,
  matrixA: Matrix,
  matrixB: Matrix
): CalculationOutcome {
  try {
    switch (operation) {
      case 'add':
        return matrixOutcome(add(matrixA, matrixB));
      case 'subtract':
        return matrixOutcome(subtract(matrixA, matrixB));
      case 'multiply':
        return matrixOutcome(multiply(matrixA, matrixB));
      case 'transposeA':
        return matrixOutcome(transpose(matrixA));
      case 'transposeB':
        return matrixOutcome(transpose(matrixB));
      case 'inverseA': {
        const inverse = inverseMatrix(matrixA);
        return inverse
          ? matrixOutcome(inverse)
          : { kind: 'error', message: 'Matrix A ist singulär und besitzt keine Inverse.' };
      }
      case 'inverseB': {
        const inverse = inverseMatrix(matrixB);
        return inverse
          ? matrixOutcome(inverse)
          : { kind: 'error', message: 'Matrix B ist singulär und besitzt keine Inverse.' };
      }
      case 'determinantA':
        return scalarOutcome(determinant(matrixA));
      case 'determinantB':
        return scalarOutcome(determinant(matrixB));
    }
  } catch (error) {
    if (error instanceof Error) return { kind: 'error', message: error.message };
    throw error;
  }
}
