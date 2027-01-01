export function sampleParametricCurve(evaluate, tMin, tMax, sampleCount = 1200) {
  if (typeof evaluate !== 'function' || !Number.isFinite(tMin) || !Number.isFinite(tMax) ||
    tMax <= tMin || !Number.isInteger(sampleCount) || sampleCount < 2 || sampleCount > 2400) {
    throw new RangeError('Ungültiger Definitionsbereich für die parametrische Kurve.');
  }

  return Array.from({ length: sampleCount + 1 }, (_, index) => {
    const t = tMin + (tMax - tMin) * index / sampleCount;
    const point = evaluate(t);
    return point && Number.isFinite(point.x) && Number.isFinite(point.y)
      ? { x: point.x, y: point.y }
      : null;
  });
}
