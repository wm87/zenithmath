import assert from 'node:assert/strict';
import test from 'node:test';
import { booleanSolidMeshes, meshGeometryFromVertices } from './three-d-csg.js';

const cuboid = (min, max) => {
  const [x1, y1, z1] = min;
  const [x2, y2, z2] = max;
  return {
    vertices: [
      { x: x1, y: y1, z: z1 }, { x: x2, y: y1, z: z1 },
      { x: x2, y: y2, z: z1 }, { x: x1, y: y2, z: z1 },
      { x: x1, y: y1, z: z2 }, { x: x2, y: y1, z: z2 },
      { x: x2, y: y2, z: z2 }, { x: x1, y: y2, z: z2 },
    ],
    faces: [
      [0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1],
      [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0],
    ],
  };
};

test('creates indexed geometries from closed polyhedron meshes', () => {
  const geometry = meshGeometryFromVertices(...[
    cuboid([0, 0, 0], [1, 1, 1]).vertices,
    cuboid([0, 0, 0], [1, 1, 1]).faces,
  ]);
  assert.ok(geometry);
  assert.ok(geometry.getAttribute('position').count >= 12);
  geometry.dispose();
});

test('computes union, intersection and subtraction meshes', () => {
  const first = cuboid([0, 0, 0], [2, 2, 2]);
  const second = cuboid([1, 1, 1], [3, 3, 3]);

  for (const operation of ['union', 'subtract', 'intersect']) {
    const result = booleanSolidMeshes(first, second, operation);
    assert.ok(result.vertices.length >= 3);
    assert.ok(result.faces.length >= 4);
  }
});
