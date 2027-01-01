import assert from 'node:assert/strict';
import test from 'node:test';
import {
  angleLines3D,
  anglePlaneNormal3D,
  circleCircleIntersections3D,
  planeIntersectionLine,
  planePolyhedronIntersection,
  lineLineDistance,
  pointLineDistance,
  pointPlaneDistance,
  sphereLineIntersections,
  spherePlaneCircle,
  sphereSphereIntersection,
} from './three-d-advanced.js';

test('measures point-line and point-plane distances', () => {
  assert.equal(pointLineDistance({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }), 1);
  assert.equal(pointPlaneDistance({ x: 1, y: 2, z: 5 }, { normal: { x: 0, y: 0, z: 1 }, d: 0 }), 5);
});

test('keeps 3D distances and angles scale-aware and rejects degenerate inputs', () => {
  assert.ok(Math.abs(pointLineDistance(
    { x: 0, y: 1e-20, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 1e-20, y: 0, z: 0 },
  ) - 1e-20) < 1e-32);
  assert.equal(pointPlaneDistance(
    { x: 0, y: 0, z: 5 }, { normal: { x: 0, y: 0, z: 1e-200 }, d: -2e-200 },
  ), 3);
  assert.ok(Math.abs(angleLines3D(
    { x: 1e-200, y: 0, z: 0 }, { x: 0, y: 1e-200, z: 0 },
  ) - 90) < 1e-12);
  assert.throws(() => pointLineDistance(
    { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 },
  ), /Geradenrichtung darf kein Nullvektor/);
  assert.throws(() => pointPlaneDistance(
    { x: 0, y: 0, z: 0 }, { normal: { x: 0, y: 0, z: 0 }, d: 1 },
  ), /Ebenennormale darf kein Nullvektor/);
  assert.throws(() => angleLines3D({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }), /Nullvektor/);
});

test('measures line and plane angles', () => {
  assert.equal(angleLines3D({ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }), 90);
  assert.equal(anglePlaneNormal3D({ x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: 1 }), 0);
});

test('finds a line-line plane intersection line', () => {
  const line = planeIntersectionLine(
    { normal: { x: 0, y: 0, z: 1 }, d: 0 },
    { normal: { x: 0, y: 1, z: 0 }, d: 0 },
  );
  assert.ok(line);
  assert.ok(Math.hypot(line.direction.x, line.direction.y, line.direction.z) > 0);
});

test('finds plane intersections independent of normal scale and pivot orientation', () => {
  const line = planeIntersectionLine(
    { normal: { x: 1e-200, y: 0, z: 0 }, d: -1e-200 },
    { normal: { x: 0, y: 1e200, z: 0 }, d: -2e200 },
  );
  assert.ok(line);
  assert.ok(Math.abs(line.point.x - 1) < 1e-12);
  assert.ok(Math.abs(line.point.y - 2) < 1e-12);
  assert.ok(Math.abs(line.point.z) < 1e-12);
  assert.ok(Math.abs(line.direction.x) < 1e-12);
  assert.ok(Math.abs(line.direction.y) < 1e-12);
  assert.ok(Math.abs(line.direction.z) - 1 < 1e-12);

  const verticalLine = planeIntersectionLine(
    { normal: { x: 0, y: 0, z: 1 }, d: -3 },
    { normal: { x: 0, y: 1, z: 0 }, d: 2 },
  );
  assert.ok(verticalLine);
  assert.ok(Math.abs(verticalLine.point.y + 2) < 1e-12);
  assert.ok(Math.abs(verticalLine.point.z - 3) < 1e-12);
  assert.throws(() => planeIntersectionLine(
    { normal: { x: 0, y: 0, z: 0 }, d: 1 },
    { normal: { x: 1, y: 0, z: 0 }, d: 2 },
  ), /Ebenennormalen dürfen keine Nullvektoren sein/);
});

