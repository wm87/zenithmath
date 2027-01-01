import { Vector3, Vector4 } from 'three';
import { NURBSCurve } from 'three/examples/jsm/curves/NURBSCurve.js';
import { NURBSSurface } from 'three/examples/jsm/curves/NURBSSurface.js';

export function cubicBezierPoint(a, b, c, d, t) {
  const u = 1 - t;
  return {
    x: u ** 3 * a.x + 3 * u ** 2 * t * b.x + 3 * u * t ** 2 * c.x + t ** 3 * d.x,
    y: u ** 3 * a.y + 3 * u ** 2 * t * b.y + 3 * u * t ** 2 * c.y + t ** 3 * d.y,
    z: u ** 3 * a.z + 3 * u ** 2 * t * b.z + 3 * u * t ** 2 * c.z + t ** 3 * d.z,
  };
}

export function cubicBezierGrid(controlPoints, divisions = 24) {
  if (!Array.isArray(controlPoints) || controlPoints.length !== 4) {
    throw new RangeError('Eine kubische Bezierkurve braucht vier Kontrollpunkte.');
  }
  if (controlPoints.some((point) => !point ||
    !['x', 'y', 'z'].every((axis) => Number.isFinite(point[axis])))) {
    throw new RangeError('Bezier-Kontrollpunkte sind ungültig.');
  }
  return Array.from({ length: divisions + 1 }, (_, index) =>
    cubicBezierPoint(...controlPoints, index / divisions));
}

export function tensorBezierSurface(controlGrid, uDivisions = 20, vDivisions = 20) {
  if (!Array.isArray(controlGrid) || controlGrid.length !== 4 ||
    controlGrid.some((row) => !Array.isArray(row) || row.length !== 4)) {
    throw new RangeError('Eine Bezier-Fläche braucht ein 4×4-Kontrollnetz.');
  }
  if (controlGrid.flat().some((point) => !point ||
    !['x', 'y', 'z'].every((axis) => Number.isFinite(point[axis])))) {
    throw new RangeError('Bezier-Flächenpunkte sind ungültig.');
  }
  const vertices = [];
  const indices = [];
  const bernstein = (t) => [
    (1 - t) ** 3,
    3 * (1 - t) ** 2 * t,
    3 * (1 - t) * t ** 2,
    t ** 3,
  ];
  for (let vIndex = 0; vIndex <= vDivisions; vIndex++) {
    const v = vIndex / vDivisions;
    const vWeights = bernstein(v);
    for (let uIndex = 0; uIndex <= uDivisions; uIndex++) {
      const u = uIndex / uDivisions;
      const uWeights = bernstein(u);
      const point = { x: 0, y: 0, z: 0 };
      for (let row = 0; row < 4; row++) {
        for (let column = 0; column < 4; column++) {
          const weight = uWeights[column] * vWeights[row];
          point.x += controlGrid[row][column].x * weight;
          point.y += controlGrid[row][column].y * weight;
          point.z += controlGrid[row][column].z * weight;
        }
      }
      vertices.push(point);
    }
  }
  for (let v = 0; v < vDivisions; v++) {
    for (let u = 0; u < uDivisions; u++) {
      const a = v * (uDivisions + 1) + u;
      const b = a + 1;
      const c = (v + 1) * (uDivisions + 1) + u;
      const d = c + 1;
      indices.push([a, b, d], [a, d, c]);
    }
  }
  return { vertices, indices };
}

export function createNurbsCurve(controlPoints, degree = 3, weights = null) {
  if (!Array.isArray(controlPoints) || controlPoints.length < degree + 1) {
    throw new RangeError(`Eine NURBS-Kurve braucht mindestens ${degree + 1} Kontrollpunkte.`);
  }
  if (controlPoints.some((point) => !point ||
    !['x', 'y', 'z'].every((axis) => Number.isFinite(point[axis])))) {
    throw new RangeError('NURBS-Kontrollpunkte sind ungültig.');
  }
  const count = controlPoints.length;
  const knotCount = count + degree + 1;
  const knots = Array.from({ length: knotCount }, (_, index) => {
    if (index <= degree) return 0;
    if (index >= knotCount - degree - 1) return 1;
    return (index - degree) / (knotCount - 2 * degree - 1);
  });
  return { controlPoints, degree, knots, weights: weights ?? controlPoints.map(() => 1) };
}

export function sampleNurbsCurve(definition, divisions = 32) {
  const knots = definition.knots;
  const controlPoints = definition.controlPoints.map((point, index) =>
    new Vector4(point.x, point.y, point.z, definition.weights[index] ?? 1));
  const curve = new NURBSCurve(definition.degree, knots, controlPoints);
  return Array.from({ length: divisions + 1 }, (_, index) =>
    curve.getPoint(index / divisions).toArray());
}

export function createNurbsSurface(controlGrid, degree1 = 3, degree2 = 3, weights = null) {
  if (!Array.isArray(controlGrid) || controlGrid.length < degree1 + 1 ||
    controlGrid.some((row) => !Array.isArray(row) || row.length < degree2 + 1)) {
    throw new RangeError('Das NURBS-Kontrollnetz ist zu klein.');
  }
  if (controlGrid.flat().some((point) => !point ||
    !['x', 'y', 'z'].every((axis) => Number.isFinite(point[axis])))) {
    throw new RangeError('NURBS-Flächenpunkte sind ungültig.');
  }
  const count1 = controlGrid.length;
  const count2 = controlGrid[0].length;
  const knotsFor = (count, degree) => {
    const knotCount = count + degree + 1;
    return Array.from({ length: knotCount }, (_, index) => {
      if (index <= degree) return 0;
      if (index >= knotCount - degree - 1) return 1;
      return (index - degree) / (knotCount - 2 * degree - 1);
    });
  };
  const controlPoints = controlGrid.map((row) =>
    row.map((point) => ({
      x: point.x,
      y: point.y,
      z: point.z,
      w: weights?.[point.id] ?? point.w ?? 1,
    })));
  const surface = new NURBSSurface(
    degree1,
    degree2,
    knotsFor(count1, degree1),
    knotsFor(count2, degree2),
    controlPoints,
  );
  return { controlGrid, controlPoints, degree1, degree2, surface };
}

export function sampleNurbsSurface(definition, uDivisions = 20, vDivisions = 20) {
  const vertices = [];
  const indices = [];
  for (let vIndex = 0; vIndex <= vDivisions; vIndex++) {
    for (let uIndex = 0; uIndex <= uDivisions; uIndex++) {
      const target = new Vector3();
      definition.surface.getPoint(uIndex / uDivisions, vIndex / vDivisions, target);
      vertices.push({ x: target.x, y: target.y, z: target.z });
    }
  }
  for (let v = 0; v < vDivisions; v++) {
    for (let u = 0; u < uDivisions; u++) {
      const a = v * (uDivisions + 1) + u;
      const b = a + 1;
      const c = (v + 1) * (uDivisions + 1) + u;
      const d = c + 1;
      indices.push([a, b, d], [a, d, c]);
    }
  }
  return { vertices, indices };
}
