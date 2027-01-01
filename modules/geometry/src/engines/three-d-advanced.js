function lengthTolerance(scale, coordinates = []) {
  const coordinateScale = Math.max(...coordinates.map(Math.abs), Number.MIN_VALUE);
  return Number.EPSILON * 64 * Math.max(Math.abs(scale), coordinateScale, Number.MIN_VALUE);
}

function finiteVector(vector, name) {
  if (!vector || ![vector.x, vector.y, vector.z].every(Number.isFinite)) {
    throw new RangeError(`${name} muss drei endliche Koordinaten enthalten.`);
  }
  return vector;
}

function unitVector(vector, name) {
  finiteVector(vector, name);
  const scale = Math.max(Math.abs(vector.x), Math.abs(vector.y), Math.abs(vector.z));
  if (scale === 0) throw new RangeError(`${name} darf kein Nullvektor sein.`);
  const scaled = { x: vector.x / scale, y: vector.y / scale, z: vector.z / scale };
  const length = Math.hypot(scaled.x, scaled.y, scaled.z);
  return { x: scaled.x / length, y: scaled.y / length, z: scaled.z / length };
}

function finiteResult(value, name) {
  if (!Number.isFinite(value)) throw new RangeError(`${name} ist numerisch nicht darstellbar.`);
  return value;
}

export function pointLineDistance(point, lineFrom, lineTo) {
  finiteVector(point, 'Der Punkt');
  finiteVector(lineFrom, 'Der Linienanfang');
  finiteVector(lineTo, 'Das Linienende');
  const u = unitVector({
    x: lineTo.x - lineFrom.x, y: lineTo.y - lineFrom.y, z: lineTo.z - lineFrom.z,
  }, 'Die Geradenrichtung');
  const v = {
    x: point.x - lineFrom.x, y: point.y - lineFrom.y, z: point.z - lineFrom.z,
  };
  finiteVector(v, 'Der Punktabstand');
  const cross = {
    x: u.y * v.z - u.z * v.y,
    y: u.z * v.x - u.x * v.z,
    z: u.x * v.y - u.y * v.x,
  };
  return finiteResult(Math.hypot(cross.x, cross.y, cross.z), 'Der Punkt-Geraden-Abstand');
}

export function lineLineDistance(firstFrom, firstTo, secondFrom, secondTo) {
  finiteVector(firstFrom, 'Der Anfang der ersten Geraden');
  finiteVector(firstTo, 'Das Ende der ersten Geraden');
  finiteVector(secondFrom, 'Der Anfang der zweiten Geraden');
  finiteVector(secondTo, 'Das Ende der zweiten Geraden');
  const u = unitVector({
    x: firstTo.x - firstFrom.x, y: firstTo.y - firstFrom.y, z: firstTo.z - firstFrom.z,
  }, 'Die Richtung der ersten Geraden');
  const v = unitVector({
    x: secondTo.x - secondFrom.x, y: secondTo.y - secondFrom.y, z: secondTo.z - secondFrom.z,
  }, 'Die Richtung der zweiten Geraden');
  const w = {
    x: firstFrom.x - secondFrom.x, y: firstFrom.y - secondFrom.y, z: firstFrom.z - secondFrom.z,
  };
  finiteVector(w, 'Der Abstand der Geraden');
  const cross = {
    x: u.y * v.z - u.z * v.y,
    y: u.z * v.x - u.x * v.z,
    z: u.x * v.y - u.y * v.x,
  };
  const crossLength = Math.hypot(cross.x, cross.y, cross.z);
  if (crossLength <= Number.EPSILON * 64) {
    return pointLineDistance(secondFrom, firstFrom, firstTo);
  }
  return finiteResult(Math.abs(w.x * cross.x + w.y * cross.y + w.z * cross.z) / crossLength,
    'Der Abstand der Geraden');
}

