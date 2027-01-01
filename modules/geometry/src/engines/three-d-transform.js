export function translatePoint(point, vector) {
  return { x: point.x + vector.x, y: point.y + vector.y, z: point.z + vector.z };
}

export function rotatePoint(point, axisFrom, axisTo, angle) {
  const axis = {
    x: axisTo.x - axisFrom.x,
    y: axisTo.y - axisFrom.y,
    z: axisTo.z - axisFrom.z,
  };
  const length = Math.hypot(axis.x, axis.y, axis.z);
  if (length < 1e-10) throw new RangeError('Die Rotationsachse braucht zwei verschiedene Punkte.');
  const u = { x: axis.x / length, y: axis.y / length, z: axis.z / length };
  const offset = { x: point.x - axisFrom.x, y: point.y - axisFrom.y, z: point.z - axisFrom.z };
  const dot = offset.x * u.x + offset.y * u.y + offset.z * u.z;
  const projection = { x: u.x * dot, y: u.y * dot, z: u.z * dot };
  const perpendicular = { x: offset.x - projection.x, y: offset.y - projection.y, z: offset.z - projection.z };
  const cross = {
    x: u.y * perpendicular.z - u.z * perpendicular.y,
    y: u.z * perpendicular.x - u.x * perpendicular.z,
    z: u.x * perpendicular.y - u.y * perpendicular.x,
  };
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const rotated = {
    x: perpendicular.x * cosine + cross.x * sine,
    y: perpendicular.y * cosine + cross.y * sine,
    z: perpendicular.z * cosine + cross.z * sine,
  };
  return {
    x: axisFrom.x + projection.x + rotated.x,
    y: axisFrom.y + projection.y + rotated.y,
    z: axisFrom.z + projection.z + rotated.z,
  };
}

export function reflectPoint(point, planePoint, normal) {
  const length = Math.hypot(normal.x, normal.y, normal.z);
  if (length < 1e-10) throw new RangeError('Die Spiegelebene braucht eine gültige Normalenrichtung.');
  const unit = { x: normal.x / length, y: normal.y / length, z: normal.z / length };
  const offset = { x: point.x - planePoint.x, y: point.y - planePoint.y, z: point.z - planePoint.z };
  const distance = offset.x * unit.x + offset.y * unit.y + offset.z * unit.z;
  return {
    x: point.x - 2 * distance * unit.x,
    y: point.y - 2 * distance * unit.y,
    z: point.z - 2 * distance * unit.z,
  };
}

export function scalePoint(point, factor) {
  return { x: point.x * factor, y: point.y * factor, z: point.z * factor };
}
