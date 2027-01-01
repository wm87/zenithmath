function gcd(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const remainder = x % y;
    x = y;
    y = remainder;
  }
  return x;
}

export function normalize(numerator, denominator) {
  if (denominator === 0n) throw new Error('Denominator cannot be zero.');
  if (numerator === 0n) return { numerator: 0n, denominator: 1n };
  if (denominator < 0n) {
    numerator = -numerator;
    denominator = -denominator;
  }
  const divisor = gcd(numerator, denominator);
  return { numerator: numerator / divisor, denominator: denominator / divisor };
}

export function fromFloat(value) {
  if (!Number.isFinite(value)) throw new Error('Only finite floats are supported.');
  if (value === 0) return normalize(0n, 1n);
  const buffer = new ArrayBuffer(8);
  const view = new DataView(buffer);
  view.setFloat64(0, value, true);
  const bits = view.getBigUint64(0, true);
  const sign = (bits >> 63n) & 1n;
  const exponentBits = (bits >> 52n) & 0x7ffn;
  const fractionBits = bits & 0xfffffffffffffn;
  const mantissa =
    exponentBits === 0n ? fractionBits : (1n << 52n) | fractionBits;
  const exponent =
    exponentBits === 0n ? -1074 : Number(exponentBits) - 1023 - 52;
  let numerator = mantissa;
  let denominator = 1n;
  if (exponent >= 0) numerator <<= BigInt(exponent);
  else denominator <<= BigInt(-exponent);
  if (sign === 1n) numerator = -numerator;
  return normalize(numerator, denominator);
}

export function add(a, b) {
  return normalize(
    a.numerator * b.denominator + b.numerator * a.denominator,
    a.denominator * b.denominator
  );
}

export function subtract(a, b) {
  return normalize(
    a.numerator * b.denominator - b.numerator * a.denominator,
    a.denominator * b.denominator
  );
}

export function multiply(a, b) {
  return normalize(a.numerator * b.numerator, a.denominator * b.denominator);
}

export function divide(a, b) {
  if (b.numerator === 0n) throw new Error('Cannot divide by zero.');
  return normalize(a.numerator * b.denominator, a.denominator * b.numerator);
}

export function abs(a) {
  return {
    numerator: a.numerator < 0n ? -a.numerator : a.numerator,
    denominator: a.denominator,
  };
}

export function compare(a, b) {
  const left = a.numerator * b.denominator;
  const right = b.numerator * a.denominator;
  return left < right ? -1 : left > right ? 1 : 0;
}

function bitLength(value) {
  let length = 0;
  let current = value;
  while (current > 0n) {
    current >>= 1n;
    length++;
  }
  return length;
}

function nextUp(value) {
  if (value === Number.POSITIVE_INFINITY) return value;
  if (value === 0) return Number.MIN_VALUE;
  const buffer = new ArrayBuffer(8);
  const view = new DataView(buffer);
  view.setFloat64(0, value, true);
  const bits = view.getBigUint64(0, true);
  view.setBigUint64(0, value > 0 ? bits + 1n : bits - 1n, true);
  return view.getFloat64(0, true);
}

function floatLower(value) {
  const upper = toFloatUpper(value);
  if (upper === 0) return 0;
  if (upper === Number.POSITIVE_INFINITY) return Number.MAX_VALUE;
  const buffer = new ArrayBuffer(8);
  const view = new DataView(buffer);
  view.setFloat64(0, upper, true);
  const bits = view.getBigUint64(0, true);
  view.setBigUint64(0, upper > 0 ? bits - 1n : bits + 1n, true);
  return view.getFloat64(0, true);
}

export function toFloatUpper(value) {
  if (value.numerator === 0n) return 0;
  const sign = value.numerator < 0n ? -1 : 1;
  const numerator = sign < 0 ? -value.numerator : value.numerator;
  const denominator = value.denominator;
  if (sign < 0) return -floatLower({ numerator, denominator });
  let exponent = bitLength(numerator) - bitLength(denominator);
  if (exponent >= 0) {
    const probe = 2n ** BigInt(exponent);
    if (compare({ numerator, denominator }, { numerator: probe, denominator: 1n }) < 0) {
      exponent--;
    }
  } else {
    const probe = 2n ** BigInt(-exponent);
    if (compare({ numerator, denominator }, { numerator: 1n, denominator: probe }) < 0) {
      exponent--;
    }
  }
  const scale = 52 - exponent;
  const scaledNumerator = scale >= 0 ? numerator << BigInt(scale) : numerator;
  const scaledDenominator =
    scale < 0 ? denominator << BigInt(-scale) : denominator;
  let significand = scaledNumerator / scaledDenominator;
  if (significand < 2n ** 52n) significand = 2n ** 52n;
  if (significand > 2n ** 53n) significand = 2n ** 53n;
  const candidate = Number(significand) * 2 ** (exponent - 52);
  if (!Number.isFinite(candidate)) return Number.POSITIVE_INFINITY;
  const candidateRational = fromFloat(candidate);
  return compare(candidateRational, value) >= 0 ? candidate : nextUp(candidate);
}
