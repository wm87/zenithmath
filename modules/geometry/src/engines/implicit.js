export function traceImplicitContours(evaluate, xMin, xMax, yMin, yMax, width, height, cellSize = 10) {
  if (![xMin, xMax, yMin, yMax, width, height, cellSize].every(Number.isFinite) ||
    xMax <= xMin || yMax <= yMin || width <= 0 || height <= 0 || cellSize <= 0) {
    throw new RangeError('Ungültiger Definitionsbereich für den impliziten Graphen.');
  }

  let step = Math.max(2, cellSize);
  let columns = Math.ceil(width / step);
  let rows = Math.ceil(height / step);
  while ((columns + 1) * (rows + 1) > 100_000) {
    step *= 1.25;
    columns = Math.ceil(width / step);
    rows = Math.ceil(height / step);
  }

  const sample = Array.from({ length: rows + 1 }, (_, row) =>
    Array.from({ length: columns + 1 }, (_, column) => {
      const px = Math.min(width, column * step);
      const py = Math.min(height, row * step);
      const x = xMin + px / width * (xMax - xMin);
      const y = yMax - py / height * (yMax - yMin);
      const value = evaluate(x, y);
      return Number.isFinite(value) ? { x: px, y: py, value } : null;
    })
  );
  const segments = [];

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const corners = [
        sample[row][column],
        sample[row][column + 1],
        sample[row + 1][column + 1],
        sample[row + 1][column],
      ];
      if (corners.some((corner) => !corner)) continue;
      const edges = [
        [corners[0], corners[1]],
        [corners[1], corners[2]],
        [corners[2], corners[3]],
        [corners[3], corners[0]],
      ];
      const crossings = edges.map(([first, second]) => {
        if (first.value === 0 && second.value === 0 ||
          first.value !== 0 && second.value !== 0 && Math.sign(first.value) === Math.sign(second.value)) return null;
        const ratio = first.value === second.value ? 0.5
          : Math.max(0, Math.min(1, first.value / (first.value - second.value)));
        return {
          x: first.x + (second.x - first.x) * ratio,
          y: first.y + (second.y - first.y) * ratio,
        };
      });
      const activeEdges = crossings.flatMap((point, index) => point ? [index] : []);
      if (activeEdges.length === 2) {
        segments.push([crossings[activeEdges[0]], crossings[activeEdges[1]]]);
      } else if (activeEdges.length === 4) {
        const centerX = (corners[0].x + corners[2].x) / 2;
        const centerY = (corners[0].y + corners[2].y) / 2;
        const center = evaluate(
          xMin + centerX / width * (xMax - xMin),
          yMax - centerY / height * (yMax - yMin),
        );
        const sameAsTopLeft = Number.isFinite(center) && Math.sign(center) === Math.sign(corners[0].value);
        const pairs = sameAsTopLeft ? [[0, 1], [2, 3]] : [[0, 3], [1, 2]];
        pairs.forEach(([first, second]) => segments.push([crossings[first], crossings[second]]));
      }
    }
  }
  return segments;
}
