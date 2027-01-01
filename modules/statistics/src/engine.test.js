import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjustPValues,
  analyzePairedData,
  betaCdf,
  betaQuantile,
  bootstrapMeanInterval,
  bootstrapMeanBcaInterval,
  bootstrapMedianInterval,
  cohenD,
  describeData,
  binomialDistribution,
  chiSquareContingency,
  chiSquareGoodnessOfFit,
  binaryClassificationMetrics,
  chiSquareCdf,
  exactBinomialTest,
  fisherExactTest,
  logisticRegression,
  mcnemarTest,
  poissonRegression,
  oneSampleTTest,
  pairedTTest,
  oneWayAnova,
  histogram,
  kruskalWallisTest,
  leveneTest,
  mannWhitneyTest,
  twoSampleTTestPower,
  wilcoxonSignedRankTest,
  welchTTest,
  welchOneWayAnova,
  exponentialCdf,
  exponentialQuantile,
  fCdf,
  fQuantile,
  gammaCdf,
  gammaQuantile,
  meanConfidenceInterval,
  multipleLinearRegression,
  normalQuantile,
  parseTwoWayAnovaData,
  parseRegressionMatrix,
  pairedEffectSize,
  principalComponentAnalysis,
  repeatedMeasuresAnova,
  poissonCdf,
  poissonProbability,
  poissonQuantile,
  regressionDiagnostics,
  studentTCdf,
  studentTQuantile,
  twoWayAnova,
} from './index.js';

test('descriptive analysis reports sample moments, robust spread, and Tukey outliers', () => {
  const summary = describeData([1, 2, 3, 4, 5, 6, 100]);

  assert.equal(summary.count, 7);
  assert.equal(summary.median, 4);
  assert.equal(summary.interquartileRange, 3);
  assert.ok(Math.abs(summary.variance - 1333.2380952380954) < 1e-10);
  assert.ok(Math.abs(summary.populationVariance - 1142.7755102040817) < 1e-10);
  assert.equal(summary.medianAbsoluteDeviation, 2);
  assert.deepEqual(summary.outliers, [100]);
  assert.ok(Number.isFinite(summary.skewness));
  assert.ok(Number.isFinite(summary.excessKurtosis));
});

test('small and constant samples mark undefined shape statistics explicitly', () => {
  const singleton = describeData([5]);
  assert.equal(singleton.variance, null);
  assert.equal(singleton.standardDeviation, null);
  assert.equal(singleton.populationVariance, 0);
  assert.equal(singleton.standardError, null);
  assert.equal(singleton.skewness, null);
  assert.equal(singleton.excessKurtosis, null);

  const constant = describeData([3, 3, 3, 3]);
  assert.equal(constant.skewness, null);
  assert.equal(constant.excessKurtosis, null);
  assert.equal(constant.standardDeviation, 0);
});

test('descriptive analysis rejects non-finite inputs and unrepresentable totals', () => {
  assert.throws(() => describeData([1, Number.NaN]), /endliche Zahlen/);
  assert.throws(() => describeData([1e308, 1e308]), /Zahlenbereich/);
});

test('Student t quantiles and confidence intervals use finite-sample degrees of freedom', () => {
  assert.ok(Math.abs(studentTCdf(0, 9) - 0.5) < 1e-14);
  assert.ok(Math.abs(studentTQuantile(0.975, 9) - 2.262157162740992) < 1e-10);
  assert.ok(Math.abs(studentTQuantile(0.975, 1) - 12.706204736432095) < 1e-9);
  const fractionalQuantile = studentTQuantile(0.975, 4.5);
  assert.ok(Math.abs(studentTCdf(fractionalQuantile, 4.5) - 0.975) < 1e-12);
  assert.throws(() => studentTCdf(1, 0), /positiv und endlich/);

  const interval = meanConfidenceInterval([2, 4, 4, 4, 5, 5, 7, 9], 0.95);
  assert.ok(Math.abs(interval.lower - 3.2125) < 0.001);
  assert.ok(Math.abs(interval.upper - 6.7875) < 0.001);
  assert.equal(interval.degreesOfFreedom, 7);
});

test('paired analysis reports regression, Pearson and tie-aware Spearman correlation', () => {
  const exact = analyzePairedData([1, 2, 3, 4, 5], [3, 5, 7, 9, 11]);
  assert.ok(Math.abs(exact.slope - 2) < 1e-12);
  assert.ok(Math.abs(exact.intercept - 1) < 1e-12);
  assert.ok(Math.abs(exact.correlation - 1) < 1e-12);
  assert.ok(Math.abs(exact.spearmanCorrelation - 1) < 1e-12);
  assert.ok(Math.abs(exact.rSquared - 1) < 1e-12);
  assert.ok(exact.pValue < 1e-12);

  const tiedRanks = analyzePairedData([1, 1, 2, 3], [4, 3, 2, 1]);
  assert.ok(tiedRanks.spearmanCorrelation < 0);
  assert.ok(tiedRanks.spearmanCorrelation > -1);
});

test('paired analysis rejects mismatched, constant, and undersized series', () => {
  assert.throws(() => analyzePairedData([1, 2], [1, 2]), /mindestens drei/);
  assert.throws(() => analyzePairedData([1, 2, 3], [1, 2]), /gleich viele/);
  assert.throws(() => analyzePairedData([1, 1, 1], [1, 2, 3]), /mindestens zwei verschiedene/);
  assert.throws(() => analyzePairedData([1, 2, 3], [1, 2, 3], 1), /Konfidenzniveau/);
});

