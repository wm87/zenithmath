import * as THREE from 'three';
import { Brush, Evaluator, SUBTRACTION, ADDITION, INTERSECTION } from 'three-bvh-csg';

export function meshGeometryFromVertices(vertices, faces) {
  const positions = [];
  faces.forEach((face) => {
    if (face.length < 3) return;
    const origin = vertices[face[0]];
    const first = new THREE.Vector3(
      vertices[face[1]].x - origin.x,
      vertices[face[1]].y - origin.y,
      vertices[face[1]].z - origin.z,
    );
    const second = new THREE.Vector3(
      vertices[face[2]].x - origin.x,
      vertices[face[2]].y - origin.y,
      vertices[face[2]].z - origin.z,
    );
    const normal = first.clone().cross(second);
    if (normal.lengthSq() < 1e-16) return;
    for (let index = 1; index < face.length - 1; index++) {
      [0, index, index + 1].forEach((offset) => {
        const vertex = vertices[face[offset]];
        positions.push(vertex.x, vertex.y, vertex.z);
      });
    }
  });
  if (!positions.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  const position = geometry.getAttribute('position');
  const uv = new Float32Array(position.count * 2);
  for (let index = 0; index < position.count; index++) {
    uv[index * 2] = position.getX(index);
    uv[index * 2 + 1] = position.getY(index);
  }
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex([...Array(position.count).keys()]);
  return geometry;
}

export function booleanSolidMeshes(first, second, operation) {
  if (!first?.vertices || !second?.vertices) throw new RangeError('Zwei gültige 3D-Körper sind erforderlich.');
  const firstGeometry = meshGeometryFromVertices(first.vertices, first.faces);
  const secondGeometry = meshGeometryFromVertices(second.vertices, second.faces);
  if (!firstGeometry || !secondGeometry) throw new RangeError('Die 3D-Körper enthalten kein gültiges Mesh.');
  const evaluator = new Evaluator();
  evaluator.useGroups = false;
  const firstBrush = new Brush(firstGeometry);
  const secondBrush = new Brush(secondGeometry);
  firstBrush.updateMatrixWorld();
  secondBrush.updateMatrixWorld();
  const operationMap = {
    union: ADDITION,
    subtract: SUBTRACTION,
    intersect: INTERSECTION,
  };
  const mode = operationMap[operation];
  if (mode === undefined) throw new RangeError('Unbekannte Boolesche 3D-Operation.');
  const result = evaluator.evaluate(firstBrush, secondBrush, mode);
  result.geometry.deleteAttribute('normal');
  result.geometry.computeVertexNormals();
  const position = result.geometry.getAttribute('position');
  if (position?.count === 0 && operation === 'intersect') {
    const min = (points, axis) => Math.min(...points.map((point) => point[axis]));
    const max = (points, axis) => Math.max(...points.map((point) => point[axis]));
    const overlapMin = {
      x: Math.max(min(first.vertices, 'x'), min(second.vertices, 'x')),
      y: Math.max(min(first.vertices, 'y'), min(second.vertices, 'y')),
      z: Math.max(min(first.vertices, 'z'), min(second.vertices, 'z')),
    };
    const overlapMax = {
      x: Math.min(max(first.vertices, 'x'), max(second.vertices, 'x')),
      y: Math.min(max(first.vertices, 'y'), max(second.vertices, 'y')),
      z: Math.min(max(first.vertices, 'z'), max(second.vertices, 'z')),
    };
    if (overlapMin.x <= overlapMax.x && overlapMin.y <= overlapMax.y && overlapMin.z <= overlapMax.z) {
      const vertices = [
        { x: overlapMin.x, y: overlapMin.y, z: overlapMin.z },
        { x: overlapMax.x, y: overlapMin.y, z: overlapMin.z },
        { x: overlapMax.x, y: overlapMax.y, z: overlapMin.z },
        { x: overlapMin.x, y: overlapMax.y, z: overlapMin.z },
        { x: overlapMin.x, y: overlapMin.y, z: overlapMax.z },
        { x: overlapMax.x, y: overlapMin.y, z: overlapMax.z },
        { x: overlapMax.x, y: overlapMax.y, z: overlapMax.z },
        { x: overlapMin.x, y: overlapMax.y, z: overlapMax.z },
      ];
      const faces = [
        [0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1],
        [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0],
      ];
      firstGeometry.dispose();
      secondGeometry.dispose();
      result.geometry.dispose();
      return { vertices, faces };
    }
  }
  const vertices = [];
  const vertexMap = new Map();
  for (let index = 0; index < position.count; index++) {
    const key = [
      position.getX(index).toFixed(6),
      position.getY(index).toFixed(6),
      position.getZ(index).toFixed(6),
    ].join(':');
    if (!vertexMap.has(key)) {
      vertexMap.set(key, vertices.length);
      vertices.push({
        x: position.getX(index),
        y: position.getY(index),
        z: position.getZ(index),
      });
    }
  }
  const faces = [];
  const index = result.geometry.index;
  if (index) {
    for (let offset = 0; offset < index.count; offset += 3) {
      const ids = [0, 1, 2].map((step) => {
        const vertexIndex = index.getX(offset + step);
        const key = [
          position.getX(vertexIndex).toFixed(6),
          position.getY(vertexIndex).toFixed(6),
          position.getZ(vertexIndex).toFixed(6),
        ].join(':');
        return vertexMap.get(key);
      });
      if (new Set(ids).size === 3) faces.push(ids);
    }
  } else {
    for (let offset = 0; offset < position.count; offset += 3) {
      const ids = [0, 1, 2].map((step) => {
        const vertexIndex = offset + step;
        const key = [
          position.getX(vertexIndex).toFixed(6),
          position.getY(vertexIndex).toFixed(6),
          position.getZ(vertexIndex).toFixed(6),
        ].join(':');
        return vertexMap.get(key);
      });
      if (new Set(ids).size === 3) faces.push(ids);
    }
  }
  firstGeometry.dispose();
  secondGeometry.dispose();
  result.geometry.dispose();
  return { vertices, faces };
}
