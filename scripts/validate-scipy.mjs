import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import * as linalg from '../modules/matrices/src/math/linalg.ts';
import * as statistics from '../modules/statistics/src/index.js';
import { executeGeoLabScript } from '../modules/geometry/src/engines/script.js';

const scriptDirectory = new URL('.', import.meta.url);
const cases = JSON.parse(await readFile(new URL('scipy-reference-cases.json', scriptDirectory), 'utf8'));
const pythonScript = fileURLToPath(new URL('scipy-reference.py', scriptDirectory));
const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const referenceProcess = spawnSync(python, [pythonScript], {
  input: JSON.stringify(cases),
  encoding: 'utf8',
  maxBuffer: 8 * 1024 * 1024,
});

if (referenceProcess.error) throw referenceProcess.error;
if (referenceProcess.status !== 0) {
  throw new Error(
    `SciPy-Referenzlauf fehlgeschlagen (Exit ${referenceProcess.status}):\n${referenceProcess.stderr}`
  );
}

const reference = JSON.parse(referenceProcess.stdout);
const checked = [];

function compareScalar(actual, expected, tolerance, label) {
  assert.ok(Number.isFinite(actual), `${label}: Ergebnis ist nicht endlich.`);
  assert.ok(
    Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
    `${label}: ${actual} weicht von ${expected} ab.`,
  );
}

function compareArray(actual, expected, tolerance, label) {
  assert.equal(actual.length, expected.length, `${label}: äußere Dimension stimmt nicht.`);
  for (let row = 0; row < actual.length; row++) {
    if (Array.isArray(expected[row])) {
      compareArray(actual[row], expected[row], tolerance, `${label}[${row}]`);
    } else {
      compareScalar(actual[row], expected[row], tolerance, `${label}[${row}]`);
    }
  }
}

function record(label, validate) {
  validate();
  checked.push(label);
}

record('Matrix determinant, inverse, and pivoted solve', () => {
  compareScalar(
    linalg.determinant(cases.square.matrix),
    reference.square.determinant,
    1e-12,
    'det(A)',
  );
  compareArray(
    linalg.inverseMatrix(cases.square.matrix),
    reference.square.inverse,
    1e-11,
    'A^-1',
  );
  compareArray(
    linalg.solveLinearSystem(cases.square.matrix, cases.square.rhs),
    reference.square.solution,
    1e-11,
    'solve(A,b)',
  );
});

record('Least-squares solution and singular values', () => {
  compareArray(
    linalg.solveLeastSquares(cases.leastSquares.matrix, cases.leastSquares.rhs),
    reference.leastSquares.solution,
    1e-9,
    'lstsq(A,b)',
  );
  const svd = linalg.singularValueDecomposition(cases.leastSquares.matrix);
  compareArray(svd.singularValues, reference.leastSquares.singularValues, 1e-8, 'svd(A).s');
});

record('Rank-deficient SVD and Moore-Penrose pseudoinverse', () => {
  const svd = linalg.singularValueDecomposition(cases.rankDeficient.matrix);
  compareArray(svd.singularValues, reference.rankDeficient.singularValues, 1e-8, 'svd(A).s');
  compareArray(
    linalg.pseudoinverse(cases.rankDeficient.matrix),
    reference.rankDeficient.pseudoinverse,
    1e-8,
    'pinv(A)',
  );
});

record('Cholesky factorization', () => {
  compareArray(
    linalg.cholesky(cases.positiveDefinite.matrix),
    reference.positiveDefinite.cholesky,
    1e-12,
    'chol(A)',
  );
});

const geolab = executeGeoLabScript(`
let sparseResult = cg(sparse(${JSON.stringify(cases.sparse.matrix)}), ${JSON.stringify(cases.sparse.rhs)}, 1e-12, 100)
let heatResult = heat1d(${JSON.stringify(cases.heat1d.initial)}, ${cases.heat1d.diffusivity}, ${cases.heat1d.spacing}, ${cases.heat1d.timeStep}, ${cases.heat1d.steps})
let milpResult = milp(${JSON.stringify(cases.milp.objective)}, ${JSON.stringify(cases.milp.constraints)}, ${JSON.stringify(cases.milp.bounds)}, ${JSON.stringify(cases.milp.lower)}, ${JSON.stringify(cases.milp.upper)}, ${JSON.stringify(cases.milp.integerIndices)})
`);

record('GeoLab sparse conjugate-gradient solve', () => {
  assert.equal(reference.sparse.status, 0, 'SciPy CG-Referenz muss konvergieren.');
  compareArray(
    geolab.variables.sparseResult.solution,
    reference.sparse.solution,
    1e-9,
    'sparse CG',
  );
});

record('GeoLab 1D heat-equation trajectory', () => {
  compareArray(
    geolab.variables.heatResult,
    reference.heat1d.trajectory,
    1e-12,
    'heat1d',
  );
});

record('GeoLab bounded mixed-integer optimization', () => {
  assert.equal(reference.milp.status, 0, 'SciPy MILP-Referenz muss optimal sein.');
  assert.equal(geolab.variables.milpResult.status, 'optimal');
  compareScalar(
    geolab.variables.milpResult.objective,
    reference.milp.objective,
    1e-9,
    'MILP objective',
  );
  compareArray(
    geolab.variables.milpResult.solution,
    reference.milp.solution,
    1e-8,
    'MILP solution',
  );
});

record('Statistics descriptive moments and interpolated quartiles', () => {
  const summary = statistics.describeData(cases.statistics.sample);
  for (const key of ['mean', 'median', 'variance', 'q1', 'q3']) {
    compareScalar(summary[key], reference.statistics.descriptive[key], 1e-12, `describeData.${key}`);
  }
});

record('Statistics one-sample t-test and confidence interval', () => {
  const result = statistics.oneSampleTTest(
    cases.statistics.sample,
    cases.statistics.hypothesizedMean,
    cases.statistics.confidence,
  );
  compareScalar(result.testStatistic, reference.statistics.oneSampleT.statistic, 1e-12, 'oneSampleT.t');
  compareScalar(result.pValue, reference.statistics.oneSampleT.pValue, 1e-10, 'oneSampleT.p');
  compareArray(
    [result.confidenceInterval.lower, result.confidenceInterval.upper],
    reference.statistics.oneSampleT.confidenceInterval,
    1e-10,
    'oneSampleT.confidenceInterval',
  );
});

record('Statistics Welch t-statistic and degrees of freedom', () => {
  const result = statistics.welchTTest(
    cases.statistics.firstGroup,
    cases.statistics.secondGroup,
    cases.statistics.confidence,
  );
  compareScalar(result.testStatistic, reference.statistics.welchT.statistic, 1e-12, 'welchT.t');
  compareScalar(result.degreesOfFreedom, reference.statistics.welchT.degreesOfFreedom, 1e-12, 'welchT.df');
});

record('Statistics normal quantile and binomial probabilities', () => {
  compareScalar(statistics.normalQuantile(0.975), reference.statistics.normalQuantile975, 1e-8, 'normalQuantile(0.975)');
  const distribution = statistics.binomialDistribution(
    cases.statistics.binomialTrials,
    cases.statistics.binomialProbability,
  );
  compareArray(
    distribution.map(({ probability }) => probability),
    reference.statistics.binomial,
    1e-12,
    'binomialDistribution',
  );
});

console.log(`SciPy ${reference.metadata.scipy}, NumPy ${reference.metadata.numpy}, Python ${reference.metadata.python}`);
console.log(`LAPACK drivers: ${Object.values(reference.metadata.lapackDrivers).join(', ')}`);
console.log(`Bestanden: ${checked.join('; ')}`);