test('multiple regression estimates several coefficients with pivoted QR and inference', () => {
  const predictors = [];
  const response = [];
  for (const x1 of [-1, 1]) {
    for (const x2 of [-1, 1]) {
      for (const x3 of [-1, 1]) {
        predictors.push([x1, x2, x1 * x2]);
        response.push(10 + 2 * x1 + 3 * x2 - x1 * x2 + 2 * x1 * x2 * x3);
      }
    }
  }
  const result = multipleLinearRegression(predictors, response);

  result.coefficients.forEach(({ estimate }, index) => {
    assert.ok(Math.abs(estimate - [10, 2, 3, -1][index]) < 1e-12);
  });
  assert.equal(result.residualDegreesOfFreedom, 4);
  assert.ok(Math.abs(result.rSquared - 7 / 9) < 1e-12);
  assert.ok(Math.abs(result.adjustedRSquared - 11 / 18) < 1e-12);
  assert.ok(Math.abs(result.fStatistic - 14 / 3) < 1e-10);
  assert.ok(result.modelPValue > 0 && result.modelPValue < 1);
  assert.ok(result.coefficients[1].confidenceInterval.lower < 2);
  assert.ok(result.coefficients[1].confidenceInterval.upper > 2);
});

test('multiple regression matrix parsing and rank checks reject invalid designs', () => {
  assert.deepEqual(parseRegressionMatrix('1,5; 2\n3; 4'), [[1.5, 2], [3, 4]]);
  assert.deepEqual(parseRegressionMatrix('1\t2\n3\t4'), [[1, 2], [3, 4]]);
  assert.throws(() => parseRegressionMatrix('1; 2\n3'), /dieselbe Anzahl/);
  assert.throws(() => parseRegressionMatrix('1; nope\n3; 4'), /endliche Zahlen/);
  assert.throws(() => multipleLinearRegression([[1], [1], [1]], [1, 2, 3]), /Konstante|linear abhängig/);
  assert.throws(() => multipleLinearRegression([[1], [2], [3]], [1, 2]), /gleich viele/);
  assert.throws(() => multipleLinearRegression([[1], [2]], [1, 2]), /mehr Beobachtungen/);
});

test('multiple regression restores coefficient order after column pivoting', () => {
  const predictors = [100, 101, 102, 103, 104, 105].map((value) => [value, value ** 2]);
  const response = predictors.map(([value]) => 5 + 2 * value - 0.5 * value ** 2);
  const result = multipleLinearRegression(predictors, response);

  result.coefficients.forEach(({ estimate }, index) => {
    assert.ok(Math.abs(estimate - [5, 2, -0.5][index]) < 1e-7);
  });
  assert.ok(result.rSquared > 1 - 1e-12);
});

test('logistic regression estimates binomial log-odds and likelihood-ratio inference', () => {
  const predictors = [[0], [0], [0], [0], [0], [1], [1], [1], [1], [1]];
  const response = [0, 0, 0, 1, 1, 0, 1, 1, 1, 1];
  const result = logisticRegression(predictors, response);

  assert.ok(Math.abs(result.coefficients[0].estimate - Math.log(2 / 3)) < 1e-7);
  assert.ok(Math.abs(result.coefficients[1].estimate - Math.log(6)) < 1e-7);
  assert.ok(Math.abs(result.coefficients[0].oddsRatio - 2 / 3) < 1e-7);
  assert.ok(Math.abs(result.coefficients[1].oddsRatio - 6) < 1e-7);
  assert.ok(Math.abs(
    result.coefficients[1].oddsRatioConfidenceInterval.lower -
      Math.exp(result.coefficients[1].confidenceInterval.lower),
  ) < 1e-12);
  assert.ok(Math.abs(
    result.coefficients[1].oddsRatioConfidenceInterval.upper -
      Math.exp(result.coefficients[1].confidenceInterval.upper),
  ) < 1e-12);
  assert.ok(result.likelihoodRatio > 0);
  assert.ok(result.likelihoodRatioPValue > 0 && result.likelihoodRatioPValue < 1);
  assert.ok(Math.abs(result.probabilities[0] - 0.4) < 1e-8);
  assert.ok(Math.abs(result.probabilities[9] - 0.8) < 1e-8);
  assert.ok(result.coefficients.every((coefficient) =>
    Number.isFinite(coefficient.standardError) && coefficient.confidenceInterval.lower < coefficient.estimate));
  assert.ok(Math.abs(result.accuracy - 0.7) < 1e-12);
  const positiveScores = result.probabilities.filter((_, index) => response[index] === 1);
  const negativeScores = result.probabilities.filter((_, index) => response[index] === 0);
  const expectedAuc = positiveScores.reduce((total, positive) =>
    total + negativeScores.reduce((sum, negative) =>
      sum + (positive > negative ? 1 : positive === negative ? 0.5 : 0), 0), 0) /
    (positiveScores.length * negativeScores.length);
  const expectedBrier = result.probabilities.reduce((sum, probability, index) =>
    sum + (probability - response[index]) ** 2, 0) / response.length;
  assert.ok(Math.abs(result.rocAuc - expectedAuc) < 1e-12);
  assert.ok(Math.abs(result.brierScore - expectedBrier) < 1e-12);
  assert.ok(result.sensitivity >= 0 && result.sensitivity <= 1);
  assert.ok(result.specificity >= 0 && result.specificity <= 1);
  const highThreshold = binaryClassificationMetrics(result.probabilities, response, 0.9);
  assert.equal(highThreshold.accuracy, 0.4);
  assert.equal(highThreshold.sensitivity, 0);
  assert.equal(highThreshold.specificity, 1);
  assert.deepEqual([
    highThreshold.truePositives,
    highThreshold.falsePositives,
    highThreshold.trueNegatives,
    highThreshold.falseNegatives,
  ], [0, 0, 4, 6]);
  assert.throws(() => binaryClassificationMetrics(result.probabilities, response, 1.1), /zwischen 0 und 1/);
});

