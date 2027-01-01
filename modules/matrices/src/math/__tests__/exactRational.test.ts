import { describe, expect, it } from 'vitest';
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
} from '../exactRational';

describe('exact rational conversion', () => {
  it('converts IEEE-754 floats exactly across signs and scales', () => {
    expect(floatToExactRational(0)).toEqual({ numerator: 0n, denominator: 1n });
    expect(floatToExactRational(-0)).toEqual({ numerator: 0n, denominator: 1n });
    expect(floatToExactRational(0.5)).toEqual({ numerator: 1n, denominator: 2n });
    expect(floatToExactRational(-1.25)).toEqual({ numerator: -5n, denominator: 4n });
    expect(floatToExactRational(Number.MIN_VALUE).numerator).toBe(1n);
    expect(floatToExactRational(1e-300).denominator).toBeGreaterThan(1n);
    expect(floatToExactRational(1e300).numerator).toBeGreaterThan(0n);
    expect(() => floatToExactRational(Number.POSITIVE_INFINITY)).toThrow(/finite/);
  });

  it('normalizes and performs exact rational arithmetic', () => {
    const oneHalf = { numerator: 1n, denominator: 2n };
    const oneThird = { numerator: 1n, denominator: 3n };
    expect(normalizeRational(2n, -4n)).toEqual({ numerator: -1n, denominator: 2n });
    expect(() => normalizeRational(1n, 0n)).toThrow(/zero/);
    expect(rationalAdd(oneHalf, oneThird)).toEqual({ numerator: 5n, denominator: 6n });
    expect(rationalSubtract(oneHalf, oneThird)).toEqual({ numerator: 1n, denominator: 6n });
    expect(rationalMultiply(oneHalf, oneThird)).toEqual({ numerator: 1n, denominator: 6n });
    expect(rationalDivide(oneHalf, oneThird)).toEqual({ numerator: 3n, denominator: 2n });
    expect(rationalAbs({ numerator: -2n, denominator: 3n })).toEqual({
      numerator: 2n,
      denominator: 3n,
    });
    expect(rationalCompare(oneHalf, oneThird)).toBe(1);
    expect(rationalCompare(oneThird, oneHalf)).toBe(-1);
    expect(rationalCompare(oneHalf, { numerator: 2n, denominator: 4n })).toBe(0);
    expect(() => rationalDivide(oneHalf, { numerator: 0n, denominator: 1n })).toThrow(/zero/);
  });

  it('returns directed float upper bounds for positive and negative rationals', () => {
    expect(rationalToFloatUpper({ numerator: 1n, denominator: 3n })).toBe(
      0.33333333333333337
    );
    expect(rationalToFloatUpper({ numerator: -1n, denominator: 3n })).toBe(
      -0.3333333333333333
    );
    expect(rationalToFloatUpper({ numerator: 0n, denominator: 1n })).toBe(0);
    expect(rationalToFloatUpper({ numerator: 1n, denominator: 2n ** 1075n })).toBe(
      Number.MIN_VALUE
    );
    expect(rationalToFloatUpper({ numerator: 2n ** 2000n, denominator: 1n })).toBe(
      Number.POSITIVE_INFINITY
    );
    expect(rationalToFloatUpper({ numerator: -(2n ** 2000n), denominator: 1n })).toBe(
      -Number.MAX_VALUE
    );
  });
});
