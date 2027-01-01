import { describe, expect, it } from 'vitest';
import { calculateMatrixOperation } from '../calculator';

describe('matrix calculator operations', () => {
  const matrixA = [[1, 2], [3, 4]];
  const matrixB = [[5, 6], [7, 8]];

  it('calculates addition, subtraction, and multiplication', () => {
    expect(calculateMatrixOperation('add', matrixA, matrixB)).toEqual({
      kind: 'matrix',
      value: [[6, 8], [10, 12]],
    });
    expect(calculateMatrixOperation('subtract', matrixA, matrixB)).toEqual({
      kind: 'matrix',
      value: [[-4, -4], [-4, -4]],
    });
    expect(calculateMatrixOperation('multiply', matrixA, matrixB)).toEqual({
      kind: 'matrix',
      value: [[19, 22], [43, 50]],
    });
  });

  it('calculates transpose, inverse, and determinant for both matrices', () => {
    expect(calculateMatrixOperation('transposeA', matrixA, matrixB)).toEqual({
      kind: 'matrix',
      value: [[1, 3], [2, 4]],
    });
    expect(calculateMatrixOperation('transposeB', matrixA, matrixB)).toEqual({
      kind: 'matrix',
      value: [[5, 7], [6, 8]],
    });
    const inverseA = calculateMatrixOperation('inverseA', matrixA, matrixB);
    const inverseB = calculateMatrixOperation('inverseB', matrixA, matrixB);
    if (inverseA.kind !== 'matrix' || inverseB.kind !== 'matrix') {
      throw new Error('Both example matrices must have inverses.');
    }
    expect(inverseA.value[0]?.[0]).toBeCloseTo(-2, 12);
    expect(inverseA.value[0]?.[1]).toBeCloseTo(1, 12);
    expect(inverseA.value[1]?.[0]).toBeCloseTo(1.5, 12);
    expect(inverseA.value[1]?.[1]).toBeCloseTo(-0.5, 12);
    expect(inverseB.value[0]?.[0]).toBeCloseTo(-4, 12);
    expect(inverseB.value[0]?.[1]).toBeCloseTo(3, 12);
    expect(inverseB.value[1]?.[0]).toBeCloseTo(3.5, 12);
    expect(inverseB.value[1]?.[1]).toBeCloseTo(-2.5, 12);
    expect(calculateMatrixOperation('determinantA', matrixA, matrixB)).toEqual({
      kind: 'scalar',
      value: -2,
    });
    expect(calculateMatrixOperation('determinantB', matrixA, matrixB)).toEqual({
      kind: 'scalar',
      value: -2,
    });
  });

  it('returns explicit errors for incompatible, singular, and overflowing operations', () => {
    const dimensionError = calculateMatrixOperation('add', [[1, 2]], [[3], [4]]);
    const singularError = calculateMatrixOperation('inverseA', [[1, 2], [2, 4]], matrixB);
    const multiplicationOverflow = calculateMatrixOperation('multiply', [[1e308]], [[2]]);
    const determinantOverflow = calculateMatrixOperation(
      'determinantA',
      [[1e308, 0], [0, 1e308]],
      matrixB
    );

    for (const result of [dimensionError, singularError, multiplicationOverflow, determinantOverflow]) {
      expect(result.kind).toBe('error');
      if (result.kind !== 'error') throw new Error('Expected an explicit calculation error.');
      expect(result.message).toBeTruthy();
    }
    if (dimensionError.kind !== 'error' || singularError.kind !== 'error' ||
      multiplicationOverflow.kind !== 'error' || determinantOverflow.kind !== 'error') {
      throw new Error('Expected all invalid operations to return errors.');
    }
    expect(dimensionError.message).toMatch(/Dimensionen/);
    expect(singularError.message).toContain('singulär');
    expect(multiplicationOverflow.message).toContain('IEEE-754');
    expect(determinantOverflow.message).toContain('IEEE-754');
  });

  it('calculates compatible rectangular products and rejects undefined determinants', () => {
    const rectangularA = [[1, 2, 3], [4, 5, 6]];
    const rectangularB = [[2, 1], [0, 3], [1, -1]];

    expect(calculateMatrixOperation('multiply', rectangularA, rectangularB)).toEqual({
      kind: 'matrix',
      value: [[5, 4], [14, 13]],
    });
    expect(calculateMatrixOperation('transposeA', rectangularA, rectangularB)).toEqual({
      kind: 'matrix',
      value: [[1, 4], [2, 5], [3, 6]],
    });
    const determinant = calculateMatrixOperation('determinantA', rectangularA, rectangularB);
    expect(determinant.kind).toBe('error');
    if (determinant.kind !== 'error') throw new Error('A rectangular matrix has no determinant.');
    expect(determinant.message).toContain('quadratische Matrix');
  });
});