test('intersects sphere with line and plane', () => {
  const sphere = { center: { x: 0, y: 0, z: 0 }, radius: 2 };
  assert.equal(sphereLineIntersections(sphere, { x: -3, y: 0, z: 0 }, { x: 3, y: 0, z: 0 }).length, 2);
  const circle = spherePlaneCircle(sphere, { normal: { x: 0, y: 0, z: 1 }, d: -1 });
  assert.ok(circle);
  assert.ok(Math.abs(circle.radius - Math.sqrt(3)) < 1e-12);
});

test('intersects spheres in a circle, tangent, disjoint, and coincident cases', () => {
  const first = { center: { x: 0, y: 0, z: 0 }, radius: 2 };
  const crossing = sphereSphereIntersection(first, {
    center: { x: 2, y: 0, z: 0 }, radius: 2,
  });
  assert.equal(crossing.kind, 'circle');
  assert.ok(Math.abs(crossing.radius - Math.sqrt(3)) < 1e-12);
  assert.equal(sphereSphereIntersection(first, {
    center: { x: 4, y: 0, z: 0 }, radius: 2,
  }).radius, 0);
  assert.equal(sphereSphereIntersection(first, {
    center: { x: 5, y: 0, z: 0 }, radius: 2,
  }), null);
  assert.equal(sphereSphereIntersection(first, first).kind, 'coincident');
});

test('keeps sphere intersections scale-aware for small and translated geometry', () => {
  const tinySphere = { center: { x: 0, y: 0, z: 0 }, radius: 1e-6 };
  assert.equal(sphereLineIntersections(
    tinySphere, { x: -2e-6, y: 0, z: 0 }, { x: 2e-6, y: 0, z: 0 },
  ).length, 2);
  assert.equal(spherePlaneCircle(tinySphere, {
    normal: { x: 0, y: 0, z: 1 }, d: -(1e-6 + 1e-10),
  }), null);
  assert.equal(sphereSphereIntersection(tinySphere, {
    center: { x: 2e-6 + 1e-10, y: 0, z: 0 }, radius: 1e-6,
  }), null);
  assert.equal(spherePlaneCircle(
    { center: { x: 1e9, y: 0, z: 0 }, radius: 1 },
    { normal: { x: 1, y: 0, z: 0 }, d: -(1e9 + 1.001) },
  ), null);
});

test('intersects coplanar 3D circles', () => {
  const intersections = circleCircleIntersections3D(
    { center: { x: 0, y: 0, z: 0 }, radius: 2, normal: { x: 0, y: 0, z: 1 } },
    { center: { x: 2, y: 0, z: 0 }, radius: 2, normal: { x: 0, y: 0, z: -1 } },
  );
  assert.equal(intersections.length, 2);
  assert.ok(intersections.every((point) => Math.abs(point.x - 1) < 1e-12));
  assert.deepEqual(circleCircleIntersections3D(
    { center: { x: 0, y: 0, z: 0 }, radius: 1, normal: { x: 0, y: 0, z: 1 } },
    { center: { x: 0, y: 0, z: 3 }, radius: 1, normal: { x: 0, y: 0, z: 1 } },
  ), []);
});

test('finds and orders a plane cut through a cuboid mesh', () => {
  const vertices = [
    { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 },
    { x: 1, y: 1, z: 0 }, { x: 0, y: 1, z: 0 },
    { x: 0, y: 0, z: 1 }, { x: 1, y: 0, z: 1 },
    { x: 1, y: 1, z: 1 }, { x: 0, y: 1, z: 1 },
  ];
  const edges = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
  const cut = planePolyhedronIntersection(vertices, edges, {
    normal: { x: 0, y: 0, z: 1 }, d: -0.5,
  });
  assert.equal(cut.length, 4);
  assert.ok(cut.every((point) => Math.abs(point.z - 0.5) < 1e-12));
});

test('rejects malformed polyhedron intersections', () => {
  assert.throws(() => planePolyhedronIntersection([], [], {
    normal: { x: 0, y: 0, z: 0 }, d: 0,
  }), /gültige Eckpunkte/);
  assert.throws(() => planePolyhedronIntersection([{ x: 0, y: 0, z: 0 }], [[0, 1]], {
    normal: { x: 0, y: 0, z: 1 }, d: 0,
  }), /ungültige Eckpunkte/);
});