export function pointPlaneDistance(point, plane) {
  finiteVector(point, 'Der Punkt');
  finiteVector(plane?.normal, 'Die Ebenennormale');
  if (!Number.isFinite(plane.d)) throw new RangeError('Der Ebenenparameter muss endlich sein.');
  const normalScale = Math.max(Math.abs(plane.normal.x), Math.abs(plane.normal.y), Math.abs(plane.normal.z));
  if (normalScale === 0) throw new RangeError('Die Ebenennormale darf kein Nullvektor sein.');
  const normal = {
    x: plane.normal.x / normalScale, y: plane.normal.y / normalScale, z: plane.normal.z / normalScale,
  };
  const normalLength = Math.hypot(normal.x, normal.y, normal.z);
  const normalizedD = plane.d / normalScale / normalLength;
  const signedDistance = (normal.x / normalLength) * point.x +
    (normal.y / normalLength) * point.y +
    (normal.z / normalLength) * point.z + normalizedD;
  return finiteResult(Math.abs(signedDistance), 'Der Punkt-Ebenen-Abstand');
}

export function angleLines3D(first, second) {
  const u = unitVector(first, 'Der erste Richtungsvektor');
  const v = unitVector(second, 'Der zweite Richtungsvektor');
  const dot = u.x * v.x + u.y * v.y + u.z * v.z;
  return Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI;
}

export function anglePlaneNormal3D(direction, normal) {
  const unitDirection = unitVector(direction, 'Der Richtungsvektor');
  const unitNormal = unitVector(normal, 'Die Ebenennormale');
  const dot = unitDirection.x * unitNormal.x + unitDirection.y * unitNormal.y + unitDirection.z * unitNormal.z;
  const radians = Math.acos(Math.max(-1, Math.min(1, Math.abs(dot))));
  return radians * 180 / Math.PI;
}

export function planeIntersectionLine(first, second) {
  if (!Number.isFinite(first?.d) || !Number.isFinite(second?.d)) {
    throw new RangeError('Ebenen benötigen endliche Ebenenparameter.');
  }
  const firstScale = Math.max(Math.abs(first.normal?.x ?? 0), Math.abs(first.normal?.y ?? 0),
    Math.abs(first.normal?.z ?? 0));
  const secondScale = Math.max(Math.abs(second.normal?.x ?? 0), Math.abs(second.normal?.y ?? 0),
    Math.abs(second.normal?.z ?? 0));
  if (firstScale === 0 || secondScale === 0) throw new RangeError('Ebenennormalen dürfen keine Nullvektoren sein.');
  const firstNormal = unitVector({
    x: first.normal.x / firstScale, y: first.normal.y / firstScale, z: first.normal.z / firstScale,
  }, 'Die erste Ebenennormale');
  const secondNormal = unitVector({
    x: second.normal.x / secondScale, y: second.normal.y / secondScale, z: second.normal.z / secondScale,
  }, 'Die zweite Ebenennormale');
  const firstOffset = finiteResult(first.d / firstScale / Math.hypot(
    first.normal.x / firstScale, first.normal.y / firstScale, first.normal.z / firstScale,
  ), 'Der erste Ebenenoffset');
  const secondOffset = finiteResult(second.d / secondScale / Math.hypot(
    second.normal.x / secondScale, second.normal.y / secondScale, second.normal.z / secondScale,
  ), 'Der zweite Ebenenoffset');
  const direction = {
    x: firstNormal.y * secondNormal.z - firstNormal.z * secondNormal.y,
    y: firstNormal.z * secondNormal.x - firstNormal.x * secondNormal.z,
    z: firstNormal.x * secondNormal.y - firstNormal.y * secondNormal.x,
  };
  const directionLength = Math.hypot(direction.x, direction.y, direction.z);
  if (directionLength <= Number.EPSILON * 64) return null;
  const firstCrossDirection = {
    x: firstNormal.y * direction.z - firstNormal.z * direction.y,
    y: firstNormal.z * direction.x - firstNormal.x * direction.z,
    z: firstNormal.x * direction.y - firstNormal.y * direction.x,
  };
  const directionCrossSecond = {
    x: direction.y * secondNormal.z - direction.z * secondNormal.y,
    y: direction.z * secondNormal.x - direction.x * secondNormal.z,
    z: direction.x * secondNormal.y - direction.y * secondNormal.x,
  };
  const denominator = directionLength * directionLength;
  const point = {
    x: (firstOffset * directionCrossSecond.x + secondOffset * firstCrossDirection.x) / denominator,
    y: (firstOffset * directionCrossSecond.y + secondOffset * firstCrossDirection.y) / denominator,
    z: (firstOffset * directionCrossSecond.z + secondOffset * firstCrossDirection.z) / denominator,
  };
  finiteVector(point, 'Der Ebenenschnittpunkt');
  return {
    point,
    direction: {
      x: direction.x / directionLength,
      y: direction.y / directionLength,
      z: direction.z / directionLength,
    },
  };
}

