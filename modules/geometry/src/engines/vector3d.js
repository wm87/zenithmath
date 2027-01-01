export function normalizePoint3D(point) {
  if (!point || !['x', 'y', 'z'].every((key) => Number.isFinite(point[key])) ||
    ['x', 'y', 'z'].some((key) => Math.abs(point[key]) > 1000)) {
    throw new RangeError('Ein 3D-Punkt braucht gültige Koordinaten zwischen −1000 und 1000.');
  }
  return { x: point.x, y: point.y, z: point.z };
}

export function projectPoint3D(point, camera, range, width, height) {
  const rotatedX = point.x * Math.cos(camera.azimuth) - point.y * Math.sin(camera.azimuth);
  const rotatedY = point.x * Math.sin(camera.azimuth) + point.y * Math.cos(camera.azimuth);
  const vertical = rotatedY * Math.sin(camera.elevation) + point.z * Math.cos(camera.elevation);
  const depth = rotatedY * Math.cos(camera.elevation) - point.z * Math.sin(camera.elevation);
  const scale = Math.min(width, height) / (range * 2.5) * camera.zoom;
  return { x: width / 2 + rotatedX * scale, y: height / 2 - vertical * scale, depth };
}

export function addVector3D(first, second) {
  return { x: first.x + second.x, y: first.y + second.y, z: first.z + second.z };
}

export function subtractVector3D(first, second) {
  return { x: first.x - second.x, y: first.y - second.y, z: first.z - second.z };
}

export function dotVector3D(first, second) {
  return first.x * second.x + first.y * second.y + first.z * second.z;
}

export function crossVector3D(first, second) {
  return {
    x: first.y * second.z - first.z * second.y,
    y: first.z * second.x - first.x * second.z,
    z: first.x * second.y - first.y * second.x,
  };
}

export function lengthVector3D(vector) {
  return Math.hypot(vector.x, vector.y, vector.z);
}

export function unitVector3D(vector) {
  const length = lengthVector3D(vector);
  if (length < 1e-10) throw new RangeError('Der Nullvektor hat keine Einheitsrichtung.');
  return { x: vector.x / length, y: vector.y / length, z: vector.z / length };
}

export function planeFromThreePoints(a, b, c) {
  const first = subtractVector3D(b, a);
  const second = subtractVector3D(c, a);
  const normal = crossVector3D(first, second);
  if (lengthVector3D(normal) < 1e-10) throw new RangeError('Die drei Punkte dürfen nicht kollinear sein.');
  const d = -(normal.x * a.x + normal.y * a.y + normal.z * a.z);
  return { normal, d, parameterPoint: a };
}

export function planeDistancePoint3D(plane, point) {
  const numerator = plane.normal.x * point.x + plane.normal.y * point.y +
    plane.normal.z * point.z + plane.d;
  const length = lengthVector3D(plane.normal);
  return Math.abs(numerator) / length;
}

export function linePlaneIntersection(lineFrom, lineTo, plane) {
  const direction = subtractVector3D(lineTo, lineFrom);
  const denominator = dotVector3D(direction, plane.normal);
  if (Math.abs(denominator) < 1e-10) return null;
  const numerator = -(plane.normal.x * lineFrom.x + plane.normal.y * lineFrom.y +
    plane.normal.z * lineFrom.z + plane.d);
  const t = numerator / denominator;
  return {
    x: lineFrom.x + t * direction.x,
    y: lineFrom.y + t * direction.y,
    z: lineFrom.z + t * direction.z,
  };
}
