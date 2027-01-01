import assert from 'node:assert/strict';
import test from 'node:test';
import {
  collectAlgebraVariables,
  differentiateAlgebra,
  differentiateNumericallyAlgebra,
  formatAlgebra,
  integrateAlgebra,
  integrateNumericallyAlgebra,
  parseAlgebra,
  solveAlgebraEquation,
  taylorPolynomialAlgebra,
  evaluateAlgebra,
  factorPolynomialAlgebra,
  gradientAlgebra,
  hessianAlgebra,
  integrateMultipleAlgebra,
  jacobianAlgebra,
  minimizeBoxConstrainedAlgebra,
  numericLimit,
} from './algebra.js';

test('collects like terms and expands polynomial products through degree eight', () => {
  assert.equal(formatAlgebra(parseAlgebra('x + x + 2x')), '4 * x');
  assert.equal(formatAlgebra(parseAlgebra('(x + 1)(x - 1)')), '−1 + x ^ 2');
  assert.equal(formatAlgebra(parseAlgebra('2(x + 3) - x - 6')), 'x');
});

test('solves linear and quadratic equations algebraically', () => {
  assert.deepEqual(solveAlgebraEquation('2x + 6 = 0'), {
    kind: 'polynomial', roots: [-3], degree: 1,
  });
  const quadratic = solveAlgebraEquation('x^2 = 4');
  assert.equal(quadratic.kind, 'polynomial');
  assert.deepEqual(quadratic.roots, [-2, 2]);
});

test('reports repeated roots, identities, contradictions, and complex-only roots', () => {
  assert.deepEqual(solveAlgebraEquation('x^2 - 2x + 1 = 0').roots, [1]);
  assert.equal(solveAlgebraEquation('x = x').kind, 'all');
  assert.equal(solveAlgebraEquation('3 = 0').kind, 'none');
  assert.equal(solveAlgebraEquation('x^2 + 1 = 0').kind, 'complex');
  assert.equal(solveAlgebraEquation('x^2 + 0.00000000000000000001 = 0').kind, 'complex');
  assert.deepEqual(solveAlgebraEquation('-x^2 + 4 = 0').roots, [-2, 2]);
  const imbalanced = solveAlgebraEquation('x^2 + 100000000x + 1 = 0').roots;
  assert.ok(Math.abs(imbalanced[1] + 1e-8) < 1e-15);
});

test('uses numerical root search for higher-degree polynomials', () => {
  const result = solveAlgebraEquation('x^3 - 3x = 0');
  assert.equal(result.kind, 'numeric');
  assert.equal(result.roots.length, 3);
  assert.ok(Math.abs(result.roots[0] + Math.sqrt(3)) < 1e-8);
  assert.ok(Math.abs(result.roots[1]) < 1e-8);
  assert.ok(Math.abs(result.roots[2] - Math.sqrt(3)) < 1e-8);
});

test('rejects malformed equations with multiple equal signs', () => {
  assert.throws(() => solveAlgebraEquation('x = 1 = 2'), /genau ein Gleichheitszeichen/);
});

test('numerical derivative and definite integral handle smooth functions and invalid domains', () => {
  const sine = parseAlgebra('sin(x)');
  assert.ok(Math.abs(differentiateNumericallyAlgebra(sine, Math.PI / 3) - 0.5) < 1e-8);
  assert.ok(Math.abs(integrateNumericallyAlgebra(parseAlgebra('x^2'), 0, 3) - 9) < 1e-12);
  assert.ok(Math.abs(integrateNumericallyAlgebra(parseAlgebra('x^2'), 3, 0) + 9) < 1e-12);
  assert.throws(
    () => integrateNumericallyAlgebra(parseAlgebra('1/x'), -1, 1),
    /Integrationsintervall/,
  );
  assert.throws(() => integrateNumericallyAlgebra(parseAlgebra('x'), 0, 1, 3), /gerade Schrittzahl/);
});