export function sphereLineIntersections(sphere, lineFrom, lineTo) {
  const center = sphere.center;
  const radius = sphere.radius;
  const direction = {
    x: lineTo.x - lineFrom.x,
    y: lineTo.y - lineFrom.y,
    z: lineTo.z - lineFrom.z,
  };
  const offset = {
    x: lineFrom.x - center.x,
    y: lineFrom.y - center.y,
    z: lineFrom.z - center.z,
  };
  const a = direction.x * direction.x + direction.y * direction.y + direction.z * direction.z;
  const directionLength = Math.sqrt(a);
  const coordinateValues = [
    lineFrom.x, lineFrom.y, lineFrom.z, lineTo.x, lineTo.y, lineTo.z,
    center.x, center.y, center.z, radius,
  ];
  if (directionLength <= lengthTolerance(directionLength, coordinateValues)) return [];
  const b = 2 * (offset.x * direction.x + offset.y * direction.y + offset.z * direction.z);
  const c = offset.x * offset.x + offset.y * offset.y + offset.z * offset.z - radius * radius;
  const discriminant = b * b - 4 * a * c;
  const discriminantTolerance = Number.EPSILON * 64 *
    Math.max(Math.abs(b * b), Math.abs(4 * a * c), Number.MIN_VALUE);
  if (discriminant < -discriminantTolerance) return [];
  const root = Math.sqrt(Math.max(0, discriminant));
  const parameters = root <= Math.sqrt(discriminantTolerance)
    ? [-b / (2 * a)]
    : [(-b - root) / (2 * a), (-b + root) / (2 * a)];
  return parameters.map((t) => ({
    x: lineFrom.x + t * direction.x,
    y: lineFrom.y + t * direction.y,
    z: lineFrom.z + t * direction.z,
  }));
}

export function spherePlaneCircle(sphere, plane) {
  const normalLength = Math.hypot(plane.normal.x, plane.normal.y, plane.normal.z);
  if (normalLength < 1e-10) return null;
  const normal = {
    x: plane.normal.x / normalLength,
    y: plane.normal.y / normalLength,
    z: plane.normal.z / normalLength,
  };
  const signedDistance = (plane.normal.x * sphere.center.x +
    plane.normal.y * sphere.center.y +
    plane.normal.z * sphere.center.z + plane.d) / normalLength;
  const distance = Math.abs(signedDistance);
  const tolerance = lengthTolerance(distance, [
    sphere.radius, sphere.center.x, sphere.center.y, sphere.center.z,
    plane.d / normalLength,
  ]);
  if (distance > sphere.radius + tolerance) return null;
  const radius = Math.sqrt(Math.max(0, sphere.radius * sphere.radius - distance * distance));
  return {
    center: {
      x: sphere.center.x - normal.x * signedDistance,
      y: sphere.center.y - normal.y * signedDistance,
      z: sphere.center.z - normal.z * signedDistance,
    },
    radius,
    normal,
  };
}