test('logistic regression rejects invalid labels, constant predictors, and separation', () => {
  assert.throws(() => logisticRegression([[1], [2], [3]], [0, 0, 0]), /beide Klassen/);
  assert.throws(() => logisticRegression([[1], [2], [3]], [0, 2, 1]), /binär/);
  assert.throws(() => logisticRegression([[1], [1], [1], [1]], [0, 1, 0, 1]), /positive, endliche Streuung/);
  assert.throws(() => logisticRegression([[0], [0], [1], [1]], [0, 0, 1, 1]), /singulär|konvergiert|identifizierbar/);
});

test('Poisson regression estimates log-link coefficients with an optional exposure offset', () => {
  const predictors = [[0], [0], [0], [0], [1], [1], [1], [1]];
  const counts = [2, 4, 2, 4, 6, 12, 6, 12];
  const exposures = [1, 2, 1, 2, 1, 2, 1, 2];
  const result = poissonRegression(predictors, counts, exposures);

  assert.ok(Math.abs(result.coefficients[0].estimate - Math.log(2)) < 1e-8);
  assert.ok(Math.abs(result.coefficients[1].estimate - Math.log(3)) < 1e-8);
  assert.ok(Math.abs(result.expectedCounts[0] - 2) < 1e-8);
  assert.ok(Math.abs(result.expectedCounts[1] - 4) < 1e-8);
  assert.ok(result.likelihoodRatio > 0);
  assert.ok(result.likelihoodRatioPValue > 0 && result.likelihoodRatioPValue < 1);
  assert.ok(Number.isFinite(result.deviance));
  const pearsonStatistic = counts.reduce((sum, value, index) =>
    sum + (value - result.expectedCounts[index]) ** 2 / result.expectedCounts[index], 0);
  assert.equal(result.dispersionDegreesOfFreedom, 6);
  assert.ok(Math.abs(result.pearsonChiSquare - pearsonStatistic) < 1e-10);
  assert.ok(Math.abs(result.pearsonDispersion - pearsonStatistic / 6) < 1e-12);
  assert.ok(result.overdispersionPValue >= 0 && result.overdispersionPValue <= 1);
  assert.ok(result.coefficients.every(({ standardError, confidenceInterval, pValue }) =>
    standardError > 0 && confidenceInterval.lower < confidenceInterval.upper && pValue >= 0 && pValue <= 1));
  const overdispersed = poissonRegression(
    [[0], [0], [0], [0], [0], [1], [1], [1], [1], [1]],
    [0, 0, 1, 1, 20, 0, 0, 1, 1, 20],
  );
  assert.ok(overdispersed.pearsonDispersion > 1);
  assert.ok(overdispersed.overdispersionPValue < 0.05);
});

test('Poisson regression rejects invalid counts, exposures, and unidentifiable predictors', () => {
  const predictors = [[0], [1], [0], [1]];
  assert.throws(() => poissonRegression(predictors, [1, 2.5, 3, 4]), /ganzzahlige, nichtnegative/);
  assert.throws(() => poissonRegression(predictors, [1, -1, 3, 4]), /ganzzahlige, nichtnegative/);
  assert.throws(() => poissonRegression(predictors, [1, 2, 3, 4], [1, 0, 1, 1]), /positiv und endlich/);
  assert.throws(() => poissonRegression([[1], [1], [1], [1]], [1, 2, 3, 4]), /positive, endliche Streuung/);
  assert.throws(() => poissonRegression(predictors, [0, 0, 0, 0]), /mindestens ein Ereignis/);
});

test('multiple-testing corrections preserve order and control family-wise or false-discovery rates', () => {
  assert.deepEqual(adjustPValues([0.01, 0.04, 0.03], 'none'), [0.01, 0.04, 0.03]);
  assert.deepEqual(adjustPValues([0.01, 0.04, 0.03], 'bonferroni'), [0.03, 0.12, 0.09]);
  assert.deepEqual(adjustPValues([0.01, 0.04, 0.03], 'holm'), [0.03, 0.06, 0.06]);
  assert.deepEqual(adjustPValues([0.01, 0.04, 0.03], 'benjamini-hochberg'), [0.03, 0.04, 0.04]);
  assert.throws(() => adjustPValues([0.1, 1.1]), /p-Werte/);
  assert.throws(() => adjustPValues([0.1], 'unknown'), /Unbekannte Korrektur/);
});

