function quantile(sorted, probability) {
  const index = (sorted.length - 1) * probability;
  const lower = Math.floor(index);
  const fraction = index - lower;
  const next = sorted[Math.min(lower + 1, sorted.length - 1)];
  return sorted[lower] + (next - sorted[lower]) * fraction;
}

function logGamma(value) {
  const coefficients = [
    676.5203681218851,
    -1259.1392167224028,
    771.3234287776531,
    -176.6150291621406,
    12.507343278686905,
    -0.13857109526572012,
    9.984369578019572e-6,
    1.5056327351493116e-7,
  ];
  let shifted = value - 1;
  let series = 0.9999999999998099;
  coefficients.forEach((coefficient, index) => {
    series += coefficient / (shifted + index + 1);
  });
  const t = shifted + coefficients.length - 0.5;
  return 0.9189385332046727 + (shifted + 0.5) * Math.log(t) - t + Math.log(series);
}

function betaContinuedFraction(a, b, x) {
  const maximumIterations = 200;
  const tolerance = 3e-14;
  const minimum = 1e-300;
  const sum = a + b;
  const aPlusOne = a + 1;
  const aMinusOne = a - 1;
  let c = 1;
  let d = 1 - sum * x / aPlusOne;
  if (Math.abs(d) < minimum) d = minimum;
  d = 1 / d;
  let result = d;

  for (let iteration = 1; iteration <= maximumIterations; iteration++) {
    const even = 2 * iteration;
    let coefficient = iteration * (b - iteration) * x / ((aMinusOne + even) * (a + even));
    d = 1 + coefficient * d;
    if (Math.abs(d) < minimum) d = minimum;
    c = 1 + coefficient / c;
    if (Math.abs(c) < minimum) c = minimum;
    d = 1 / d;
    result *= d * c;

    coefficient = -(a + iteration) * (sum + iteration) * x /
      ((a + even) * (aPlusOne + even));
    d = 1 + coefficient * d;
    if (Math.abs(d) < minimum) d = minimum;
    c = 1 + coefficient / c;
    if (Math.abs(c) < minimum) c = minimum;
    d = 1 / d;
    const delta = d * c;
    result *= delta;
    if (Math.abs(delta - 1) < tolerance) return result;
  }
  throw new RangeError('Die t-Verteilung konnte numerisch nicht ausgewertet werden.');
}

function regularizedIncompleteBeta(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const factor = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) +
    a * Math.log(x) + b * Math.log1p(-x),
  );
  if (x < (a + 1) / (a + b + 2)) {
    return factor * betaContinuedFraction(a, b, x) / a;
  }
  return 1 - factor * betaContinuedFraction(b, a, 1 - x) / b;
}

export function parseDataSet(source) {
  const parts = source.trim().split(/[;\s]+/).filter(Boolean);
  if (!parts.length) throw new Error('Gib mindestens einen Messwert ein.');
  if (parts.length > 10000) throw new Error('Ein Datensatz darf höchstens 10.000 Werte enthalten.');
  const values = parts.map((part) => Number(part.replace(',', '.')));
  if (values.some((value) => !Number.isFinite(value))) {
    throw new Error('Messwerte müssen endliche Zahlen sein. Trenne Werte mit Semikolon oder Leerzeichen.');
  }
  return values;
}

export function parseRegressionMatrix(source) {
  const rows = source.split(/\r?\n/).map((row) => row.trim()).filter(Boolean);
  if (!rows.length || rows.length > 10000) {
    throw new RangeError('Die Prädiktormatrix braucht zwischen 1 und 10.000 Beobachtungen.');
  }
  const matrix = rows.map((row) => {
    const values = row.split(/[;\t]/).length > 1 ? row.split(/[;\t]/) : row.split(/\s+/);
    return values.map((value) => Number(value.trim().replace(',', '.')));
  });
  const columnCount = matrix[0].length;
  if (columnCount < 1 || columnCount > 20 || matrix.some((row) => row.length !== columnCount)) {
    throw new RangeError('Jede Beobachtungszeile muss dieselbe Anzahl von 1 bis 20 Prädiktoren enthalten.');
  }
  if (matrix.some((row) => row.some((value) => !Number.isFinite(value)))) {
    throw new RangeError('Prädiktorwerte müssen endliche Zahlen sein.');
  }
  return matrix;
}

export function adjustPValues(pValues, method = 'holm') {
  const methods = ['none', 'bonferroni', 'holm', 'benjamini-hochberg'];
  if (!Array.isArray(pValues) || !pValues.length || pValues.length > 10000 ||
      pValues.some((value) => !Number.isFinite(value) || value < 0 || value > 1)) {
    throw new RangeError('Für die Korrektur sind 1 bis 10.000 p-Werte zwischen 0 und 1 erforderlich.');
  }
  if (!methods.includes(method)) throw new RangeError('Unbekannte Korrektur für multiples Testen.');
  if (method === 'none') return [...pValues];
  const ordered = pValues.map((value, index) => ({ value, index }))
    .sort((first, second) => first.value - second.value || first.index - second.index);
  const adjusted = Array(pValues.length);
  if (method === 'bonferroni') {
    ordered.forEach(({ value, index }) => { adjusted[index] = Math.min(1, value * pValues.length); });
    return adjusted;
  }
  if (method === 'holm') {
    let largestAdjusted = 0;
    ordered.forEach(({ value, index }, rank) => {
      largestAdjusted = Math.max(largestAdjusted, value * (pValues.length - rank));
      adjusted[index] = Math.min(1, largestAdjusted);
    });
    return adjusted;
  }
  let smallestAdjusted = 1;
  for (let rank = ordered.length - 1; rank >= 0; rank--) {
    const { value, index } = ordered[rank];
    smallestAdjusted = Math.min(smallestAdjusted, value * pValues.length / (rank + 1));
    adjusted[index] = Math.min(1, smallestAdjusted);
  }
  return adjusted;
}

export function principalComponentAnalysis(data, standardize = true) {
  if (!Array.isArray(data) || data.length < 2 || data.length > 10000 ||
      data.some((row) => !Array.isArray(row))) {
    throw new RangeError('Die PCA braucht 2 bis 10.000 Beobachtungen.');
  }
  const variableCount = data[0].length;
  if (variableCount < 2 || variableCount > 20 ||
      data.some((row) => row.length !== variableCount)) {
    throw new RangeError('Die PCA braucht 2 bis 20 Variablen mit gleich vielen Werten je Beobachtung.');
  }
  if (data.flat().some((value) => !Number.isFinite(value))) {
    throw new RangeError('PCA-Eingaben müssen endliche Zahlen sein.');
  }
  if (typeof standardize !== 'boolean') {
    throw new RangeError('Die Standardisierungsoption muss boolesch sein.');
  }

  const count = data.length;
  const means = Array.from({ length: variableCount }, (_, column) =>
    data.reduce((mean, row, index) => mean * (index / (index + 1)) + row[column] / (index + 1), 0));
  const sumsOfSquares = Array(variableCount).fill(0);
  for (const row of data) {
    row.forEach((value, column) => { sumsOfSquares[column] += (value - means[column]) ** 2; });
  }
  const standardDeviations = sumsOfSquares.map((sum) => Math.sqrt(sum / (count - 1)));
  if (standardDeviations.some((value) => !Number.isFinite(value))) {
    throw new RangeError('Die PCA-Streuung liegt außerhalb des Zahlenbereichs.');
  }
  if (standardize && standardDeviations.some((value) => value === 0)) {
    throw new RangeError('Standardisierte PCA kann keine konstanten Variablen enthalten.');
  }
  const scales = standardDeviations.map((value) => standardize ? value : 1);
  const centered = data.map((row) => row.map((value, column) =>
    (value - means[column]) / scales[column]));
  if (centered.flat().some((value) => !Number.isFinite(value))) {
    throw new RangeError('Die PCA-Eingaben sind für diese Skalierung numerisch nicht darstellbar.');
  }

  const covariance = Array.from({ length: variableCount }, () => Array(variableCount).fill(0));
  for (const row of centered) {
    for (let first = 0; first < variableCount; first++) {
      for (let second = first; second < variableCount; second++) {
        covariance[first][second] += row[first] * row[second] / (count - 1);
      }
    }
  }
  for (let first = 0; first < variableCount; first++) {
    for (let second = first; second < variableCount; second++) {
      covariance[second][first] = covariance[first][second];
    }
  }
  const matrixScale = Math.max(...covariance.flat().map(Math.abs));
  if (!Number.isFinite(matrixScale) || matrixScale === 0) {
    throw new RangeError('Die PCA benötigt mindestens eine Variable mit positiver Streuung.');
  }
  const vectors = Array.from({ length: variableCount }, (_, row) =>
    Array.from({ length: variableCount }, (_, column) => row === column ? 1 : 0));
  const tolerance = matrixScale * Number.EPSILON * variableCount * 32;
  let converged = false;
  for (let iteration = 0; iteration < 100 * variableCount ** 2; iteration++) {
    let first = 0;
    let second = 1;
    let largestOffDiagonal = 0;
    for (let row = 0; row < variableCount; row++) {
      for (let column = row + 1; column < variableCount; column++) {
        const magnitude = Math.abs(covariance[row][column]);
        if (magnitude > largestOffDiagonal) {
          largestOffDiagonal = magnitude;
          first = row;
          second = column;
        }
      }
    }
    if (largestOffDiagonal <= tolerance) {
      converged = true;
      break;
    }
    const offDiagonal = covariance[first][second];
    const tau = (covariance[second][second] - covariance[first][first]) / (2 * offDiagonal);
    const tangent = tau >= 0
      ? 1 / (tau + Math.hypot(1, tau))
      : -1 / (-tau + Math.hypot(1, tau));
    const cosine = 1 / Math.hypot(1, tangent);
    const sine = tangent * cosine;
    const firstDiagonal = covariance[first][first];
    const secondDiagonal = covariance[second][second];
    covariance[first][first] = firstDiagonal - tangent * offDiagonal;
    covariance[second][second] = secondDiagonal + tangent * offDiagonal;
    covariance[first][second] = 0;
    covariance[second][first] = 0;
    for (let index = 0; index < variableCount; index++) {
      if (index !== first && index !== second) {
        const firstValue = covariance[index][first];
        const secondValue = covariance[index][second];
        covariance[index][first] = cosine * firstValue - sine * secondValue;
        covariance[first][index] = covariance[index][first];
        covariance[index][second] = sine * firstValue + cosine * secondValue;
        covariance[second][index] = covariance[index][second];
      }
      const firstVector = vectors[index][first];
      const secondVector = vectors[index][second];
      vectors[index][first] = cosine * firstVector - sine * secondVector;
      vectors[index][second] = sine * firstVector + cosine * secondVector;
    }
  }
  if (!converged) throw new RangeError('Die PCA-Eigenzerlegung ist nicht konvergiert.');

  const order = Array.from({ length: variableCount }, (_, index) => index)
    .sort((first, second) => covariance[second][second] - covariance[first][first]);
  const largestEigenvalue = Math.max(...order.map((index) => Math.abs(covariance[index][index])));
  const eigenvalueTolerance = largestEigenvalue * Number.EPSILON * variableCount * 100;
  const eigenvalues = order.map((index) => {
    const value = covariance[index][index];
    if (value < -eigenvalueTolerance) {
      throw new RangeError('Die PCA lieferte einen nichtpositiven Kovarianz-Eigenwert.');
    }
    return Math.max(0, value);
  });
  const totalVariance = eigenvalues.reduce((total, value) => total + value, 0);
  if (!(totalVariance > 0) || !Number.isFinite(totalVariance)) {
    throw new RangeError('Die PCA-Gesamtvarianz muss positiv und endlich sein.');
  }
  const explainedVarianceRatios = eigenvalues.map((value) => value / totalVariance);
  const cumulativeExplainedVariance = [];
  explainedVarianceRatios.reduce((sum, value, index) => {
    cumulativeExplainedVariance[index] = sum + value;
    return sum + value;
  }, 0);
  const loadings = Array.from({ length: variableCount }, (_, variable) =>
    order.map((component) => vectors[variable][component]));
  const scores = centered.map((row) =>
    order.map((component) => row.reduce((sum, value, variable) =>
      sum + value * vectors[variable][component], 0)));
  if (loadings.flat().some((value) => !Number.isFinite(value)) ||
      scores.flat().some((value) => !Number.isFinite(value))) {
    throw new RangeError('Die PCA lieferte nichtendliche Komponentenwerte.');
  }
  return {
    count,
    variableCount,
    standardized: standardize,
    means,
    standardDeviations,
    eigenvalues,
    explainedVarianceRatios,
    cumulativeExplainedVariance,
    loadings,
    scores,
  };
}

export function describeData(values) {
  if (!Array.isArray(values) || !values.length) throw new Error('Ein leerer Datensatz kann nicht ausgewertet werden.');
  if (values.some((value) => !Number.isFinite(value))) {
    throw new RangeError('Messwerte müssen endliche Zahlen sein.');
  }
  const sorted = [...values].sort((a, b) => a - b);
  const sum = values.reduce((total, value) => total + value, 0);
  const mean = sum / values.length;
  const squaredDeviations = values.reduce((total, value) => total + (value - mean) ** 2, 0);
  const variance = values.length > 1 ? squaredDeviations / (values.length - 1) : null;
  const populationVariance = squaredDeviations / values.length;
  const standardDeviation = variance === null ? null : Math.sqrt(variance);
  const q1 = quantile(sorted, 0.25);
  const median = quantile(sorted, 0.5);
  const q3 = quantile(sorted, 0.75);
  const interquartileRange = q3 - q1;
  const lowerFence = q1 - 1.5 * interquartileRange;
  const upperFence = q3 + 1.5 * interquartileRange;
  const counts = new Map();
  values.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1));
  const maximumCount = Math.max(...counts.values());
  const modes = maximumCount > 1
    ? [...counts].filter(([, count]) => count === maximumCount).map(([value]) => value)
    : [];
  const meanSquaredDeviation = populationVariance;
  const skewness = values.length > 2 && meanSquaredDeviation > 0
    ? values.length / ((values.length - 1) * (values.length - 2)) *
      values.reduce((total, value) => total + ((value - mean) / standardDeviation) ** 3, 0)
    : null;
  const excessKurtosis = values.length > 3 && meanSquaredDeviation > 0
    ? values.length * (values.length + 1) *
      values.reduce((total, value) => total + ((value - mean) / standardDeviation) ** 4, 0) /
      ((values.length - 1) * (values.length - 2) * (values.length - 3)) -
      3 * (values.length - 1) ** 2 / ((values.length - 2) * (values.length - 3))
    : null;
  const medianAbsoluteDeviation = quantile(
    values.map((value) => Math.abs(value - median)).sort((a, b) => a - b),
    0.5,
  );
  if (![sum, mean, squaredDeviations, populationVariance, lowerFence, upperFence].every(Number.isFinite)) {
    throw new RangeError('Der Zahlenbereich ist für eine stabile statistische Auswertung zu groß.');
  }
  return {
    count: values.length,
    sum,
    mean,
    median,
    q1,
    q3,
    interquartileRange,
    range: sorted.at(-1) - sorted[0],
    min: sorted[0],
    max: sorted.at(-1),
    variance,
    populationVariance,
    standardDeviation,
    populationStandardDeviation: Math.sqrt(populationVariance),
    standardError: values.length > 1 ? standardDeviation / Math.sqrt(values.length) : null,
    skewness,
    excessKurtosis,
    medianAbsoluteDeviation,
    lowerFence,
    upperFence,
    outliers: values.filter((value) => value < lowerFence || value > upperFence).sort((a, b) => a - b),
    modes,
    sorted,
  };
}

