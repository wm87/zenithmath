import test from 'node:test';
import assert from 'node:assert/strict';
import { executeGeoLabScript } from './script.js';

test('executes assignments, arrays, scalar functions and print output', () => {
  const result = executeGeoLabScript(`
let data = [1, 2, 3, 4]
let average = mean(data)
let total = sum(data)
print(average)
print(total)
print(dot([1, 2, 3], [4, 5, 6]))
`);

  assert.equal(result.variables.average, 2.5);
  assert.equal(result.variables.total, 10);
  assert.deepEqual(result.output, ['2.5', '10', '32']);
});

test('executes bounded loops and matrix transpose', () => {
  const result = executeGeoLabScript(`
let matrix = [[1, 2], [3, 4]]
let matlabMatrix = [1 2; 3 4]
let transposed = transpose(matrix)
print(length([1, 2, 3]))
for i in 1:3
print(i * i)
end
print(transposed)
`);

  assert.deepEqual(result.variables.transposed, [[1, 3], [2, 4]]);
  assert.deepEqual(result.variables.matlabMatrix, [[1, 2], [3, 4]]);
  assert.deepEqual(result.output, ['3', '1', '4', '9', '[[1; 3]; [2; 4]]']);
  assert.throws(() => executeGeoLabScript('let invalid = [1 2; 3]'), /gleich viele Spalten/);
  assert.throws(() => executeGeoLabScript('let invalid = [1, nope]'), /Arraywerte müssen endliche Zahlen/);
});

test('rejects invalid, oversized and unterminated scripts', () => {
  assert.throws(() => executeGeoLabScript('x = 1\nevil()'), /Unbekannte Skriptfunktion/);
  assert.throws(() => executeGeoLabScript('for i in 1:3'), /erwartet ein end/);
  assert.throws(() => executeGeoLabScript('x = 1\n'.repeat(5001)), /5\.000 Befehlen/);
  assert.throws(() => executeGeoLabScript('x = 1\n'.repeat(50001)), /100\.000 Zeichen/);
});