test('PCA returns ordered explained variance, normalized loadings, and component scores', () => {
  const data = [[1, 2], [2, 4], [3, 6], [4, 8]];
  const result = principalComponentAnalysis(data);

  assert.equal(result.count, 4);
  assert.equal(result.variableCount, 2);
  assert.equal(result.standardized, true);
  assert.ok(Math.abs(result.eigenvalues[0] - 2) < 1e-12);
  assert.ok(result.eigenvalues[1] < 1e-12);
  assert.ok(Math.abs(result.explainedVarianceRatios[0] - 1) < 1e-12);
  assert.ok(Math.abs(result.cumulativeExplainedVariance[1] - 1) < 1e-12);
  assert.ok(Math.abs(Math.abs(result.loadings[0][0]) - 1 / Math.sqrt(2)) < 1e-12);
  assert.ok(Math.abs(result.loadings[0][0] ** 2 + result.loadings[1][0] ** 2 - 1) < 1e-12);
  assert.ok(Math.abs(result.scores[0][0] + result.scores[3][0]) < 1e-12);

  const covariancePca = principalComponentAnalysis(data, false);
  assert.equal(covariancePca.standardized, false);
  assert.ok(Math.abs(covariancePca.eigenvalues[0] - 25 / 3) < 1e-12);
});

test('PCA rejects invalid matrices and constant variables in standardized mode', () => {
  assert.throws(() => principalComponentAnalysis([[1, 2]]), /2 bis 10.000/);
  assert.throws(() => principalComponentAnalysis([[1], [2]]), /2 bis 20 Variablen/);
  assert.throws(() => principalComponentAnalysis([[1, 2], [2, Number.NaN]]), /endliche Zahlen/);
  assert.throws(() => principalComponentAnalysis([[1, 2], [1, 3], [1, 4]]), /konstanten Variablen/);
  assert.throws(() => principalComponentAnalysis([[1, 1], [1, 1]], false), /Streuung/);
});

test('discrete integer observations use exact category frequencies', () => {
  assert.deepEqual(histogram([1, 1, 1, 2, 3, 3]), [
    { start: 1, end: 1, count: 3 },
    { start: 2, end: 2, count: 1 },
    { start: 3, end: 3, count: 2 },
  ]);
});

test('binomial probabilities remain normalized for skewed large trial counts', () => {
  const distribution = binomialDistribution(200, 0.99);
  const totalProbability = distribution.reduce((total, item) => total + item.probability, 0);

  assert.ok(Math.abs(totalProbability - 1) < 1e-10);
  assert.ok(distribution[198].probability > distribution[0].probability);
  assert.ok(distribution[200].probability > 0);
});

test('exact binomial test returns two-sided tail probabilities and Clopper-Pearson bounds', () => {
  const result = exactBinomialTest(7, 10, 0.5, 0.95);
  assert.equal(result.observedProportion, 0.7);
  assert.ok(Math.abs(result.pValue - 0.34375) < 1e-12);
  assert.ok(Math.abs(betaCdf(result.confidenceInterval.lower, 7, 4) - 0.025) < 1e-10);
  assert.ok(Math.abs(betaCdf(result.confidenceInterval.upper, 8, 3) - 0.975) < 1e-10);
  assert.ok(Math.abs(exactBinomialTest(0, 10, 0.5).pValue - 2 / 1024) < 1e-14);
  assert.equal(exactBinomialTest(0, 10, 0).pValue, 1);
  assert.equal(exactBinomialTest(1, 10, 0).pValue, 0);
  assert.equal(exactBinomialTest(10, 10, 1).pValue, 1);
  assert.equal(exactBinomialTest(9, 10, 1).pValue, 0);
  assert.throws(() => exactBinomialTest(1.5, 10), /ganzzahlig/);
  assert.throws(() => exactBinomialTest(11, 10), /ganzzahlig/);
  assert.throws(() => exactBinomialTest(1, 10, 1.1), /zwischen 0 und 1/);
});

test('Fisher exact test evaluates probability-ordered 2x2 tables with fixed margins', () => {
  const result = fisherExactTest([[1, 9], [11, 3]]);
  assert.ok(Math.abs(result.pValue - 0.0027594561852200836) < 1e-12);
  assert.equal(result.probabilityTableCount, 11);
  assert.ok(result.extremeTableCount > 0 && result.extremeTableCount <= result.probabilityTableCount);
  assert.ok(result.observedProbability > 0 && result.observedProbability < 1);
  assert.equal(fisherExactTest([[0, 0], [0, 1]]).pValue, 1);
  assert.throws(() => fisherExactTest([[1, 2, 3], [4, 5, 6]]), /2 × 2/);
  assert.throws(() => fisherExactTest([[1, -1], [2, 3]]), /nichtnegativen Häufigkeiten/);
  assert.throws(() => fisherExactTest([[0, 0], [0, 0]]), /zwischen 1 und 100.000/);
});

test('one-sample, paired, and Welch tests report finite inference values', () => {
  const oneSample = oneSampleTTest([1, 2, 3, 4, 5], 3);
  assert.equal(oneSample.testStatistic, 0);
  assert.ok(oneSample.pValue > 0.99);

  const paired = pairedTTest([1, 2, 3, 4], [2, 4, 5, 7]);
  assert.ok(paired.meanDifference > 1);
  assert.equal(paired.degreesOfFreedom, 3);
  assert.ok(paired.pValue > 0 && paired.pValue < 1);

  const welch = welchTTest([1, 2, 3, 4, 5], [2, 4, 6, 8, 10]);
  assert.ok(welch.degreesOfFreedom > 1);
  assert.ok(welch.pValue > 0 && welch.pValue < 1);
  assert.ok(Math.abs(
    welch.pValue - 2 * studentTCdf(-Math.abs(welch.testStatistic), welch.degreesOfFreedom),
  ) < 1e-14);
  assert.ok(welch.confidenceInterval.lower < welch.difference);
});