export function studentTCdf(value, degreesOfFreedom) {
  if (Number.isNaN(value)) throw new RangeError('Der t-Wert darf nicht NaN sein.');
  if (!Number.isFinite(degreesOfFreedom) || degreesOfFreedom <= 0) {
    throw new RangeError('Die Freiheitsgrade müssen positiv und endlich sein.');
  }
  if (value === -Infinity) return 0;
  if (value === Infinity) return 1;
  if (value === 0) return 0.5;
  const betaArgument = degreesOfFreedom / (degreesOfFreedom + value * value);
  const tail = 0.5 * regularizedIncompleteBeta(betaArgument, degreesOfFreedom / 2, 0.5);
  return value > 0 ? 1 - tail : tail;
}

export function studentTQuantile(probability, degreesOfFreedom) {
  if (!Number.isFinite(probability) || probability <= 0 || probability >= 1) {
    throw new RangeError('Die Quantilswahrscheinlichkeit muss strikt zwischen 0 und 1 liegen.');
  }
  if (!Number.isFinite(degreesOfFreedom) || degreesOfFreedom <= 0) {
    throw new RangeError('Die Freiheitsgrade müssen positiv und endlich sein.');
  }
  if (probability === 0.5) return 0;
  if (probability < 0.5) return -studentTQuantile(1 - probability, degreesOfFreedom);

  let lower = 0;
  let upper = 1;
  while (studentTCdf(upper, degreesOfFreedom) < probability) {
    upper *= 2;
    if (!Number.isFinite(upper)) throw new RangeError('Das t-Quantil liegt außerhalb des Zahlenbereichs.');
  }
  for (let iteration = 0; iteration < 80; iteration++) {
    const middle = (lower + upper) / 2;
    if (studentTCdf(middle, degreesOfFreedom) < probability) lower = middle;
    else upper = middle;
  }
  return (lower + upper) / 2;
}

export function meanConfidenceInterval(values, confidence = 0.95) {
  if (values.length < 2) throw new RangeError('Für ein Konfidenzintervall sind mindestens zwei Messwerte erforderlich.');
  if (!Number.isFinite(confidence) || confidence <= 0 || confidence >= 1) {
    throw new RangeError('Das Konfidenzniveau muss strikt zwischen 0 und 1 liegen.');
  }
  const summary = describeData(values);
  const criticalValue = studentTQuantile((1 + confidence) / 2, values.length - 1);
  const marginOfError = criticalValue * summary.standardError;
  return {
    confidence,
    degreesOfFreedom: values.length - 1,
    criticalValue,
    marginOfError,
    lower: summary.mean - marginOfError,
    upper: summary.mean + marginOfError,
  };
}

function averageRanks(values) {
  const ordered = values.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value);
  const ranks = Array(values.length);
  for (let start = 0; start < ordered.length;) {
    let end = start + 1;
    while (end < ordered.length && ordered[end].value === ordered[start].value) end++;
    const averageRank = (start + 1 + end) / 2;
    for (let index = start; index < end; index++) ranks[ordered[index].index] = averageRank;
    start = end;
  }
  return ranks;
}