test('supports matrix multiplication, determinant, inverse and rank', () => {
  const result = executeGeoLabScript(`
let a = [[1, 2], [3, 4]]
let b = [[5, 6], [7, 8]]
print(mult(a, b))
print(det(a))
print(inv(a))
print(rank([[1, 2], [2, 4]]))
`);

  assert.deepEqual(result.variables.a, [[1, 2], [3, 4]]);
  assert.deepEqual(result.variables.b, [[5, 6], [7, 8]]);
  assert.equal(result.output[1], '-2');
  assert.equal(result.output[3], '1');
  assert.match(result.output[2], /^\[\[/);
});

test('supports bounded MATLAB-like matrix sizing, diagonal, trace and constructors', () => {
  const result = executeGeoLabScript(`
let matrix = [[1, 2, 3], [4, 5, 6]]
let square = [[1, 2], [3, 4]]
let dimensions = size(matrix)
let columns = size(matrix, 2)
let values = numel(matrix)
let diagonal = diag([2, 3])
let diagonalValues = diag(square)
let zerosMatrix = zeros(2, 3)
let onesMatrix = ones(2, 1)
let identity = eye(2, 3)
let totalDiagonal = trace(square)
`);
  assert.deepEqual(result.variables.dimensions, [2, 3]);
  assert.equal(result.variables.columns, 3);
  assert.equal(result.variables.values, 6);
  assert.deepEqual(result.variables.diagonal, [[2, 0], [0, 3]]);
  assert.deepEqual(result.variables.diagonalValues, [1, 4]);
  assert.deepEqual(result.variables.zerosMatrix, [[0, 0, 0], [0, 0, 0]]);
  assert.deepEqual(result.variables.onesMatrix, [[1], [1]]);
  assert.deepEqual(result.variables.identity, [[1, 0, 0], [0, 1, 0]]);
  assert.equal(result.variables.totalDiagonal, 5);
  assert.throws(() => executeGeoLabScript('print(trace([[1, 2, 3], [4, 5, 6]]))'), /quadratische Matrix/);
  assert.throws(() => executeGeoLabScript('print(zeros(1001, 2))'), /Größen zwischen/);
});

test('solves square linear systems', () => {
  const result = executeGeoLabScript(`
let a = [[2, 1], [1, 3]]
let b = [5, 7]
print(solve(a, b))
`);

  assert.deepEqual(result.output, ['[1.6; 1.8]']);
});

test('supports vector constructors, polynomial fitting and FFT', () => {
  const result = executeGeoLabScript(`
let x = linspace(0, 4, 5)
let y = [1, 3, 5, 7, 9]
let coefficients = polyfit(x, y, 1)
let spectrum = fft([1, 0, -1, 0])
print(coefficients)
print(eye(2))
print(norm([3, 4]))
print(spectrum)
`);

  assert.ok(result.output[0].includes('1'));
  assert.equal(result.output[2], '5');
  assert.equal(result.output.length, 4);
});

test('uses a stable QR least-squares fit and rejects rank-deficient designs', () => {
  const result = executeGeoLabScript(`
let coefficients = polyfit([0, 0.0001, 0.0002, 0.0003], [2, 2.0003, 2.0006, 2.0009], 1)
`);
  assert.ok(Math.abs(result.variables.coefficients[0] - 2) < 1e-10);
  assert.ok(Math.abs(result.variables.coefficients[1] - 3) < 1e-8);
  assert.throws(
    () => executeGeoLabScript('print(polyfit([1, 1, 1], [2, 3, 4], 1))'),
    /rangdefizient/,
  );
});

test('supports numerical arrays, integration, convolution and random sampling', () => {
  const result = executeGeoLabScript(`
let x = [0, 1, 2]
let y = [0, 1, 4]
print(diff(y))
print(cumsum(y))
print(trapz(x, y))
print(polyval([1, 2], [0, 1, 2]))
print(convolve([1, 2], [3, 4]))
let samples = random(5, -1, 1, 42)
print(length(samples))
print(samples)
`);

  assert.deepEqual(result.output.slice(0, 5), [
    '[1; 3]',
    '[0; 1; 5]',
    '3',
    '[1; 3; 5]',
    '[3; 10; 8]',
  ]);
  assert.equal(result.output[5], '5');
});

test('supports Euler trajectories and rejects invalid numerical operations', () => {
  const result = executeGeoLabScript(`
print(odeeuler([1], 0.1, 1, 10))
`);
  assert.ok(result.output[0].startsWith('[[1'));
  assert.throws(() => executeGeoLabScript('print(trapz([1, 2], [1]))'), /gleiche Länge/);
  assert.throws(() => executeGeoLabScript('print(random(0))'), /Anzahl/);
});

test('solves scalar ODEs with fourth-order Runge-Kutta and validates expressions', () => {
  const result = executeGeoLabScript(`
let coarse = oderk4(1, "y", 0, 1, 4)
let fine = oderk4(1, "y", 0, 1, 8)
let timeDependent = oderk4(0, "t", 0, 1, 8)
`);
  const exact = Math.E;
  const coarseError = Math.abs(result.variables.coarse.at(-1)[1] - exact);
  const fineError = Math.abs(result.variables.fine.at(-1)[1] - exact);
  assert.ok(fineError < 1e-5);
  assert.ok(coarseError / fineError > 10);
  assert.ok(Math.abs(result.variables.timeDependent.at(-1)[1] - 0.5) < 1e-12);
  assert.throws(() => executeGeoLabScript('print(oderk4(1, "unknown", 0, 1, 4))'), /Ungültiger Ausdruck/);
  assert.throws(() => executeGeoLabScript('print(oderk4(1, "y", 0, 1, 0))'), /Schrittzahl/);
});

test('solves coupled ODE systems with fourth-order Runge-Kutta', () => {
  const result = executeGeoLabScript(`
let oscillator = oderk4system([1, 0], "y1; -y0", 0, 2*pi, 200)
`);
  const finalState = result.variables.oscillator.at(-1);
  assert.ok(Math.abs(finalState[0] - 2 * Math.PI) < 1e-12);
  assert.ok(Math.abs(finalState[1] - 1) < 1e-8);
  assert.ok(Math.abs(finalState[2]) < 1e-7);
  assert.throws(
    () => executeGeoLabScript('print(oderk4system([1, 0], "y1", 0, 1, 4))'),
    /Für jede Zustandskomponente/,
  );
  assert.throws(
    () => executeGeoLabScript('print(oderk4system([1], "unknown", 0, 1, 4))'),
    /Ungültiger Ausdruck/,
  );
  assert.throws(
    () => executeGeoLabScript('print(oderk4system([1, 0], "y1; -y0", 0, 1, 0))'),
    /Schrittzahl/,
  );
});

test('solves scalar and coupled ODEs with adaptive Dormand-Prince 4(5)', () => {
  const result = executeGeoLabScript(`
let scalar = oderk45(1, "y", 0, 1)
let backward = oderk45(e, "y", 1, 0)
let oscillator = oderk45system([1, 0], "y1; -y0", 0, 2*pi, 1e-9, 1e-11)
`);
  const scalar = result.variables.scalar;
  assert.ok(Math.abs(scalar.at(-1)[0] - 1) < 1e-15);
  assert.ok(Math.abs(scalar.at(-1)[1] - Math.E) < 1e-8);
  assert.ok(scalar.length > 2 && scalar.length < 100);
  assert.equal(result.variables.backward.at(-1)[0], 0);
  assert.ok(Math.abs(result.variables.backward.at(-1)[1] - 1) < 1e-8);
  const oscillator = result.variables.oscillator;
  assert.ok(oscillator.length > 2 && oscillator.length < 1000);
  assert.equal(oscillator.at(-1)[0], 2 * Math.PI);
  assert.ok(Math.abs(oscillator.at(-1)[1] - 1) < 1e-8);
  assert.ok(Math.abs(oscillator.at(-1)[2]) < 1e-8);
  assert.throws(() => executeGeoLabScript('print(oderk45(1, "unknown", 0, 1))'), /Ungültiger Ausdruck/);
  assert.throws(() => executeGeoLabScript('print(oderk45(1, "y", 0, 1, 0))'), /Toleranzen/);
  assert.throws(() => executeGeoLabScript('print(oderk45(1, "y", 0, 1, 1e-8, 1e-10, 1))'), /nicht innerhalb/);
  assert.throws(
    () => executeGeoLabScript('print(oderk45system([1, 0], "y1", 0, 1))'),
    /Zustandskomponente/,
  );
});

test('solves stiff scalar and coupled ODEs with implicit backward Euler', () => {
  const result = executeGeoLabScript(`
let stiff = odebackward(1, "-1000*y", 0, 1, 10)
let nonlinear = odebackward(1, "-y*y", 0, 1, 100)
let system = odebackwardsystem([1, 0], "1000*(y1-y0); 1000*(y0-y1)", 0, 1, 10)
`);
  assert.ok(result.variables.stiff.every((row) => row.every(Number.isFinite)));
  assert.ok(result.variables.stiff.at(-1)[1] >= 0);
  assert.ok(result.variables.stiff.at(-1)[1] < 1e-19);
  assert.ok(Math.abs(result.variables.nonlinear.at(-1)[1] - 0.51) < 0.02);
  const finalSystemState = result.variables.system.at(-1);
  assert.ok(Math.abs(finalSystemState[1] + finalSystemState[2] - 1) < 1e-10);
  assert.ok(Math.abs(finalSystemState[1] - 0.5) < 1e-8);
  assert.throws(
    () => executeGeoLabScript('print(odebackward(1, "y*y", 0, 1, 1))'),
    /Newton-Iteration konvergiert nicht/,
  );
  assert.throws(
    () => executeGeoLabScript('print(odebackwardsystem([1, 0], "y1", 0, 1, 1))'),
    /Zustandskomponente/,
  );
});

test('solves the one-dimensional heat equation and enforces the explicit stability bound', () => {
  const result = executeGeoLabScript(`
let heat = heat1d([0, 1, 0], 1, 1, 0.25, 2)
let stationary = heat1d([2, 1, 0], 0, 1, 0.5, 1)
`);
  assert.deepEqual(result.variables.heat, [[0, 1, 0], [0, 0.5, 0], [0, 0.25, 0]]);
  assert.deepEqual(result.variables.stationary, [[2, 1, 0], [2, 1, 0]]);
  assert.throws(() => executeGeoLabScript('print(heat1d([0, 1, 0], 1, 1, 0.51, 1))'), /höchstens 0,5/);
  assert.throws(() => executeGeoLabScript('print(heat1d([0, 1], 1, 1, 0.1, 1))'), /Gitterwerte/);
});

test('solves the two-dimensional heat equation with anisotropic spacing and fixed boundaries', () => {
  const result = executeGeoLabScript(`
let heat = heat2d([[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 1, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]], 1, 1, 2, 0.1, 1)
let stationary = heat2d([[1, 2, 3], [4, 5, 6], [7, 8, 9]], 0, 1, 1, 0.5, 1)
`);
  assert.deepEqual(result.variables.heat, [
    [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 1, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]],
    [[0, 0, 0, 0, 0], [0, 0, 0.025, 0, 0], [0, 0.1, 0.75, 0.1, 0], [0, 0, 0.025, 0, 0], [0, 0, 0, 0, 0]],
  ]);
  assert.deepEqual(result.variables.stationary[1], result.variables.stationary[0]);
  assert.throws(
    () => executeGeoLabScript('print(heat2d([[0, 0, 0], [0, 1, 0], [0, 0, 0]], 1, 1, 1, 0.251, 1))'),
    /alpha \* dt/,
  );
  assert.throws(() => executeGeoLabScript('print(heat2d([[0, 1], [1, 0]], 1, 1, 1, 0.1, 1))'), /mindestens 3 x 3/);
});

test('solves 1D and 2D heat equations implicitly beyond the explicit stability limit', () => {
  const result = executeGeoLabScript(`
let heat1d = heat1dimplicit([0, 1, 0], 1, 1, 10, 1)
let stationary1d = heat1dimplicit([2, 1, 0], 0, 1, 10, 1)
let heat2d = heat2dimplicit([[0, 0, 0], [0, 1, 0], [0, 0, 0]], 1, 1, 1, 10, 1)
let coupled2d = heat2dimplicit([[0, 0, 0, 0], [0, 1, 0, 0], [0, 0, 0, 0]], 1, 1, 10, 1, 1)
`);
  assert.ok(Math.abs(result.variables.heat1d[1][1] - 1 / 21) < 1e-12);
  assert.deepEqual(result.variables.stationary1d, [[2, 1, 0], [2, 1, 0]]);
  assert.ok(Math.abs(result.variables.heat2d[1][1][1] - 1 / 41) < 1e-12);
  assert.deepEqual(result.variables.heat2d[1][0], [0, 0, 0]);
  assert.deepEqual(result.variables.heat2d[1][2], [0, 0, 0]);
  const determinant = 3.02 ** 2 - 1;
  assert.ok(Math.abs(result.variables.coupled2d[1][1][1] - 3.02 / determinant) < 1e-10);
  assert.ok(Math.abs(result.variables.coupled2d[1][1][2] - 1 / determinant) < 1e-10);
  assert.throws(
    () => executeGeoLabScript('print(heat1dimplicit([0, 1], 1, 1, 1, 1))'),
    /3 bis 10.000/,
  );
  assert.throws(
    () => executeGeoLabScript('print(heat2dimplicit([[0, 0], [0, 1]], 1, 1, 1, 1, 1))'),
    /mindestens 3 x 3/,
  );
});

test('Crank-Nicolson heat solvers are second-order in time and stable for large steps', () => {
  const result = executeGeoLabScript(`
let coarse = heat1dcn([0, 1, 0], 1, 1, 0.1, 10)
let fine = heat1dcn([0, 1, 0], 1, 1, 0.05, 20)
let largeStep = heat1dcn([0, 1, 0], 1, 1, 10, 1)
let heat2d = heat2dcn([[0, 0, 0], [0, 1, 0], [0, 0, 0]], 1, 1, 1, 1, 1)
let coupled2d = heat2dcn([[0, 0, 0, 0], [0, 1, 0, 0], [0, 0, 0, 0]], 1, 1, 10, 1, 1)
`);
  const exact = Math.exp(-2);
  const coarseError = Math.abs(result.variables.coarse.at(-1)[1] - exact);
  const fineError = Math.abs(result.variables.fine.at(-1)[1] - exact);
  assert.ok(coarseError / fineError > 3.5 && coarseError / fineError < 4.5);
  assert.ok(Math.abs(result.variables.largeStep.at(-1)[1] + 9 / 11) < 1e-12);
  assert.ok(Math.abs(result.variables.heat2d.at(-1)[1][1] + 1 / 3) < 1e-12);
  const determinant = 2.01 ** 2 - 0.25;
  assert.ok(Math.abs(result.variables.coupled2d.at(-1)[1][1] - 0.2299 / determinant) < 1e-10);
  assert.ok(Math.abs(result.variables.coupled2d.at(-1)[1][2] - 1 / determinant) < 1e-10);
});

test('solves bounded mixed-integer linear models and reports infeasible cases', () => {
  const result = executeGeoLabScript(`
let optimum = milp([0.5, 1], [[-1, -1]], [-2.3], [0, 0], [3, 4], [0])
let impossible = milp([1, 1], [[1, 1]], [-1], [0, 0], [1, 1], [0])
`);
  assert.equal(result.variables.optimum.status, 'optimal');
  assert.deepEqual(result.variables.optimum.solution.map((value) => Number(value.toFixed(8))), [2, 0.3]);
  assert.ok(Math.abs(result.variables.optimum.objective - 1.3) < 1e-12);
  assert.ok(result.variables.optimum.examinedBases > 0);
  assert.deepEqual(result.variables.impossible, {
    status: 'infeasible',
    solution: null,
    objective: null,
    examinedIntegerAssignments: 2,
    examinedBases: 6,
  });
  assert.throws(
    () => executeGeoLabScript('print(milp([1], [[1]], [1], [0], [10001], [0]))'),
    /10\.000 ganzzahlige Belegungen/,
  );
  assert.throws(
    () => executeGeoLabScript('print(milp([1], [[0]], [1], [0], [10000000000000000], [0]))'),
    /sichere ganzzahlige/,
  );
});

test('stores CSR sparse matrices and solves symmetric positive systems with conjugate gradients', () => {
  const result = executeGeoLabScript(`
let sparse = sparse([[4, 0, 1], [0, 0, 0], [1, 0, 3]])
let dense = sparsedense(sparse)
let product = sparsemv(sparse, [1, 2, 3])
let system = cg(sparse([[4, 1], [1, 3]]), [1, 2], 1e-12, 10)
`);
  assert.deepEqual(result.variables.dense, [[4, 0, 1], [0, 0, 0], [1, 0, 3]]);
  assert.deepEqual(result.variables.product, [7, 0, 10]);
  assert.deepEqual(result.variables.system.solution.map((value) => Number(value.toFixed(10))), [
    Number((1 / 11).toFixed(10)),
    Number((7 / 11).toFixed(10)),
  ]);
  assert.ok(result.variables.system.residual <= 1e-12);
  assert.throws(() => executeGeoLabScript('print(cg(sparse([[1, 2], [0, 1]]), [1, 1]))'), /symmetrische CSR-Matrix/);
  assert.throws(() => executeGeoLabScript('print(cg(sparse([[0, 0], [0, 1]]), [1, 0]))'), /positiv definite Matrix/);
});

test('supports eigenvalues, pseudoinverse, condition numbers and Monte Carlo', () => {
  const result = executeGeoLabScript(`
print(eig([[2, 1], [1, 2]]))
print(pinv([[1, 0], [0, 1], [1, 1]]))
print(cond([[2, 0], [0, 1]]))
print(montecarlo(10000, 42))
`);
  assert.ok(result.output[0].includes('1'));
  assert.ok(result.output[1].startsWith('[['));
  assert.equal(result.output[2], '2');
  assert.ok(result.output[3].includes('"estimate"'));
});