test('exact McNemar test analyzes paired binary discordances', () => {
  const result = mcnemarTest([1, 1, 1, 1, 1, 1, 0], [0, 0, 0, 0, 0, 0, 1]);
  assert.equal(result.pairCount, 7);
  assert.equal(result.firstOnly, 6);
  assert.equal(result.secondOnly, 1);
  assert.equal(result.discordantPairs, 7);
  assert.equal(result.directionProbability, 6 / 7);
  assert.ok(Math.abs(result.pValue - 0.125) < 1e-12);
  assert.ok(result.confidenceInterval.lower < result.directionProbability);
  assert.ok(result.confidenceInterval.upper > result.directionProbability);
  const concordant = mcnemarTest([1, 0, 1], [1, 0, 1]);
  assert.equal(concordant.pValue, 1);
  assert.equal(concordant.confidenceInterval, null);
  assert.throws(() => mcnemarTest([0, 1], [1]), /gleich viele gepaarte Beobachtungen/);
  assert.throws(() => mcnemarTest([0, 2], [1, 0]), /binäre Werte/);
});

test('chi-square goodness of fit and contingency analysis work with documented assumptions', () => {
  assert.ok(Math.abs(chiSquareCdf(3.841458820694124, 1) - 0.95) < 1e-6);

  const fit = chiSquareGoodnessOfFit([18, 22], [20, 20]);
  assert.equal(fit.degreesOfFreedom, 1);
  assert.ok(Math.abs(fit.statistic - 0.4) < 1e-12);

  const contingency = chiSquareContingency([[10, 20], [20, 10]]);
  assert.equal(contingency.degreesOfFreedom, 1);
  assert.ok(contingency.pValue > 0 && contingency.pValue < 0.05);
  assert.ok(contingency.cramerV > 0.1);

  assert.throws(
    () => chiSquareContingency([[1, 1], [1, 1]]),
    /erwartete Zellhäufigkeit/,
  );
});

test('one-way ANOVA separates within and between group variation', () => {
  const result = oneWayAnova([[5, 6, 7], [8, 9, 10], [11, 12, 13]]);
  assert.equal(result.betweenDegreesOfFreedom, 2);
  assert.equal(result.withinDegreesOfFreedom, 6);
  assert.equal(result.totalSumSquares, result.betweenSumSquares + result.withinSumSquares);
  assert.ok(result.statistic > 0);
  assert.ok(result.pValue >= 0 && result.pValue <= 1);
  assert.throws(() => oneWayAnova([[1, 1], [1, 1]]), /Reststreuung/);
});

test('Welch one-way ANOVA handles unequal variances and fractional denominator degrees of freedom', () => {
  const groups = [[1, 2, 3, 4], [4, 8, 9, 10, 11]];
  const result = welchOneWayAnova(groups);
  const means = groups.map((group) => group.reduce((sum, value) => sum + value, 0) / group.length);
  const variances = groups.map((group) => {
    const mean = group.reduce((sum, value) => sum + value, 0) / group.length;
    return group.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (group.length - 1);
  });
  const terms = groups.map((group, index) => variances[index] / group.length);
  const expectedStatistic = (means[0] - means[1]) ** 2 / (terms[0] + terms[1]);
  const expectedDegrees = (terms[0] + terms[1]) ** 2 /
    (terms[0] ** 2 / (groups[0].length - 1) + terms[1] ** 2 / (groups[1].length - 1));

  assert.ok(Math.abs(result.statistic - expectedStatistic) < 1e-12);
  assert.equal(result.numeratorDegreesOfFreedom, 1);
  assert.ok(Math.abs(result.denominatorDegreesOfFreedom - expectedDegrees) < 1e-12);
  assert.equal(result.groupCount, 2);
  assert.equal(result.observationCount, 9);
  assert.ok(result.pValue >= 0 && result.pValue <= 1);
  assert.equal(result.pairwiseComparisons.length, 1);
  assert.equal(result.pairwiseComparisons[0].firstGroup, 1);
  assert.equal(result.pairwiseComparisons[0].secondGroup, 2);
  assert.equal(result.pairwiseComparisons[0].adjustedPValue, result.pairwiseComparisons[0].pValue);
  const unequalGroups = welchOneWayAnova([[1, 2, 3, 4], [10, 20, 30, 40, 50], [2, 3, 5]]);
  assert.ok(unequalGroups.denominatorDegreesOfFreedom > 0);
  assert.ok(unequalGroups.denominatorDegreesOfFreedom % 1 !== 0);
  assert.equal(unequalGroups.pairwiseComparisons.length, 3);
  const expectedAdjusted = adjustPValues(
    unequalGroups.pairwiseComparisons.map(({ pValue }) => pValue),
    'holm',
  );
  assert.deepEqual(
    unequalGroups.pairwiseComparisons.map(({ adjustedPValue }) => adjustedPValue),
    expectedAdjusted,
  );
  assert.throws(() => welchOneWayAnova([[1], [2, 3]]), /mindestens zwei Werte/);
  assert.throws(() => welchOneWayAnova([[1, 1], [1, 2]]), /positive, endliche Stichprobenvarianz/);
  assert.throws(() => welchOneWayAnova([[1, 2], [Number.NaN, 3]]), /ungültige oder zu viele Werte/);
});

