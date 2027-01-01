export interface ExactRational {
  numerator: bigint;
  denominator: bigint;
}

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const remainder = x % y;
    x = y;
    y = remainder;
  }
  return x;
}

export function normalizeRational(numerator: bigint, denominator: bigint): ExactRational {
  if (denominator === 0n) throw new Error('Rational denominator cannot be zero.');
  if (numerator === 0n) return { numerator: 0n, denominator: 1n };
  if (denominator < 0n) {
    numerator = -numerator;
    denominator = -denominator;
  }
  const divisor = gcd(numerator, denominator);
  return {
    numerator: numerator / divisor,
    denominator: denominator / divisor,
  };
}

export function floatToExactRational(value: number): ExactRational {
  if (!Number.isFinite(value)) throw new Error('Only finite floats can be converted.');
  if (value === 0) return { numerator: 0n, denominator: 1n };
  const buffer = new ArrayBuffer(8);
  const view = new DataView(buffer);
  view.setFloat64(0, value, true);
  const bits = view.getBigUint64(0, true);
  const sign = (bits >> 63n) & 1n;
  const exponentBits = (bits >> 52n) & 0x7ffn;
  const fractionBits = bits & 0xfffffffffffffn;
  const mantissa = exponentBits === 0n ? fractionBits : (1n << 52n) | fractionBits;
  const exponent =
    exponentBits === 0n
      ? -1074
      : Number(exponentBits) - 1023 - 52;
  let numerator = mantissa;
  let denominator = 1n;
  if (exponent >= 0) numerator <<= BigInt(exponent);
  else denominator <<= BigInt(-exponent);
  if (sign === 1n) numerator = -numerator;
  return normalizeRational(numerator, denominator);
}

export function rationalAdd(a: ExactRational, b: ExactRational): ExactRational {
  return normalizeRational(
    a.numerator * b.denominator + b.numerator * a.denominator,
    a.denominator * b.denominator
  );
}

export function rationalSubtract(a: ExactRational, b: ExactRational): ExactRational {
  return normalizeRational(
    a.numerator * b.denominator - b.numerator * a.denominator,
    a.denominator * b.denominator
  );
}

export function rationalMultiply(a: ExactRational, b: ExactRational): ExactRational {
  return normalizeRational(
    a.numerator * b.numerator,
    a.denominator * b.denominator
  );
}

export function rationalDivide(a: ExactRational, b: ExactRational): ExactRational {
  if (b.numerator === 0n) throw new Error('Cannot divide by zero.');
  return normalizeRational(
    a.numerator * b.denominator,
    a.denominator * b.numerator
  );
}

export function rationalAbs(a: ExactRational): ExactRational {
  return {
    numerator: a.numerator < 0n ? -a.numerator : a.numerator,
    denominator: a.denominator,
  };
}

export function rationalCompare(a: ExactRational, b: ExactRational): number {
  const left = a.numerator * b.denominator;
  const right = b.numerator * a.denominator;
  return left < right ? -1 : left > right ? 1 : 0;
}

function bitLength(value: bigint): number {
  let length = 0;
  let current = value;
  while (current > 0n) {
    current >>= 1n;
    length++;
  }
  return length;
}

function nextUp(value: number): number {
  if (value === Number.POSITIVE_INFINITY) return value;
  if (value === 0) return Number.MIN_VALUE;
  const buffer = new ArrayBuffer(8);
  const view = new DataView(buffer);
  view.setFloat64(0, value, true);
  const bits = view.getBigUint64(0, true);
  view.setBigUint64(0, value > 0 ? bits + 1n : bits - 1n, true);
  return view.getFloat64(0, true);
}

export function rationalToFloatUpper(value: ExactRational): number {
  if (value.numerator === 0n) return 0;
  const sign = value.numerator < 0n ? -1 : 1;
  const numerator = sign < 0 ? -value.numerator : value.numerator;
  const denominator = value.denominator;
  if (sign < 0) return -rationalToFloatLower({ numerator, denominator });
  const numeratorBits = bitLength(numerator);
  const denominatorBits = bitLength(denominator);
  let exponent = numeratorBits - denominatorBits;
  if (exponent >= 0) {
    const probe = 2n ** BigInt(exponent);
    if (rationalCompare({ numerator, denominator }, { numerator: probe, denominator: 1n }) < 0) {
      exponent--;
    }
  } else {
    const probe = 2n ** BigInt(-exponent);
    if (rationalCompare({ numerator, denominator }, { numerator: 1n, denominator: probe }) < 0) {
      exponent--;
    }
  }

  const scale = 52 - exponent;
  const scaledNumerator =
    scale >= 0 ? numerator << BigInt(scale) : numerator;
  const scaledDenominator =
    scale < 0 ? denominator << BigInt(-scale) : denominator;
  let significand = scaledNumerator / scaledDenominator;
  if (significand < 2n ** 52n) significand = 2n ** 52n;
  if (significand > 2n ** 53n) significand = 2n ** 53n;
  const candidate = Number(significand) * 2 ** (exponent - 52);
  if (!Number.isFinite(candidate)) return Number.POSITIVE_INFINITY;
  const candidateRational = floatToExactRational(candidate);
  return rationalCompare(candidateRational, value) >= 0
    ? candidate
    : nextUp(candidate);
}

function rationalToFloatLower(value: ExactRational): number {
  const upper = rationalToFloatUpper(value);
  if (upper === 0) return 0;
  if (upper === Number.POSITIVE_INFINITY) return Number.MAX_VALUE;
  const buffer = new ArrayBuffer(8);
  const view = new DataView(buffer);
  view.setFloat64(0, upper, true);
  const bits = view.getBigUint64(0, true);
  view.setBigUint64(0, upper > 0 ? bits - 1n : bits + 1n, true);
  return view.getFloat64(0, true);
}
