export function distance3D(first, second) {
  return Math.hypot(second.x - first.x, second.y - first.y, second.z - first.z);
}

export function angle3D(first, vertex, second) {
  const u = { x: first.x - vertex.x, y: first.y - vertex.y, z: first.z - vertex.z };
  const v = { x: second.x - vertex.x, y: second.y - vertex.y, z: second.z - vertex.z };
  const length = Math.hypot(u.x, u.y, u.z) * Math.hypot(v.x, v.y, v.z);
  if (length < 1e-10) return 0;
  const cosine = Math.max(-1, Math.min(1, (u.x * v.x + u.y * v.y + u.z * v.z) / length));
  return Math.acos(cosine) * 180 / Math.PI;
}

export function triangleArea3D(a, b, c) {
  const u = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  const v = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z };
  const cross = {
    x: u.y * v.z - u.z * v.y,
    y: u.z * v.x - u.x * v.z,
    z: u.x * v.y - u.y * v.x,
  };
  return Math.hypot(cross.x, cross.y, cross.z) / 2;
}

export function solidVolume3D(solid, points) {
  if (solid.kind === 'polyhedron') {
    if (!Array.isArray(solid.faces) || solid.faces.length < 4 ||
        solid.faces.some((face) => !Array.isArray(face) || face.length < 3 ||
          face.some((index) => !Number.isInteger(index) || index < 0 || index >= points.length))) {
      throw new RangeError('Das Polyedernetz enthält ungültige Flächen.');
    }
    const edgeUse = new Map();
    solid.faces.forEach((face) => {
      if (new Set(face).size !== face.length) {
        throw new RangeError('Eine Polyederfläche enthält doppelte Eckpunkte.');
      }
      face.forEach((vertex, index) => {
        const next = face[(index + 1) % face.length];
        const key = vertex < next ? `${vertex}:${next}` : `${next}:${vertex}`;
        const edge = edgeUse.get(key) ?? { count: 0, direction: 0 };
        edge.count += 1;
        edge.direction += vertex < next ? 1 : -1;
        edgeUse.set(key, edge);
      });
    });
    if ([...edgeUse.values()].some((edge) => edge.count !== 2 || edge.direction !== 0)) {
      throw new RangeError('Das Polyedernetz muss geschlossen und konsistent orientiert sein.');
    }
    const triple = (a, b, c) =>
      a.x * (b.y * c.z - b.z * c.y) +
      a.y * (b.z * c.x - b.x * c.z) +
      a.z * (b.x * c.y - b.y * c.x);
    let volume = 0;
    solid.faces.forEach((face) => {
      const first = points[face[0]];
      for (let index = 1; index < face.length - 1; index++) {
        volume += triple(first, points[face[index]], points[face[index + 1]]) / 6;
      }
    });
    return Math.abs(volume);
  }
  const [a, b, c, d, e] = points;
  const subtract = (from, to) => ({ x: to.x - from.x, y: to.y - from.y, z: to.z - from.z });
  const dot = (u, v) => u.x * v.x + u.y * v.y + u.z * v.z;
  const cross = (u, v) => ({
    x: u.y * v.z - u.z * v.y,
    y: u.z * v.x - u.x * v.z,
    z: u.x * v.y - u.y * v.x,
  });
  if (solid.kind === 'cube' || solid.kind === 'cuboid') {
    const u = subtract(a, b);
    const v = subtract(a, c);
    const w = subtract(a, d);
    return Math.abs(dot(cross(u, v), w));
  }
  if (solid.kind === 'pyramid') {
    const base = triangleArea3D(a, b, c) + triangleArea3D(a, c, d);
    const height = Math.abs(dot(cross(subtract(a, b), subtract(a, c)), subtract(a, e))) /
      Math.hypot(...Object.values(cross(subtract(a, b), subtract(a, c))));
    return base * height / 3;
  }
  if (solid.kind === 'prism') {
    const base = triangleArea3D(a, b, c) + triangleArea3D(a, c, d);
    const height = Math.abs(dot(cross(subtract(a, b), subtract(a, c)), subtract(a, e))) /
      Math.hypot(...Object.values(cross(subtract(a, b), subtract(a, c))));
    return base * height;
  }
  if (solid.kind === 'cylinder') {
    const radius = distance3D(a, b);
    const height = distance3D(a, c);
    return Math.PI * radius * radius * height;
  }
  if (solid.kind === 'cone') {
    const radius = distance3D(a, b);
    const height = distance3D(a, c);
    return Math.PI * radius * radius * height / 3;
  }
  if (solid.kind === 'sphere') {
    const radius = distance3D(a, b);
    return 4 / 3 * Math.PI * radius * radius * radius;
  }
  return 0;
}