test('balanced two-factor ANOVA separates main effects, interaction, and residual error', () => {
  const observations = [];
  for (const [factorA, factorB, values] of [
    ['A1', 'B1', [1, 2]],
    ['A1', 'B2', [3, 4]],
    ['A2', 'B1', [5, 6]],
    ['A2', 'B2', [7, 8]],
  ]) {
    values.forEach((value) => observations.push({ factorA, factorB, value }));
  }
  const result = twoWayAnova(observations);

  assert.equal(result.count, 8);
  assert.equal(result.replicateCount, 2);
  assert.equal(result.factorA.degreesOfFreedom, 1);
  assert.equal(result.factorB.degreesOfFreedom, 1);
  assert.equal(result.interaction.degreesOfFreedom, 1);
  assert.equal(result.error.degreesOfFreedom, 4);
  assert.equal(result.factorA.sumSquares, 32);
  assert.equal(result.factorB.sumSquares, 8);
  assert.ok(Math.abs(result.interaction.sumSquares) < 1e-12);
  assert.equal(result.error.sumSquares, 2);
  assert.equal(result.factorA.statistic, 64);
  assert.equal(result.factorB.statistic, 16);
  assert.equal(result.interaction.pValue, 1);
});

test('two-factor ANOVA detects interaction, supports unbalanced designs, and rejects missing cells', () => {
  const observations = [];
  for (const [factorA, factorB, values] of [
    ['A1', 'B1', [1, 2]],
    ['A1', 'B2', [5, 6]],
    ['A2', 'B1', [5, 6]],
    ['A2', 'B2', [1, 2]],
  ]) {
    values.forEach((value) => observations.push({ factorA, factorB, value }));
  }
  const result = twoWayAnova(observations);
  assert.ok(result.interaction.statistic > 60);
  assert.ok(result.interaction.pValue < 0.01);
  const unbalanced = twoWayAnova([
    ...observations,
    { factorA: 'A1', factorB: 'B1', value: 3 },
  ]);
  assert.equal(unbalanced.balanced, false);
  assert.equal(unbalanced.sumSquaresType, 'Type II');
  assert.ok(unbalanced.factorA.sumSquares >= 0);
  assert.ok(unbalanced.factorB.sumSquares >= 0);
  assert.ok(unbalanced.interaction.sumSquares >= 0);
  assert.ok(unbalanced.error.degreesOfFreedom > 0);
  assert.throws(
    () => twoWayAnova(observations.filter((item) => item.factorA !== 'A2' || item.factorB !== 'B2')),
    /mindestens eine Beobachtung/,
  );
  assert.throws(() => twoWayAnova(observations.map((item) => ({ ...item, value: 5 }))), /positive Reststreuung/);
  const source = 'A1; B1; 1,5\nA1; B1; 2\nA1; B2; 3\nA1; B2; 4\nA2; B1; 5\nA2; B1; 6\nA2; B2; 7\nA2; B2; 8';
  assert.equal(parseTwoWayAnovaData(source)[0].value, 1.5);
  assert.throws(() => parseTwoWayAnovaData(source.replace('1,5', 'nicht-zahl')), /endlichen Messwert/);
});

test('repeated-measures ANOVA agrees with paired t inference for two conditions', () => {
  const data = [[1, 2], [2, 3], [4, 3], [5, 7], [7, 8]];
  const result = repeatedMeasuresAnova(data);
  const paired = pairedTTest(
    data.map((row) => row[0]),
    data.map((row) => row[1]),
  );

  assert.equal(result.participantCount, 5);
  assert.equal(result.conditionCount, 2);
  assert.equal(result.epsilonGreenhouseGeisser, 1);
  assert.ok(Math.abs(result.statistic - paired.testStatistic ** 2) < 1e-12);
  assert.ok(Math.abs(result.pValue - paired.pValue) < 1e-12);
});

test('repeated-measures ANOVA applies Greenhouse-Geisser df and rejects incomplete designs', () => {
  const data = [
    [3, 4, 7],
    [4, 3, 6],
    [6, 8, 7],
    [5, 7, 10],
    [8, 9, 10],
    [9, 11, 12],
  ];
  const result = repeatedMeasuresAnova(data);
  assert.ok(result.epsilonGreenhouseGeisser >= 0.5);
  assert.ok(result.epsilonGreenhouseGeisser <= 1);
  assert.ok(result.correctedDegreesOfFreedom.numerator < result.conditionDegreesOfFreedom);
  assert.ok(result.correctedDegreesOfFreedom.denominator < result.errorDegreesOfFreedom);
  assert.ok(Number.isFinite(result.pValue) && result.pValue >= 0 && result.pValue <= 1);
  assert.throws(() => repeatedMeasuresAnova([[1, 2]]), /2 bis 10.000/);
  assert.throws(() => repeatedMeasuresAnova([[1, 2], [2]]), /vollständigen Reihen/);
  assert.throws(() => repeatedMeasuresAnova([[1, 2], [3, Number.NaN]]), /müssen endlich sein/);
  assert.throws(
    () => repeatedMeasuresAnova([[1, 2, 3], [2, 3, 4], [3, 4, 5]]),
    /positive Residualstreuung/,
  );
});