export function sphereSphereIntersection(first, second) {
  const delta = {
    x: second.center.x - first.center.x,
    y: second.center.y - first.center.y,
    z: second.center.z - first.center.z,
  };
  const distance = Math.hypot(delta.x, delta.y, delta.z);
  const tolerance = lengthTolerance(distance, [
    first.radius, second.radius,
    first.center.x, first.center.y, first.center.z,
    second.center.x, second.center.y, second.center.z,
  ]);
  if (distance <= tolerance) {
    const radiusTolerance = lengthTolerance(first.radius - second.radius, [first.radius, second.radius]);
    return Math.abs(first.radius - second.radius) <= radiusTolerance ? { kind: 'coincident' } : null;
  }
  if (distance > first.radius + second.radius + tolerance ||
      distance < Math.abs(first.radius - second.radius) - tolerance) return null;
  const along = (first.radius ** 2 - second.radius ** 2 + distance ** 2) / (2 * distance);
  const radiusSquared = first.radius ** 2 - along ** 2;
  const lengthScale = Math.max(first.radius, second.radius, distance, Number.MIN_VALUE);
  const squaredTolerance = Number.EPSILON * 64 * lengthScale ** 2 + tolerance * lengthScale * 2;
  if (radiusSquared < -squaredTolerance) return null;
  const normal = { x: delta.x / distance, y: delta.y / distance, z: delta.z / distance };
  return {
    kind: 'circle',
    center: {
      x: first.center.x + normal.x * along,
      y: first.center.y + normal.y * along,
      z: first.center.z + normal.z * along,
    },
    radius: Math.sqrt(Math.max(0, radiusSquared)),
    normal,
  };
}

export function circleCircleIntersections3D(first, second) {
  const firstNormalLength = Math.hypot(first.normal.x, first.normal.y, first.normal.z);
  const secondNormalLength = Math.hypot(second.normal.x, second.normal.y, second.normal.z);
  if (firstNormalLength < 1e-10 || secondNormalLength < 1e-10) {
    throw new RangeError('Kreise benötigen gültige Ebenennormalen.');
  }
  const n1 = {
    x: first.normal.x / firstNormalLength,
    y: first.normal.y / firstNormalLength,
    z: first.normal.z / firstNormalLength,
  };
  const n2 = {
    x: second.normal.x / secondNormalLength,
    y: second.normal.y / secondNormalLength,
    z: second.normal.z / secondNormalLength,
  };
  const parallel = {
    x: n1.y * n2.z - n1.z * n2.y,
    y: n1.z * n2.x - n1.x * n2.z,
    z: n1.x * n2.y - n1.y * n2.x,
  };
  if (Math.hypot(parallel.x, parallel.y, parallel.z) > 1e-7 ||
      Math.abs((second.center.x - first.center.x) * n1.x +
        (second.center.y - first.center.y) * n1.y +
        (second.center.z - first.center.z) * n1.z) > 1e-7) return [];
  const offset = {
    x: second.center.x - first.center.x,
    y: second.center.y - first.center.y,
    z: second.center.z - first.center.z,
  };
  const distance = Math.hypot(offset.x, offset.y, offset.z);
  if (distance < 1e-10) {
    return Math.abs(first.radius - second.radius) < 1e-8 ? null : [];
  }
  if (distance > first.radius + second.radius + 1e-8 ||
      distance < Math.abs(first.radius - second.radius) - 1e-8) return [];
  const along = (first.radius ** 2 - second.radius ** 2 + distance ** 2) / (2 * distance);
  const heightSquared = first.radius ** 2 - along ** 2;
  if (heightSquared < -1e-8) return [];
  const direction = { x: offset.x / distance, y: offset.y / distance, z: offset.z / distance };
  const perpendicular = {
    x: n1.y * direction.z - n1.z * direction.y,
    y: n1.z * direction.x - n1.x * direction.z,
    z: n1.x * direction.y - n1.y * direction.x,
  };
  const base = {
    x: first.center.x + direction.x * along,
    y: first.center.y + direction.y * along,
    z: first.center.z + direction.z * along,
  };
  const height = Math.sqrt(Math.max(0, heightSquared));
  const points = [1, -1].map((sign) => ({
    x: base.x + sign * perpendicular.x * height,
    y: base.y + sign * perpendicular.y * height,
    z: base.z + sign * perpendicular.z * height,
  }));
  return height < 1e-8 ? [points[0]] : points;
}

