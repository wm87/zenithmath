export const MAX_PRIME_INPUT = 1_000_000_000_000n;
export const MAX_SIEVE_LIMIT = 100_000;

export interface PrimeFactor {
  prime: bigint;
  exponent: number;
}

export interface Factorization {
  sign: -1 | 1;
  factors: PrimeFactor[];
}

export function parseInteger(value: string): bigint {
  const trimmed = value.trim();
  if (!/^[+-]?\d+$/.test(trimmed)) {
    throw new Error('Bitte gib eine ganze Zahl ein.');
  }
  return BigInt(trimmed);
}

export function greatestCommonDivisor(left: bigint, right: bigint): bigint {
  let a = left < 0n ? -left : left;
  let b = right < 0n ? -right : right;

  while (b !== 0n) {
    [a, b] = [b, a % b];
  }
  return a;
}

export function leastCommonMultiple(left: bigint, right: bigint): bigint {
  if (left === 0n || right === 0n) return 0n;
  const product = (left / greatestCommonDivisor(left, right)) * right;
  return product < 0n ? -product : product;
}

function assertPrimeCalculationRange(value: bigint): void {
  if (value < -MAX_PRIME_INPUT || value > MAX_PRIME_INPUT) {
    throw new Error(`Primzahltest und Zerlegung sind auf |n| ≤ ${MAX_PRIME_INPUT.toString()} begrenzt.`);
  }
}

export function isPrime(value: bigint): boolean {
  assertPrimeCalculationRange(value);
  if (value < 2n) return false;
  if (value === 2n) return true;
  if (value % 2n === 0n) return false;

  for (let divisor = 3n; divisor * divisor <= value; divisor += 2n) {
    if (value % divisor === 0n) return false;
  }
  return true;
}

export function factorize(value: bigint): Factorization {
  assertPrimeCalculationRange(value);
  if (value === 0n) {
    throw new Error('Die Primfaktorzerlegung von 0 ist nicht definiert.');
  }

  let remaining = value < 0n ? -value : value;
  const factors: PrimeFactor[] = [];
  for (let divisor = 2n; divisor * divisor <= remaining; divisor = divisor === 2n ? 3n : divisor + 2n) {
    if (remaining % divisor !== 0n) continue;
    let exponent = 0;
    while (remaining % divisor === 0n) {
      remaining /= divisor;
      exponent += 1;
    }
    factors.push({ prime: divisor, exponent });
  }
  if (remaining > 1n) factors.push({ prime: remaining, exponent: 1 });

  return { sign: value < 0n ? -1 : 1, factors };
}

export function euclideanModulo(value: bigint, modulus: bigint): bigint {
  if (modulus === 0n) throw new Error('Der Modulo-Teiler darf nicht 0 sein.');
  const positiveModulus = modulus < 0n ? -modulus : modulus;
  return ((value % positiveModulus) + positiveModulus) % positiveModulus;
}

export function primeSieve(limit: number): number[] {
  if (!Number.isInteger(limit) || limit < 0 || limit > MAX_SIEVE_LIMIT) {
    throw new Error(`Das Sieb akzeptiert ganze Grenzen von 0 bis ${MAX_SIEVE_LIMIT.toString()}.`);
  }

  const composite = new Uint8Array(limit + 1);
  const primes: number[] = [];
  for (let candidate = 2; candidate <= limit; candidate += 1) {
    if (composite[candidate] !== 0) continue;
    primes.push(candidate);
    if (candidate * candidate <= limit) {
      for (let multiple = candidate * candidate; multiple <= limit; multiple += candidate) {
        composite[multiple] = 1;
      }
    }
  }
  return primes;
}
