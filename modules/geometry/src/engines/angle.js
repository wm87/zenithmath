export function angleDegrees(first, vertex, second) {
  const firstX = first.x - vertex.x;
  const firstY = first.y - vertex.y;
  const secondX = second.x - vertex.x;
  const secondY = second.y - vertex.y;
  const firstLength = Math.hypot(firstX, firstY);
  const secondLength = Math.hypot(secondX, secondY);
  if (firstLength < 1e-10 || secondLength < 1e-10) return 0;
  const cosine = Math.max(-1, Math.min(1,
    (firstX * secondX + firstY * secondY) / (firstLength * secondLength),
  ));
  return Math.acos(cosine) * 180 / Math.PI;
}

export function angleSweep(firstAngle, secondAngle) {
  const fullTurn = Math.PI * 2;
  const delta = ((secondAngle - firstAngle) % fullTurn + fullTurn) % fullTurn;
  if (delta <= Math.PI) return { start: firstAngle, sweep: delta, direction: 1 };
  return { start: firstAngle, sweep: fullTurn - delta, direction: -1 };
}