test('Poisson, exponential, gamma, beta, F and normal distribution references are coherent', () => {
  assert.ok(Math.abs(poissonProbability(3, 0) - Math.exp(-3)) < 1e-15);
  assert.ok(Math.abs(poissonCdf(3, 3) - 0.6472318887822313) < 1e-10);
  assert.equal(poissonQuantile(0.9, 3), 5);
  assert.ok(Math.abs(exponentialCdf(1, 1) - (1 - Math.exp(-1))) < 1e-12);
  assert.ok(Math.abs(exponentialQuantile(0.5, 1) - Math.log(2)) < 1e-12);
  assert.ok(Math.abs(gammaCdf(1, 1, 1) - (1 - Math.exp(-1))) < 1e-10);
  assert.ok(gammaQuantile(0.5, 2, 1) > 1 && gammaQuantile(0.5, 2, 1) < 3);
  assert.ok(Math.abs(betaCdf(0.5, 1, 1) - 0.5) < 1e-12);
  assert.ok(Math.abs(betaQuantile(0.5, 1, 1) - 0.5) < 1e-10);
  assert.ok(Math.abs(fCdf(1, 10, 10) - 0.5) < 1e-8);
  assert.ok(Math.abs(fQuantile(0.5, 10, 10) - 1) < 1e-7);
  assert.ok(Math.abs(normalQuantile(0.975) - 1.959963984540054) < 1e-8);
});

test('effect sizes and regression diagnostics report standardized model measures', () => {
  const effect = cohenD([1, 2, 3, 4], [3, 4, 5, 6]);
  assert.ok(effect.d < 0);
  assert.ok(effect.hedgesG < 0);
  assert.equal(effect.meanDifference, -2);

  const pairedEffect = pairedEffectSize([1, 2, 3, 4], [2, 4, 6, 8]);
  assert.ok(pairedEffect.dz > 0);

  const diagnostics = regressionDiagnostics([1, 2, 3, 4, 5], [3, 5, 7, 9, 11]);
  assert.equal(diagnostics.residuals.length, 5);
  assert.ok(diagnostics.standardizedResiduals.every((value) => Math.abs(value) < 1e-10));
  assert.ok(diagnostics.leverage.every((value) => value > 0 && value <= 1));
  assert.ok(diagnostics.durbinWatson === null);
});

