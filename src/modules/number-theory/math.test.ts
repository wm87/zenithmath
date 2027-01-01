import { describe, expect, it } from 'vitest';
import {
  euclideanModulo,
  factorize,
  greatestCommonDivisor,
  isPrime,
  leastCommonMultiple,
  MAX_PRIME_INPUT,
  parseInteger,
  primeSieve,
} from './math';

describe('number theory calculations', () => {
  it('parses signed integers without accepting decimal or empty input', () => {
    expect(parseInteger(' -42 ')).toBe(-42n);
    expect(() => parseInteger('1.5')).toThrow('ganze Zahl');
    expect(() => parseInteger('')).toThrow('ganze Zahl');
  });

  it('calculates gcd and lcm for negative values and zero', () => {
    expect(greatestCommonDivisor(-84n, 30n)).toBe(6n);
    expect(greatestCommonDivisor(0n, 0n)).toBe(0n);
    expect(leastCommonMultiple(-21n, 6n)).toBe(42n);
    expect(leastCommonMultiple(0n, 8n)).toBe(0n);
  });

  it('classifies primes and factors negative values', () => {
    expect(isPrime(2n)).toBe(true);
    expect(isPrime(97n)).toBe(true);
    expect(isPrime(1n)).toBe(false);
    expect(isPrime(91n)).toBe(false);
    expect(() => isPrime(MAX_PRIME_INPUT + 1n)).toThrow('begrenzt');
    expect(factorize(-360n)).toEqual({
      sign: -1,
      factors: [
        { prime: 2n, exponent: 3 },
        { prime: 3n, exponent: 2 },
        { prime: 5n, exponent: 1 },
      ],
    });
    expect(factorize(1n).factors).toEqual([]);
    expect(() => factorize(0n)).toThrow('nicht definiert');
  });

  it('uses non-negative modulo and bounds sieve work', () => {
    expect(euclideanModulo(-17n, 5n)).toBe(3n);
    expect(euclideanModulo(17n, -5n)).toBe(2n);
    expect(() => euclideanModulo(1n, 0n)).toThrow('nicht 0');
    expect(primeSieve(12)).toEqual([2, 3, 5, 7, 11]);
    expect(() => primeSieve(100_001)).toThrow('Grenzen');
  });
});
