export type Vector3 = [number, number, number];

export type LineRelation =
  | { kind: 'intersection'; point: Vector3; firstParameter: number; secondParameter: number }
  | { kind: 'parallel' }
  | { kind: 'coincident' }
  | { kind: 'skew'; firstPoint: Vector3; secondPoint: Vector3 };

export type LinePlaneIntersection =
  | { kind: 'point'; point: Vector3; parameter: number }
  | { kind: 'parallel' }
  | { kind: 'contained' };

const EPSILON = 1e-10;
const MAX_COORDINATE_MAGNITUDE = 1e50;

export function parseVector3(value: string): Vector3 {
  const coordinates = value.split(';').map((coordinate) => Number(coordinate.trim()));
  const [x, y, z] = coordinates;
  if (
    coordinates.length !== 3
    || x === undefined
    || y === undefined
    || z === undefined
    || coordinates.some((coordinate) => (
      !Number.isFinite(coordinate) || Math.abs(coordinate) > MAX_COORDINATE_MAGNITUDE
    ))
  ) {
    throw new Error('Gib drei endliche Koordinaten mit |x|, |y|, |z| ≤ 1e50 und Semikolon getrennt ein.');
  }
  return [x, y, z];
}

export function addVectors(left: Vector3, right: Vector3): Vector3 {
  return [left[0] + right[0], left[1] + right[1], left[2] + right[2]];
}

export function subtractVectors(left: Vector3, right: Vector3): Vector3 {
  return [left[0] - right[0], left[1] - right[1], left[2] - right[2]];
}

export function scaleVector(vector: Vector3, scalar: number): Vector3 {
  return [vector[0] * scalar, vector[1] * scalar, vector[2] * scalar];
}

export function dotProduct(left: Vector3, right: Vector3): number {
  return left[0] * right[0] + left[1] * right[1] + left[2] * right[2];
}

export function crossProduct(left: Vector3, right: Vector3): Vector3 {
  return [
    left[1] * right[2] - left[2] * right[1],
    left[2] * right[0] - left[0] * right[2],
    left[0] * right[1] - left[1] * right[0],
  ];
}

export function vectorLength(vector: Vector3): number {
  return Math.sqrt(dotProduct(vector, vector));
}

export function angleDegrees(left: Vector3, right: Vector3): number | null {
  const denominator = vectorLength(left) * vectorLength(right);
  if (denominator <= EPSILON) return null;
  const cosine = Math.max(-1, Math.min(1, dotProduct(left, right) / denominator));
  return Math.acos(cosine) * (180 / Math.PI);
}

function assertDirection(vector: Vector3): void {
  if (vectorLength(vector) <= EPSILON) {
    throw new Error('Ein Richtungsvektor darf nicht der Nullvektor sein.');
  }
}

export function lineRelation(
  firstPoint: Vector3,
  firstDirection: Vector3,
  secondPoint: Vector3,
  secondDirection: Vector3,
): LineRelation {
  assertDirection(firstDirection);
  assertDirection(secondDirection);
  const displacement = subtractVectors(secondPoint, firstPoint);
  const normal = crossProduct(firstDirection, secondDirection);
  const normalSquared = dotProduct(normal, normal);

  if (normalSquared <= EPSILON * EPSILON) {
    return vectorLength(crossProduct(displacement, firstDirection)) <= EPSILON
      ? { kind: 'coincident' }
      : { kind: 'parallel' };
  }

  const firstParameter = dotProduct(crossProduct(displacement, secondDirection), normal) / normalSquared;
  const firstIntersection = addVectors(firstPoint, scaleVector(firstDirection, firstParameter));
  const secondParameter = dotProduct(subtractVectors(firstIntersection, secondPoint), secondDirection)
    / dotProduct(secondDirection, secondDirection);
  const secondIntersection = addVectors(secondPoint, scaleVector(secondDirection, secondParameter));

  if (vectorLength(subtractVectors(firstIntersection, secondIntersection)) > EPSILON) {
    return { kind: 'skew', firstPoint: firstIntersection, secondPoint: secondIntersection };
  }
  return {
    kind: 'intersection',
    point: scaleVector(addVectors(firstIntersection, secondIntersection), 0.5),
    firstParameter,
    secondParameter,
  };
}

export function intersectLinePlane(
  linePoint: Vector3,
  direction: Vector3,
  planePoint: Vector3,
  normal: Vector3,
): LinePlaneIntersection {
  assertDirection(direction);
  assertDirection(normal);
  const denominator = dotProduct(normal, direction);
  const numerator = dotProduct(normal, subtractVectors(planePoint, linePoint));
  const tolerance = EPSILON * vectorLength(normal) * vectorLength(direction);

  if (Math.abs(denominator) <= tolerance) {
    return Math.abs(numerator) <= EPSILON * vectorLength(normal)
      ? { kind: 'contained' }
      : { kind: 'parallel' };
  }

  const parameter = numerator / denominator;
  return {
    kind: 'point',
    point: addVectors(linePoint, scaleVector(direction, parameter)),
    parameter,
  };
}

export function planeEquation(point: Vector3, normal: Vector3): { coefficients: Vector3; constant: number } {
  assertDirection(normal);
  return { coefficients: normal, constant: dotProduct(point, normal) };
}