test('symbolic integration handles affine substitutions and rejects nonlinear compositions', () => {
  const cases = [
    ['sin(2x + 1)', (x) => Math.sin(2 * x + 1)],
    ['cos(3x)', (x) => Math.cos(3 * x)],
    ['exp(2x - 1)', (x) => Math.exp(2 * x - 1)],
    ['sqrt(2x + 3)', (x) => Math.sqrt(2 * x + 3)],
    ['(2x + 1)^3', (x) => (2 * x + 1) ** 3],
    ['x^-1', (x) => 1 / x],
    ['tan(2x)', (x) => Math.tan(2 * x)],
    ['ln(2x + 3)', (x) => Math.log(2 * x + 3)],
  ];
  for (const [source, expected] of cases) {
    const primitive = integrateAlgebra(parseAlgebra(source));
    for (const point of [0.2, 0.7]) {
      const derivative = differentiateNumericallyAlgebra(primitive, point);
      assert.ok(Math.abs(derivative - expected(point)) < 1e-6, `${source} at x=${point}`);
    }
  }
  const constantPrimitive = integrateAlgebra(parseAlgebra('sin(4)'));
  assert.ok(Math.abs(evaluateAlgebra(differentiateAlgebra(constantPrimitive), 3) - Math.sin(4)) < 1e-12);
  assert.throws(() => integrateAlgebra(parseAlgebra('sin(x^2)')), /nichtlinear zusammengesetzter Funktionen/);
});

test('multivariable expressions support partial derivatives, evaluation, and selected-variable integration', () => {
  const expression = parseAlgebra('x*y + y');
  assert.deepEqual(collectAlgebraVariables(expression), ['x', 'y']);
  assert.equal(formatAlgebra(differentiateAlgebra(expression, 'x')), 'y');
  assert.equal(formatAlgebra(differentiateAlgebra(expression, 'y')), '1 + x');
  assert.equal(evaluateAlgebra(expression, { x: 2, y: 3 }), 9);
  assert.throws(() => evaluateAlgebra(expression, 2), /Variable „y“ fehlt/);
  assert.throws(() => solveAlgebraEquation('y = 2'), /nur in x/);

  const primitive = integrateAlgebra(parseAlgebra('x*y'), 'x');
  const derivative = differentiateAlgebra(primitive, 'x');
  assert.ok(Math.abs(evaluateAlgebra(derivative, { x: 3, y: 4 }) - 12) < 1e-12);
  const series = taylorPolynomialAlgebra(parseAlgebra('y^2'), 1, 2, 'y');
  assert.ok(Math.abs(evaluateAlgebra(series, { y: 1.1 }) - 1.21) < 1e-12);
});

test('multivariable calculus computes gradients, Hessians, and Jacobians at a point', () => {
  const expression = parseAlgebra('x^2 + x*y + y^2');
  const point = { x: 1, y: 2 };
  assert.deepEqual(gradientAlgebra(expression, ['x', 'y'], point), [4, 5]);
  assert.deepEqual(hessianAlgebra(expression, ['x', 'y'], point), [[2, 1], [1, 2]]);
  assert.deepEqual(jacobianAlgebra(
    [expression, parseAlgebra('x - y')],
    ['x', 'y'],
    point,
  ), [[4, 5], [1, -1]]);
  assert.throws(() => gradientAlgebra(expression, ['x', 'x'], point), /verschiedene Variablen/);
  assert.throws(() => hessianAlgebra(expression, ['x', 'z'], { x: 1 }), /endlicher Auswertungspunkt/);
});