test('nonparametric tests produce finite ranks and significance values', () => {
  const mannWhitney = mannWhitneyTest([1, 2, 3], [8, 9, 10]);
  assert.ok(mannWhitney.u > 0);
  assert.ok(mannWhitney.pValue >= 0 && mannWhitney.pValue <= 0.1);
  assert.equal(mannWhitney.method, 'exact');
  assert.ok(Math.abs(mannWhitney.pValue - 0.1) < 1e-12);
  assert.ok(mannWhitney.rankBiserial > 0);
  const tiedMannWhitney = mannWhitneyTest([1, 2, 2], [2, 3, 4]);
  const tiedRanks = [1, 3, 3, 3, 5, 6];
  const observedDistance = Math.abs(tiedMannWhitney.u1 - 4.5);
  let extremeSelections = 0;
  let totalSelections = 0;
  for (let first = 0; first < tiedRanks.length; first++) {
    for (let second = first + 1; second < tiedRanks.length; second++) {
      for (let third = second + 1; third < tiedRanks.length; third++) {
        const u = tiedRanks[first] + tiedRanks[second] + tiedRanks[third] - 6;
        if (Math.abs(u - 4.5) >= observedDistance) extremeSelections++;
        totalSelections++;
      }
    }
  }
  assert.equal(tiedMannWhitney.method, 'exact');
  assert.ok(Math.abs(tiedMannWhitney.pValue - extremeSelections / totalSelections) < 1e-12);
  assert.equal(
    mannWhitneyTest(Array.from({ length: 11 }, (_, index) => index),
      Array.from({ length: 11 }, (_, index) => index + 20)).method,
    'normal-approximation',
  );

  const wilcoxon = wilcoxonSignedRankTest([1, 2, 3, 4], [2, 4, 5, 7]);
  assert.ok(wilcoxon.w >= 0);
  assert.ok(wilcoxon.pValue >= 0 && wilcoxon.pValue <= 1);
  assert.equal(wilcoxon.method, 'exact');
  assert.ok(Math.abs(wilcoxon.pValue - 0.125) < 1e-12);
  const tiedWilcoxon = wilcoxonSignedRankTest([0, 0, 0], [1, -1, 2]);
  const tiedSignedRanks = [1.5, 1.5, 3];
  const observedPositiveSum = tiedWilcoxon.positiveRankSum;
  const signedRankObservedDistance = Math.abs(
    2 * observedPositiveSum - tiedSignedRanks.reduce((sum, rank) => sum + rank, 0),
  );
  let extremeSignPatterns = 0;
  for (let signs = 0; signs < 2 ** tiedSignedRanks.length; signs++) {
    const positiveSum = tiedSignedRanks.reduce((sum, rank, index) =>
      sum + ((signs >> index) & 1 ? rank : 0), 0);
    if (Math.abs(2 * positiveSum - tiedSignedRanks.reduce((sum, rank) => sum + rank, 0)) >=
        signedRankObservedDistance) {
      extremeSignPatterns++;
    }
  }
  assert.equal(tiedWilcoxon.method, 'exact');
  assert.ok(Math.abs(tiedWilcoxon.pValue - extremeSignPatterns / 2 ** tiedSignedRanks.length) < 1e-12);
  assert.equal(wilcoxonSignedRankTest([1, 2, 3], [1, 3, 3]).nonZeroPairs, 1);
  assert.equal(
    wilcoxonSignedRankTest(Array(21).fill(0), Array(21).fill(1)).method,
    'normal-approximation',
  );
  assert.throws(() => wilcoxonSignedRankTest([1, Number.NaN], [2, 3]), /müssen endlich sein/);
  assert.throws(() => wilcoxonSignedRankTest([1, 2], [1, 2]), /von null verschiedene Differenz/);

  const kruskal = kruskalWallisTest([[1, 2, 3], [4, 5, 6], [7, 8, 9]]);
  assert.ok(kruskal.statistic > 0);
  assert.equal(kruskal.degreesOfFreedom, 2);
  assert.ok(kruskal.pValue >= 0 && kruskal.pValue <= 1);
  const tiedGroups = [[1, 1, 2], [2, 3, 3], [3, 4, 4]];
  const tied = kruskalWallisTest(tiedGroups);
  const total = tiedGroups.flat().length;
  const tieCounts = new Map();
  tiedGroups.flat().forEach((value) => tieCounts.set(value, (tieCounts.get(value) ?? 0) + 1));
  const tieAdjustment = 1 - [...tieCounts.values()].reduce((sum, count) =>
    sum + count ** 3 - count, 0) / (total ** 3 - total);
  const untiedStatistic = 12 / (total * (total + 1)) * tiedGroups.reduce((sum, group, index) =>
    sum + group.length * (tied.rankSums[index] / group.length - (total + 1) / 2) ** 2, 0);
  assert.ok(Math.abs(tied.statistic - untiedStatistic / tieAdjustment) < 1e-12);
  assert.ok(Math.abs(tied.pValue - (1 - chiSquareCdf(tied.statistic, 2))) < 1e-12);
  assert.equal(tied.pairwiseComparisons.length, 3);
  const firstComparison = tied.pairwiseComparisons[0];
  const expectedZ = (tied.rankSums[0] / tiedGroups[0].length -
    tied.rankSums[1] / tiedGroups[1].length) /
    Math.sqrt(total * (total + 1) / 12 * tieAdjustment *
      (1 / tiedGroups[0].length + 1 / tiedGroups[1].length));
  assert.ok(Math.abs(firstComparison.statistic - expectedZ) < 1e-12);
  assert.deepEqual(
    tied.pairwiseComparisons.map(({ adjustedPValue }) => adjustedPValue),
    adjustPValues(tied.pairwiseComparisons.map(({ pValue }) => pValue), 'holm'),
  );
  assert.throws(() => kruskalWallisTest([[1, 1], [1, 1]]), /unterschiedliche Messwerte/);

  const levene = leveneTest([[1, 2, 3], [4, 5, 20]]);
  assert.ok(Number.isFinite(levene.statistic));
  assert.ok(levene.pValue >= 0 && levene.pValue <= 1);
});

test('bootstrap and power analysis provide bounded intervals and probabilities', () => {
  const bootstrap = bootstrapMeanInterval([1, 2, 3, 4, 5], 0.95, 1000);
  assert.equal(bootstrap.repetitions, 1000);
  assert.equal(bootstrap.estimate, 3);
  assert.ok(bootstrap.lower <= bootstrap.estimate);
  assert.ok(bootstrap.upper >= bootstrap.estimate);
  const medianBootstrap = bootstrapMedianInterval([1, 2, 3, 4, 100], 0.95, 1000);
  assert.equal(medianBootstrap.estimate, 3);
  assert.ok(medianBootstrap.lower <= medianBootstrap.upper);
  assert.ok(medianBootstrap.lower >= 1 && medianBootstrap.upper <= 100);
  assert.deepEqual(
    medianBootstrap,
    bootstrapMedianInterval([1, 2, 3, 4, 100], 0.95, 1000),
  );
  assert.throws(() => bootstrapMedianInterval([1, Number.NaN]), /müssen endlich sein/);
  const bcaBootstrap = bootstrapMeanBcaInterval([1, 2, 3, 4, 100], 0.95, 2000);
  assert.equal(bcaBootstrap.estimate, 22);
  assert.equal(bcaBootstrap.method, 'bca');
  assert.ok(Number.isFinite(bcaBootstrap.lower) && Number.isFinite(bcaBootstrap.upper));
  assert.ok(bcaBootstrap.lower <= bcaBootstrap.upper);
  assert.deepEqual(
    bcaBootstrap,
    bootstrapMeanBcaInterval([1, 2, 3, 4, 100], 0.95, 2000),
  );
  const constantBca = bootstrapMeanBcaInterval([5, 5, 5], 0.95, 500);
  assert.equal(constantBca.lower, 5);
  assert.equal(constantBca.upper, 5);

  const power = twoSampleTTestPower(0.5, 30, 0.05);
  assert.ok(power.power > 0 && power.power < 1);
  assert.ok(power.power > twoSampleTTestPower(0.5, 10, 0.05).power);
});
