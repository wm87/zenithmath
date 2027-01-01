export function findFunctionIntersections(first, second, minimum, maximum, parameter = 1, segments = 600) {
  if (typeof first !== 'function' || typeof second !== 'function' ||
    ![minimum, maximum, parameter, segments].every(Number.isFinite) ||
    maximum <= minimum || !Number.isInteger(segments) || segments < 2 || segments > 20_000) {
    throw new RangeError('Ungültiger Bereich oder ungültige Funktionen für die Schnittpunktsuche.');
  }

  const difference = (x) => {
    const firstY = first(x, parameter);
    const secondY = second(x, parameter);
    return Number.isFinite(firstY) && Number.isFinite(secondY) ? firstY - secondY : NaN;
  };
  const points = [];
  const step = (maximum - minimum) / segments;
  let leftX = minimum;
  let leftValue = difference(leftX);
  let previousValue = leftValue;
  let previousPreviousValue = NaN;
  let allEquivalent = Number.isFinite(leftValue) && Math.abs(leftValue) < 1e-12;
  const addPoint = (x) => {
    const firstY = first(x, parameter);
    const secondY = second(x, parameter);
    if (!Number.isFinite(firstY) || !Number.isFinite(secondY) ||
      points.some((point) => Math.abs(point.x - x) <= Math.max(1e-9, step * 1e-3))) return;
    points.push({ x, y: (firstY + secondY) / 2 });
  };
  const bisect = (low, high, lowValue) => {
    for (let iteration = 0; iteration < 48; iteration++) {
      const middle = (low + high) / 2;
      const middleValue = difference(middle);
      if (!Number.isFinite(middleValue)) return null;
      if (Math.abs(middleValue) < 1e-12) return middle;
      if (Math.sign(lowValue) !== Math.sign(middleValue)) high = middle;
      else {
        low = middle;
        lowValue = middleValue;
      }
    }
    return (low + high) / 2;
  };
  const refineTangent = (low, high) => {
    const ratio = (Math.sqrt(5) - 1) / 2;
    let left = high - (high - low) * ratio;
    let right = low + (high - low) * ratio;
    let leftValue = Math.abs(difference(left));
    let rightValue = Math.abs(difference(right));
    for (let iteration = 0; iteration < 40; iteration++) {
      if (!Number.isFinite(leftValue) || !Number.isFinite(rightValue)) return null;
      if (leftValue <= rightValue) {
        high = right;
        right = left;
        rightValue = leftValue;
        left = high - (high - low) * ratio;
        leftValue = Math.abs(difference(left));
      } else {
        low = left;
        left = right;
        leftValue = rightValue;
        right = low + (high - low) * ratio;
        rightValue = Math.abs(difference(right));
      }
    }
    return leftValue <= rightValue ? left : right;
  };

  for (let index = 1; index <= segments; index++) {
    const rightX = minimum + step * index;
    const rightValue = difference(rightX);
    if (!Number.isFinite(rightValue) || Math.abs(rightValue) >= 1e-12) allEquivalent = false;
    if (Number.isFinite(leftValue) && Number.isFinite(rightValue)) {
      if (Math.sign(leftValue) * Math.sign(rightValue) < 0) {
        const x = bisect(leftX, rightX, leftValue);
        if (x !== null) addPoint(x);
      } else if (index > 1 && Number.isFinite(previousPreviousValue) &&
        Math.abs(previousValue) <= Math.abs(previousPreviousValue) &&
        Math.abs(previousValue) <= Math.abs(rightValue) &&
        (Math.abs(previousPreviousValue) > 1e-12 || Math.abs(rightValue) > 1e-12)) {
        const x = refineTangent(leftX - step, rightX);
        if (x !== null) {
          const firstY = first(x, parameter);
          const secondY = second(x, parameter);
          const scale = Math.max(1, Math.abs(firstY), Math.abs(secondY));
          if (Math.abs(firstY - secondY) <= 1e-9 * scale) addPoint(x);
        }
      }
    }
    leftX = rightX;
    leftValue = rightValue;
    previousPreviousValue = previousValue;
    previousValue = rightValue;
  }
  if (allEquivalent) return [];
  if (Number.isFinite(leftValue) && Math.abs(leftValue) < 1e-9) addPoint(maximum);
  return points;
}