test('tensor-product Simpson integration handles double and triple integrals and invalid inputs', () => {
  const doubleIntegral = integrateMultipleAlgebra(
    parseAlgebra('x*y'),
    ['x', 'y'],
    { x: [0, 1], y: [0, 1] },
  );
  assert.ok(Math.abs(doubleIntegral - 0.25) < 1e-12);
  const tripleIntegral = integrateMultipleAlgebra(
    parseAlgebra('x*y*z'),
    ['x', 'y', 'z'],
    { x: [0, 1], y: [0, 1], z: [0, 1] },
    8,
  );
  assert.ok(Math.abs(tripleIntegral - 0.125) < 1e-12);
  assert.ok(Math.abs(integrateMultipleAlgebra(
    parseAlgebra('x'),
    ['x'],
    { x: [1, 0] },
  ) + 0.5) < 1e-12);
  assert.equal(integrateMultipleAlgebra(
    parseAlgebra('x*y'),
    ['x', 'y'],
    { x: [1, 1], y: [0, 1] },
  ), 0);
  assert.throws(() => integrateMultipleAlgebra(
    parseAlgebra('x*y'),
    ['x', 'y'],
    { x: [0, 1], y: [0, 1] },
    3,
  ), /gerade Schrittzahl/);
  assert.throws(() => integrateMultipleAlgebra(
    parseAlgebra('1/x'),
    ['x', 'y'],
    { x: [-1, 1], y: [0, 1] },
  ), /nicht endlich/);
});

test('box-constrained minimization reports a bounded local solution and explicit non-convergence', () => {
  const expression = parseAlgebra('(x - 2)^2 + (y + 1)^2');
  const result = minimizeBoxConstrainedAlgebra(
    expression,
    ['x', 'y'],
    { x: 0, y: 0 },
    { x: [-1, 1], y: [-2, 2] },
  );
  assert.equal(result.converged, true);
  assert.ok(Math.abs(result.point.x - 1) < 1e-7);
  assert.ok(Math.abs(result.point.y + 1) < 1e-7);
  assert.ok(Math.abs(result.value - 1) < 1e-12);
  const limited = minimizeBoxConstrainedAlgebra(
    parseAlgebra('(x - 5.1)^2'),
    ['x'],
    { x: 0 },
    { x: [-10, 10] },
    { maxIterations: 1 },
  );
  assert.equal(limited.converged, false);
  assert.equal(limited.iterations, 1);
  assert.throws(() => minimizeBoxConstrainedAlgebra(
    expression,
    ['x'],
    { x: 2 },
    { x: [-1, 1] },
  ), /außerhalb seiner Schranken/);
});

test('Taylor polynomial approximates the source function and validates its order', () => {
  const source = parseAlgebra('exp(x)');
  const series = taylorPolynomialAlgebra(source, 0, 5);
  assert.ok(Math.abs(evaluateAlgebra(series, 0.4) - Math.exp(0.4)) < 0.00001);
  assert.throws(() => taylorPolynomialAlgebra(source, 0, 9), /zwischen 0 und 8/);
});

test('numeric root solving accepts a bounded interval and rejects invalid ranges', () => {
  const solution = solveAlgebraEquation('cos(x) = 0', { minimum: 1, maximum: 2 });
  assert.equal(solution.kind, 'numeric');
  assert.ok(Math.abs(solution.roots[0] - Math.PI / 2) < 1e-8);
  assert.throws(() => solveAlgebraEquation('x^3 = 1', { minimum: 2, maximum: 1 }), /aufsteigend/);
});

test('numeric limits and polynomial factorization cover CAS extension cases', () => {
  assert.ok(Math.abs(numericLimit('x^2', 3, 'both') - 9) < 1e-6);
  assert.equal(numericLimit('1/x', 0, 'right'), Infinity);
  assert.equal(numericLimit('1/x', 0, 'left'), -Infinity);
  assert.equal(numericLimit('(x^2 - 1)/(x - 1)', 1), 2);
  assert.equal(numericLimit('1/(x - 1)^2', 1), Infinity);
  assert.throws(() => numericLimit('1/(x - 1)', 1), /unterschiedlichen Vorzeichen/);
  assert.throws(() => numericLimit('1/0', 1), /identisch verschwindenden Divisor/);
  assert.equal(factorPolynomialAlgebra('x^2 - 5x + 6'), '1(x - 3)(x - 2)');
  assert.throws(() => numericLimit('sin(x)', 0, 'sideways'), /Richtung/);
});