export function normalQuantile(probability, mean = 0, standardDeviation = 1) {
  if (!Number.isFinite(probability) || probability <= 0 || probability >= 1) {
    throw new RangeError('Die Quantilswahrscheinlichkeit muss strikt zwischen 0 und 1 liegen.');
  }
  if (!(standardDeviation > 0) || ![mean, standardDeviation].every(Number.isFinite)) {
    throw new RangeError('Mittelwert und Standardabweichung müssen gültige endliche Werte sein.');
  }
  const a = [-39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269, -30.6647980661472, 2.506628277459239];
  const b = [-54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197, -13.2806815528857];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137143, 3.754408661907416];
  let z;
  if (probability < 0.02425) {
    const q = Math.sqrt(-2 * Math.log(probability));
    z = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (probability > 0.97575) {
    const q = Math.sqrt(-2 * Math.log1p(-probability));
    z = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else {
    const q = probability - 0.5;
    const r = q * q;
    z = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  return mean + z * standardDeviation;
}

export function analyzePairedData(xValues, yValues, confidence = 0.95) {
  if (xValues.length !== yValues.length || xValues.length < 3 || xValues.length > 10000) {
    throw new RangeError('Gib gleich viele X- und Y-Werte ein, mindestens drei und höchstens 10.000 Paare.');
  }
  if ([...xValues, ...yValues].some((value) => !Number.isFinite(value))) {
    throw new RangeError('X- und Y-Werte müssen endliche Zahlen sein.');
  }
  if (!Number.isFinite(confidence) || confidence <= 0 || confidence >= 1) {
    throw new RangeError('Das Konfidenzniveau muss strikt zwischen 0 und 1 liegen.');
  }
  const count = xValues.length;
  const meanOf = (values) => values.reduce((mean, value, index) =>
    mean * (index / (index + 1)) + value / (index + 1), 0);
  const meanX = meanOf(xValues);
  const meanY = meanOf(yValues);
  const xDeviations = xValues.map((value) => value - meanX);
  const yDeviations = yValues.map((value) => value - meanY);
  const sumXX = xDeviations.reduce((total, value) => total + value ** 2, 0);
  const sumYY = yDeviations.reduce((total, value) => total + value ** 2, 0);
  const sumXY = xDeviations.reduce((total, value, index) => total + value * yDeviations[index], 0);
  if (sumXX === 0 || sumYY === 0) {
    throw new RangeError('X und Y müssen jeweils mindestens zwei verschiedene Werte enthalten.');
  }
  const slope = sumXY / sumXX;
  const intercept = meanY - slope * meanX;
  const residuals = yValues.map((value, index) => value - (intercept + slope * xValues[index]));
  const residualSumSquares = residuals.reduce((total, value) => total + value ** 2, 0);
  const residualStandardError = Math.sqrt(residualSumSquares / (count - 2));
  const slopeStandardError = residualStandardError / Math.sqrt(sumXX);
  const testStatistic = slopeStandardError === 0 ? Math.sign(slope) * Infinity : slope / slopeStandardError;
  const pValue = slopeStandardError === 0 ? 0 : 2 * studentTCdf(-Math.abs(testStatistic), count - 2);
  const criticalValue = studentTQuantile((1 + confidence) / 2, count - 2);
  const slopeMarginOfError = criticalValue * slopeStandardError;
  const correlation = Math.max(-1, Math.min(1, sumXY / Math.sqrt(sumXX) / Math.sqrt(sumYY)));
  const rankedX = averageRanks(xValues);
  const rankedY = averageRanks(yValues);
  const rankMean = (count + 1) / 2;
  const rankXX = rankedX.reduce((total, value) => total + (value - rankMean) ** 2, 0);
  const rankYY = rankedY.reduce((total, value) => total + (value - rankMean) ** 2, 0);
  const rankXY = rankedX.reduce((total, value, index) =>
    total + (value - rankMean) * (rankedY[index] - rankMean), 0);
  if (![meanX, meanY, slope, intercept, correlation, residualStandardError, pValue].every(Number.isFinite)) {
    throw new RangeError('Der Zahlenbereich ist für eine stabile Regressionsanalyse zu groß.');
  }
  return {
    count,
    slope,
    intercept,
    correlation,
    spearmanCorrelation: rankXY / Math.sqrt(rankXX * rankYY),
    rSquared: correlation ** 2,
    residualStandardError,
    slopeStandardError,
    slopeConfidenceInterval: {
      lower: slope - slopeMarginOfError,
      upper: slope + slopeMarginOfError,
      confidence,
      degreesOfFreedom: count - 2,
    },
    testStatistic,
    pValue,
    residuals,
  };
}

export function multipleLinearRegression(predictors, response, confidence = 0.95) {
  if (!Array.isArray(predictors) || !Array.isArray(response) ||
      predictors.length !== response.length || predictors.length > 10000 ||
      predictors.some((row) => !Array.isArray(row))) {
    throw new RangeError('Prädiktoren und Zielvariable brauchen gleich viele gültige Beobachtungen.');
  }
  const predictorCount = predictors[0]?.length ?? 0;
  const coefficientCount = predictorCount + 1;
  if (predictorCount < 1 || predictorCount > 20 ||
      predictors.some((row) => row.length !== predictorCount) ||
      predictors.length <= coefficientCount) {
    throw new RangeError('Das Modell braucht 1 bis 20 Prädiktoren und mehr Beobachtungen als Koeffizienten.');
  }
  if (predictors.flat().some((value) => !Number.isFinite(value)) ||
      response.some((value) => !Number.isFinite(value))) {
    throw new RangeError('Prädiktor- und Zielwerte müssen endlich sein.');
  }
  if (!Number.isFinite(confidence) || confidence <= 0 || confidence >= 1) {
    throw new RangeError('Das Konfidenzniveau muss strikt zwischen 0 und 1 liegen.');
  }

  const count = response.length;
  const design = predictors.map((row) => [1, ...row]);
  const columnScales = Array.from({ length: coefficientCount }, (_, column) =>
    Math.hypot(...design.map((row) => row[column])));
  if (columnScales.some((scale) => !Number.isFinite(scale) || scale === 0)) {
    throw new RangeError('Konstante oder numerisch nicht darstellbare Prädiktoren können nicht geschätzt werden.');
  }
  design.forEach((row) => row.forEach((value, column) => { row[column] = value / columnScales[column]; }));

  const permutation = Array.from({ length: coefficientCount }, (_, index) => index);
  const transformedResponse = [...response];
  const rankTolerance = Number.EPSILON * Math.max(count, coefficientCount) * 100;
  for (let pivot = 0; pivot < coefficientCount; pivot++) {
    let bestColumn = pivot;
    let bestNorm = -1;
    for (let column = pivot; column < coefficientCount; column++) {
      const norm = Math.hypot(...design.slice(pivot).map((row) => row[column]));
      if (norm > bestNorm) {
        bestNorm = norm;
        bestColumn = column;
      }
    }
    if (bestNorm <= rankTolerance) {
      throw new RangeError('Die Prädiktoren sind linear abhängig oder numerisch nicht identifizierbar.');
    }
    if (bestColumn !== pivot) {
      design.forEach((row) => [row[pivot], row[bestColumn]] = [row[bestColumn], row[pivot]]);
      [permutation[pivot], permutation[bestColumn]] = [permutation[bestColumn], permutation[pivot]];
    }

    const norm = Math.hypot(...design.slice(pivot).map((row) => row[pivot]));
    const diagonal = design[pivot][pivot] >= 0 ? -norm : norm;
    const reflector = design.slice(pivot).map((row, index) =>
      row[pivot] - (index === 0 ? diagonal : 0));
    const reflectorNormSquared = reflector.reduce((total, value) => total + value * value, 0);
    if (!Number.isFinite(reflectorNormSquared) || reflectorNormSquared === 0) {
      throw new RangeError('Die QR-Zerlegung ist numerisch nicht stabil.');
    }
    for (let column = pivot; column < coefficientCount; column++) {
      const projection = 2 * design.slice(pivot).reduce((total, row, index) =>
        total + reflector[index] * row[column], 0) / reflectorNormSquared;
      for (let row = pivot; row < count; row++) {
        design[row][column] -= projection * reflector[row - pivot];
      }
    }
    const responseProjection = 2 * transformedResponse.slice(pivot).reduce((total, value, index) =>
      total + reflector[index] * value, 0) / reflectorNormSquared;
    for (let row = pivot; row < count; row++) {
      transformedResponse[row] -= responseProjection * reflector[row - pivot];
    }
    design[pivot][pivot] = diagonal;
    for (let row = pivot + 1; row < count; row++) design[row][pivot] = 0;
  }
  if (design.slice(0, coefficientCount).some((row, index) =>
    !Number.isFinite(row[index]) || row[index] === 0) ||
      transformedResponse.slice(0, coefficientCount).some((value) => !Number.isFinite(value))) {
    throw new RangeError('Die QR-Zerlegung ist numerisch nicht stabil.');
  }

  const inverseR = Array.from({ length: coefficientCount }, () => Array(coefficientCount).fill(0));
  for (let column = 0; column < coefficientCount; column++) {
    for (let row = coefficientCount - 1; row >= 0; row--) {
      let value = row === column ? 1 : 0;
      for (let inner = row + 1; inner < coefficientCount; inner++) {
        value -= design[row][inner] * inverseR[inner][column];
      }
      inverseR[row][column] = value / design[row][row];
    }
  }
  const pivotedCoefficients = Array(coefficientCount);
  const pivotedStandardErrors = Array(coefficientCount);
  const residualDegreesOfFreedom = count - coefficientCount;
  for (let row = coefficientCount - 1; row >= 0; row--) {
    let value = transformedResponse[row];
    for (let column = row + 1; column < coefficientCount; column++) {
      value -= design[row][column] * pivotedCoefficients[column];
    }
    pivotedCoefficients[row] = value / design[row][row];
  }
  if (pivotedCoefficients.some((value) => !Number.isFinite(value))) {
    throw new RangeError('Die Regressionskoeffizienten konnten numerisch nicht bestimmt werden.');
  }
  const coefficients = Array(coefficientCount);
  const standardErrors = Array(coefficientCount);
  pivotedCoefficients.forEach((value, pivotedIndex) => {
    const originalIndex = permutation[pivotedIndex];
    coefficients[originalIndex] = value / columnScales[originalIndex];
    const varianceFactor = inverseR[pivotedIndex].reduce((total, component) => total + component ** 2, 0);
    standardErrors[originalIndex] = Math.sqrt(varianceFactor) / columnScales[originalIndex];
  });
  const residuals = predictors.map((row, index) =>
    response[index] - coefficients.reduce((sum, value, column) =>
      sum + value * (column === 0 ? 1 : row[column - 1]), 0));
  const residualSumSquares = residuals.reduce((total, value) => total + value ** 2, 0);
  const responseMean = response.reduce((total, value) => total + value / count, 0);
  const totalSumSquares = response.reduce((total, value) => total + (value - responseMean) ** 2, 0);
  if (!(totalSumSquares > 0) || !Number.isFinite(totalSumSquares)) {
    throw new RangeError('Die Zielvariable muss eine endliche, positive Gesamtstreuung haben.');
  }
  if (!Number.isFinite(residualSumSquares) || coefficients.some((value) => !Number.isFinite(value))) {
    throw new RangeError('Das Modell ist numerisch nicht auswertbar.');
  }
  const residualStandardError = Math.sqrt(residualSumSquares / residualDegreesOfFreedom);
  const criticalValue = studentTQuantile((1 + confidence) / 2, residualDegreesOfFreedom);
  const coefficientResults = coefficients.map((estimate, index) => {
    const standardError = standardErrors[index] * residualStandardError;
    const testStatistic = standardError === 0
      ? (estimate === 0 ? 0 : Math.sign(estimate) * Infinity)
      : estimate / standardError;
    return {
      term: index === 0 ? 'Achsenabschnitt' : `x${index}`,
      estimate,
      standardError,
      testStatistic,
      pValue: standardError === 0 ? (estimate === 0 ? 1 : 0)
        : 2 * studentTCdf(-Math.abs(testStatistic), residualDegreesOfFreedom),
      confidenceInterval: {
        lower: estimate - criticalValue * standardError,
        upper: estimate + criticalValue * standardError,
        confidence,
      },
    };
  });
  const rSquared = Math.max(0, Math.min(1, 1 - residualSumSquares / totalSumSquares));
  const adjustedRSquared = 1 - (1 - rSquared) * (count - 1) / residualDegreesOfFreedom;
  const explainedSumSquares = Math.max(0, totalSumSquares - residualSumSquares);
  const fStatistic = residualSumSquares === 0
    ? Infinity
    : explainedSumSquares / predictorCount / (residualSumSquares / residualDegreesOfFreedom);
  const modelPValue = residualSumSquares === 0
    ? 0
    : fDistributionSurvival(fStatistic, predictorCount, residualDegreesOfFreedom);
  return {
    count,
    predictorCount,
    coefficients: coefficientResults,
    residualDegreesOfFreedom,
    residualSumSquares,
    residualStandardError,
    rSquared,
    adjustedRSquared,
    fStatistic,
    modelPValue,
    confidence,
    residuals,
  };
}

function choleskyDecomposition(information) {
  const dimension = information.length;
  const lower = Array.from({ length: dimension }, () => Array(dimension).fill(0));
  const scale = Math.max(...information.map((row, index) => Math.abs(row[index])));
  if (!Number.isFinite(scale) || scale === 0) {
    throw new RangeError('Das Modell ist singulär, möglicherweise durch Kollinearität oder Separation.');
  }
  for (let row = 0; row < dimension; row++) {
    for (let column = 0; column <= row; column++) {
      let value = information[row][column];
      for (let inner = 0; inner < column; inner++) value -= lower[row][inner] * lower[column][inner];
      if (row === column) {
        if (!(value > scale * Number.EPSILON * dimension * 10)) {
          throw new RangeError('Das Modell ist singulär, möglicherweise durch Kollinearität oder Separation.');
        }
        lower[row][column] = Math.sqrt(value);
      } else {
        lower[row][column] = value / lower[column][column];
      }
    }
  }
  return lower;
}

function solveCholesky(lower, rightHandSide) {
  const dimension = lower.length;
  const intermediate = Array(dimension);
  for (let row = 0; row < dimension; row++) {
    let value = rightHandSide[row];
    for (let column = 0; column < row; column++) value -= lower[row][column] * intermediate[column];
    intermediate[row] = value / lower[row][row];
  }
  const solution = Array(dimension);
  for (let row = dimension - 1; row >= 0; row--) {
    let value = intermediate[row];
    for (let column = row + 1; column < dimension; column++) {
      value -= lower[column][row] * solution[column];
    }
    solution[row] = value / lower[row][row];
  }
  return solution;
}

export function binaryClassificationMetrics(probabilities, response, threshold = 0.5) {
  if (!Array.isArray(probabilities) || !Array.isArray(response) ||
      probabilities.length === 0 || probabilities.length !== response.length ||
      probabilities.some((probability) => !Number.isFinite(probability) || probability < 0 || probability > 1) ||
      response.some((value) => value !== 0 && value !== 1)) {
    throw new RangeError('Klassifikationswahrscheinlichkeiten und Zielwerte müssen gleich lange, gültige Vektoren sein.');
  }
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
    throw new RangeError('Die Entscheidungsschwelle muss zwischen 0 und 1 liegen.');
  }
  const positiveCount = response.reduce((sum, value) => sum + value, 0);
  const negativeCount = response.length - positiveCount;
  if (positiveCount === 0 || negativeCount === 0) {
    throw new RangeError('Die Zielvariable muss beide Klassen 0 und 1 enthalten.');
  }
  let truePositives = 0;
  let trueNegatives = 0;
  let falsePositives = 0;
  let falseNegatives = 0;
  let correct = 0;
  for (let index = 0; index < response.length; index++) {
    const predictedPositive = probabilities[index] >= threshold;
    if (predictedPositive && response[index] === 1) truePositives++;
    if (!predictedPositive && response[index] === 0) trueNegatives++;
    if (predictedPositive && response[index] === 0) falsePositives++;
    if (!predictedPositive && response[index] === 1) falseNegatives++;
    if (Number(predictedPositive) === response[index]) correct++;
  }
  return {
    threshold,
    accuracy: correct / response.length,
    sensitivity: truePositives / positiveCount,
    specificity: trueNegatives / negativeCount,
    truePositives,
    falsePositives,
    trueNegatives,
    falseNegatives,
  };
}

export function logisticRegression(predictors, response, confidence = 0.95) {
  if (!Array.isArray(predictors) || !Array.isArray(response) ||
      predictors.length !== response.length || predictors.length > 10000 ||
      predictors.some((row) => !Array.isArray(row))) {
    throw new RangeError('Prädiktoren und Zielvariable brauchen gleich viele gültige Beobachtungen.');
  }
  const predictorCount = predictors[0]?.length ?? 0;
  const coefficientCount = predictorCount + 1;
  if (predictorCount < 1 || predictorCount > 20 ||
      predictors.some((row) => row.length !== predictorCount) ||
      predictors.length <= coefficientCount) {
    throw new RangeError('Die logistische Regression braucht 1 bis 20 Prädiktoren und mehr Beobachtungen als Koeffizienten.');
  }
  if (predictors.flat().some((value) => !Number.isFinite(value)) ||
      response.some((value) => value !== 0 && value !== 1)) {
    throw new RangeError('Prädiktoren müssen endlich und Zielwerte binär (0 oder 1) sein.');
  }
  if (!Number.isFinite(confidence) || confidence <= 0 || confidence >= 1) {
    throw new RangeError('Das Konfidenzniveau muss strikt zwischen 0 und 1 liegen.');
  }
  const count = response.length;
  const positiveCount = response.reduce((sum, value) => sum + value, 0);
  if (positiveCount === 0 || positiveCount === count) {
    throw new RangeError('Die Zielvariable muss beide Klassen 0 und 1 enthalten.');
  }
  const featureMeans = Array.from({ length: predictorCount }, (_, column) =>
    predictors.reduce((current, row, index) =>
      current * (index / (index + 1)) + row[column] / (index + 1), 0));
  const featureScales = Array.from({ length: predictorCount }, (_, column) => {
    const sumSquares = predictors.reduce((sum, row) =>
      sum + (row[column] - featureMeans[column]) ** 2, 0);
    return Math.sqrt(sumSquares / (count - 1));
  });
  if (featureScales.some((scale) => !Number.isFinite(scale) || scale === 0)) {
    throw new RangeError('Jeder Prädiktor muss eine positive, endliche Streuung haben.');
  }
  const design = predictors.map((row) => [
    1,
    ...row.map((value, column) => (value - featureMeans[column]) / featureScales[column]),
  ]);
  const evaluate = (coefficients) => {
    const gradient = Array(coefficientCount).fill(0);
    const information = Array.from({ length: coefficientCount }, () =>
      Array(coefficientCount).fill(0));
    let logLikelihood = 0;
    const probabilities = Array(count);
    for (let observation = 0; observation < count; observation++) {
      const linearPredictor = design[observation].reduce((sum, value, index) =>
        sum + value * coefficients[index], 0);
      if (!Number.isFinite(linearPredictor)) {
        throw new RangeError('Der lineare Prädiktor liegt außerhalb des Zahlenbereichs.');
      }
      const probability = linearPredictor >= 0
        ? 1 / (1 + Math.exp(-linearPredictor))
        : Math.exp(linearPredictor) / (1 + Math.exp(linearPredictor));
      const weight = probability * (1 - probability);
      probabilities[observation] = probability;
      logLikelihood += response[observation] * linearPredictor -
        (linearPredictor > 0
          ? linearPredictor + Math.log1p(Math.exp(-linearPredictor))
          : Math.log1p(Math.exp(linearPredictor)));
      for (let row = 0; row < coefficientCount; row++) {
        const rowValue = design[observation][row];
        gradient[row] += rowValue * (response[observation] - probability);
        for (let column = row; column < coefficientCount; column++) {
          information[row][column] += rowValue * design[observation][column] * weight;
        }
      }
    }
    for (let row = 0; row < coefficientCount; row++) {
      for (let column = 0; column < row; column++) information[row][column] = information[column][row];
    }
    return { logLikelihood, gradient, information, probabilities };
  };
  let coefficients = Array(coefficientCount).fill(0);
  coefficients[0] = Math.log(positiveCount / (count - positiveCount));
  let current = evaluate(coefficients);
  let iterations = 0;
  let converged = false;
  const confirmConvergence = (evaluation) => {
    const informationScale = Math.max(...evaluation.information.map((row, index) => Math.abs(row[index])));
    if (informationScale < count * 1e-7) {
      throw new RangeError('Die logistische Regression ist numerisch nicht identifizierbar, möglicherweise wegen Separation.');
    }
    return true;
  };
  for (; iterations < 100; iterations++) {
    const gradientMagnitude = Math.max(...current.gradient.map(Math.abs));
    if (gradientMagnitude < 1e-8) {
      confirmConvergence(current);
      converged = true;
      break;
    }
    const lower = choleskyDecomposition(current.information);
    const step = solveCholesky(lower, current.gradient);
    let stepScale = 1;
    let candidate;
    while (stepScale >= 1 / 1048576) {
      const proposed = coefficients.map((value, index) => value + stepScale * step[index]);
      const evaluation = evaluate(proposed);
      if (evaluation.logLikelihood > current.logLikelihood) {
        candidate = { coefficients: proposed, evaluation };
        break;
      }
      stepScale /= 2;
    }
    if (!candidate) {
      if (gradientMagnitude < 1e-6) {
        confirmConvergence(current);
        converged = true;
        break;
      }
      throw new RangeError('Die logistische Regression konvergiert nicht, möglicherweise wegen Separation.');
    }
    const maximumScaledStep = Math.max(...step.map((value) => Math.abs(value * stepScale)));
    coefficients = candidate.coefficients;
    current = candidate.evaluation;
    if (maximumScaledStep < 1e-8) {
      confirmConvergence(current);
      converged = true;
      iterations++;
      break;
    }
  }
  if (!converged) {
    throw new RangeError('Die logistische Regression konvergiert nicht innerhalb von 100 Iterationen.');
  }

  const lower = choleskyDecomposition(current.information);
  const inverseInformation = Array.from({ length: coefficientCount }, () =>
    Array(coefficientCount).fill(0));
  for (let column = 0; column < coefficientCount; column++) {
    const unit = Array(coefficientCount).fill(0);
    unit[column] = 1;
    const solution = solveCholesky(lower, unit);
    solution.forEach((value, row) => { inverseInformation[row][column] = value; });
  }
  const transform = Array.from({ length: coefficientCount }, () =>
    Array(coefficientCount).fill(0));
  transform[0][0] = 1;
  for (let predictor = 0; predictor < predictorCount; predictor++) {
    transform[0][predictor + 1] = -featureMeans[predictor] / featureScales[predictor];
    transform[predictor + 1][predictor + 1] = 1 / featureScales[predictor];
  }
  const estimates = transform.map((row) =>
    row.reduce((sum, value, index) => sum + value * coefficients[index], 0));
  const covariance = transform.map((row) => transform.map((column) =>
    row.reduce((sum, first, firstIndex) =>
      sum + first * inverseInformation[firstIndex].reduce((inner, second, secondIndex) =>
        inner + second * column[secondIndex], 0), 0)));
  const criticalValue = normalQuantile((1 + confidence) / 2);
  const coefficientResults = estimates.map((estimate, index) => {
    const standardError = Math.sqrt(covariance[index][index]);
    const statistic = estimate / standardError;
    const oddsRatio = Math.exp(estimate);
    return {
      term: index === 0 ? 'Achsenabschnitt' : `x${index}`,
      estimate,
      oddsRatio,
      standardError,
      statistic,
      pValue: 2 * (1 - normalCdf(Math.abs(statistic), 0, 1)),
      oddsRatioConfidenceInterval: {
        lower: Math.exp(estimate - criticalValue * standardError),
        upper: Math.exp(estimate + criticalValue * standardError),
      },
      confidenceInterval: {
        lower: estimate - criticalValue * standardError,
        upper: estimate + criticalValue * standardError,
        confidence,
      },
    };
  });
  const nullLogLikelihood = positiveCount * Math.log(positiveCount / count) +
    (count - positiveCount) * Math.log((count - positiveCount) / count);
  const likelihoodRatio = Math.max(0, 2 * (current.logLikelihood - nullLogLikelihood));
  const probabilityRanks = averageRanks(current.probabilities);
  const positiveRankSum = probabilityRanks.reduce((sum, rank, index) =>
    sum + (response[index] === 1 ? rank : 0), 0);
  const rocAuc = (positiveRankSum - positiveCount * (positiveCount + 1) / 2) /
    (positiveCount * (count - positiveCount));
  const brierScore = current.probabilities.reduce((sum, probability, index) =>
    sum + (probability - response[index]) ** 2, 0) / count;
  const classificationMetrics = binaryClassificationMetrics(current.probabilities, response);
  return {
    count,
    predictorCount,
    coefficients: coefficientResults,
    logLikelihood: current.logLikelihood,
    deviance: -2 * current.logLikelihood,
    nullDeviance: -2 * nullLogLikelihood,
    likelihoodRatio,
    likelihoodRatioDegreesOfFreedom: predictorCount,
    likelihoodRatioPValue: Math.max(0, 1 - chiSquareCdf(likelihoodRatio, predictorCount)),
    mcfaddenRSquared: 1 - current.logLikelihood / nullLogLikelihood,
    rocAuc,
    brierScore,
    ...classificationMetrics,
    iterations,
    probabilities: current.probabilities,
  };
}

export function poissonRegression(predictors, response, exposure, confidence = 0.95) {
  if (!Array.isArray(predictors) || !Array.isArray(response) ||
      predictors.length !== response.length || predictors.length > 10000 ||
      predictors.some((row) => !Array.isArray(row))) {
    throw new RangeError('Prädiktoren und Zielvariable brauchen gleich viele gültige Beobachtungen.');
  }
  const predictorCount = predictors[0]?.length ?? 0;
  const coefficientCount = predictorCount + 1;
  if (predictorCount < 1 || predictorCount > 20 ||
      predictors.some((row) => row.length !== predictorCount) ||
      predictors.length <= coefficientCount) {
    throw new RangeError('Die Poisson-Regression braucht 1 bis 20 Prädiktoren und mehr Beobachtungen als Koeffizienten.');
  }
  if (predictors.flat().some((value) => !Number.isFinite(value)) ||
      response.some((value) => !Number.isSafeInteger(value) || value < 0)) {
    throw new RangeError('Prädiktoren müssen endlich und Zielwerte ganzzahlige, nichtnegative Häufigkeiten sein.');
  }
  if (!Number.isFinite(confidence) || confidence <= 0 || confidence >= 1) {
    throw new RangeError('Das Konfidenzniveau muss strikt zwischen 0 und 1 liegen.');
  }
  const count = response.length;
  const exposures = exposure === undefined ? Array(count).fill(1) : exposure;
  if (!Array.isArray(exposures) || exposures.length !== count ||
      exposures.some((value) => !Number.isFinite(value) || value <= 0)) {
    throw new RangeError('Expositionen müssen für jede Beobachtung positiv und endlich sein.');
  }
  const totalCount = response.reduce((sum, value) => sum + value, 0);
  if (!(totalCount > 0) || !Number.isFinite(totalCount)) {
    throw new RangeError('Die Zielvariable muss mindestens ein Ereignis enthalten.');
  }
  const featureMeans = Array.from({ length: predictorCount }, (_, column) =>
    predictors.reduce((current, row, index) =>
      current * (index / (index + 1)) + row[column] / (index + 1), 0));
  const featureScales = Array.from({ length: predictorCount }, (_, column) =>
    Math.sqrt(predictors.reduce((sum, row) =>
      sum + (row[column] - featureMeans[column]) ** 2, 0) / (count - 1)));
  if (featureScales.some((scale) => !Number.isFinite(scale) || scale === 0)) {
    throw new RangeError('Jeder Prädiktor muss eine positive, endliche Streuung haben.');
  }
  const design = predictors.map((row) => [
    1,
    ...row.map((value, column) => (value - featureMeans[column]) / featureScales[column]),
  ]);
  const offsets = exposures.map(Math.log);
  const evaluate = (coefficients) => {
    const gradient = Array(coefficientCount).fill(0);
    const information = Array.from({ length: coefficientCount }, () =>
      Array(coefficientCount).fill(0));
    const expectedCounts = Array(count);
    let logLikelihood = 0;
    for (let observation = 0; observation < count; observation++) {
      const linearPredictor = offsets[observation] + design[observation].reduce((sum, value, index) =>
        sum + value * coefficients[index], 0);
      if (!Number.isFinite(linearPredictor) || linearPredictor > Math.log(Number.MAX_VALUE)) {
        throw new RangeError('Die erwartete Ereignisrate liegt außerhalb des Zahlenbereichs.');
      }
      const expected = Math.exp(linearPredictor);
      expectedCounts[observation] = expected;
      logLikelihood += response[observation] * linearPredictor - expected - logGamma(response[observation] + 1);
      for (let row = 0; row < coefficientCount; row++) {
        const rowValue = design[observation][row];
        gradient[row] += rowValue * (response[observation] - expected);
        for (let column = row; column < coefficientCount; column++) {
          information[row][column] += rowValue * design[observation][column] * expected;
        }
      }
    }
    for (let row = 0; row < coefficientCount; row++) {
      for (let column = 0; column < row; column++) information[row][column] = information[column][row];
    }
    if (!Number.isFinite(logLikelihood) ||
        gradient.some((value) => !Number.isFinite(value)) ||
        information.flat().some((value) => !Number.isFinite(value))) {
      throw new RangeError('Die Poisson-Likelihood ist numerisch nicht auswertbar.');
    }
    return { logLikelihood, gradient, information, expectedCounts };
  };

  const meanExposure = exposures.reduce((mean, value, index) =>
    mean * (index / (index + 1)) + value / (index + 1), 0);
  let coefficients = Array(coefficientCount).fill(0);
  coefficients[0] = Math.log(totalCount / count) - Math.log(meanExposure);
  let current = evaluate(coefficients);
  let iterations = 0;
  let converged = false;
  const gradientTolerance = Math.max(1, totalCount) * 1e-10;
  for (; iterations < 100; iterations++) {
    const gradientMagnitude = Math.max(...current.gradient.map(Math.abs));
    if (gradientMagnitude < gradientTolerance) {
      converged = true;
      break;
    }
    const lower = choleskyDecomposition(current.information);
    const step = solveCholesky(lower, current.gradient);
    let stepScale = 1;
    let candidate;
    while (stepScale >= 1 / 1048576) {
      const proposed = coefficients.map((value, index) => value + stepScale * step[index]);
      const evaluation = evaluate(proposed);
      if (evaluation.logLikelihood > current.logLikelihood) {
        candidate = { coefficients: proposed, evaluation };
        break;
      }
      stepScale /= 2;
    }
    if (!candidate) {
      if (gradientMagnitude < gradientTolerance * 100) {
        converged = true;
        break;
      }
      throw new RangeError('Die Poisson-Regression konvergiert nicht numerisch.');
    }
    const maximumScaledStep = Math.max(...step.map((value) => Math.abs(value * stepScale)));
    coefficients = candidate.coefficients;
    current = candidate.evaluation;
    if (maximumScaledStep < 1e-8) {
      converged = true;
      iterations++;
      break;
    }
  }
  if (!converged) throw new RangeError('Die Poisson-Regression konvergiert nicht innerhalb von 100 Iterationen.');

  const lower = choleskyDecomposition(current.information);
  const inverseInformation = Array.from({ length: coefficientCount }, () =>
    Array(coefficientCount).fill(0));
  for (let column = 0; column < coefficientCount; column++) {
    const unit = Array(coefficientCount).fill(0);
    unit[column] = 1;
    solveCholesky(lower, unit).forEach((value, row) => { inverseInformation[row][column] = value; });
  }
  const transform = Array.from({ length: coefficientCount }, () =>
    Array(coefficientCount).fill(0));
  transform[0][0] = 1;
  for (let predictor = 0; predictor < predictorCount; predictor++) {
    transform[0][predictor + 1] = -featureMeans[predictor] / featureScales[predictor];
    transform[predictor + 1][predictor + 1] = 1 / featureScales[predictor];
  }
  const estimates = transform.map((row) =>
    row.reduce((sum, value, index) => sum + value * coefficients[index], 0));
  const covariance = transform.map((row) => transform.map((column) =>
    row.reduce((sum, first, firstIndex) =>
      sum + first * inverseInformation[firstIndex].reduce((inner, second, secondIndex) =>
        inner + second * column[secondIndex], 0), 0)));
  const criticalValue = normalQuantile((1 + confidence) / 2);
  const coefficientResults = estimates.map((estimate, index) => {
    const standardError = Math.sqrt(covariance[index][index]);
    const statistic = estimate / standardError;
    return {
      term: index === 0 ? 'Achsenabschnitt' : `x${index}`,
      estimate,
      standardError,
      statistic,
      pValue: 2 * (1 - normalCdf(Math.abs(statistic), 0, 1)),
      confidenceInterval: {
        lower: estimate - criticalValue * standardError,
        upper: estimate + criticalValue * standardError,
        confidence,
      },
    };
  });
  const logNullRate = Math.log(totalCount / count) - Math.log(meanExposure);
  const nullLogLikelihood = response.reduce((sum, value, index) => {
    const logExpected = logNullRate + offsets[index];
    if (logExpected > Math.log(Number.MAX_VALUE)) return Number.NaN;
    const expected = Math.exp(logExpected);
    return sum + value * logExpected - expected - logGamma(value + 1);
  }, 0);
  const likelihoodRatio = Math.max(0, 2 * (current.logLikelihood - nullLogLikelihood));
  const deviance = response.reduce((sum, value, index) => {
    const expected = current.expectedCounts[index];
    return sum + 2 * (value === 0 ? expected : value * Math.log(value / expected) - (value - expected));
  }, 0);
  const pearsonChiSquare = response.reduce((sum, value, index) => {
    const expected = current.expectedCounts[index];
    if (!(expected > 0)) return Number.NaN;
    return sum + (value - expected) ** 2 / expected;
  }, 0);
  const dispersionDegreesOfFreedom = count - coefficientCount;
  const pearsonDispersion = pearsonChiSquare / dispersionDegreesOfFreedom;
  const overdispersionPValue = 1 - chiSquareCdf(pearsonChiSquare, dispersionDegreesOfFreedom);
  if (![nullLogLikelihood, likelihoodRatio, deviance, pearsonChiSquare,
    pearsonDispersion, overdispersionPValue].every(Number.isFinite)) {
    throw new RangeError('Die Poisson-Anpassungsgüte ist numerisch nicht darstellbar.');
  }
  return {
    count,
    predictorCount,
    coefficients: coefficientResults,
    logLikelihood: current.logLikelihood,
    deviance: Math.max(0, deviance),
    nullDeviance: Math.max(0, -2 * nullLogLikelihood),
    likelihoodRatio,
    likelihoodRatioDegreesOfFreedom: predictorCount,
    likelihoodRatioPValue: Math.max(0, 1 - chiSquareCdf(likelihoodRatio, predictorCount)),
    pearsonChiSquare,
    dispersionDegreesOfFreedom,
    pearsonDispersion,
    overdispersionPValue: Math.max(0, Math.min(1, overdispersionPValue)),
    mcfaddenRSquared: 1 - current.logLikelihood / nullLogLikelihood,
    iterations,
    expectedCounts: current.expectedCounts,
  };
}

export function mcnemarTest(beforeValues, afterValues, confidence = 0.95) {
  if (!Array.isArray(beforeValues) || !Array.isArray(afterValues) ||
      beforeValues.length !== afterValues.length || beforeValues.length < 2 ||
      beforeValues.length > 10000) {
    throw new RangeError('McNemar braucht gleich viele gepaarte Beobachtungen, mindestens zwei und höchstens 10.000.');
  }
  if (beforeValues.some((value) => value !== 0 && value !== 1) ||
      afterValues.some((value) => value !== 0 && value !== 1)) {
    throw new RangeError('McNemar-Eingaben müssen binäre Werte 0 oder 1 sein.');
  }
  if (!Number.isFinite(confidence) || confidence <= 0 || confidence >= 1) {
    throw new RangeError('Das Konfidenzniveau muss strikt zwischen 0 und 1 liegen.');
  }
  let firstOnly = 0;
  let secondOnly = 0;
  beforeValues.forEach((value, index) => {
    if (value === 1 && afterValues[index] === 0) firstOnly++;
    if (value === 0 && afterValues[index] === 1) secondOnly++;
  });
  const discordantPairs = firstOnly + secondOnly;
  if (discordantPairs === 0) {
    return {
      pairCount: beforeValues.length,
      firstOnly,
      secondOnly,
      discordantPairs,
      directionProbability: null,
      pValue: 1,
      confidenceInterval: null,
    };
  }
  const exact = exactBinomialTest(firstOnly, discordantPairs, 0.5, confidence);
  return {
    pairCount: beforeValues.length,
    firstOnly,
    secondOnly,
    discordantPairs,
    directionProbability: exact.observedProportion,
    pValue: exact.pValue,
    confidenceInterval: exact.confidenceInterval,
  };
}

export function welchTTest(firstValues, secondValues, confidence = 0.95) {
  if (!Array.isArray(firstValues) || !Array.isArray(secondValues) ||
      firstValues.length < 2 || secondValues.length < 2 ||
      firstValues.length > 10000 || secondValues.length > 10000) {
    throw new RangeError('Für den Welch-Test braucht jede Stichprobe mindestens zwei Werte.');
  }
  if ([...firstValues, ...secondValues].some((value) => !Number.isFinite(value))) {
    throw new RangeError('Alle Stichprobenwerte müssen endlich sein.');
  }
  if (!Number.isFinite(confidence) || confidence <= 0 || confidence >= 1) {
    throw new RangeError('Das Konfidenzniveau muss strikt zwischen 0 und 1 liegen.');
  }
  const first = describeData(firstValues);
  const second = describeData(secondValues);
  const firstTerm = first.variance / first.count;
  const secondTerm = second.variance / second.count;
  const standardError = Math.sqrt(firstTerm + secondTerm);
  const difference = first.mean - second.mean;
  if (standardError === 0) {
    if (difference === 0) throw new RangeError('Die Stichproben haben keine beobachtbare Streuung.');
    return {
      difference,
      standardError: 0,
      testStatistic: Math.sign(difference) * Infinity,
      degreesOfFreedom: Infinity,
      pValue: 0,
      confidence,
      confidenceInterval: { lower: difference, upper: difference },
    };
  }
  const degreesOfFreedom = (firstTerm + secondTerm) ** 2 /
    ((firstTerm ** 2 / (first.count - 1)) + (secondTerm ** 2 / (second.count - 1)));
  const testStatistic = difference / standardError;
  const pValue = 2 * studentTCdf(-Math.abs(testStatistic), degreesOfFreedom);
  const criticalValue = studentTQuantile((1 + confidence) / 2, degreesOfFreedom);
  const marginOfError = criticalValue * standardError;
  return {
    difference,
    standardError,
    testStatistic,
    degreesOfFreedom,
    pValue,
    confidence,
    confidenceInterval: {
      lower: difference - marginOfError,
      upper: difference + marginOfError,
    },
  };
}

export function pairedTTest(beforeValues, afterValues, confidence = 0.95) {
  if (!Array.isArray(beforeValues) || !Array.isArray(afterValues) ||
      beforeValues.length !== afterValues.length || beforeValues.length < 2) {
    throw new RangeError('Gepaarte Stichproben brauchen gleich viele Paare und mindestens zwei Beobachtungen.');
  }
  const differences = beforeValues.map((value, index) => afterValues[index] - value);
  if (differences.some((value) => !Number.isFinite(value))) {
    throw new RangeError('Alle paarweisen Differenzen müssen endlich sein.');
  }
  const summary = describeData(differences);
  if (summary.standardDeviation === null || summary.standardDeviation === 0) {
    if (summary.mean === 0) throw new RangeError('Die Differenzen sind konstant null.');
    throw new RangeError('Die Differenzen haben keine beobachtbare Streuung.');
  }
  const testStatistic = summary.mean / summary.standardError;
  const degreesOfFreedom = differences.length - 1;
  const pValue = 2 * studentTCdf(-Math.abs(testStatistic), degreesOfFreedom);
  const interval = meanConfidenceInterval(differences, confidence);
  return {
    meanDifference: summary.mean,
    standardError: summary.standardError,
    testStatistic,
    degreesOfFreedom,
    pValue,
    confidence,
    confidenceInterval: { lower: interval.lower, upper: interval.upper },
  };
}

export function oneSampleTTest(values, hypothesizedMean, confidence = 0.95) {
  if (!Array.isArray(values) || values.length < 2 || values.length > 10000) {
    throw new RangeError('Für den Einstichproben-t-Test werden mindestens zwei Werte benötigt.');
  }
  if ([...values, hypothesizedMean].some((value) => !Number.isFinite(value))) {
    throw new RangeError('Daten und Hypothesenmittelwert müssen endlich sein.');
  }
  if (!Number.isFinite(confidence) || confidence <= 0 || confidence >= 1) {
    throw new RangeError('Das Konfidenzniveau muss strikt zwischen 0 und 1 liegen.');
  }
  const summary = describeData(values);
  if (summary.standardDeviation === null || summary.standardDeviation === 0) {
    throw new RangeError('Die Stichprobe hat keine beobachtbare Streuung.');
  }
  const testStatistic = (summary.mean - hypothesizedMean) / summary.standardError;
  const degreesOfFreedom = values.length - 1;
  const pValue = 2 * studentTCdf(-Math.abs(testStatistic), degreesOfFreedom);
  const interval = meanConfidenceInterval(values, confidence);
  return {
    mean: summary.mean,
    hypothesizedMean,
    difference: summary.mean - hypothesizedMean,
    standardError: summary.standardError,
    testStatistic,
    degreesOfFreedom,
    pValue,
    confidence,
    confidenceInterval: { lower: interval.lower, upper: interval.upper },
  };
}

function regularizedLowerGamma(shape, x) {
  if (x < 0) throw new RangeError('Der Gamma-Skalierungswert darf nicht negativ sein.');
  if (x === 0) return 0;
  if (shape <= 0) throw new RangeError('Der Gamma-Parameter muss positiv sein.');
  const epsilon = 1e-14;
  if (x < shape + 1) {
    let term = 1 / shape;
    let sum = term;
    let a = shape;
    for (let iteration = 0; iteration < 1000; iteration++) {
      a++;
      term *= x / a;
      sum += term;
      if (Math.abs(term) < Math.abs(sum) * epsilon) break;
    }
    return sum * Math.exp(-x + shape * Math.log(x) - logGamma(shape));
  }
  let b = x + 1 - shape;
  let c = 1 / 1e-300;
  let d = 1 / b;
  let fraction = d;
  for (let iteration = 1; iteration <= 1000; iteration++) {
    const coefficient = -iteration * (iteration - shape);
    b += 2;
    d = coefficient * d + b;
    if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + coefficient / c;
    if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d;
    const delta = d * c;
    fraction *= delta;
    if (Math.abs(delta - 1) < epsilon) break;
  }
  return 1 - Math.exp(-x + shape * Math.log(x) - logGamma(shape)) * fraction;
}

export function chiSquareCdf(value, degreesOfFreedom) {
  if (!Number.isFinite(value) || value < 0) throw new RangeError('Der Chi-Quadrat-Wert muss endlich und nicht negativ sein.');
  if (!Number.isInteger(degreesOfFreedom) || degreesOfFreedom < 1) {
    throw new RangeError('Die Freiheitsgrade müssen eine positive ganze Zahl sein.');
  }
  return regularizedLowerGamma(degreesOfFreedom / 2, value / 2);
}

export function chiSquareGoodnessOfFit(observed, expected) {
  if (!Array.isArray(observed) || !Array.isArray(expected) ||
      observed.length !== expected.length || observed.length < 2) {
    throw new RangeError('Beobachtete und erwartete Häufigkeiten brauchen gleiche Länge und mindestens zwei Klassen.');
  }
  if (observed.some((value) => !Number.isInteger(value) || value < 0) ||
      expected.some((value) => !Number.isFinite(value) || value <= 0)) {
    throw new RangeError('Beobachtungen müssen ganze nichtnegative Häufigkeiten und Erwartungen positiv sein.');
  }
  const statistic = observed.reduce((total, value, index) =>
    total + (value - expected[index]) ** 2 / expected[index], 0);
  const degreesOfFreedom = observed.length - 1;
  const pValue = 1 - chiSquareCdf(statistic, degreesOfFreedom);
  return {
    statistic,
    degreesOfFreedom,
    pValue,
    expected,
    standardizedResiduals: observed.map((value, index) =>
      (value - expected[index]) / Math.sqrt(expected[index])),
  };
}

export function chiSquareContingency(table) {
  if (!Array.isArray(table) || table.length < 2 || table.some((row) => !Array.isArray(row) || row.length < 2)) {
    throw new RangeError('Die Kontingenztafel braucht mindestens 2 × 2 Zellen.');
  }
  const columns = table[0].length;
  if (table.some((row) => row.length !== columns) ||
      table.some((row) => row.some((value) => !Number.isInteger(value) || value < 0))) {
    throw new RangeError('Alle Tabellenzellen müssen ganzzahlige, nichtnegative Häufigkeiten enthalten.');
  }
  if (table.length * columns > 10000) throw new RangeError('Die Kontingenztafel ist zu groß.');
  const rowTotals = table.map((row) => row.reduce((total, value) => total + value, 0));
  const columnTotals = Array.from({ length: columns }, (_, column) =>
    table.reduce((total, row) => total + row[column], 0));
  const grandTotal = rowTotals.reduce((total, value) => total + value, 0);
  if (grandTotal === 0) throw new RangeError('Die Kontingenztafel darf nicht leer sein.');
  const expected = table.map((row, rowIndex) =>
    row.map((_, columnIndex) => rowTotals[rowIndex] * columnTotals[columnIndex] / grandTotal));
  if (expected.some((row) => row.some((value) => value < 5))) {
    throw new RangeError('Mindestens eine erwartete Zellhäufigkeit ist kleiner als 5. Das asymptotische Chi-Quadrat-Ergebnis ist hier nicht geeignet.');
  }
  const statistic = table.reduce((total, row, rowIndex) =>
    total + row.reduce((rowTotal, value, columnIndex) =>
      rowTotal + (value - expected[rowIndex][columnIndex]) ** 2 / expected[rowIndex][columnIndex], 0), 0);
  const degreesOfFreedom = (table.length - 1) * (columns - 1);
  const pValue = 1 - chiSquareCdf(statistic, degreesOfFreedom);
  const phi = grandTotal > 0 ? Math.sqrt(statistic / grandTotal) : 0;
  const cramerV = Math.sqrt(statistic / (grandTotal * (Math.min(table.length, columns) - 1)));
  return { statistic, degreesOfFreedom, pValue, expected, phi, cramerV };
}

export function fisherExactTest(table) {
  if (!Array.isArray(table) || table.length !== 2 ||
      table.some((row) => !Array.isArray(row) || row.length !== 2 ||
        row.some((value) => !Number.isInteger(value) || value < 0))) {
    throw new RangeError('Der exakte Fisher-Test braucht eine 2 × 2-Tafel mit ganzzahligen, nichtnegativen Häufigkeiten.');
  }
  const [[a, b], [c, d]] = table;
  const firstRow = a + b;
  const firstColumn = a + c;
  const total = firstRow + c + d;
  if (total < 1 || total > 100000) {
    throw new RangeError('Die Fisher-Kontingenztafel muss zwischen 1 und 100.000 Beobachtungen enthalten.');
  }
  const logChoose = (n, k) => logGamma(n + 1) - logGamma(k + 1) - logGamma(n - k + 1);
  const logProbability = (firstCell) =>
    logChoose(firstColumn, firstCell) +
    logChoose(total - firstColumn, firstRow - firstCell) -
    logChoose(total, firstRow);
  const lower = Math.max(0, firstRow - (total - firstColumn));
  const upper = Math.min(firstRow, firstColumn);
  const observedLogProbability = logProbability(a);
  const probabilities = [];
  for (let firstCell = lower; firstCell <= upper; firstCell++) {
    const candidateLogProbability = logProbability(firstCell);
    if (candidateLogProbability <= observedLogProbability + 1e-12) {
      probabilities.push(candidateLogProbability);
    }
  }
  const largestLogProbability = probabilities.reduce((largest, value) => Math.max(largest, value), -Infinity);
  const pValue = Math.min(1, Math.exp(largestLogProbability) *
    probabilities.reduce((sum, value) => sum + Math.exp(value - largestLogProbability), 0));
  return {
    pValue,
    observedProbability: Math.exp(observedLogProbability),
    probabilityTableCount: upper - lower + 1,
    extremeTableCount: probabilities.length,
  };
}

export function oneWayAnova(groups) {
  if (!Array.isArray(groups) || groups.length < 2 || groups.length > 20 ||
      groups.some((group) => !Array.isArray(group) || group.length < 2)) {
    throw new RangeError('Die ANOVA braucht zwischen 2 und 20 Gruppen mit mindestens zwei Werten je Gruppe.');
  }
  const flat = groups.flat();
  if (flat.length > 10000 || flat.some((value) => !Number.isFinite(value))) {
    throw new RangeError('Die ANOVA enthält ungültige oder zu viele Werte.');
  }
  const grandMean = flat.reduce((total, value) => total + value, 0) / flat.length;
  const betweenSumSquares = groups.reduce((total, group) => {
    const mean = group.reduce((sum, value) => sum + value, 0) / group.length;
    return total + group.length * (mean - grandMean) ** 2;
  }, 0);
  const withinSumSquares = groups.reduce((total, group) => {
    const mean = group.reduce((sum, value) => sum + value, 0) / group.length;
    return total + group.reduce((groupTotal, value) => groupTotal + (value - mean) ** 2, 0);
  }, 0);
  const betweenDegreesOfFreedom = groups.length - 1;
  const withinDegreesOfFreedom = flat.length - groups.length;
  const betweenMeanSquare = betweenSumSquares / betweenDegreesOfFreedom;
  const withinMeanSquare = withinSumSquares / withinDegreesOfFreedom;
  if (withinMeanSquare === 0) throw new RangeError('Die Gruppen haben keine Reststreuung.');
  const statistic = betweenMeanSquare / withinMeanSquare;
  const pValue = fDistributionSurvival(statistic, betweenDegreesOfFreedom, withinDegreesOfFreedom);
  return {
    statistic,
    pValue,
    betweenSumSquares,
    withinSumSquares,
    totalSumSquares: betweenSumSquares + withinSumSquares,
    betweenDegreesOfFreedom,
    withinDegreesOfFreedom,
    betweenMeanSquare,
    withinMeanSquare,
  };
}

export function welchOneWayAnova(groups) {
  if (!Array.isArray(groups) || groups.length < 2 || groups.length > 20 ||
      groups.some((group) => !Array.isArray(group) || group.length < 2)) {
    throw new RangeError('Die Welch-ANOVA braucht zwischen 2 und 20 Gruppen mit mindestens zwei Werten je Gruppe.');
  }
  const observations = groups.reduce((total, group) => total + group.length, 0);
  if (observations > 10000 || groups.flat().some((value) => !Number.isFinite(value))) {
    throw new RangeError('Die Welch-ANOVA enthält ungültige oder zu viele Werte.');
  }
  const summaries = groups.map(describeData);
  if (summaries.some((summary) => summary.variance === null || summary.variance <= 0)) {
    throw new RangeError('Jede Gruppe der Welch-ANOVA braucht eine positive, endliche Stichprobenvarianz.');
  }
  const weights = summaries.map((summary) => summary.count / summary.variance);
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const weightedMean = summaries.reduce((sum, summary, index) =>
    sum + weights[index] * summary.mean, 0) / totalWeight;
  const correctionSum = weights.reduce((sum, weight, index) =>
    sum + (1 - weight / totalWeight) ** 2 / (summaries[index].count - 1), 0);
  const groupCount = groups.length;
  const numeratorDegreesOfFreedom = groupCount - 1;
  const denominatorDegreesOfFreedom = (groupCount ** 2 - 1) / (3 * correctionSum);
  const correction = 1 + (2 * (groupCount - 2) / (groupCount ** 2 - 1)) * correctionSum;
  const between = weights.reduce((sum, weight, index) =>
    sum + weight * (summaries[index].mean - weightedMean) ** 2, 0);
  const statistic = between / (numeratorDegreesOfFreedom * correction);
  if (![totalWeight, weightedMean, correctionSum, denominatorDegreesOfFreedom, statistic]
    .every(Number.isFinite) || totalWeight <= 0 || correctionSum <= 0 || denominatorDegreesOfFreedom <= 0) {
    throw new RangeError('Die Welch-ANOVA ist numerisch nicht auswertbar.');
  }
  const pairwiseComparisons = [];
  for (let first = 0; first < groupCount; first++) {
    for (let second = first + 1; second < groupCount; second++) {
      const comparison = welchTTest(groups[first], groups[second]);
      pairwiseComparisons.push({
        firstGroup: first + 1,
        secondGroup: second + 1,
        meanDifference: comparison.difference,
        statistic: comparison.testStatistic,
        degreesOfFreedom: comparison.degreesOfFreedom,
        pValue: comparison.pValue,
      });
    }
  }
  const adjustedPValues = adjustPValues(pairwiseComparisons.map(({ pValue }) => pValue), 'holm');
  pairwiseComparisons.forEach((comparison, index) => {
    comparison.adjustedPValue = adjustedPValues[index];
  });
  return {
    statistic,
    numeratorDegreesOfFreedom,
    denominatorDegreesOfFreedom,
    pValue: fDistributionSurvival(statistic, numeratorDegreesOfFreedom, denominatorDegreesOfFreedom),
    groupCount,
    observationCount: observations,
    correction,
    pairwiseComparisons,
  };
}

export function parseTwoWayAnovaData(source) {
  const rows = source.split(/\r?\n/).map((row) => row.trim()).filter(Boolean);
  if (rows.length < 5 || rows.length > 10000) {
    throw new RangeError('Die Zwei-Faktor-ANOVA braucht 5 bis 10.000 Beobachtungszeilen.');
  }
  return rows.map((row) => {
    const [factorA, factorB, rawValue, ...extra] = row.split(/[;\t]/).map((value) => value.trim());
    const value = Number(rawValue?.replace(',', '.'));
    if (extra.length || !factorA || !factorB || !Number.isFinite(value) ||
        factorA.length > 80 || factorB.length > 80) {
      throw new RangeError('Jede Zeile braucht Faktor A, Faktor B und einen endlichen Messwert, getrennt durch Semikolon oder Tab.');
    }
    return { factorA, factorB, value };
  });
}

export function twoWayAnova(observations) {
  if (!Array.isArray(observations) || observations.length < 5 || observations.length > 10000 ||
      observations.some((item) => !item || typeof item.factorA !== 'string' ||
        typeof item.factorB !== 'string' || !item.factorA || !item.factorB ||
        item.factorA.length > 80 || item.factorB.length > 80 ||
        !Number.isFinite(item.value))) {
    throw new RangeError('Die Zwei-Faktor-ANOVA braucht mindestens 8 gültige Beobachtungen.');
  }
  const factorALevels = [...new Set(observations.map((item) => item.factorA))];
  const factorBLevels = [...new Set(observations.map((item) => item.factorB))];
  if (factorALevels.length < 2 || factorBLevels.length < 2 ||
      factorALevels.length > 10 || factorBLevels.length > 10) {
    throw new RangeError('Jeder Faktor braucht 2 bis 10 Stufen.');
  }
  const cells = factorALevels.map(() => factorBLevels.map(() => []));
  const factorAIndex = new Map(factorALevels.map((level, index) => [level, index]));
  const factorBIndex = new Map(factorBLevels.map((level, index) => [level, index]));
  observations.forEach(({ factorA, factorB, value }) =>
    cells[factorAIndex.get(factorA)][factorBIndex.get(factorB)].push(value));
  const replicateCounts = cells.map((row) => row.map((cell) => cell.length));
  if (replicateCounts.some((row) => row.some((count) => count === 0))) {
    throw new RangeError('Alle Faktor-Kombinationen müssen mindestens eine Beobachtung enthalten.');
  }
  const cellCount = factorALevels.length * factorBLevels.length;
  if (observations.length <= cellCount) {
    throw new RangeError('Für eine Fehlervarianz braucht das Design mehr Beobachtungen als Faktor-Kombinationen.');
  }
  const replicateCount = replicateCounts[0][0];
  const isBalanced = replicateCounts.every((row) => row.every((count) => count === replicateCount));
  if (!isBalanced) {
    return unbalancedTwoWayAnova(observations, factorALevels, factorBLevels, factorAIndex, factorBIndex, replicateCounts);
  }
  const mean = (values) => values.reduce((current, value, index) =>
    current * (index / (index + 1)) + value / (index + 1), 0);
  const grandMean = mean(observations.map(({ value }) => value));
  const cellMeans = cells.map((row) => row.map(mean));
  const factorAMeans = cellMeans.map((row) => mean(row));
  const factorBMeans = factorBLevels.map((_, column) =>
    mean(cellMeans.map((row) => row[column])));
  const factorASumSquares = factorBLevels.length * replicateCount *
    factorAMeans.reduce((sum, value) => sum + (value - grandMean) ** 2, 0);
  const factorBSumSquares = factorALevels.length * replicateCount *
    factorBMeans.reduce((sum, value) => sum + (value - grandMean) ** 2, 0);
  const interactionSumSquares = replicateCount * cellMeans.reduce((total, row, factorA) =>
    total + row.reduce((sum, value, factorB) =>
      sum + (value - factorAMeans[factorA] - factorBMeans[factorB] + grandMean) ** 2, 0), 0);
  const errorSumSquares = cells.reduce((total, row, factorA) =>
    total + row.reduce((sum, cell, factorB) =>
      sum + cell.reduce((cellSum, value) =>
        cellSum + (value - cellMeans[factorA][factorB]) ** 2, 0), 0), 0);
  const errorDegreesOfFreedom = factorALevels.length * factorBLevels.length * (replicateCount - 1);
  const errorMeanSquare = errorSumSquares / errorDegreesOfFreedom;
  if (!(errorMeanSquare > 0) || !Number.isFinite(errorMeanSquare) ||
      ![factorASumSquares, factorBSumSquares, interactionSumSquares].every(Number.isFinite)) {
    throw new RangeError('Die ANOVA benötigt endliche Quadratsummen und eine positive Reststreuung.');
  }
  const effect = (sumSquares, degreesOfFreedom) => {
    const meanSquare = sumSquares / degreesOfFreedom;
    const statistic = meanSquare / errorMeanSquare;
    return {
      sumSquares,
      degreesOfFreedom,
      meanSquare,
      statistic,
      pValue: fDistributionSurvival(statistic, degreesOfFreedom, errorDegreesOfFreedom),
    };
  };
  const factorA = effect(factorASumSquares, factorALevels.length - 1);
  const factorB = effect(factorBSumSquares, factorBLevels.length - 1);
  const interaction = effect(
    interactionSumSquares,
    (factorALevels.length - 1) * (factorBLevels.length - 1),
  );
  return {
    count: observations.length,
    balanced: true,
    factorALevels,
    factorBLevels,
    replicateCount,
    replicateCounts,
    factorA,
    factorB,
    interaction,
    error: {
      sumSquares: errorSumSquares,
      degreesOfFreedom: errorDegreesOfFreedom,
      meanSquare: errorMeanSquare,
    },
  };
}

function unbalancedTwoWayAnova(observations, factorALevels, factorBLevels, factorAIndex, factorBIndex, replicateCounts) {
  const factorACount = factorALevels.length - 1;
  const factorBCount = factorBLevels.length - 1;
  const additivePredictors = observations.map(({ factorA, factorB }) => {
    const row = [];
    for (let level = 1; level < factorALevels.length; level++) {
      row.push(Number(factorAIndex.get(factorA) === level));
    }
    for (let level = 1; level < factorBLevels.length; level++) {
      row.push(Number(factorBIndex.get(factorB) === level));
    }
    return row;
  });
  const interactionPredictors = observations.map(({ factorA, factorB }) => {
    const row = [];
    for (let levelA = 1; levelA < factorALevels.length; levelA++) {
      for (let levelB = 1; levelB < factorBLevels.length; levelB++) {
        row.push(Number(factorAIndex.get(factorA) === levelA && factorBIndex.get(factorB) === levelB));
      }
    }
    return row;
  });
  const response = observations.map(({ value }) => value);
  const fitAdditive = multipleLinearRegression(additivePredictors, response);
  const fitFactorAOnly = multipleLinearRegression(
    observations.map(({ factorA }) => Array.from(
      { length: factorACount },
      (_, index) => Number(factorAIndex.get(factorA) === index + 1),
    )),
    response,
  );
  const fitFactorBOnly = multipleLinearRegression(
    observations.map(({ factorB }) => Array.from(
      { length: factorBCount },
      (_, index) => Number(factorBIndex.get(factorB) === index + 1),
    )),
    response,
  );
  const fitFull = multipleLinearRegression(
    additivePredictors.map((row, index) => [...row, ...interactionPredictors[index]]),
    response,
  );
  const errorDegreesOfFreedom = fitFull.residualDegreesOfFreedom;
  const errorMeanSquare = fitFull.residualSumSquares / errorDegreesOfFreedom;
  if (!(errorMeanSquare > 0) || !Number.isFinite(errorMeanSquare)) {
    throw new RangeError('Die ANOVA benötigt eine positive, endliche Reststreuung.');
  }
  const partialSumSquares = (reducedError, fullError) => {
    const difference = reducedError - fullError;
    const tolerance = Math.max(1, reducedError, fullError) *
      Number.EPSILON * observations.length * 100;
    if (difference < -tolerance || !Number.isFinite(difference)) {
      throw new RangeError('Die partiellen Quadratsummen sind numerisch nicht stabil.');
    }
    return Math.max(0, difference);
  };
  const factorA = partialSumSquares(fitFactorBOnly.residualSumSquares, fitAdditive.residualSumSquares);
  const factorB = partialSumSquares(fitFactorAOnly.residualSumSquares, fitAdditive.residualSumSquares);
  const interaction = partialSumSquares(fitAdditive.residualSumSquares, fitFull.residualSumSquares);
  const effect = (sumSquares, degreesOfFreedom) => {
    const meanSquare = sumSquares / degreesOfFreedom;
    const statistic = meanSquare / errorMeanSquare;
    return {
      sumSquares,
      degreesOfFreedom,
      meanSquare,
      statistic,
      pValue: fDistributionSurvival(statistic, degreesOfFreedom, errorDegreesOfFreedom),
    };
  };
  return {
    count: observations.length,
    balanced: false,
    sumSquaresType: 'Type II',
    factorALevels,
    factorBLevels,
    replicateCounts,
    factorA: effect(factorA, factorACount),
    factorB: effect(factorB, factorBCount),
    interaction: effect(interaction, factorACount * factorBCount),
    error: {
      sumSquares: fitFull.residualSumSquares,
      degreesOfFreedom: errorDegreesOfFreedom,
      meanSquare: errorMeanSquare,
    },
  };
}

export function repeatedMeasuresAnova(data) {
  if (!Array.isArray(data) || data.length < 2 || data.length > 10000 ||
      data.some((row) => !Array.isArray(row))) {
    throw new RangeError('Die ANOVA mit Messwiederholung braucht 2 bis 10.000 vollständige Personenreihen.');
  }
  const conditionCount = data[0].length;
  if (conditionCount < 2 || conditionCount > 20 ||
      data.some((row) => row.length !== conditionCount)) {
    throw new RangeError('Die Messmatrix braucht 2 bis 20 Bedingungen mit vollständigen Reihen.');
  }
  if (data.flat().some((value) => !Number.isFinite(value))) {
    throw new RangeError('Alle Messwerte müssen endlich sein.');
  }
  const participantCount = data.length;
  const mean = (values) => values.reduce((current, value, index) =>
    current * (index / (index + 1)) + value / (index + 1), 0);
  const conditionMeans = Array.from({ length: conditionCount }, (_, condition) =>
    mean(data.map((row) => row[condition])));
  const participantMeans = data.map(mean);
  const grandMean = mean(data.flat());
  const conditionSumSquares = participantCount *
    conditionMeans.reduce((sum, value) => sum + (value - grandMean) ** 2, 0);
  const participantSumSquares = conditionCount *
    participantMeans.reduce((sum, value) => sum + (value - grandMean) ** 2, 0);
  const errorSumSquares = data.reduce((total, row, participant) =>
    total + row.reduce((sum, value, condition) =>
      sum + (value - participantMeans[participant] - conditionMeans[condition] + grandMean) ** 2, 0), 0);
  const conditionDegreesOfFreedom = conditionCount - 1;
  const errorDegreesOfFreedom = (participantCount - 1) * conditionDegreesOfFreedom;
  const conditionMeanSquare = conditionSumSquares / conditionDegreesOfFreedom;
  const errorMeanSquare = errorSumSquares / errorDegreesOfFreedom;
  if (!(errorMeanSquare > 0) || !Number.isFinite(errorMeanSquare) ||
      !Number.isFinite(conditionSumSquares) || !Number.isFinite(participantSumSquares)) {
    throw new RangeError('Die Messwiederholungs-ANOVA braucht endliche Quadratsummen und positive Residualstreuung.');
  }

  const covariance = Array.from({ length: conditionCount }, (_, first) =>
    Array.from({ length: conditionCount }, (_, second) =>
      data.reduce((sum, row) =>
        sum + (row[first] - conditionMeans[first]) * (row[second] - conditionMeans[second]) /
          (participantCount - 1), 0)));
  const covarianceRowMeans = covariance.map((row) => mean(row));
  const overallCovarianceMean = mean(covarianceRowMeans);
  let contrastTrace = 0;
  let contrastSquaredTrace = 0;
  for (let first = 0; first < conditionCount; first++) {
    for (let second = 0; second < conditionCount; second++) {
      const centeredCovariance = covariance[first][second] -
        covarianceRowMeans[first] - covarianceRowMeans[second] + overallCovarianceMean;
      if (first === second) contrastTrace += centeredCovariance;
      contrastSquaredTrace += centeredCovariance ** 2;
    }
  }
  if (!(contrastSquaredTrace > 0) || !Number.isFinite(contrastSquaredTrace)) {
    throw new RangeError('Die Sphärizitätskorrektur kann für diese Messwerte nicht bestimmt werden.');
  }
  const epsilonGreenhouseGeisser = Math.max(
    1 / conditionDegreesOfFreedom,
    Math.min(1, contrastTrace ** 2 / (conditionDegreesOfFreedom * contrastSquaredTrace)),
  );
  const correctedDegreesOfFreedom = {
    numerator: conditionDegreesOfFreedom * epsilonGreenhouseGeisser,
    denominator: errorDegreesOfFreedom * epsilonGreenhouseGeisser,
  };
  const statistic = conditionMeanSquare / errorMeanSquare;
  return {
    participantCount,
    conditionCount,
    conditionMeans,
    grandMean,
    conditionSumSquares,
    participantSumSquares,
    errorSumSquares,
    conditionDegreesOfFreedom,
    errorDegreesOfFreedom,
    conditionMeanSquare,
    errorMeanSquare,
    statistic,
    epsilonGreenhouseGeisser,
    correctedDegreesOfFreedom,
    pValue: fDistributionSurvival(
      statistic,
      correctedDegreesOfFreedom.numerator,
      correctedDegreesOfFreedom.denominator,
    ),
  };
}

function fDistributionSurvival(value, degrees1, degrees2) {
  if (!(value >= 0) || !Number.isFinite(degrees1) || !Number.isFinite(degrees2) ||
      degrees1 < 1 || degrees2 < 1) {
    throw new RangeError('Ungültige F-Verteilung.');
  }
  if (value === 0) return 1;
  const x = degrees2 / (degrees2 + degrees1 * value);
  return regularizedIncompleteBeta(x, degrees2 / 2, degrees1 / 2);
}

function invertMonotonicCdf(cdf, probability, lower, upper, maximumIterations = 100) {
  if (!Number.isFinite(probability) || probability <= 0 || probability >= 1) {
    throw new RangeError('Die Quantilswahrscheinlichkeit muss strikt zwischen 0 und 1 liegen.');
  }
  let minimum = lower;
  let maximum = upper;
  for (let iteration = 0; iteration < maximumIterations; iteration++) {
    const middle = (minimum + maximum) / 2;
    if (cdf(middle) < probability) minimum = middle;
    else maximum = middle;
  }
  return (minimum + maximum) / 2;
}

export function poissonProbability(lambda, k) {
  if (!Number.isFinite(lambda) || lambda < 0) throw new RangeError('Der Poisson-Parameter λ muss nichtnegativ sein.');
  if (!Number.isInteger(k) || k < 0) throw new RangeError('k muss eine nichtnegative ganze Zahl sein.');
  if (lambda === 0) return k === 0 ? 1 : 0;
  return Math.exp(k * Math.log(lambda) - lambda - logGamma(k + 1));
}

export function poissonCdf(lambda, k) {
  if (!Number.isFinite(lambda) || lambda < 0) throw new RangeError('Der Poisson-Parameter λ muss nichtnegativ sein.');
  if (!Number.isFinite(k) || k < 0) return 0;
  let cumulative = 0;
  for (let integer = 0; integer <= Math.floor(k); integer++) {
    cumulative += poissonProbability(lambda, integer);
  }
  return Math.min(1, cumulative);
}

export function poissonQuantile(probability, lambda) {
  if (!(lambda >= 0) || !Number.isFinite(lambda)) throw new RangeError('Der Poisson-Parameter λ muss nichtnegativ sein.');
  if (!Number.isFinite(probability) || probability <= 0 || probability >= 1) {
    throw new RangeError('Die Quantilswahrscheinlichkeit muss strikt zwischen 0 und 1 liegen.');
  }
  if (lambda === 0) return 0;
  let upper = Math.max(1, Math.ceil(lambda + 10 * Math.sqrt(lambda + 1)));
  while (poissonCdf(lambda, upper) < probability) upper *= 2;
  let lower = 0;
  for (let iteration = 0; iteration < 80; iteration++) {
    const middle = Math.floor((lower + upper) / 2);
    if (poissonCdf(lambda, middle) < probability) lower = middle + 1;
    else upper = middle;
  }
  return upper;
}

export function exponentialCdf(x, rate = 1) {
  if (!Number.isFinite(x)) throw new RangeError('Der Exponentialwert muss endlich sein.');
  if (!Number.isFinite(rate) || rate <= 0) throw new RangeError('Die Rate muss größer als null sein.');
  return x <= 0 ? 0 : -Math.expm1(-rate * x);
}

export function exponentialQuantile(probability, rate = 1) {
  if (!Number.isFinite(probability) || probability <= 0 || probability >= 1) {
    throw new RangeError('Die Quantilswahrscheinlichkeit muss strikt zwischen 0 und 1 liegen.');
  }
  if (!Number.isFinite(rate) || rate <= 0) throw new RangeError('Die Rate muss größer als null sein.');
  return -Math.log1p(-probability) / rate;
}

export function gammaCdf(x, shape, scale = 1) {
  if (!Number.isFinite(x) || x < 0) throw new RangeError('Der Gammawert muss endlich und nichtnegativ sein.');
  if (!Number.isFinite(shape) || shape <= 0) throw new RangeError('Der Formparameter muss größer als null sein.');
  if (!Number.isFinite(scale) || scale <= 0) throw new RangeError('Der Skalenparameter muss größer als null sein.');
  return regularizedLowerGamma(shape, x / scale);
}

export function gammaQuantile(probability, shape, scale = 1) {
  if (!Number.isFinite(probability) || probability <= 0 || probability >= 1) {
    throw new RangeError('Die Quantilswahrscheinlichkeit muss strikt zwischen 0 und 1 liegen.');
  }
  if (!Number.isFinite(shape) || shape <= 0) throw new RangeError('Der Formparameter muss größer als null sein.');
  if (!Number.isFinite(scale) || scale <= 0) throw new RangeError('Der Skalenparameter muss größer als null sein.');
  let upper = Math.max(1, shape * scale);
  while (gammaCdf(upper, shape, scale) < probability) upper *= 2;
  return invertMonotonicCdf((value) => gammaCdf(value, shape, scale), probability, 0, upper) * 1;
}

export function betaCdf(x, alpha, beta) {
  if (!Number.isFinite(x) || x < 0 || x > 1) throw new RangeError('Der Beta-Wert muss im Intervall [0, 1] liegen.');
  if (!Number.isFinite(alpha) || alpha <= 0 || !Number.isFinite(beta) || beta <= 0) {
    throw new RangeError('Alpha und Beta müssen größer als null sein.');
  }
  return regularizedIncompleteBeta(x, alpha, beta);
}

export function betaQuantile(probability, alpha, beta) {
  if (!Number.isFinite(probability) || probability <= 0 || probability >= 1) {
    throw new RangeError('Die Quantilswahrscheinlichkeit muss strikt zwischen 0 und 1 liegen.');
  }
  if (!Number.isFinite(alpha) || alpha <= 0 || !Number.isFinite(beta) || beta <= 0) {
    throw new RangeError('Alpha und Beta müssen größer als null sein.');
  }
  return invertMonotonicCdf((value) => betaCdf(value, alpha, beta), probability, 0, 1);
}

export function exactBinomialTest(successes, trials, nullProbability = 0.5, confidence = 0.95) {
  if (!Number.isInteger(trials) || trials < 1 || trials > 100000 ||
      !Number.isInteger(successes) || successes < 0 || successes > trials) {
    throw new RangeError('Erfolge und Versuchszahl müssen ganzzahlig sein, mit 0 ≤ Erfolge ≤ Versuche ≤ 100.000.');
  }
  if (!Number.isFinite(nullProbability) || nullProbability < 0 || nullProbability > 1) {
    throw new RangeError('Der Nullanteil muss zwischen 0 und 1 liegen.');
  }
  if (!Number.isFinite(confidence) || confidence <= 0 || confidence >= 1) {
    throw new RangeError('Das Konfidenzniveau muss strikt zwischen 0 und 1 liegen.');
  }
  const observedProportion = successes / trials;
  let pValue;
  if (nullProbability === 0) pValue = successes === 0 ? 1 : 0;
  else if (nullProbability === 1) pValue = successes === trials ? 1 : 0;
  else {
    const lowerTail = successes === trials
      ? 1
      : regularizedIncompleteBeta(1 - nullProbability, trials - successes, successes + 1);
    const upperTail = successes === 0
      ? 1
      : regularizedIncompleteBeta(nullProbability, successes, trials - successes + 1);
    pValue = Math.min(1, 2 * Math.min(lowerTail, upperTail));
  }
  const alpha = (1 - confidence) / 2;
  const confidenceInterval = {
    lower: successes === 0
      ? 0
      : betaQuantile(alpha, successes, trials - successes + 1),
    upper: successes === trials
      ? 1
      : betaQuantile(1 - alpha, successes + 1, trials - successes),
  };
  return {
    successes,
    trials,
    observedProportion,
    nullProbability,
    pValue,
    confidence,
    confidenceInterval,
  };
}

export function chiSquareQuantile(probability, degreesOfFreedom) {
  if (!Number.isFinite(probability) || probability <= 0 || probability >= 1) {
    throw new RangeError('Die Quantilswahrscheinlichkeit muss strikt zwischen 0 und 1 liegen.');
  }
  if (!Number.isInteger(degreesOfFreedom) || degreesOfFreedom < 1) {
    throw new RangeError('Die Freiheitsgrade müssen eine positive ganze Zahl sein.');
  }
  let upper = 1;
  while (chiSquareCdf(upper, degreesOfFreedom) < probability) upper *= 2;
  return invertMonotonicCdf((value) => chiSquareCdf(value, degreesOfFreedom), probability, 0, upper);
}

export function fCdf(value, degrees1, degrees2) {
  if (!Number.isFinite(value) || value < 0) throw new RangeError('Der F-Wert muss endlich und nichtnegativ sein.');
  if (!Number.isInteger(degrees1) || !Number.isInteger(degrees2) || degrees1 < 1 || degrees2 < 1) {
    throw new RangeError('Beide Freiheitsgrade müssen positive ganze Zahlen sein.');
  }
  if (value === 0) return 0;
  const x = degrees2 / (degrees2 + degrees1 * value);
  return 1 - regularizedIncompleteBeta(x, degrees2 / 2, degrees1 / 2);
}

export function fQuantile(probability, degrees1, degrees2) {
  if (!Number.isFinite(probability) || probability <= 0 || probability >= 1) {
    throw new RangeError('Die Quantilswahrscheinlichkeit muss strikt zwischen 0 und 1 liegen.');
  }
  if (!Number.isInteger(degrees1) || !Number.isInteger(degrees2) || degrees1 < 1 || degrees2 < 1) {
    throw new RangeError('Beide Freiheitsgrade müssen positive ganze Zahlen sein.');
  }
  let upper = 1;
  while (fCdf(upper, degrees1, degrees2) < probability) upper *= 2;
  return invertMonotonicCdf((value) => fCdf(value, degrees1, degrees2), probability, 0, upper);
}

export function cohenD(firstValues, secondValues) {
  if (!Array.isArray(firstValues) || !Array.isArray(secondValues) ||
      firstValues.length < 2 || secondValues.length < 2) {
    throw new RangeError('Für Cohen d braucht jede Stichprobe mindestens zwei Werte.');
  }
  const first = describeData(firstValues);
  const second = describeData(secondValues);
  const degrees = first.count + second.count - 2;
  if (degrees < 1) throw new RangeError('Die Stichprobengröße reicht nicht für eine Effektstärke.');
  const pooledVariance = ((first.count - 1) * first.variance + (second.count - 1) * second.variance) / degrees;
  if (!(pooledVariance > 0)) throw new RangeError('Die gepoolte Varianz muss größer als null sein.');
  const difference = first.mean - second.mean;
  const d = difference / Math.sqrt(pooledVariance);
  const correction = 1 - (3 / (4 * degrees - 1));
  return { d, hedgesG: d * correction, meanDifference: difference };
}

export function pairedEffectSize(beforeValues, afterValues) {
  if (!Array.isArray(beforeValues) || !Array.isArray(afterValues) ||
      beforeValues.length !== afterValues.length || beforeValues.length < 2) {
    throw new RangeError('Für dz brauchen gleich viele gepaarte Beobachtungen.');
  }
  const differences = beforeValues.map((value, index) => afterValues[index] - value);
  const summary = describeData(differences);
  if (!(summary.standardDeviation > 0)) throw new RangeError('Die gepaarten Differenzen haben keine Streuung.');
  return { dz: summary.mean / summary.standardDeviation, meanDifference: summary.mean };
}

export function mannWhitneyTest(firstValues, secondValues, confidence = 0.95) {
  if (!Array.isArray(firstValues) || !Array.isArray(secondValues) ||
      firstValues.length < 2 || secondValues.length < 2 ||
      firstValues.length + secondValues.length > 20000) {
    throw new RangeError('Der Mann-Whitney-Test braucht mindestens zwei Werte je Stichprobe.');
  }
  if ([...firstValues, ...secondValues].some((value) => !Number.isFinite(value))) {
    throw new RangeError('Alle Stichprobenwerte müssen endlich sein.');
  }
  if (!Number.isFinite(confidence) || confidence <= 0 || confidence >= 1) {
    throw new RangeError('Das Konfidenzniveau muss strikt zwischen 0 und 1 liegen.');
  }
  const combined = [...firstValues, ...secondValues];
  const ranks = averageRanks(combined);
  const rankSumFirst = ranks.slice(0, firstValues.length).reduce((total, rank) => total + rank, 0);
  const n1 = firstValues.length;
  const n2 = secondValues.length;
  const u1 = rankSumFirst - n1 * (n1 + 1) / 2;
  const u2 = n1 * n2 - u1;
  const u = Math.max(u1, u2);
  const mean = n1 * n2 / 2;
  const tieCounts = new Map();
  combined.forEach((value) => tieCounts.set(value, (tieCounts.get(value) ?? 0) + 1));
  const tieCorrection = [...tieCounts.values()].reduce((total, frequency) =>
    total + (frequency ** 3 - frequency), 0);
  const variance = n1 * n2 * (n1 + n2 + 1) *
    (1 - tieCorrection / ((n1 + n2) ** 3 - (n1 + n2))) / 12;
  if (!(variance > 0)) throw new RangeError('Der Rangtest benötigt mindestens Streuung.');
  const z = (u - mean - 0.5) / Math.sqrt(variance);
  const method = n1 + n2 <= 20 ? 'exact' : 'normal-approximation';
  const pValue = method === 'exact'
    ? exactMannWhitneyPValue(ranks, n1, u1)
    : 2 * normalCdf(-Math.abs(z), 0, 1);
  const rankBiserial = 2 * u / (n1 * n2) - 1;
  return {
    u1,
    u2,
    u,
    z,
    pValue,
    rankBiserial,
    confidence,
    method,
  };
}

function exactMannWhitneyPValue(ranks, firstSampleSize, observedU) {
  const distributions = Array.from({ length: firstSampleSize + 1 }, () => new Map());
  distributions[0].set(0, 1n);
  let processed = 0;
  for (const rank of ranks) {
    processed++;
    const doubledRank = Math.round(rank * 2);
    for (let selected = Math.min(processed, firstSampleSize); selected >= 1; selected--) {
      for (const [rankSum, ways] of distributions[selected - 1]) {
        const nextSum = rankSum + doubledRank;
        distributions[selected].set(nextSum, (distributions[selected].get(nextSum) ?? 0n) + ways);
      }
    }
  }
  const doubledMean = firstSampleSize * (ranks.length - firstSampleSize);
  const doubledObservedU = Math.round(observedU * 2);
  const observedDistance = Math.abs(doubledObservedU - doubledMean);
  let extremeWays = 0n;
  let totalWays = 0n;
  for (const [rankSum, ways] of distributions[firstSampleSize]) {
    const doubledU = rankSum - firstSampleSize * (firstSampleSize + 1);
    if (Math.abs(doubledU - doubledMean) >= observedDistance) extremeWays += ways;
    totalWays += ways;
  }
  return Number(extremeWays) / Number(totalWays);
}

export function wilcoxonSignedRankTest(beforeValues, afterValues, confidence = 0.95) {
  if (!Array.isArray(beforeValues) || !Array.isArray(afterValues) ||
      beforeValues.length !== afterValues.length || beforeValues.length < 2 ||
      beforeValues.length > 10000) {
    throw new RangeError('Gepaarte Stichproben brauchen gleich viele Paare und mindestens zwei Beobachtungen.');
  }
  if (!Number.isFinite(confidence) || confidence <= 0 || confidence >= 1) {
    throw new RangeError('Das Konfidenzniveau muss strikt zwischen 0 und 1 liegen.');
  }
  if ([...beforeValues, ...afterValues].some((value) => !Number.isFinite(value))) {
    throw new RangeError('Gepaarte Messwerte müssen endlich sein.');
  }
  const differences = beforeValues.map((value, index) => afterValues[index] - value)
    .map((difference) => ({ difference }))
    .filter((item) => item.difference !== 0);
  if (differences.some(({ difference }) => !Number.isFinite(difference))) {
    throw new RangeError('Die paarweisen Differenzen müssen endlich sein.');
  }
  if (!differences.length) throw new RangeError('Der Wilcoxon-Test benötigt mindestens eine von null verschiedene Differenz.');
  const rankedAbsolute = averageRanks(differences.map(({ difference }) => Math.abs(difference)));
  const positiveRankSum = rankedAbsolute.reduce((total, rank, index) =>
    total + (differences[index].difference > 0 ? rank : 0), 0);
  const negativeRankSum = rankedAbsolute.reduce((total, rank, index) =>
    total + (differences[index].difference < 0 ? rank : 0), 0);
  const w = Math.min(positiveRankSum, negativeRankSum);
  const n = differences.length;
  const totalRankSum = rankedAbsolute.reduce((total, rank) => total + rank, 0);
  const mean = totalRankSum / 2;
  const variance = rankedAbsolute.reduce((total, rank) => total + rank ** 2, 0) / 4;
  const z = variance === 0 ? 0 : (w - mean) / Math.sqrt(variance);
  const method = n <= 20 ? 'exact' : 'normal-approximation';
  const pValue = method === 'exact'
    ? exactWilcoxonPValue(rankedAbsolute, positiveRankSum)
    : 2 * normalCdf(-Math.abs(z), 0, 1);
  return { w, positiveRankSum, negativeRankSum, z, pValue, nonZeroPairs: n, confidence, method };
}

function exactWilcoxonPValue(ranks, positiveRankSum) {
  let distribution = new Map([[0, 1n]]);
  for (const rank of ranks) {
    const doubledRank = Math.round(rank * 2);
    const nextDistribution = new Map(distribution);
    for (const [rankSum, ways] of distribution) {
      const nextSum = rankSum + doubledRank;
      nextDistribution.set(nextSum, (nextDistribution.get(nextSum) ?? 0n) + ways);
    }
    distribution = nextDistribution;
  }
  const totalRankSum = ranks.reduce((total, rank) => total + Math.round(rank * 2), 0);
  const observedDistance = Math.abs(2 * Math.round(positiveRankSum * 2) - totalRankSum);
  let extremeWays = 0n;
  let totalWays = 0n;
  for (const [rankSum, ways] of distribution) {
    if (Math.abs(2 * rankSum - totalRankSum) >= observedDistance) extremeWays += ways;
    totalWays += ways;
  }
  return Number(extremeWays) / Number(totalWays);
}

export function kruskalWallisTest(groups) {
  if (!Array.isArray(groups) || groups.length < 2 || groups.length > 20 ||
      groups.some((group) => !Array.isArray(group) || group.length < 2)) {
    throw new RangeError('Der Kruskal-Wallis-Test braucht zwischen 2 und 20 Gruppen mit mindestens zwei Werten.');
  }
  const combined = groups.flat();
  if (combined.length > 20000 || combined.some((value) => !Number.isFinite(value))) {
    throw new RangeError('Die Stichproben sind ungültig oder zu groß.');
  }
  const ranks = averageRanks(combined);
  let offset = 0;
  let rankSum = 0;
  const rankSums = groups.map((group) => {
    const sum = ranks.slice(offset, offset + group.length).reduce((total, rank) => total + rank, 0);
    offset += group.length;
    rankSum += sum;
    return sum;
  });
  const n = combined.length;
  const tieCounts = new Map();
  combined.forEach((value) => tieCounts.set(value, (tieCounts.get(value) ?? 0) + 1));
  const tieCorrection = [...tieCounts.values()].reduce((total, frequency) => {
    return total + (frequency ** 3 - frequency);
  }, 0);
  const tieAdjustment = 1 - tieCorrection / (n ** 3 - n);
  if (!(tieAdjustment > 0)) throw new RangeError('Der Kruskal-Wallis-Test benötigt unterschiedliche Messwerte.');
  const untiedStatistic = 12 / (n * (n + 1)) * groups.reduce((total, group, index) => {
    const meanRank = rankSums[index] / group.length;
    return total + group.length * (meanRank - (n + 1) / 2) ** 2;
  }, 0);
  const statistic = untiedStatistic / tieAdjustment;
  const degreesOfFreedom = groups.length - 1;
  const pValue = 1 - chiSquareCdf(statistic, degreesOfFreedom);
  const rankVariance = n * (n + 1) / 12 * tieAdjustment;
  const pairwiseComparisons = [];
  for (let first = 0; first < groups.length; first++) {
    for (let second = first + 1; second < groups.length; second++) {
      const meanRankDifference =
        rankSums[first] / groups[first].length - rankSums[second] / groups[second].length;
      const standardError = Math.sqrt(rankVariance *
        (1 / groups[first].length + 1 / groups[second].length));
      const z = meanRankDifference / standardError;
      pairwiseComparisons.push({
        firstGroup: first + 1,
        secondGroup: second + 1,
        meanRankDifference,
        statistic: z,
        pValue: 2 * normalCdf(-Math.abs(z), 0, 1),
      });
    }
  }
  const adjustedPValues = adjustPValues(pairwiseComparisons.map(({ pValue }) => pValue), 'holm');
  pairwiseComparisons.forEach((comparison, index) => {
    comparison.adjustedPValue = adjustedPValues[index];
  });
  return { statistic, degreesOfFreedom, pValue, rankSums, pairwiseComparisons };
}

export function leveneTest(groups) {
  if (!Array.isArray(groups) || groups.length < 2 ||
      groups.some((group) => !Array.isArray(group) || group.length < 2)) {
    throw new RangeError('Der Levene-Test braucht mindestens zwei Gruppen mit mindestens zwei Werten.');
  }
  const medians = groups.map((group) => describeData(group).median);
  const deviations = groups.map((group, index) =>
    group.map((value) => Math.abs(value - medians[index])));
  const flat = deviations.flat();
  const grandMean = flat.reduce((total, value) => total + value, 0) / flat.length;
  const between = deviations.reduce((total, group) => {
    const mean = group.reduce((sum, value) => sum + value, 0) / group.length;
    return total + group.length * (mean - grandMean) ** 2;
  }, 0);
  const within = deviations.reduce((total, group) => {
    const mean = group.reduce((sum, value) => sum + value, 0) / group.length;
    return total + group.reduce((sum, value) => sum + (value - mean) ** 2, 0);
  }, 0);
  const degrees1 = groups.length - 1;
  const degrees2 = flat.length - groups.length;
  const statistic = (between / degrees1) / (within / degrees2);
  return {
    statistic,
    degrees1,
    degrees2,
    pValue: fDistributionSurvival(statistic, degrees1, degrees2),
  };
}

export function bootstrapMeanInterval(values, confidence = 0.95, repetitions = 2000, seed = 123456789) {
  return bootstrapInterval(
    values,
    meanOf,
    confidence,
    repetitions,
    seed,
  );
}

export function bootstrapMedianInterval(values, confidence = 0.95, repetitions = 2000, seed = 123456789) {
  return bootstrapInterval(values, medianOf, confidence, repetitions, seed);
}

export function bootstrapMeanBcaInterval(values, confidence = 0.95, repetitions = 2000, seed = 123456789) {
  return bootstrapInterval(values, meanOf, confidence, repetitions, seed, 'bca');
}

function bootstrapInterval(values, statistic, confidence, repetitions, seed, method = 'percentile') {
  if (!Array.isArray(values) || values.length < 2 || values.length > 10000) {
    throw new RangeError('Für Bootstrap werden mindestens zwei Werte benötigt.');
  }
  if (values.some((value) => !Number.isFinite(value))) {
    throw new RangeError('Bootstrap-Werte müssen endlich sein.');
  }
  if (!Number.isFinite(confidence) || confidence <= 0 || confidence >= 1) {
    throw new RangeError('Das Konfidenzniveau muss strikt zwischen 0 und 1 liegen.');
  }
  if (!Number.isInteger(repetitions) || repetitions < 100 || repetitions > 100000) {
    throw new RangeError('Die Bootstrap-Wiederholungen müssen zwischen 100 und 100.000 liegen.');
  }
  let state = seed >>> 0;
  const random = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const statistics = [];
  for (let repeat = 0; repeat < repetitions; repeat++) {
    const sample = [];
    for (let index = 0; index < values.length; index++) {
      sample.push(values[Math.floor(random() * values.length)]);
    }
    statistics.push(statistic(sample));
  }
  statistics.sort((a, b) => a - b);
  const alpha = (1 - confidence) / 2;
  const estimate = statistic(values);
  const [lowerProbability, upperProbability] = method === 'bca'
    ? bootstrapBcaProbabilities(values, statistics, estimate, alpha)
    : [alpha, 1 - alpha];
  const lower = quantile(statistics, lowerProbability);
  const upper = quantile(statistics, upperProbability);
  if (![estimate, lower, upper].every(Number.isFinite)) {
    throw new RangeError('Das Bootstrap-Intervall ist numerisch nicht darstellbar.');
  }
  if (lower > upper) throw new RangeError('Die BCa-Intervallgrenzen sind numerisch ungültig.');
  return {
    estimate,
    lower,
    upper,
    repetitions,
    confidence,
    method,
  };
}

function bootstrapBcaProbabilities(values, sortedBootstraps, estimate, alpha) {
  const lessCount = sortedBootstraps.filter((value) => value < estimate).length;
  const equalCount = sortedBootstraps.length - lessCount -
    sortedBootstraps.filter((value) => value > estimate).length;
  const minimumProbability = 0.5 / sortedBootstraps.length;
  const biasProbability = Math.min(1 - minimumProbability, Math.max(
    minimumProbability,
    (lessCount + equalCount / 2) / sortedBootstraps.length,
  ));
  const biasCorrection = normalQuantile(biasProbability);
  const centered = values.map((value) => value - estimate);
  const sumSquares = centered.reduce((sum, value) => sum + value ** 2, 0);
  const sumCubes = centered.reduce((sum, value) => sum + value ** 3, 0);
  const acceleration = sumSquares === 0 ? 0 : sumCubes / (6 * sumSquares ** 1.5);
  const adjustProbability = (probability) => {
    const z = normalQuantile(probability);
    const denominator = 1 - acceleration * (biasCorrection + z);
    if (!Number.isFinite(denominator) || denominator === 0) {
      throw new RangeError('Die BCa-Korrektur ist numerisch nicht auswertbar.');
    }
    return normalCdf(
      biasCorrection + (biasCorrection + z) / denominator,
      0,
      1,
    );
  };
  const lower = adjustProbability(alpha);
  const upper = adjustProbability(1 - alpha);
  if (![acceleration, lower, upper].every(Number.isFinite) || lower > upper) {
    throw new RangeError('Die BCa-Korrektur ist numerisch nicht auswertbar.');
  }
  return [lower, upper];
}

function meanOf(values) {
  return values.reduce((mean, value, index) =>
    mean * (index / (index + 1)) + value / (index + 1), 0);
}

function medianOf(values) {
  const sorted = [...values].sort((first, second) => first - second);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : sorted[middle - 1] / 2 + sorted[middle] / 2;
}

export function twoSampleTTestPower(effectSize, sampleSize, alpha = 0.05, allocation = 1) {
  if (!Number.isFinite(effectSize) || effectSize < 0 || !Number.isFinite(sampleSize) ||
      sampleSize < 2 || !Number.isFinite(alpha) || alpha <= 0 || alpha >= 1 ||
      !Number.isFinite(allocation) || allocation <= 0) {
    throw new RangeError('Effektgröße, Stichprobengröße, Alpha und Allokation müssen gültig sein.');
  }
  const n2 = sampleSize;
  const n1 = n2 * allocation;
  const harmonicN = 1 / n1 + 1 / n2;
  const noncentrality = Math.abs(effectSize) / Math.sqrt(harmonicN);
  const degrees = n1 + n2 - 2;
  const critical = studentTQuantile(1 - alpha / 2, degrees);
  const power = 1 - (
    studentTCdf(critical - noncentrality, degrees) -
    studentTCdf(-critical - noncentrality, degrees)
  );
  return {
    power: Math.max(0, Math.min(1, power)),
    effectSize,
    sampleSizePerGroup: sampleSize,
    allocation,
    alpha,
  };
}

export function regressionDiagnostics(xValues, yValues) {
  const fit = analyzePairedData(xValues, yValues);
  const count = fit.count;
  const meanX = xValues.reduce((total, value) => total + value, 0) / count;
  const sumXX = xValues.reduce((total, value) => total + (value - meanX) ** 2, 0);
  const hat = xValues.map((value) => {
    const leverage = 1 / count + (value - meanX) ** 2 / sumXX;
    return Math.max(0, Math.min(1, leverage));
  });
  const residualVariance = fit.residualStandardError ** 2;
  const standardizedResiduals = fit.residuals.map((residual, index) => {
    if (residualVariance === 0 || Math.abs(residual) < 1e-12) return 0;
    return residual / Math.sqrt(Math.max(Number.EPSILON, residualVariance * (1 - hat[index])));
  });
  const residualSumSquares = fit.residuals.reduce((total, residual) => total + residual ** 2, 0);
  const durbinWatson = residualSumSquares < 1e-20 ? null : fit.residuals.slice(1).reduce((total, residual, index) =>
    total + (residual - fit.residuals[index]) ** 2, 0) / residualSumSquares;
  const cookDistance = fit.residuals.map((residual, index) => {
    const standardized = standardizedResiduals[index];
    return standardized * standardized * hat[index] / (2 * (1 - hat[index]));
  });
  const influential = cookDistance.map((value, index) => ({ index, value }))
    .filter((item) => item.value > 4 / count)
    .sort((a, b) => b.value - a.value)
    .slice(0, 20);
  return {
    residuals: fit.residuals,
    standardizedResiduals,
    leverage: hat,
    cookDistance,
    influential,
    durbinWatson,
  };
}

export function histogram(values, requestedBins) {
  if (!values.length) return [];
  if (requestedBins === undefined) {
    const categories = [...new Set(values)].sort((a, b) => a - b);
    if (categories.length <= 30 && values.every(Number.isInteger)) {
      const frequencies = new Map(categories.map((value) => [value, 0]));
      values.forEach((value) => frequencies.set(value, frequencies.get(value) + 1));
      return categories.map((value) => ({ start: value, end: value, count: frequencies.get(value) }));
    }
  }
  const bins = Math.max(1, Math.min(60, Math.trunc(requestedBins ?? Math.ceil(Math.sqrt(values.length)))));
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  if (minimum === maximum) return [{ start: minimum, end: maximum, count: values.length }];
  const width = (maximum - minimum) / bins;
  const result = Array.from({ length: bins }, (_, index) => ({
    start: minimum + index * width,
    end: minimum + (index + 1) * width,
    count: 0,
  }));
  values.forEach((value) => {
    const index = Math.min(bins - 1, Math.floor((value - minimum) / width));
    result[index].count++;
  });
  return result;
}

export function normalDensity(x, mean, standardDeviation) {
  if (![x, mean, standardDeviation].every(Number.isFinite)) {
    throw new RangeError('x, Mittelwert und Standardabweichung müssen endlich sein.');
  }
  if (!(standardDeviation > 0)) throw new RangeError('Die Standardabweichung muss größer als null sein.');
  const z = (x - mean) / standardDeviation;
  return Math.exp(-0.5 * z * z) / (standardDeviation * Math.sqrt(2 * Math.PI));
}

export function normalProbability(lower, upper, mean, standardDeviation) {
  if (![lower, upper, mean, standardDeviation].every(Number.isFinite)) {
    throw new RangeError('Intervallgrenzen, Mittelwert und Standardabweichung müssen endlich sein.');
  }
  if (!(standardDeviation > 0)) throw new RangeError('Die Standardabweichung muss größer als null sein.');
  if (lower > upper) throw new RangeError('Die untere Intervallgrenze muss kleiner als die obere sein.');
  return normalCdf(upper, mean, standardDeviation) - normalCdf(lower, mean, standardDeviation);
}

function normalCdf(x, mean, standardDeviation) {
  const z = (x - mean) / (standardDeviation * Math.sqrt(2));
  const sign = z < 0 ? -1 : 1;
  const absolute = Math.abs(z);
  const t = 1 / (1 + 0.3275911 * absolute);
  const error = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-absolute * absolute);
  return 0.5 * (1 + sign * error);
}

export function binomialDistribution(trials, probability) {
  if (!Number.isInteger(trials) || trials < 0 || trials > 200) {
    throw new RangeError('Die Versuchszahl muss eine ganze Zahl zwischen 0 und 200 sein.');
  }
  if (!Number.isFinite(probability) || probability < 0 || probability > 1) {
    throw new RangeError('Die Trefferwahrscheinlichkeit muss zwischen 0 und 1 liegen.');
  }
  if (probability === 0) return Array.from({ length: trials + 1 }, (_, index) => ({ k: index, probability: index === 0 ? 1 : 0 }));
  if (probability === 1) return Array.from({ length: trials + 1 }, (_, index) => ({ k: index, probability: index === trials ? 1 : 0 }));
  const logProbability = (k) =>
    logGamma(trials + 1) - logGamma(k + 1) - logGamma(trials - k + 1) +
    k * Math.log(probability) + (trials - k) * Math.log1p(-probability);
  return Array.from({ length: trials + 1 }, (_, k) => ({
    k,
    probability: Math.exp(logProbability(k)),
  }));
}
