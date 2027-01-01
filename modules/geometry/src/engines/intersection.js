export function lineLineIntersection(first, second) {
  const rX = first.to.x - first.from.x;
  const rY = first.to.y - first.from.y;
  const sX = second.to.x - second.from.x;
  const sY = second.to.y - second.from.y;
  const determinant = rX * sY - rY * sX;
  if (Math.abs(determinant) < 1e-10) return [];
  const qX = second.from.x - first.from.x;
  const qY = second.from.y - first.from.y;
  const t = (qX * sY - qY * sX) / determinant;
  return [{ x: first.from.x + t * rX, y: first.from.y + t * rY }];
}

export function lineCircleIntersections(line, circle) {
  const directionX = line.to.x - line.from.x;
  const directionY = line.to.y - line.from.y;
  const offsetX = line.from.x - circle.center.x;
  const offsetY = line.from.y - circle.center.y;
  const a = directionX * directionX + directionY * directionY;
  if (a < 1e-12) return [];
  const b = 2 * (offsetX * directionX + offsetY * directionY);
  const c = offsetX * offsetX + offsetY * offsetY - circle.radius * circle.radius;
  const discriminant = b * b - 4 * a * c;
  if (discriminant < -1e-10) return [];
  const root = Math.sqrt(Math.max(0, discriminant));
  const values = Math.abs(root) < 1e-10
    ? [-b / (2 * a)]
    : [(-b - root) / (2 * a), (-b + root) / (2 * a)];
  return values.map((t) => ({
    x: line.from.x + t * directionX,
    y: line.from.y + t * directionY,
  }));
}

export function circleCircleIntersections(first, second) {
  const dx = second.center.x - first.center.x;
  const dy = second.center.y - first.center.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 1e-10 || distance > first.radius + second.radius + 1e-10 ||
    distance < Math.abs(first.radius - second.radius) - 1e-10) return [];
  const along = (first.radius * first.radius - second.radius * second.radius + distance * distance) /
    (2 * distance);
  const heightSquared = first.radius * first.radius - along * along;
  if (heightSquared < -1e-10) return [];
  const height = Math.sqrt(Math.max(0, heightSquared));
  const baseX = first.center.x + along * dx / distance;
  const baseY = first.center.y + along * dy / distance;
  const perpendicularX = -dy / distance;
  const perpendicularY = dx / distance;
  if (height < 1e-10) return [{ x: baseX, y: baseY }];
  return [
    { x: baseX + height * perpendicularX, y: baseY + height * perpendicularY },
    { x: baseX - height * perpendicularX, y: baseY - height * perpendicularY },
  ];
}
