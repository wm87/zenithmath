import { describe, expect, it } from 'vitest';
import {
  calculateSolverDiagnostics,
  calculateRigorousResidualBound,
  calculateExactForwardErrorBound,
  calculateRigorousInputForwardBound,
  calculateForwardErrorEstimate,
  verifyMatrixEquality,
} from '../verification';

describe('verifyMatrixEquality', () => {
  it('uses relative error for scale-independent comparisons', () => {
    const expected = [[1e100, 0], [0, 1e100]];
    const withinTolerance = [[1e100 + 1e85, 0], [0, 1e100]];
    const outsideTolerance = [[2e100, 0], [0, 1e100]];

    expect(verifyMatrixEquality(withinTolerance, expected).passes).toBe(true);
    expect(verifyMatrixEquality(outsideTolerance, expected).passes).toBe(false);
  });

  it('treats identical zero matrices as an exact match', () => {
    expect(verifyMatrixEquality([[0, 0]], [[0, 0]])).toEqual({
      absoluteError: 0,
      relativeError: 0,
      passes: true,
    });
  });

  it('rejects invalid tolerances', () => {
    expect(() => verifyMatrixEquality([[1]], [[1]], Number.NaN)).toThrow(/endliche/);
    expect(() => verifyMatrixEquality([[1]], [[1]], -1)).toThrow(/nichtnegative/);
  });

  it('reports absolute, relative, scaled residuals and condition warnings', () => {
    const diagnostics = calculateSolverDiagnostics(
      [[1, 0], [0, 1]],
      [1, 2],
      [1, 2]
    );
    expect(diagnostics.absoluteResidual).toBe(0);
    expect(diagnostics.relativeResidual).toBe(0);
    expect(diagnostics.scaledResidual).toBe(0);
    expect(diagnostics.conditionWarning).toBe('none');

    const singular = calculateSolverDiagnostics(
      [[1, 2], [2, 4]],
      [3, 6],
      [0.6, 1.2]
    );
    expect(singular.absoluteResidual).toBeCloseTo(0, 12);
    expect(singular.conditionWarning).toBe('ill-conditioned');
  });

  it('estimates forward error only for full-rank systems', () => {
    const fullRank = calculateForwardErrorEstimate(
      [[1, 0], [0, 2]],
      [1, 4],
      [1, 2],
      1e-12,
      1e-12,
      false
    );
    expect(fullRank.available).toBe(true);
    expect(fullRank.relativeEstimate).toBeGreaterThan(0);

    const singular = calculateForwardErrorEstimate(
      [[1, 2], [2, 4]],
      [3, 6],
      [0.6, 1.2],
      0,
      0,
      false
    );
    expect(singular.available).toBe(false);
    expect(singular.reason).toContain('singulär');
  });

  it('returns rigorous residual upper bounds and marks overflow unavailable', () => {
    const exact = calculateRigorousResidualBound(
      [[1, 0], [0, 1]],
      [1, 2],
      [1, 2]
    );
    expect(exact.available).toBe(true);
    expect(exact.upperBound).toBeGreaterThanOrEqual(0);
    expect(exact.upperBound).toBeLessThan(1e-15);

    const overflow = calculateRigorousResidualBound(
      [[1e308, 1e308]],
      [1],
      [1, 1]
    );
    expect(overflow.available).toBe(false);
    expect(overflow.reason).toContain('Überlauf');
  });

  it('bounds exact forward errors for direct and least-squares systems', () => {
    const direct = calculateExactForwardErrorBound(
      [[1, 0], [0, 2]],
      [1, 4],
      [1, 2],
      false
    );
    expect(direct.available).toBe(true);
    expect(direct.upperBound).toBe(0);

    const leastSquares = calculateExactForwardErrorBound(
      [[1, 0], [0, 1], [1, 1]],
      [1, 2, 4],
      [4 / 3, 7 / 3],
      true
    );
    expect(leastSquares.available).toBe(true);
    expect(leastSquares.upperBound).toBeLessThan(1e-15);

    const singular = calculateExactForwardErrorBound(
      [[1, 2], [2, 4]],
      [3, 6],
      [0.6, 1.2],
      false
    );
    expect(singular.available).toBe(false);
    expect(singular.reason).toContain('singulär');
  });

  it('verifies input-interval forward bounds when contraction is below one', () => {
    const direct = calculateRigorousInputForwardBound(
      [[1, 0], [0, 2]],
      [1, 4],
      [1, 2],
      1e-12,
      1e-12,
      false
    );
    expect(direct.available).toBe(true);
    expect(direct.contractionUpper).toBeLessThan(1);
    expect(direct.upperBound).toBeGreaterThan(0);
    expect(direct.solutionBoxes).toHaveLength(2);
    expect(direct.solutionBoxes[0]?.lower).toBeLessThanOrEqual(1);
    expect(direct.solutionBoxes[0]?.upper).toBeGreaterThanOrEqual(1);

    const leastSquares = calculateRigorousInputForwardBound(
      [[1, 0], [0, 1], [1, 1]],
      [1, 2, 4],
      [4 / 3, 7 / 3],
      1e-12,
      1e-12,
      true
    );
    expect(leastSquares.available).toBe(true);
    expect(leastSquares.contractionUpper).toBeLessThan(1);

    const singular = calculateRigorousInputForwardBound(
      [[1, 2], [2, 4]],
      [3, 6],
      [0.6, 1.2],
      0,
      0,
      false
    );
    expect(singular.available).toBe(false);
    expect(singular.reason).toContain('Mittelpunktsnormalgleichung');
  });
});
