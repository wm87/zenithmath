export function regularPolygonVertices(center, firstVertex, sides) {
  if (!Number.isInteger(sides) || sides < 3 || sides > 32) {
    throw new RangeError('Ein regelmäßiges Polygon benötigt 3 bis 32 Seiten.');
  }
  if (![center?.x, center?.y, firstVertex?.x, firstVertex?.y].every(Number.isFinite)) {
    throw new TypeError('Mittelpunkt und Eckpunkt müssen endliche Koordinaten haben.');
  }

  const radiusX = firstVertex.x - center.x;
  const radiusY = firstVertex.y - center.y;

  return Array.from({ length: sides }, (_, index) => {
    if (index === 0) return { x: firstVertex.x, y: firstVertex.y };
    const angle = 2 * Math.PI * index / sides;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    return {
      x: center.x + radiusX * cosine - radiusY * sine,
      y: center.y + radiusX * sine + radiusY * cosine,
    };
  });
}