export function planePolyhedronIntersection(vertices, edges, plane) {
  if (!Array.isArray(vertices) || !Array.isArray(edges) ||
      !plane?.normal || !['x', 'y', 'z'].every((axis) => Number.isFinite(plane.normal[axis])) ||
      !Number.isFinite(plane.d) ||
      Math.hypot(plane.normal.x, plane.normal.y, plane.normal.z) < 1e-10) {
    throw new RangeError('Der Polyederschnitt braucht gültige Eckpunkte, Kanten und eine Ebenengleichung.');
  }
  if (vertices.some((point) =>
    !point || !['x', 'y', 'z'].every((axis) => Number.isFinite(point[axis]))) ||
      edges.some((edge) => !Array.isArray(edge) || edge.length !== 2 ||
        edge.some((index) => !Number.isInteger(index) || index < 0 || index >= vertices.length))) {
    throw new RangeError('Das Polyedernetz enthält ungültige Eckpunkte oder Kanten.');
  }
  const result = [];
  const signedDistance = (point) =>
    plane.normal.x * point.x + plane.normal.y * point.y + plane.normal.z * point.z + plane.d;
  const addUnique = (point) => {
    if (!result.some((other) =>
      Math.hypot(point.x - other.x, point.y - other.y, point.z - other.z) < 1e-7)) result.push(point);
  };
  edges.forEach(([firstIndex, secondIndex]) => {
    const first = vertices[firstIndex];
    const second = vertices[secondIndex];
    if (!first || !second) return;
    const firstDistance = signedDistance(first);
    const secondDistance = signedDistance(second);
    if (Math.abs(firstDistance) < 1e-8) addUnique(first);
    if (Math.abs(secondDistance) < 1e-8) addUnique(second);
    if (firstDistance * secondDistance < -1e-16) {
      const t = firstDistance / (firstDistance - secondDistance);
      addUnique({
        x: first.x + (second.x - first.x) * t,
        y: first.y + (second.y - first.y) * t,
        z: first.z + (second.z - first.z) * t,
      });
    }
  });
  if (result.length < 3) return result;
  const center = result.reduce((sum, point) => ({
    x: sum.x + point.x / result.length,
    y: sum.y + point.y / result.length,
    z: sum.z + point.z / result.length,
  }), { x: 0, y: 0, z: 0 });
  const normalLength = Math.hypot(plane.normal.x, plane.normal.y, plane.normal.z);
  const normal = {
    x: plane.normal.x / normalLength,
    y: plane.normal.y / normalLength,
    z: plane.normal.z / normalLength,
  };
  const reference = Math.abs(normal.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
  const u = {
    x: normal.y * reference.z - normal.z * reference.y,
    y: normal.z * reference.x - normal.x * reference.z,
    z: normal.x * reference.y - normal.y * reference.x,
  };
  const uLength = Math.hypot(u.x, u.y, u.z);
  const basis1 = { x: u.x / uLength, y: u.y / uLength, z: u.z / uLength };
  const basis2 = {
    x: normal.y * basis1.z - normal.z * basis1.y,
    y: normal.z * basis1.x - normal.x * basis1.z,
    z: normal.x * basis1.y - normal.y * basis1.x,
  };
  return result.sort((first, second) => {
    const angle = (point) => Math.atan2(
      (point.x - center.x) * basis2.x + (point.y - center.y) * basis2.y + (point.z - center.z) * basis2.z,
      (point.x - center.x) * basis1.x + (point.y - center.y) * basis1.y + (point.z - center.z) * basis1.z,
    );
    return angle(first) - angle(second);
  });
}
