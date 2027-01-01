function clone(value) {
  return Array.isArray(value) ? value.map(clone) : value;
}

function parseBracketValue(source) {
  const trimmed = source.trim();
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) {
    throw new RangeError('Ein Array muss vollständig in eckigen Klammern stehen.');
  }
  const contents = trimmed.slice(1, -1).trim();
  if (!contents) throw new RangeError('Das Array ist leer.');

  const parseRow = (row) => {
    const items = row.trim().split(/(?:\s*,\s*|\s+)/).filter(Boolean);
    if (!items.length || items.some((item) => !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(item))) {
      throw new RangeError('Arraywerte müssen endliche Zahlen sein.');
    }
    return items.map(Number).map((value) => {
      if (!Number.isFinite(value)) throw new RangeError('Arraywerte müssen endliche Zahlen sein.');
      return value;
    });
  };

  if (contents.startsWith('[')) {
    const rows = [];
    let remaining = contents;
    while (remaining) {
      const match = remaining.match(/^\[\s*([^\[\]]+?)\s*\]\s*(?:,|;)?\s*/);
      if (!match) throw new RangeError('Die Matrixzeilen sind ungültig formatiert.');
      rows.push(parseRow(match[1]));
      remaining = remaining.slice(match[0].length);
    }
    const columns = rows[0].length;
    if (rows.some((row) => row.length !== columns)) throw new RangeError('Alle Matrixzeilen brauchen gleich viele Spalten.');
    return rows;
  }

  const rows = contents.split(';').map(parseRow);
  const columns = rows[0].length;
  if (rows.some((row) => row.length !== columns)) throw new RangeError('Alle Matrixzeilen brauchen gleich viele Spalten.');
  return rows.length === 1 ? rows[0] : rows;
}

export function validateMatrix(matrix) {
  if (!Array.isArray(matrix) || !matrix.length || !matrix.every(Array.isArray) ||
      !matrix[0].length || matrix.some((row) => row.length !== matrix[0].length)) {
    throw new RangeError('Die Eingabe muss eine nichtleere Matrix mit gleich langen Zeilen sein.');
  }
  if (matrix.flat().some((value) => !Number.isFinite(Number(value)))) {
    throw new RangeError('Matrixwerte müssen endliche Zahlen sein.');
  }
  return matrix.map((row) => row.map(Number));
}

function transposeMatrix(matrix) {
  matrix = validateMatrix(matrix);
  return matrix[0].map((_, column) => matrix.map((row) => row[column]));
}

function dimensionsForMatrixFunction(argumentsList, name) {
  if (argumentsList.length !== 1 && argumentsList.length !== 2) {
    throw new RangeError(`${name} benötigt eine oder zwei Größenangaben.`);
  }
  const dimensions = argumentsList.map(Number);
  if (dimensions.some((value) => !Number.isInteger(value) || value < 1 || value > 1000) ||
    dimensions.reduce((product, value) => product * value, 1) > 1_000_000) {
    throw new RangeError(`${name} benötigt Größen zwischen 1 und 1.000 und höchstens 1.000.000 Werte.`);
  }
  return dimensions.length === 1 ? [dimensions[0], dimensions[0]] : dimensions;
}

function createFilledMatrix(rows, columns, value) {
  return Array.from({ length: rows }, () => Array(columns).fill(value));
}

export function multiplyMatrices(left, right) {
  left = validateMatrix(left);
  right = validateMatrix(right);
  if (left[0].length !== right.length) throw new RangeError('Die inneren Matrixdimensionen stimmen nicht überein.');
  return left.map((row) => right[0].map((_, column) =>
    row.reduce((total, value, index) => total + value * right[index][column], 0)));
}

function determinantMatrix(matrix) {
  matrix = validateMatrix(matrix);
  if (matrix.length !== matrix[0].length) throw new RangeError('Die Determinante benötigt eine quadratische Matrix.');
  const n = matrix.length;
  const copy = matrix.map((row) => [...row]);
  let determinant = 1;
  for (let column = 0; column < n; column++) {
    let pivot = column;
    for (let row = column + 1; row < n; row++) {
      if (Math.abs(copy[row][column]) > Math.abs(copy[pivot][column])) pivot = row;
    }
    if (Math.abs(copy[pivot][column]) < 1e-12) return 0;
    if (pivot !== column) {
      [copy[pivot], copy[column]] = [copy[column], copy[pivot]];
      determinant *= -1;
    }
    const pivotValue = copy[column][column];
    determinant *= pivotValue;
    for (let row = column + 1; row < n; row++) {
      const factor = copy[row][column] / pivotValue;
      for (let next = column; next < n; next++) copy[row][next] -= factor * copy[column][next];
    }
  }
  return determinant;
}

function inverseMatrix(matrix) {
  matrix = validateMatrix(matrix);
  if (matrix.length !== matrix[0].length) throw new RangeError('Die Inverse benötigt eine quadratische Matrix.');
  const n = matrix.length;
  const copy = matrix.map((row, index) =>
    [...row, ...Array.from({ length: n }, (_, column) => index === column ? 1 : 0)]);
  for (let column = 0; column < n; column++) {
    let pivot = column;
    for (let row = column + 1; row < n; row++) {
      if (Math.abs(copy[row][column]) > Math.abs(copy[pivot][column])) pivot = row;
    }
    if (Math.abs(copy[pivot][column]) < 1e-12) throw new RangeError('Die Matrix ist singulär oder numerisch rangdefizient.');
    [copy[pivot], copy[column]] = [copy[column], copy[pivot]];
    const pivotValue = copy[column][column];
    for (let item = 0; item < 2 * n; item++) copy[column][item] /= pivotValue;
    for (let row = 0; row < n; row++) {
      if (row === column) continue;
      const factor = copy[row][column];
      for (let item = 0; item < 2 * n; item++) copy[row][item] -= factor * copy[column][item];
    }
  }
  return copy.map((row) => row.slice(n));
}

function matrixRank(matrix) {
  matrix = validateMatrix(matrix);
  const copy = matrix.map((row) => [...row]);
  const rowCount = copy.length;
  const columnCount = copy[0].length;
  let rank = 0;
  for (let column = 0; column < columnCount && rank < rowCount; column++) {
    let pivot = rank;
    for (let row = rank + 1; row < rowCount; row++) {
      if (Math.abs(copy[row][column]) > Math.abs(copy[pivot][column])) pivot = row;
    }
    if (Math.abs(copy[pivot][column]) < 1e-12) continue;
    [copy[pivot], copy[rank]] = [copy[rank], copy[pivot]];
    for (let row = rank + 1; row < rowCount; row++) {
      const factor = copy[row][column] / copy[rank][column];
      for (let next = column; next < columnCount; next++) copy[row][next] -= factor * copy[rank][next];
    }
    rank++;
  }
  return rank;
}

function solveLinearSystem(matrix, vector) {
  matrix = validateMatrix(matrix);
  if (matrix.length !== matrix[0].length) throw new RangeError('solve benötigt eine quadratische Koeffizientenmatrix.');
  if (!Array.isArray(vector) || vector.length !== matrix.length) {
    throw new RangeError('Die rechte Seite muss die gleiche Zeilenanzahl wie die Matrix haben.');
  }
  const n = matrix.length;
  const augmented = matrix.map((row, index) => [...row, Number(vector[index])]);
  for (let column = 0; column < n; column++) {
    let pivot = column;
    for (let row = column + 1; row < n; row++) {
      if (Math.abs(augmented[row][column]) > Math.abs(augmented[pivot][column])) pivot = row;
    }
    if (Math.abs(augmented[pivot][column]) < 1e-12) throw new RangeError('Das System ist singulär oder numerisch rangdefizient.');
    [augmented[pivot], augmented[column]] = [augmented[column], augmented[pivot]];
    const pivotValue = augmented[column][column];
    for (let item = column; item <= n; item++) augmented[column][item] /= pivotValue;
    for (let row = 0; row < n; row++) {
      if (row === column) continue;
      const factor = augmented[row][column];
      for (let item = column; item <= n; item++) augmented[row][item] -= factor * augmented[column][item];
    }
  }
  return augmented.map((row) => row[n]);
}

function validateSparseMatrix(matrix) {
  if (!matrix || matrix.format !== 'geolab-csr' ||
    !Number.isInteger(matrix.rows) || matrix.rows < 1 ||
    !Number.isInteger(matrix.columns) || matrix.columns < 1 ||
    matrix.rows * matrix.columns > 1000000 ||
    !Array.isArray(matrix.rowPointers) || matrix.rowPointers.length !== matrix.rows + 1 ||
    !Array.isArray(matrix.columnIndices) || !Array.isArray(matrix.values) ||
    matrix.columnIndices.length !== matrix.values.length || matrix.values.length > 1000000 ||
    matrix.rowPointers[0] !== 0 || matrix.rowPointers.at(-1) !== matrix.values.length) {
    throw new RangeError('Die Sparse-Matrix hat kein gültiges CSR-Format.');
  }
  for (let row = 0; row < matrix.rows; row++) {
    const start = matrix.rowPointers[row];
    const end = matrix.rowPointers[row + 1];
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 ||
      end < start || end > matrix.values.length) {
      throw new RangeError('Die CSR-Zeilenzeiger sind ungültig.');
    }
    let previousColumn = -1;
    for (let index = start; index < end; index++) {
      const column = matrix.columnIndices[index];
      if (!Number.isInteger(column) || column <= previousColumn || column >= matrix.columns ||
        !Number.isFinite(matrix.values[index]) || matrix.values[index] === 0) {
        throw new RangeError('Die CSR-Spaltenindizes oder Werte sind ungültig.');
      }
      previousColumn = column;
    }
  }
  return matrix;
}

function sparseMatrixFromDense(source, tolerance = 0) {
  const matrix = validateMatrix(source);
  if (matrix.length * matrix[0].length > 1000000 ||
    !Number.isFinite(tolerance) || tolerance < 0) {
    throw new RangeError('Sparse-Konvertierung verlangt höchstens 1.000.000 Werte und eine nichtnegative Toleranz.');
  }
  const rowPointers = [0];
  const columnIndices = [];
  const values = [];
  matrix.forEach((row) => {
    row.forEach((value, column) => {
      if (Math.abs(value) > tolerance) {
        columnIndices.push(column);
        values.push(value);
      }
    });
    rowPointers.push(values.length);
  });
  return {
    format: 'geolab-csr',
    rows: matrix.length,
    columns: matrix[0].length,
    rowPointers,
    columnIndices,
    values,
  };
}

function sparseMatrixVector(matrix, vector) {
  matrix = validateSparseMatrix(matrix);
  vector = numericArray(vector);
  if (matrix.columns !== vector.length) throw new RangeError('Die CSR-Matrix und der Vektor haben unpassende Dimensionen.');
  return Array.from({ length: matrix.rows }, (_, row) => {
    let sum = 0;
    for (let index = matrix.rowPointers[row]; index < matrix.rowPointers[row + 1]; index++) {
      sum += matrix.values[index] * vector[matrix.columnIndices[index]];
    }
    return sum;
  });
}

function sparseMatrixToDense(matrix) {
  matrix = validateSparseMatrix(matrix);
  return Array.from({ length: matrix.rows }, (_, row) => {
    const values = Array(matrix.columns).fill(0);
    for (let index = matrix.rowPointers[row]; index < matrix.rowPointers[row + 1]; index++) {
      values[matrix.columnIndices[index]] = matrix.values[index];
    }
    return values;
  });
}

function sparseMatrixEntry(matrix, row, column) {
  let low = matrix.rowPointers[row];
  let high = matrix.rowPointers[row + 1] - 1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const currentColumn = matrix.columnIndices[middle];
    if (currentColumn === column) return matrix.values[middle];
    if (currentColumn < column) low = middle + 1;
    else high = middle - 1;
  }
  return 0;
}

function conjugateGradient(matrix, rightHandSide, tolerance = 1e-10, maximumIterations) {
  matrix = validateSparseMatrix(matrix);
  if (matrix.rows !== matrix.columns) throw new RangeError('cg benötigt eine quadratische CSR-Matrix.');
  for (let row = 0; row < matrix.rows; row++) {
    for (let index = matrix.rowPointers[row]; index < matrix.rowPointers[row + 1]; index++) {
      const column = matrix.columnIndices[index];
      const counterpart = sparseMatrixEntry(matrix, column, row);
      if (Math.abs(matrix.values[index] - counterpart) >
        1e-12 * Math.max(1, Math.abs(matrix.values[index]), Math.abs(counterpart))) {
        throw new RangeError('cg benötigt eine symmetrische CSR-Matrix.');
      }
    }
  }
  const b = numericArray(rightHandSide);
  if (b.length !== matrix.rows) throw new RangeError('cg benötigt für jede Matrixzeile einen rechten Seitenwert.');
  if (!Number.isFinite(tolerance) || tolerance <= 0 || tolerance >= 1) {
    throw new RangeError('Die cg-Toleranz muss zwischen 0 und 1 liegen.');
  }
  const limit = maximumIterations ?? Math.min(100000, Math.max(20, matrix.rows * 10));
  if (!Number.isInteger(limit) || limit < 1 || limit > 100000) {
    throw new RangeError('cg darf höchstens 100.000 Iterationen ausführen.');
  }
  const solution = Array(matrix.rows).fill(0);
  let residual = [...b];
  let direction = [...residual];
  let residualSquared = residual.reduce((sum, value) => sum + value * value, 0);
  const target = tolerance * Math.max(1, Math.sqrt(residualSquared));
  if (Math.sqrt(residualSquared) <= target) {
    return { solution, iterations: 0, residual: Math.sqrt(residualSquared) };
  }
  for (let iteration = 1; iteration <= limit; iteration++) {
    const product = sparseMatrixVector(matrix, direction);
    const denominator = direction.reduce((sum, value, index) => sum + value * product[index], 0);
    if (!Number.isFinite(denominator) || denominator <= 0) {
      throw new RangeError('cg benötigt eine symmetrische positiv definite Matrix; Iteration ist numerisch nicht positiv.');
    }
    const alpha = residualSquared / denominator;
    solution.forEach((_, index) => {
      solution[index] += alpha * direction[index];
      residual[index] -= alpha * product[index];
    });
    const nextResidualSquared = residual.reduce((sum, value) => sum + value * value, 0);
    const residualNorm = Math.sqrt(nextResidualSquared);
    if (!Number.isFinite(residualNorm)) throw new RangeError('cg ist numerisch divergiert.');
    if (residualNorm <= target) return { solution, iterations: iteration, residual: residualNorm };
    const beta = nextResidualSquared / residualSquared;
    direction = residual.map((value, index) => value + beta * direction[index]);
    residualSquared = nextResidualSquared;
  }
  throw new RangeError(`cg konvergierte nach ${limit} Iterationen nicht; Residuum ${Math.sqrt(residualSquared)}.`);
}

function leastSquaresMatrix(matrix, vector) {
  matrix = validateMatrix(matrix);
  if (!Array.isArray(vector) || vector.length !== matrix.length ||
    vector.some((value) => !Number.isFinite(Number(value)))) {
    throw new RangeError('Die rechte Seite muss eine Zeile je Beobachtung enthalten.');
  }
  const rows = matrix.length;
  const columns = matrix[0].length;
  if (rows < columns) {
    throw new RangeError('polyfit benötigt mindestens so viele Beobachtungen wie Koeffizienten.');
  }

  const triangular = matrix.map((row) => [...row]);
  const transformed = vector.map(Number);
  let scale = 0;
  for (const row of triangular) {
    for (const value of row) scale = Math.max(scale, Math.abs(value));
  }
  const tolerance = Number.EPSILON * Math.max(rows, columns) * scale * 32;

  for (let column = 0; column < columns; column++) {
    let norm = 0;
    for (let row = column; row < rows; row++) {
      norm = Math.hypot(norm, triangular[row][column]);
    }
    if (!Number.isFinite(norm) || norm <= tolerance) {
      throw new RangeError('polyfit-Matrix ist numerisch rangdefizient.');
    }
    const diagonal = triangular[column][column];
    const alpha = diagonal >= 0 ? -norm : norm;
    const reflector = triangular.slice(column).map((row) => row[column]);
    reflector[0] -= alpha;
    let reflectorNorm = 0;
    for (const value of reflector) reflectorNorm = Math.hypot(reflectorNorm, value);
    if (!Number.isFinite(reflectorNorm) || reflectorNorm <= tolerance) {
      throw new RangeError('polyfit-Matrix ist numerisch rangdefizient.');
    }
    for (let index = 0; index < reflector.length; index++) {
      reflector[index] /= reflectorNorm;
    }

    for (let targetColumn = column; targetColumn < columns; targetColumn++) {
      let projection = 0;
      for (let index = 0; index < reflector.length; index++) {
        projection += reflector[index] * triangular[column + index][targetColumn];
      }
      for (let index = 0; index < reflector.length; index++) {
        triangular[column + index][targetColumn] -= 2 * projection * reflector[index];
      }
    }
    let rhsProjection = 0;
    for (let index = 0; index < reflector.length; index++) {
      rhsProjection += reflector[index] * transformed[column + index];
    }
    for (let index = 0; index < reflector.length; index++) {
      transformed[column + index] -= 2 * rhsProjection * reflector[index];
    }
  }

  const solution = Array(columns).fill(0);
  for (let row = columns - 1; row >= 0; row--) {
    let value = transformed[row];
    for (let column = row + 1; column < columns; column++) {
      value -= triangular[row][column] * solution[column];
    }
    const pivot = triangular[row][row];
    if (!Number.isFinite(pivot) || Math.abs(pivot) <= tolerance) {
      throw new RangeError('polyfit-Matrix ist numerisch rangdefizient.');
    }
    solution[row] = value / pivot;
  }
  if (solution.some((value) => !Number.isFinite(value))) {
    throw new RangeError('polyfit ist numerisch divergiert.');
  }
  return solution;
}

function polyfitValues(xValues, yValues, degree) {
  if (!Array.isArray(xValues) || !Array.isArray(yValues) ||
      xValues.length !== yValues.length || xValues.length < degree + 1) {
    throw new RangeError('polyfit benötigt gleich lange Datenreihen und genügend Beobachtungen.');
  }
  if (!Number.isInteger(degree) || degree < 0 || degree > 10) {
    throw new RangeError('Der Polynomgrad muss eine ganze Zahl zwischen 0 und 10 sein.');
  }
  const vandermonde = xValues.map((x) =>
    Array.from({ length: degree + 1 }, (_, column) => Number(x) ** column));
  return leastSquaresMatrix(vandermonde, yValues);
}

function discreteFourierTransform(values) {
  if (!Array.isArray(values) || values.length < 2 || values.length > 4096) {
    throw new RangeError('fft benötigt mindestens zwei und höchstens 4096 Werte.');
  }
  if (values.some((value) => !Number.isFinite(Number(value)))) {
    throw new RangeError('FFT-Werte müssen endlich sein.');
  }
  const n = values.length;
  return Array.from({ length: n }, (_, k) => {
    let real = 0;
    let imaginary = 0;
    for (let index = 0; index < n; index++) {
      const angle = -2 * Math.PI * k * index / n;
      real += Number(values[index]) * Math.cos(angle);
      imaginary += Number(values[index]) * Math.sin(angle);
    }
    return [real, imaginary];
  });
}

function numericArray(values) {
  if (!Array.isArray(values) || !values.length || values.some((value) => !Number.isFinite(Number(value)))) {
    throw new RangeError('Die Eingabe muss ein nichtleeres Array endlicher Zahlen sein.');
  }
  return values.map(Number);
}

function diffValues(values) {
  const array = numericArray(values);
  return array.slice(1).map((value, index) => value - array[index]);
}

function cumsumValues(values) {
  const array = numericArray(values);
  let sum = 0;
  return array.map((value) => { sum += value; return sum; });
}

function trapzValues(yValues, xValues) {
  const y = numericArray(yValues);
  const x = xValues === undefined
    ? y.map((_, index) => index)
    : numericArray(xValues);
  if (x.length !== y.length) throw new RangeError('x- und y-Werte brauchen gleiche Länge.');
  let integral = 0;
  for (let index = 1; index < y.length; index++) {
    integral += (x[index] - x[index - 1]) * (y[index] + y[index - 1]) / 2;
  }
  return integral;
}

function polyvalValues(coefficients, xValues) {
  const coefficientArray = numericArray(coefficients);
  const x = numericArray(xValues);
  return x.map((value) => coefficientArray.reduceRight((total, coefficient) => total * value + coefficient, 0));
}

function convolveValues(first, second) {
  const a = numericArray(first);
  const b = numericArray(second);
  return Array.from({ length: a.length + b.length - 1 }, (_, index) => {
    let sum = 0;
    for (let aIndex = 0; aIndex < a.length; aIndex++) {
      const bIndex = index - aIndex;
      if (bIndex >= 0 && bIndex < b.length) sum += a[aIndex] * b[bIndex];
    }

    function convolve2d(image, kernel) {
      image = validateMatrix(image);
      kernel = validateMatrix(kernel);
      const height = image.length;
      const width = image[0].length;
      const kh = kernel.length;
      const kw = kernel[0].length;
      const centerY = Math.floor(kh / 2);
      const centerX = Math.floor(kw / 2);
      return image.map((row, y) => row.map((_, x) => {
        let sum = 0;
        for (let ky = 0; ky < kh; ky++) {
          for (let kx = 0; kx < kw; kx++) {
            const iy = y + ky - centerY;
            const ix = x + kx - centerX;
            if (iy >= 0 && iy < height && ix >= 0 && ix < width) sum += image[iy][ix] * kernel[ky][kx];
          }
        }
        return sum;
      }));
    }

    function movingAverage(values, windowSize) {
      const array = numericArray(values);
      if (!Number.isInteger(windowSize) || windowSize < 1 || windowSize > array.length) {
        throw new RangeError('Das gleitende Fenster muss passend ganzzahlig sein.');
      }
      return array.map((_, index) => {
        const start = Math.max(0, index - windowSize + 1);
        const window = array.slice(start, index + 1);
        return window.reduce((total, value) => total + value, 0) / window.length;
      });
    }

    function ar1Forecast(values, horizon) {
      const array = numericArray(values);
      if (array.length < 2) throw new RangeError('AR(1) benötigt mindestens zwei Beobachtungen.');
      if (!Number.isInteger(horizon) || horizon < 1 || horizon > 10000) throw new RangeError('Der Prognosehorizont ist ungültig.');
      const mean = array.reduce((total, value) => total + value, 0) / array.length;
      const covariance = array.slice(1).reduce((total, value, index) =>
        total + (array[index] - mean) * (value - mean), 0);
      const variance = array.reduce((total, value) => total + (value - mean) ** 2, 0);
      const coefficient = variance === 0 ? 0 : covariance / variance;
      let forecast = array.at(-1);
      const result = [];
      for (let index = 0; index < horizon; index++) {
        forecast = mean + coefficient * (forecast - mean);
        result.push(forecast);
      }
      return { forecast: result, coefficient };
    }

    function tanhNeuralForward(input, weights, bias) {
      const vector = numericArray(input);
      const matrix = validateMatrix(weights);
      if (matrix[0].length !== vector.length) throw new RangeError('Die Gewichtszeilen passen nicht zur Eingabelänge.');
      const offset = Array.isArray(bias) ? numericArray(bias) : [];
      if (offset.length && offset.length !== matrix.length) throw new RangeError('Der Bias passt nicht zur Neuronenanzahl.');
      return matrix.map((row, index) => Math.tanh(row.reduce((sum, value, column) =>
        sum + value * vector[column], 0) + (offset[index] ?? 0)));
    }
    return sum;
  });
}

function randomValues(count, minimum, maximum, seed) {
  if (!Number.isInteger(count) || count < 1 || count > 100000) {
    throw new RangeError('Die Anzahl braucht eine ganze Zahl zwischen 1 und 100.000.');
  }
  if (!Number.isFinite(minimum) || !Number.isFinite(maximum) || minimum > maximum) {
    throw new RangeError('Das Zufallsintervall muss endlich und aufsteigend sein.');
  }
  let state = (Number.isFinite(seed) ? Math.trunc(seed) : 123456789) >>> 0;
  return Array.from({ length: count }, () => {
    state = (1664525 * state + 1013904223) >>> 0;
    const unit = state / 4294967296;
    return minimum + (maximum - minimum) * unit;
  });
}

function odeEuler(initialState, rate, finalTime, steps) {
  if (!Array.isArray(initialState) || initialState.length < 1) {
    throw new RangeError('Der Anfangszustand braucht mindestens eine Komponente.');
  }
  if (!Number.isFinite(rate) || rate <= 0) throw new RangeError('Die Schrittweite muss größer als null sein.');
  if (!Number.isFinite(finalTime) || finalTime < 0) throw new RangeError('Die Endzeit muss nichtnegativ sein.');
  if (!Number.isInteger(steps) || steps < 1 || steps > 100000) {
    throw new RangeError('Die Schrittzahl muss eine ganze Zahl zwischen 1 und 100.000 sein.');
  }
  const stepSize = finalTime / steps;
  let state = initialState.map(Number);
  const trajectory = [state];
  for (let index = 0; index < steps; index++) {
    state = state.map((value) => value + rate * value * stepSize);
    trajectory.push(state);
  }
  return trajectory;
}

function odeRungeKutta4(initialValue, derivativeExpression, initialTime, finalTime, steps) {
  if (!Number.isFinite(initialValue)) throw new RangeError('Der ODE-Anfangswert muss endlich sein.');
  if (typeof derivativeExpression !== 'string' || !derivativeExpression.trim() ||
    derivativeExpression.length > 200) {
    throw new RangeError('Die Ableitung muss ein Ausdruck in t und y mit höchstens 200 Zeichen sein.');
  }
  if (![initialTime, finalTime].every(Number.isFinite) ||
    Math.abs(initialTime) > 1e12 || Math.abs(finalTime) > 1e12) {
    throw new RangeError('ODE-Zeitgrenzen müssen endlich und betragsmäßig höchstens 1e12 sein.');
  }
  if (!Number.isInteger(steps) || steps < 1 || steps > 100000) {
    throw new RangeError('Die ODE-Schrittzahl muss eine Ganzzahl zwischen 1 und 100.000 sein.');
  }
  const step = (finalTime - initialTime) / steps;
  const derivative = (time, value) =>
    scalarExpression(derivativeExpression, { t: time, y: value });
  let value = initialValue;
  const trajectory = [[initialTime, value]];
  for (let index = 0; index < steps; index++) {
    const time = initialTime + index * step;
    const k1 = derivative(time, value);
    const k2 = derivative(time + step / 2, value + step * k1 / 2);
    const k3 = derivative(time + step / 2, value + step * k2 / 2);
    const k4 = derivative(time + step, value + step * k3);
    value += step * (k1 + 2 * k2 + 2 * k3 + k4) / 6;
    if (!Number.isFinite(value)) throw new RangeError('Der RK4-ODE-Löser ist numerisch divergiert.');
    trajectory.push([initialTime + (index + 1) * step, value]);
  }
  return trajectory;
}

function odeRungeKutta4System(initialState, derivativeExpressions, initialTime, finalTime, steps) {
  const state = numericArray(initialState);
  if (state.length < 1 || state.length > 10 || state.some((value) => !Number.isFinite(value))) {
    throw new RangeError('oderk4system benötigt 1 bis 10 endliche Anfangswerte.');
  }
  const expressions = typeof derivativeExpressions === 'string'
    ? derivativeExpressions.split(';').map((expression) => expression.trim())
    : derivativeExpressions;
  if (!Array.isArray(expressions) || expressions.length !== state.length ||
      expressions.some((expression) =>
        typeof expression !== 'string' || !expression.trim() || expression.length > 200)) {
    throw new RangeError('Für jede Zustandskomponente ist ein Semikolon-getrennter Ausdruck mit höchstens 200 Zeichen erforderlich.');
  }
  if (![initialTime, finalTime].every(Number.isFinite) ||
      Math.abs(initialTime) > 1e12 || Math.abs(finalTime) > 1e12) {
    throw new RangeError('ODE-Zeitgrenzen müssen endlich und betragsmäßig höchstens 1e12 sein.');
  }
  if (!Number.isInteger(steps) || steps < 1 || steps > 100000 ||
      (steps + 1) * state.length > 1_000_000) {
    throw new RangeError('Die ODE-Schrittzahl muss zwischen 1 und 100.000 liegen und höchstens eine Million Werte erzeugen.');
  }
  const step = (finalTime - initialTime) / steps;
  const derivative = (time, values) => {
    const variables = Object.fromEntries(values.map((value, index) => [`y${index}`, value]));
    variables.t = time;
    return expressions.map((expression) => {
      const value = scalarExpression(expression, variables);
      if (!Number.isFinite(value)) throw new RangeError('Das ODE-System ist numerisch divergiert.');
      return value;
    });
  };
  const addScaled = (values, rate, scale) =>
    values.map((value, index) => value + scale * rate[index]);
  let values = [...state];
  const trajectory = [[initialTime, ...values]];
  for (let index = 0; index < steps; index++) {
    const time = initialTime + index * step;
    const k1 = derivative(time, values);
    const k2 = derivative(time + step / 2, addScaled(values, k1, step / 2));
    const k3 = derivative(time + step / 2, addScaled(values, k2, step / 2));
    const k4 = derivative(time + step, addScaled(values, k3, step));
    values = values.map((value, component) =>
      value + step * (k1[component] + 2 * k2[component] + 2 * k3[component] + k4[component]) / 6
    );
    if (values.some((value) => !Number.isFinite(value))) {
      throw new RangeError('Der RK4-Systemlöser ist numerisch divergiert.');
    }
    trajectory.push([initialTime + (index + 1) * step, ...values]);
  }
  return trajectory;
}

function odeDormandPrince45(initialState, derivativeExpressions, initialTime, finalTime,
  relativeTolerance = 1e-8, absoluteTolerance = 1e-10, maxSteps = 100000) {
  const initial = numericArray(initialState);
  if (initial.length < 1 || initial.length > 10 || initial.some((value) => !Number.isFinite(value))) {
    throw new RangeError('oderk45 benötigt 1 bis 10 endliche Anfangswerte.');
  }
  const expressions = typeof derivativeExpressions === 'string'
    ? derivativeExpressions.split(';').map((expression) => expression.trim())
    : derivativeExpressions;
  if (!Array.isArray(expressions) || expressions.length !== initial.length ||
      expressions.some((expression) =>
        typeof expression !== 'string' || !expression.trim() || expression.length > 200)) {
    throw new RangeError('Für jede Zustandskomponente ist ein Ausdruck mit höchstens 200 Zeichen erforderlich.');
  }
  if (![initialTime, finalTime].every(Number.isFinite) ||
      Math.abs(initialTime) > 1e12 || Math.abs(finalTime) > 1e12) {
    throw new RangeError('ODE-Zeitgrenzen müssen endlich und betragsmäßig höchstens 1e12 sein.');
  }
  if (!Number.isFinite(relativeTolerance) || relativeTolerance <= 0 || relativeTolerance >= 1 ||
      !Number.isFinite(absoluteTolerance) || absoluteTolerance <= 0 || absoluteTolerance >= 1) {
    throw new RangeError('ODE-Toleranzen müssen positiv und kleiner als 1 sein.');
  }
  if (!Number.isInteger(maxSteps) || maxSteps < 1 || maxSteps > 100000 ||
      (maxSteps + 1) * initial.length > 1_000_000) {
    throw new RangeError('Die maximale ODE-Schrittzahl muss zwischen 1 und 100.000 liegen und höchstens eine Million Werte erzeugen.');
  }
  const dimension = initial.length;
  const derivative = (time, values) => {
    const variables = Object.fromEntries(values.map((value, index) => [`y${index}`, value]));
    variables.t = time;
    if (dimension === 1) variables.y = values[0];
    return expressions.map((expression) => {
      const value = scalarExpression(expression, variables);
      if (!Number.isFinite(value)) throw new RangeError('Das adaptive ODE-System ist numerisch divergiert.');
      return value;
    });
  };
  const combine = (base, step, rates, weights) => base.map((value, component) =>
    value + step * rates.reduce((sum, rate, index) => sum + weights[index] * rate[component], 0));
  const trajectory = [[initialTime, ...initial]];
  if (initialTime === finalTime) return trajectory;

  const direction = Math.sign(finalTime - initialTime);
  let time = initialTime;
  let values = initial;
  let step = (finalTime - initialTime) / 10;
  for (let attempt = 0; attempt < maxSteps && direction * (finalTime - time) > 0; attempt++) {
    const remaining = finalTime - time;
    if (Math.abs(step) > Math.abs(remaining)) step = remaining;
    if (time + step === time) {
      throw new RangeError('Der adaptive ODE-Löser kann die erforderliche Schrittweite numerisch nicht darstellen.');
    }

    const k1 = derivative(time, values);
    const k2 = derivative(time + step / 5,
      combine(values, step, [k1], [1 / 5]));
    const k3 = derivative(time + step * 3 / 10,
      combine(values, step, [k1, k2], [3 / 40, 9 / 40]));
    const k4 = derivative(time + step * 4 / 5,
      combine(values, step, [k1, k2, k3], [44 / 45, -56 / 15, 32 / 9]));
    const k5 = derivative(time + step * 8 / 9,
      combine(values, step, [k1, k2, k3, k4],
        [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729]));
    const k6 = derivative(time + step,
      combine(values, step, [k1, k2, k3, k4, k5],
        [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656]));
    const candidate = combine(values, step, [k1, k2, k3, k4, k5, k6],
      [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84]);
    const k7 = derivative(time + step, candidate);
    const fourthOrder = combine(values, step, [k1, k2, k3, k4, k5, k6, k7],
      [5179 / 57600, 0, 7571 / 16695, 393 / 640, -92097 / 339200, 187 / 2100, 1 / 40]);
    const error = Math.sqrt(candidate.reduce((sum, value, index) => {
      const scale = absoluteTolerance + relativeTolerance * Math.max(Math.abs(values[index]), Math.abs(value));
      return sum + ((value - fourthOrder[index]) / scale) ** 2;
    }, 0) / dimension);
    if (!Number.isFinite(error) || candidate.some((value) => !Number.isFinite(value))) {
      throw new RangeError('Der adaptive ODE-Löser ist numerisch divergiert.');
    }
    const factor = error === 0 ? 5 : Math.min(5, Math.max(0.2, 0.9 * error ** (-0.2)));
    if (error <= 1) {
      time = time + step === finalTime ? finalTime : time + step;
      values = candidate;
      trajectory.push([time, ...values]);
    }
    step *= factor;
  }
  if (direction * (finalTime - time) > 0) {
    throw new RangeError(`Der adaptive ODE-Löser erreicht das Ziel nicht innerhalb von ${maxSteps} Schritten.`);
  }
  return trajectory;
}

function odeBackwardEuler(initialState, derivativeExpressions, initialTime, finalTime, steps) {
  const initial = numericArray(initialState);
  if (initial.length > 10 || initial.some((value) => !Number.isFinite(value))) {
    throw new RangeError('odebackward benötigt 1 bis 10 endliche Anfangswerte.');
  }
  const expressions = typeof derivativeExpressions === 'string'
    ? derivativeExpressions.split(';').map((expression) => expression.trim())
    : derivativeExpressions;
  if (!Array.isArray(expressions) || expressions.length !== initial.length ||
      expressions.some((expression) =>
        typeof expression !== 'string' || !expression.trim() || expression.length > 200)) {
    throw new RangeError('Für jede Zustandskomponente ist ein Ausdruck mit höchstens 200 Zeichen erforderlich.');
  }
  if (![initialTime, finalTime].every(Number.isFinite) ||
      Math.abs(initialTime) > 1e12 || Math.abs(finalTime) > 1e12) {
    throw new RangeError('ODE-Zeitgrenzen müssen endlich und betragsmäßig höchstens 1e12 sein.');
  }
  if (!Number.isInteger(steps) || steps < 1 || steps > 100000 ||
      (steps + 1) * initial.length > 1_000_000) {
    throw new RangeError('Die ODE-Schrittzahl muss zwischen 1 und 100.000 liegen und höchstens eine Million Werte erzeugen.');
  }
  const dimension = initial.length;
  const derivative = (time, values) => {
    const variables = Object.fromEntries(values.map((value, index) => [`y${index}`, value]));
    variables.t = time;
    if (dimension === 1) variables.y = values[0];
    return expressions.map((expression) => {
      const value = scalarExpression(expression, variables);
      if (!Number.isFinite(value)) throw new RangeError('Das implizite ODE-System ist numerisch divergiert.');
      return value;
    });
  };
  const residualAt = (guess, previous, time, step) => {
    const rates = derivative(time, guess);
    return guess.map((value, index) => value - previous[index] - step * rates[index]);
  };
  const norm = (vector) => Math.max(...vector.map(Math.abs));
  const trajectory = [[initialTime, ...initial]];
  if (initialTime === finalTime) return trajectory;
  const step = (finalTime - initialTime) / steps;
  let time = initialTime;
  let values = initial;
  for (let index = 0; index < steps; index++) {
    const nextTime = index === steps - 1 ? finalTime : initialTime + (index + 1) * step;
    const initialRate = derivative(time, values);
    let guess = values.map((value, component) => value + step * initialRate[component]);
    const tolerance = 1e-10 * Math.max(norm(values), norm(guess), Number.MIN_VALUE);
    let converged = false;
    for (let iteration = 0; iteration < 12; iteration++) {
      const residual = residualAt(guess, values, nextTime, step);
      const residualNorm = norm(residual);
      if (residualNorm <= tolerance) {
        converged = true;
        break;
      }
      const jacobian = Array.from({ length: dimension }, () => Array(dimension).fill(0));
      for (let column = 0; column < dimension; column++) {
        const perturbation = Math.sqrt(Number.EPSILON) * Math.max(1, Math.abs(guess[column]));
        const perturbed = [...guess];
        perturbed[column] += perturbation;
        const shiftedResidual = residualAt(perturbed, values, nextTime, step);
        for (let row = 0; row < dimension; row++) {
          jacobian[row][column] = (shiftedResidual[row] - residual[row]) / perturbation;
        }
      }
      const correction = solveLinearSystem(jacobian, residual.map((value) => -value));
      let factor = 1;
      let candidate;
      while (factor >= 1 / 256) {
        const proposed = guess.map((value, component) => value + factor * correction[component]);
        const proposedResidual = residualAt(proposed, values, nextTime, step);
        if (norm(proposedResidual) < residualNorm) {
          candidate = proposed;
          break;
        }
        factor /= 2;
      }
      if (!candidate) {
        throw new RangeError(`Die Backward-Euler-Newton-Iteration konvergiert nicht bei Schritt ${index + 1}.`);
      }
      guess = candidate;
    }
    if (!converged && norm(residualAt(guess, values, nextTime, step)) > tolerance) {
      throw new RangeError(`Die Backward-Euler-Newton-Iteration konvergiert nicht bei Schritt ${index + 1}.`);
    }
    if (guess.some((value) => !Number.isFinite(value))) {
      throw new RangeError('Der Backward-Euler-Löser ist numerisch divergiert.');
    }
    time = nextTime;
    values = guess;
    trajectory.push([time, ...values]);
  }
  return trajectory;
}

function solveHeatEquation1D(initialValues, diffusivity, spacing, timeStep, steps) {
  const initial = numericArray(initialValues);
  if (initial.length < 3 || initial.length > 10000) {
    throw new RangeError('heat1d benötigt 3 bis 10.000 räumliche Gitterwerte.');
  }
  if (!Number.isFinite(diffusivity) || diffusivity < 0 ||
    !Number.isFinite(spacing) || spacing <= 0 ||
    !Number.isFinite(timeStep) || timeStep <= 0) {
    throw new RangeError('heat1d verlangt nichtnegative Diffusivität sowie positive Gitter- und Zeitschritte.');
  }
  if (!Number.isInteger(steps) || steps < 1 || steps > 100000 ||
    (steps + 1) * initial.length > 1000000) {
    throw new RangeError('heat1d ist auf 1 bis 1.000.000 Raum-Zeit-Gitterwerte begrenzt.');
  }
  const ratio = diffusivity * timeStep / (spacing * spacing);
  if (!Number.isFinite(ratio) || ratio > 0.5) {
    throw new RangeError('heat1d ist mit explizitem Euler-Verfahren nur stabil, wenn alpha * dt / dx² höchstens 0,5 ist.');
  }
  let state = initial;
  const trajectory = [state];
  for (let step = 0; step < steps; step++) {
    const next = [...state];
    for (let index = 1; index < state.length - 1; index++) {
      next[index] = state[index] + ratio * (state[index - 1] - 2 * state[index] + state[index + 1]);
      if (!Number.isFinite(next[index])) throw new RangeError('heat1d ist numerisch divergiert.');
    }
    state = next;
    trajectory.push(state);
  }
  return trajectory;
}

function solveHeatEquation2D(initialValues, diffusivity, spacingX, spacingY, timeStep, steps) {
  const initial = validateMatrix(initialValues);
  const rows = initial.length;
  const columns = initial[0].length;
  const cellCount = rows * columns;
  if (rows < 3 || columns < 3 || cellCount > 10000) {
    throw new RangeError('heat2d benötigt mindestens 3 x 3 und höchstens 10.000 räumliche Gitterwerte.');
  }
  if (!Number.isFinite(diffusivity) || diffusivity < 0 ||
    !Number.isFinite(spacingX) || spacingX <= 0 ||
    !Number.isFinite(spacingY) || spacingY <= 0 ||
    !Number.isFinite(timeStep) || timeStep <= 0) {
    throw new RangeError('heat2d verlangt nichtnegative Diffusivität sowie positive Gitter- und Zeitschritte.');
  }
  if (!Number.isInteger(steps) || steps < 1 || steps > 100000 ||
    (steps + 1) * cellCount > 1000000) {
    throw new RangeError('heat2d ist auf 1 bis 1.000.000 Raum-Zeit-Gitterwerte begrenzt.');
  }
  const ratioX = diffusivity * timeStep / (spacingX * spacingX);
  const ratioY = diffusivity * timeStep / (spacingY * spacingY);
  if (!Number.isFinite(ratioX) || !Number.isFinite(ratioY) || ratioX + ratioY > 0.5) {
    throw new RangeError('heat2d ist mit explizitem Euler-Verfahren nur stabil, wenn alpha * dt * (1/dx² + 1/dy²) höchstens 0,5 ist.');
  }
  let state = initial;
  const trajectory = [state];
  for (let step = 0; step < steps; step++) {
    const next = state.map((row) => [...row]);
    for (let row = 1; row < rows - 1; row++) {
      for (let column = 1; column < columns - 1; column++) {
        next[row][column] = state[row][column] +
          ratioX * (state[row][column - 1] - 2 * state[row][column] + state[row][column + 1]) +
          ratioY * (state[row - 1][column] - 2 * state[row][column] + state[row + 1][column]);
        if (!Number.isFinite(next[row][column])) throw new RangeError('heat2d ist numerisch divergiert.');
      }
    }
    state = next;
    trajectory.push(state);
  }
  return trajectory;
}

function solveHeatEquation1DTheta(initialValues, diffusivity, spacing, timeStep, steps, theta, method) {
  const initial = numericArray(initialValues);
  if (initial.length < 3 || initial.length > 10000) {
    throw new RangeError(`${method} benötigt 3 bis 10.000 räumliche Gitterwerte.`);
  }
  if (!Number.isFinite(diffusivity) || diffusivity < 0 ||
      !Number.isFinite(spacing) || spacing <= 0 ||
      !Number.isFinite(timeStep) || timeStep <= 0) {
    throw new RangeError(`${method} verlangt nichtnegative Diffusivität sowie positive Gitter- und Zeitschritte.`);
  }
  if (!Number.isInteger(steps) || steps < 1 || steps > 100000 ||
      (steps + 1) * initial.length > 1000000) {
    throw new RangeError(`${method} ist auf 1 bis 1.000.000 Raum-Zeit-Gitterwerte begrenzt.`);
  }
  const ratio = diffusivity * timeStep / (spacing * spacing);
  if (!Number.isFinite(ratio)) throw new RangeError(`${method} ist numerisch nicht darstellbar.`);
  const size = initial.length - 2;
  const implicitRatio = theta * ratio;
  const diagonal = 1 + 2 * implicitRatio;
  if (!Number.isFinite(diagonal)) throw new RangeError(`${method} ist numerisch nicht darstellbar.`);
  let state = initial;
  const trajectory = [state];
  for (let step = 0; step < steps; step++) {
    const upperDiagonal = Array(size).fill(-implicitRatio);
    const lowerDiagonal = Array(size).fill(-implicitRatio);
    const modifiedDiagonal = Array(size).fill(diagonal);
    const rightHandSide = state.slice(1, -1);
    for (let index = 1; index < state.length - 1; index++) {
      rightHandSide[index - 1] += (1 - theta) * ratio *
        (state[index - 1] - 2 * state[index] + state[index + 1]);
    }
    rightHandSide[0] += implicitRatio * state[0];
    rightHandSide[size - 1] += implicitRatio * state[state.length - 1];
    for (let row = 1; row < size; row++) {
      const factor = lowerDiagonal[row] / modifiedDiagonal[row - 1];
      modifiedDiagonal[row] -= factor * upperDiagonal[row - 1];
      rightHandSide[row] -= factor * rightHandSide[row - 1];
    }
    const solution = Array(size);
    solution[size - 1] = rightHandSide[size - 1] / modifiedDiagonal[size - 1];
    for (let row = size - 2; row >= 0; row--) {
      solution[row] = (rightHandSide[row] - upperDiagonal[row] * solution[row + 1]) /
        modifiedDiagonal[row];
    }
    if (solution.some((value) => !Number.isFinite(value))) {
      throw new RangeError(`${method} ist numerisch divergiert.`);
    }
    state = [initial[0], ...solution, initial.at(-1)];
    trajectory.push(state);
  }
  return trajectory;
}

function solveHeatEquation1DImplicit(initialValues, diffusivity, spacing, timeStep, steps) {
  return solveHeatEquation1DTheta(
    initialValues, diffusivity, spacing, timeStep, steps, 1, 'heat1dimplicit',
  );
}

function solveHeatEquation1DCrankNicolson(initialValues, diffusivity, spacing, timeStep, steps) {
  return solveHeatEquation1DTheta(
    initialValues, diffusivity, spacing, timeStep, steps, 0.5, 'heat1dcn',
  );
}

function conjugateGradientSolve(apply, rightHandSide, initialGuess, maximumIterations, method) {
  const dot = (first, second) =>
    first.reduce((sum, value, index) => sum + value * second[index], 0);
  const vectorNorm = (vector) =>
    vector.reduce((norm, value) => Math.hypot(norm, value), 0);
  const scale = rightHandSide.reduce((largest, value) => Math.max(largest, Math.abs(value)), 0);
  if (!Number.isFinite(scale)) throw new RangeError(`CG für ${method} ist numerisch divergiert.`);
  if (scale === 0) return Array(initialGuess.length).fill(0);
  const scaledRightHandSide = rightHandSide.map((value) => value / scale);
  let solution = initialGuess.map((value) => value / scale);
  const initialProduct = apply(solution);
  let residual = scaledRightHandSide.map((value, index) => value - initialProduct[index]);
  const tolerance = 1e-10 * vectorNorm(scaledRightHandSide);
  let residualSquared = dot(residual, residual);
  if (!Number.isFinite(residualSquared)) throw new RangeError(`CG für ${method} ist numerisch divergiert.`);
  if (Math.sqrt(residualSquared) <= tolerance) {
    const result = solution.map((value) => value * scale);
    if (result.some((value) => !Number.isFinite(value))) {
      throw new RangeError(`CG für ${method} ist numerisch divergiert.`);
    }
    return result;
  }
  let direction = [...residual];
  for (let iteration = 0; iteration < maximumIterations; iteration++) {
    const product = apply(direction);
    const denominator = dot(direction, product);
    if (!Number.isFinite(denominator) || denominator <= 0) {
      throw new RangeError(`CG für ${method} hat eine nicht positiv definite Systemmatrix festgestellt.`);
    }
    const alpha = residualSquared / denominator;
    solution = solution.map((value, index) => value + alpha * direction[index]);
    residual = residual.map((value, index) => value - alpha * product[index]);
    const nextSquared = dot(residual, residual);
    if (!Number.isFinite(nextSquared) || solution.some((value) => !Number.isFinite(value))) {
      throw new RangeError(`CG für ${method} ist numerisch divergiert.`);
    }
    if (Math.sqrt(nextSquared) <= tolerance) {
      const result = solution.map((value) => value * scale);
      if (result.some((value) => !Number.isFinite(value))) {
        throw new RangeError(`CG für ${method} ist numerisch divergiert.`);
      }
      return result;
    }
    const beta = nextSquared / residualSquared;
    direction = residual.map((value, index) => value + beta * direction[index]);
    residualSquared = nextSquared;
  }
  throw new RangeError(`CG für ${method} konvergiert nicht innerhalb von ${maximumIterations} Iterationen.`);
}

function solveHeatEquation2DTheta(
  initialValues, diffusivity, spacingX, spacingY, timeStep, steps, theta, method,
) {
  const initial = validateMatrix(initialValues);
  const rows = initial.length;
  const columns = initial[0].length;
  const cellCount = rows * columns;
  if (rows < 3 || columns < 3 || cellCount > 10000) {
    throw new RangeError(`${method} benötigt mindestens 3 x 3 und höchstens 10.000 räumliche Gitterwerte.`);
  }
  if (!Number.isFinite(diffusivity) || diffusivity < 0 ||
      !Number.isFinite(spacingX) || spacingX <= 0 ||
      !Number.isFinite(spacingY) || spacingY <= 0 ||
      !Number.isFinite(timeStep) || timeStep <= 0) {
    throw new RangeError(`${method} verlangt nichtnegative Diffusivität sowie positive Gitter- und Zeitschritte.`);
  }
  if (!Number.isInteger(steps) || steps < 1 || steps > 100000 ||
      (steps + 1) * cellCount > 1000000) {
    throw new RangeError(`${method} ist auf 1 bis 1.000.000 Raum-Zeit-Gitterwerte begrenzt.`);
  }
  const ratioX = diffusivity * timeStep / (spacingX * spacingX);
  const ratioY = diffusivity * timeStep / (spacingY * spacingY);
  const implicitRatioX = theta * ratioX;
  const implicitRatioY = theta * ratioY;
  const diagonal = 1 + 2 * implicitRatioX + 2 * implicitRatioY;
  if (![ratioX, ratioY, diagonal].every(Number.isFinite)) {
    throw new RangeError(`${method} ist numerisch nicht darstellbar.`);
  }
  const innerRows = rows - 2;
  const innerColumns = columns - 2;
  const innerCount = innerRows * innerColumns;
  const indexOf = (row, column) => (row - 1) * innerColumns + column - 1;
  const apply = (values) => {
    const result = Array(innerCount);
    for (let row = 1; row < rows - 1; row++) {
      for (let column = 1; column < columns - 1; column++) {
        const index = indexOf(row, column);
        result[index] = diagonal * values[index];
        if (column > 1) result[index] -= implicitRatioX * values[indexOf(row, column - 1)];
        if (column < columns - 2) result[index] -= implicitRatioX * values[indexOf(row, column + 1)];
        if (row > 1) result[index] -= implicitRatioY * values[indexOf(row - 1, column)];
        if (row < rows - 2) result[index] -= implicitRatioY * values[indexOf(row + 1, column)];
      }
    }
    if (result.some((value) => !Number.isFinite(value))) {
      throw new RangeError(`${method} ist numerisch divergiert.`);
    }
    return result;
  };
  let state = initial.map((row) => [...row]);
  const trajectory = [state];
  const maximumIterations = Math.min(20000, Math.max(50, innerCount * 4));
  for (let step = 0; step < steps; step++) {
    const rightHandSide = Array(innerCount);
    const initialGuess = Array(innerCount);
    for (let row = 1; row < rows - 1; row++) {
      for (let column = 1; column < columns - 1; column++) {
        const index = indexOf(row, column);
        let value = state[row][column] + (1 - theta) * (
          ratioX * (state[row][column - 1] - 2 * state[row][column] + state[row][column + 1]) +
          ratioY * (state[row - 1][column] - 2 * state[row][column] + state[row + 1][column])
        );
        if (column === 1) value += implicitRatioX * state[row][0];
        if (column === columns - 2) value += implicitRatioX * state[row][columns - 1];
        if (row === 1) value += implicitRatioY * state[0][column];
        if (row === rows - 2) value += implicitRatioY * state[rows - 1][column];
        rightHandSide[index] = value;
        initialGuess[index] = state[row][column];
      }
    }
    const solution = conjugateGradientSolve(apply, rightHandSide, initialGuess, maximumIterations, method);
    const next = state.map((row) => [...row]);
    for (let row = 1; row < rows - 1; row++) {
      for (let column = 1; column < columns - 1; column++) {
        next[row][column] = solution[indexOf(row, column)];
      }
    }
    state = next;
    trajectory.push(state);
  }
  return trajectory;
}

function solveHeatEquation2DImplicit(initialValues, diffusivity, spacingX, spacingY, timeStep, steps) {
  return solveHeatEquation2DTheta(
    initialValues, diffusivity, spacingX, spacingY, timeStep, steps, 1, 'heat2dimplicit',
  );
}

function solveHeatEquation2DCrankNicolson(initialValues, diffusivity, spacingX, spacingY, timeStep, steps) {
  return solveHeatEquation2DTheta(
    initialValues, diffusivity, spacingX, spacingY, timeStep, steps, 0.5, 'heat2dcn',
  );
}

function monteCarloUnitSquare(samples, seed) {
  if (!Number.isInteger(samples) || samples < 1 || samples > 1000000) {
    throw new RangeError('Monte-Carlo verlangt 1 bis 1.000.000 Ziehungen.');
  }
  let state = (Number.isFinite(seed) ? Math.trunc(seed) : 123456789) >>> 0;
  let inside = 0;
  for (let index = 0; index < samples; index++) {
    state = (1664525 * state + 1013904223) >>> 0;
    const x = state / 4294967296;
    state = (1664525 * state + 1013904223) >>> 0;
    const y = state / 4294967296;
    if (x * x + y * y <= 1) inside++;
  }
  return { estimate: 4 * inside / samples, inside, samples };
}

function symmetricEigenvalues(matrix) {
  matrix = validateMatrix(matrix);
  if (matrix.length !== matrix[0].length) throw new RangeError('eig benötigt eine quadratische Matrix.');
  if (matrix.some((row, i) => row.some((value, j) => Math.abs(value - matrix[j][i]) > 1e-10))) {
    throw new RangeError('eig unterstützt in dieser Stufe nur symmetrische Matrizen.');
  }
  const copy = matrix.map((row) => [...row]);
  const n = copy.length;
  for (let iteration = 0; iteration < 100 * n * n; iteration++) {
    let largest = 0;
    let p = 0;
    let q = 1;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (Math.abs(copy[i][j]) > largest) { largest = Math.abs(copy[i][j]); p = i; q = j; }
      }
    }
    if (largest < 1e-12) break;
    const angle = 0.5 * Math.atan2(2 * copy[p][q], copy[q][q] - copy[p][p]);
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const app = copy[p][p];
    const aqq = copy[q][q];
    const apq = copy[p][q];
    for (let k = 0; k < n; k++) {
      if (k === p || k === q) continue;
      const akp = copy[k][p];
      const akq = copy[k][q];
      copy[k][p] = copy[p][k] = cosine * akp - sine * akq;
      copy[k][q] = copy[q][k] = sine * akp + cosine * akq;
    }
    copy[p][p] = cosine * cosine * app - 2 * sine * cosine * apq + sine * sine * aqq;
    copy[q][q] = sine * sine * app + 2 * sine * cosine * apq + cosine * cosine * aqq;
    copy[p][q] = copy[q][p] = 0;
  }
  return copy.map((row, index) => row[index]).sort((a, b) => a - b);
}

function conditionNumber(matrix) {
  matrix = validateMatrix(matrix);
  if (matrix.length !== matrix[0].length) throw new RangeError('Die Konditionszahl benötigt eine quadratische Matrix.');
  const transposed = transposeMatrix(matrix);
  const eigenvalues = symmetricEigenvalues(multiplyMatrices(transposed, matrix));
  const singularSquares = eigenvalues.map(Math.abs);
  const maximum = Math.max(...singularSquares);
  const minimum = Math.min(...singularSquares);
  if (minimum < 1e-12) return Infinity;
  return Math.sqrt(maximum / minimum);
}

function pseudoinverseMatrix(matrix) {
  matrix = validateMatrix(matrix);
  const transposed = transposeMatrix(matrix);
  const normal = multiplyMatrices(transposed, matrix);
  if (matrixRank(normal) !== normal.length) throw new RangeError('Die Moore-Penrose-Pseudoinverse verlangt in dieser Stufe vollen Spaltenrang.');
  return multiplyMatrices(inverseMatrix(normal), transposed);
}

function solveSquareSystemOrNull(matrix, vector) {
  const size = matrix.length;
  const rows = matrix.map((row, index) => [...row, vector[index]]);
  const scale = Math.max(0, ...matrix.flat().map(Math.abs));
  if (scale === 0) return null;
  for (let column = 0; column < size; column++) {
    let pivotRow = column;
    for (let row = column + 1; row < size; row++) {
      if (Math.abs(rows[row][column]) > Math.abs(rows[pivotRow][column])) pivotRow = row;
    }
    if (Math.abs(rows[pivotRow][column]) <= Number.EPSILON * scale * size * 32) return null;
    [rows[column], rows[pivotRow]] = [rows[pivotRow], rows[column]];
    const pivot = rows[column][column];
    for (let entry = column; entry <= size; entry++) rows[column][entry] /= pivot;
    for (let row = 0; row < size; row++) {
      if (row === column) continue;
      const factor = rows[row][column];
      for (let entry = column; entry <= size; entry++) {
        rows[row][entry] -= factor * rows[column][entry];
      }
    }
  }
  const solution = rows.map((row) => row[size]);
  return solution.every(Number.isFinite) ? solution : null;
}

function boundedMixedIntegerLinearProgram(objectiveSource, constraintsSource, boundsSource, lowerSource, upperSource, integerSource) {
  const objective = numericArray(objectiveSource);
  const constraints = validateMatrix(constraintsSource);
  const bounds = numericArray(boundsSource);
  const lower = numericArray(lowerSource);
  const upper = numericArray(upperSource);
  const variableCount = objective.length;
  if (variableCount > 8 || constraints.length > 20 || constraints[0].length !== variableCount ||
    bounds.length !== constraints.length || lower.length !== variableCount || upper.length !== variableCount) {
    throw new RangeError('milp unterstützt höchstens 8 Variablen und 20 Nebenbedingungen mit übereinstimmenden Dimensionen.');
  }
  if (lower.some((value, index) => value > upper[index])) {
    throw new RangeError('milp verlangt geordnete, endliche Variablenschranken.');
  }
  if (!Array.isArray(integerSource) || integerSource.some((index) =>
    !Number.isInteger(index) || index < 0 || index >= variableCount) ||
    new Set(integerSource).size !== integerSource.length) {
    throw new RangeError('milp erwartet eindeutige ganzzahlige Variablenindizes zwischen 0 und n-1.');
  }
  let integerCombinations = 1;
  for (const index of integerSource) {
    if (!Number.isSafeInteger(lower[index]) || !Number.isSafeInteger(upper[index])) {
      throw new RangeError('milp verlangt sichere ganzzahlige untere und obere Schranken für ganzzahlige Variablen.');
    }
    const width = upper[index] - lower[index] + 1;
    if (width < 1 || integerCombinations > 10000 / width) {
      throw new RangeError('milp ist auf höchstens 10.000 ganzzahlige Belegungen begrenzt.');
    }
    integerCombinations *= width;
  }

  const integerIndexSet = new Set(integerSource);
  const continuousIndices = objective.map((_, index) => index).filter((index) => !integerIndexSet.has(index));
  const continuousCount = continuousIndices.length;
  const linearConstraints = constraints.map((row, index) => ({
    coefficients: continuousIndices.map((column) => row[column]),
    bound: bounds[index],
    integerCoefficients: integerSource.map((column) => row[column]),
  }));
  for (let index = 0; index < continuousCount; index++) {
    const coefficients = Array.from({ length: continuousCount }, (_, column) => column === index ? 1 : 0);
    linearConstraints.push({
      coefficients,
      boundIndex: continuousIndices[index],
      boundSign: 1,
      integerCoefficients: [],
    });
    linearConstraints.push({
      coefficients: coefficients.map((value) => -value),
      boundIndex: continuousIndices[index],
      boundSign: -1,
      integerCoefficients: [],
    });
  }

  const basisLimit = 250000;
  let basisCount = 1;
  for (let index = 1; index <= continuousCount; index++) {
    basisCount = basisCount * (linearConstraints.length - continuousCount + index) / index;
    if (basisCount * integerCombinations > basisLimit) {
      throw new RangeError('milp überschreitet das Limit von 250.000 zu prüfenden LP-Ecken.');
    }
  }

  let bestSolution = null;
  let bestObjective = Infinity;
  let examinedBases = 0;
  const current = Array(variableCount).fill(0);
  const isFeasible = (candidate) => candidate.every((value, index) => {
    const scale = Math.max(1, Math.abs(value), Math.abs(lower[index]), Math.abs(upper[index]));
    return value >= lower[index] - 1e-9 * scale && value <= upper[index] + 1e-9 * scale;
  }) && constraints.every((row, rowIndex) => {
    const value = row.reduce((sum, coefficient, index) => sum + coefficient * candidate[index], 0);
    const scale = Math.max(1, Math.abs(bounds[rowIndex]), ...row.map((coefficient, index) =>
      Math.abs(coefficient * candidate[index])));
    return Number.isFinite(value) && value <= bounds[rowIndex] + 1e-9 * scale;
  });

  const evaluateAssignment = () => {
    const rows = linearConstraints.map((entry) => {
      if (entry.boundIndex !== undefined) {
        return {
          coefficients: entry.coefficients,
          bound: entry.boundSign === 1 ? upper[entry.boundIndex] : -lower[entry.boundIndex],
        };
      }
      const integerContribution = integerSource.reduce(
        (sum, index, position) => sum + entry.integerCoefficients[position] * current[index],
        0,
      );
      return { coefficients: entry.coefficients, bound: entry.bound - integerContribution };
    });

    const accept = (continuousValues) => {
      continuousIndices.forEach((index, position) => { current[index] = continuousValues[position]; });
      if (!isFeasible(current)) return;
      const value = objective.reduce((sum, coefficient, index) => sum + coefficient * current[index], 0);
      if (Number.isFinite(value) && value < bestObjective) {
        bestObjective = value;
        bestSolution = [...current];
      }
    };

    if (continuousCount === 0) {
      examinedBases++;
      accept([]);
      return;
    }

    const active = [];
    const visitBases = (start) => {
      if (active.length === continuousCount) {
        examinedBases++;
        const values = solveSquareSystemOrNull(
          active.map((index) => rows[index].coefficients),
          active.map((index) => rows[index].bound),
        );
        if (values) accept(values);
        return;
      }
      const needed = continuousCount - active.length;
      for (let index = start; index <= rows.length - needed; index++) {
        active.push(index);
        visitBases(index + 1);
        active.pop();
      }
    };
    visitBases(0);
  };

  const assignIntegers = (position) => {
    if (position === integerSource.length) {
      evaluateAssignment();
      return;
    }
    const index = integerSource[position];
    for (let value = lower[index]; value <= upper[index]; value++) {
      current[index] = value;
      assignIntegers(position + 1);
    }
  };
  assignIntegers(0);
  return {
    status: bestSolution ? 'optimal' : 'infeasible',
    solution: bestSolution,
    objective: bestSolution ? bestObjective : null,
    examinedIntegerAssignments: integerCombinations,
    examinedBases,
  };
}

function goldenSectionMinimize(expression, lower, upper) {
  if (![lower, upper].every(Number.isFinite) || upper <= lower) throw new RangeError('Das Optimierungsintervall muss endlich und aufsteigend sein.');
  const goldenRatio = (Math.sqrt(5) - 1) / 2;
  let a = lower;
  let b = upper;
  let c = b - goldenRatio * (b - a);
  let d = a + goldenRatio * (b - a);
  let fc = scalarExpression(expression, { x: c });
  let fd = scalarExpression(expression, { x: d });
  for (let index = 0; index < 100; index++) {
    if (fc < fd) { b = d; d = c; fd = fc; c = b - goldenRatio * (b - a); fc = scalarExpression(expression, { x: c }); }
    else { a = c; c = d; fc = fd; d = a + goldenRatio * (b - a); fd = scalarExpression(expression, { x: d }); }
  }
  const x = (a + b) / 2;
  return { x, value: scalarExpression(expression, { x }) };
}

function substituteVariables(expression, variables) {
  let substituted = expression;
  const names = Object.keys(variables).sort((a, b) => b.length - a.length);
  names.forEach((name) => {
    const value = variables[name];
    if (typeof value !== 'number') return;
    substituted = substituted.replace(new RegExp(`\\b${name}\\b`, 'g'), `(${value})`);
  });
  return substituted;
}

function splitTopLevelArguments(source) {
  const argumentsList = [];
  let start = 0;
  let roundDepth = 0;
  let squareDepth = 0;
  let quoted = false;
  let escaped = false;
  for (let index = 0; index < source.length; index++) {
    const character = source[index];
    if (quoted) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === '"') quoted = false;
      continue;
    }
    if (character === '"') quoted = true;
    else if (character === '(') roundDepth++;
    else if (character === ')') roundDepth--;
    else if (character === '[') squareDepth++;
    else if (character === ']') squareDepth--;
    else if (character === ',' && roundDepth === 0 && squareDepth === 0) {
      argumentsList.push(source.slice(start, index).trim());
      start = index + 1;
    }
  }
  if (quoted || roundDepth !== 0 || squareDepth !== 0) throw new RangeError('Funktionsargumente sind nicht ausgeglichen.');
  if (source.trim()) argumentsList.push(source.slice(start).trim());
  return argumentsList;
}

function scalarExpression(expression, variables) {
  const trimmed = expression.trim();
  if (/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed)) return Number(trimmed);
  const normalized = substituteVariables(trimmed, variables);
  let position = 0;
  const skip = () => {
    while (/\s/.test(normalized[position] ?? '')) position++;
  };
  function parseExpression() {
    let left = parseTerm();
    while (true) {
      skip();
      if (normalized[position] === '+') {
        position++;
        left += parseTerm();
      } else if (normalized[position] === '-') {
        position++;
        left -= parseTerm();
      } else break;
    }
    return left;
  }
  function parseTerm() {
    let left = parsePower();
    while (true) {
      skip();
      if (normalized[position] === '*') {
        position++;
        left *= parsePower();
      } else if (normalized[position] === '/') {
        position++;
        const right = parsePower();
        if (right === 0) throw new RangeError('Division durch null ist nicht erlaubt.');
        left /= right;
      } else break;
    }
    return left;
  }
  function parsePower() {
    let left = parseUnary();
    skip();
    if (normalized[position] === '^') {
      position++;
      left **= parsePower();
    }
    return left;
  }
  function parseUnary() {
    skip();
    if (normalized[position] === '+') {
      position++;
      return parseUnary();
    }
    if (normalized[position] === '-') {
      position++;
      return -parseUnary();
    }
    return parsePrimary();
  }
  function parsePrimary() {
    skip();
    if (normalized[position] === '(') {
      position++;
      const value = parseExpression();
      skip();
      if (normalized[position] !== ')') throw new RangeError('Eine Klammer wurde nicht geschlossen.');
      position++;
      return value;
    }
    const number = normalized.slice(position).match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i);
    if (number) {
      position += number[0].length;
      return Number(number[0]);
    }
    const constant = normalized.slice(position).match(/^(pi|e)\b/i);
    if (constant) {
      position += constant[0].length;
      return constant[0].toLowerCase() === 'pi' ? Math.PI : Math.E;
    }
    const call = normalized.slice(position).match(/^([a-zA-Z_]\w*)\s*\(/);
    if (call) {
      position += call[0].length;
      const argument = parseExpression();
      skip();
      if (normalized[position] !== ')') throw new RangeError('Eine Funktionsklammer wurde nicht geschlossen.');
      position++;
      const functions = { sin: Math.sin, cos: Math.cos, tan: Math.tan, sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp, ln: Math.log, log: Math.log10 };
      const fn = functions[call[1].toLowerCase()];
      if (!fn) throw new RangeError(`Unbekannte Skriptfunktion: ${call[1]}`);
      return fn(argument);
    }
    throw new RangeError(`Ungültiger Ausdruck: ${normalized}`);
  }
  const value = parseExpression();
  skip();
  if (position !== normalized.length) throw new RangeError(`Ungültiger Ausdruck: ${normalized}`);
  if (!Number.isFinite(value)) throw new RangeError('Das Ergebnis muss eine endliche Zahl sein.');
  return value;
}

export function executeGeoLabScript(source) {
  if (typeof source !== 'string') throw new RangeError('Das Skript muss Text sein.');
  if (source.length > 100000) throw new RangeError('Das Skript darf höchstens 100.000 Zeichen enthalten.');
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const variables = Object.create(null);
  const output = [];
  let statements = 0;

  function executeBlock(startIndex, stopKeyword) {
    let index = startIndex;
    let bodyOutput = [];
    while (index < lines.length) {
      const line = lines[index].trim();
      index++;
      statements++;
      if (statements > 5000) throw new RangeError('Das Skript überschritt das Limit von 5.000 Befehlen.');
      if (stopKeyword && line === stopKeyword) return { index, output: bodyOutput };
      if (!line || line.startsWith('//') || line.startsWith('#')) continue;

      const printMatch = line.match(/^print\s*\((.*)\)$/i);
      if (printMatch) {
        const value = evaluateExpression(printMatch[1].trim());
        bodyOutput.push(Array.isArray(value)
          ? JSON.stringify(value).replaceAll(',', '; ')
          : value && typeof value === 'object'
            ? JSON.stringify(value)
            : String(value));
        continue;
      }

      const forMatch = line.match(/^for\s+([A-Za-z_]\w*)\s+in\s+(-?\d+(?:\.\d*)?)\s*:\s*(-?\d+(?:\.\d*)?)\s*$/i);
      if (forMatch) {
        const variableName = forMatch[1];
        const first = Number(forMatch[2]);
        const last = Number(forMatch[3]);
        if (!Number.isInteger(first) || !Number.isInteger(last) || Math.abs(last - first) > 1000) {
          throw new RangeError('Die Schleife braucht ganzzahlige Grenzen und höchstens 1.001 Durchläufe.');
        }
        const step = first <= last ? 1 : -1;
        const bodyStart = index;
        let nested;
        for (let value = first; step > 0 ? value <= last : value >= last; value += step) {
          variables[variableName] = value;
          nested = executeBlock(bodyStart, 'end');
          bodyOutput.push(...nested.output);
        }
        index = nested?.index ?? index;
        continue;
      }

      if (/^end$/i.test(line)) throw new RangeError('Ein end hat keine offene Schleife.');

      if (/^[A-Za-z_]\w*\s*\([^)]*\)$/.test(line)) {
        const name = line.match(/^([A-Za-z_]\w*)/)?.[1];
        throw new RangeError(`Unbekannte Skriptfunktion: ${name}`);
      }

      const assignment = line.match(/^(?:let\s+)?([A-Za-z_]\w*)\s*=\s*(.+)$/);
      if (assignment) {
        variables[assignment[1]] = evaluateExpression(assignment[2].trim());
        continue;
      }
      throw new RangeError(`Unbekannter Befehl in Zeile ${index}: ${line}`);
    }
    if (stopKeyword) throw new RangeError(`Das Skript erwartet ein end für ${stopKeyword}.`);
    return { index, output: bodyOutput };
  }

  function evaluateExpression(expression) {
    const trimmed = expression.trim();
    if (/^"(?:[^"\\]|\\.)*"$/s.test(trimmed)) return JSON.parse(trimmed);
    if (trimmed.startsWith('[')) return parseBracketValue(trimmed);

    const call = trimmed.match(/^([A-Za-z_]\w*)\s*\((.*)\)$/);
    if (call) {
      const name = call[1].toLowerCase();
      const argumentText = call[2].trim();
      const argumentsList = argumentText
        ? splitTopLevelArguments(argumentText).map((item) => evaluateExpression(item))
        : [];
      if (name === 'sum' && Array.isArray(argumentsList[0])) {
        const array = argumentsList[0].flat(Infinity);
        return array.reduce((total, value) => total + Number(value), 0);
      }
      if (name === 'mean' && Array.isArray(argumentsList[0])) {
        const array = argumentsList[0].flat(Infinity);
        return array.reduce((total, value) => total + Number(value), 0) / array.length;
      }
      if (name === 'length' && Array.isArray(argumentsList[0])) return argumentsList[0].length;
      if (name === 'numel' && argumentsList.length === 1 && Array.isArray(argumentsList[0])) {
        return argumentsList[0].flat(Infinity).length;
      }
      if (name === 'size' && Array.isArray(argumentsList[0]) && argumentsList.length <= 2) {
        const value = argumentsList[0];
        const matrix = Array.isArray(value[0]) ? validateMatrix(value) : null;
        const shape = matrix ? [matrix.length, matrix[0].length] : [1, numericArray(value).length];
        if (argumentsList.length === 1) return shape;
        const dimension = Number(argumentsList[1]);
        if (!Number.isInteger(dimension) || dimension < 1 || dimension > 2) {
          throw new RangeError('size unterstützt die Dimension 1 oder 2.');
        }
        return shape[dimension - 1];
      }
      if (name === 'transpose' && Array.isArray(argumentsList[0])) {
        const matrix = argumentsList[0];
        if (!matrix.every(Array.isArray)) throw new RangeError('transpose benötigt eine Matrix.');
        return transposeMatrix(matrix);
      }
      if (name === 'mult' && argumentsList.length === 2) return multiplyMatrices(argumentsList[0], argumentsList[1]);
      if (name === 'det' && Array.isArray(argumentsList[0])) return determinantMatrix(argumentsList[0]);
      if (name === 'inv' && Array.isArray(argumentsList[0])) return inverseMatrix(argumentsList[0]);
      if (name === 'rank' && Array.isArray(argumentsList[0])) return matrixRank(argumentsList[0]);
      if (name === 'solve' && argumentsList.length === 2) return solveLinearSystem(argumentsList[0], argumentsList[1]);
      if (name === 'trace' && argumentsList.length === 1 && Array.isArray(argumentsList[0])) {
        const matrix = validateMatrix(argumentsList[0]);
        if (matrix.length !== matrix[0].length) throw new RangeError('trace benötigt eine quadratische Matrix.');
        return matrix.reduce((total, row, index) => total + row[index], 0);
      }
      if (name === 'diag' && Array.isArray(argumentsList[0]) && argumentsList.length === 1) {
        const value = argumentsList[0];
        if (Array.isArray(value[0])) {
          const matrix = validateMatrix(value);
          const diagonalLength = Math.min(matrix.length, matrix[0].length);
          return Array.from({ length: diagonalLength }, (_, index) => matrix[index][index]);
        }
        const vector = numericArray(value);
        if (vector.length > 1000) throw new RangeError('diag ist auf 1.000 Vektorwerte begrenzt.');
        return Array.from({ length: vector.length }, (_, row) =>
          Array.from({ length: vector.length }, (_, column) => row === column ? vector[row] : 0));
      }
      if (name === 'sparse' && (argumentsList.length === 1 || argumentsList.length === 2)) {
        return sparseMatrixFromDense(argumentsList[0], argumentsList.length === 2 ? Number(argumentsList[1]) : 0);
      }
      if (name === 'sparsemv' && argumentsList.length === 2) {
        return sparseMatrixVector(argumentsList[0], argumentsList[1]);
      }
      if (name === 'sparsedense' && argumentsList.length === 1) return sparseMatrixToDense(argumentsList[0]);
      if (name === 'cg' && argumentsList.length >= 2 && argumentsList.length <= 4) {
        return conjugateGradient(
          argumentsList[0],
          argumentsList[1],
          argumentsList.length >= 3 ? Number(argumentsList[2]) : 1e-10,
          argumentsList.length === 4 ? Number(argumentsList[3]) : undefined,
        );
      }
      if (name === 'zeros' && (argumentsList.length === 1 || argumentsList.length === 2)) {
        if (argumentsList.length === 1) {
          const size = Number(argumentsList[0]);
          if (!Number.isInteger(size) || size < 1 || size > 1000) throw new RangeError('zeros benötigt eine Ganzzahl von 1 bis 1.000.');
          return Array(size).fill(0);
        }
        const [rows, columns] = dimensionsForMatrixFunction(argumentsList, 'zeros');
        return createFilledMatrix(rows, columns, 0);
      }
      if (name === 'ones' && (argumentsList.length === 1 || argumentsList.length === 2)) {
        if (argumentsList.length === 1) {
          const size = Number(argumentsList[0]);
          if (!Number.isInteger(size) || size < 1 || size > 1000) throw new RangeError('ones benötigt eine Ganzzahl von 1 bis 1.000.');
          return Array(size).fill(1);
        }
        const [rows, columns] = dimensionsForMatrixFunction(argumentsList, 'ones');
        return createFilledMatrix(rows, columns, 1);
      }
      if (name === 'eye' && (argumentsList.length === 1 || argumentsList.length === 2)) {
        const [rows, columns] = dimensionsForMatrixFunction(argumentsList, 'eye');
        return Array.from({ length: rows }, (_, row) =>
          Array.from({ length: columns }, (_, column) => row === column ? 1 : 0));
      }
      if (name === 'norm' && argumentsList.length === 1 && Array.isArray(argumentsList[0])) {
        const values = argumentsList[0].flat(Infinity);
        return Math.sqrt(values.reduce((total, value) => total + Number(value) ** 2, 0));
      }
      if (name === 'polyfit' && argumentsList.length === 3) {
        return polyfitValues(argumentsList[0], argumentsList[1], Number(argumentsList[2]));
      }
      if (name === 'fft' && argumentsList.length === 1) return discreteFourierTransform(argumentsList[0]);
      if (name === 'diff' && argumentsList.length === 1) return diffValues(argumentsList[0]);
      if (name === 'cumsum' && argumentsList.length === 1) return cumsumValues(argumentsList[0]);
      if (name === 'trapz' && (argumentsList.length === 1 || argumentsList.length === 2)) {
        return trapzValues(argumentsList.length === 1 ? argumentsList[0] : argumentsList[1],
          argumentsList.length === 2 ? argumentsList[0] : undefined);
      }
      if (name === 'polyval' && argumentsList.length === 2) {
        return polyvalValues(argumentsList[0], argumentsList[1]);
      }
      if (name === 'convolve' && argumentsList.length === 2) {
        return convolveValues(argumentsList[0], argumentsList[1]);
      }
      if (name === 'random' && (argumentsList.length === 1 || argumentsList.length === 3 || argumentsList.length === 4)) {
        const count = Number(argumentsList[0]);
        const minimum = argumentsList.length >= 3 ? Number(argumentsList[1]) : 0;
        const maximum = argumentsList.length >= 3 ? Number(argumentsList[2]) : 1;
        const seed = argumentsList.length === 4 ? Number(argumentsList[3]) : 123456789;
        return randomValues(count, minimum, maximum, seed);
      }
      if (name === 'odeeuler' && argumentsList.length === 4) {
        return odeEuler(argumentsList[0], Number(argumentsList[1]), Number(argumentsList[2]), Number(argumentsList[3]));
      }
      if (name === 'oderk4' && argumentsList.length === 5) {
        return odeRungeKutta4(
          Number(argumentsList[0]),
          argumentsList[1],
          Number(argumentsList[2]),
          Number(argumentsList[3]),
          Number(argumentsList[4]),
        );
      }
      if (name === 'oderk4system' && argumentsList.length === 5) {
        return odeRungeKutta4System(
          argumentsList[0],
          argumentsList[1],
          Number(argumentsList[2]),
          Number(argumentsList[3]),
          Number(argumentsList[4]),
        );
      }
      if (name === 'oderk45' && argumentsList.length >= 4 && argumentsList.length <= 7) {
        return odeDormandPrince45(
          [Number(argumentsList[0])],
          [argumentsList[1]],
          Number(argumentsList[2]),
          Number(argumentsList[3]),
          argumentsList[4] === undefined ? undefined : Number(argumentsList[4]),
          argumentsList[5] === undefined ? undefined : Number(argumentsList[5]),
          argumentsList[6] === undefined ? undefined : Number(argumentsList[6]),
        );
      }
      if (name === 'oderk45system' && argumentsList.length >= 4 && argumentsList.length <= 7) {
        return odeDormandPrince45(
          argumentsList[0],
          argumentsList[1],
          Number(argumentsList[2]),
          Number(argumentsList[3]),
          argumentsList[4] === undefined ? undefined : Number(argumentsList[4]),
          argumentsList[5] === undefined ? undefined : Number(argumentsList[5]),
          argumentsList[6] === undefined ? undefined : Number(argumentsList[6]),
        );
      }
      if (name === 'odebackward' && argumentsList.length === 5) {
        return odeBackwardEuler(
          [Number(argumentsList[0])],
          [argumentsList[1]],
          Number(argumentsList[2]),
          Number(argumentsList[3]),
          Number(argumentsList[4]),
        );
      }
      if (name === 'odebackwardsystem' && argumentsList.length === 5) {
        return odeBackwardEuler(
          argumentsList[0],
          argumentsList[1],
          Number(argumentsList[2]),
          Number(argumentsList[3]),
          Number(argumentsList[4]),
        );
      }
      if (name === 'heat1d' && argumentsList.length === 5) {
        return solveHeatEquation1D(
          argumentsList[0],
          Number(argumentsList[1]),
          Number(argumentsList[2]),
          Number(argumentsList[3]),
          Number(argumentsList[4]),
        );
      }
      if (name === 'heat1dimplicit' && argumentsList.length === 5) {
        return solveHeatEquation1DImplicit(
          argumentsList[0],
          Number(argumentsList[1]),
          Number(argumentsList[2]),
          Number(argumentsList[3]),
          Number(argumentsList[4]),
        );
      }
      if (name === 'heat1dcn' && argumentsList.length === 5) {
        return solveHeatEquation1DCrankNicolson(
          argumentsList[0],
          Number(argumentsList[1]),
          Number(argumentsList[2]),
          Number(argumentsList[3]),
          Number(argumentsList[4]),
        );
      }
      if (name === 'heat2d' && argumentsList.length === 6) {
        return solveHeatEquation2D(
          argumentsList[0],
          Number(argumentsList[1]),
          Number(argumentsList[2]),
          Number(argumentsList[3]),
          Number(argumentsList[4]),
          Number(argumentsList[5]),
        );
      }
      if (name === 'heat2dimplicit' && argumentsList.length === 6) {
        return solveHeatEquation2DImplicit(
          argumentsList[0],
          Number(argumentsList[1]),
          Number(argumentsList[2]),
          Number(argumentsList[3]),
          Number(argumentsList[4]),
          Number(argumentsList[5]),
        );
      }
      if (name === 'heat2dcn' && argumentsList.length === 6) {
        return solveHeatEquation2DCrankNicolson(
          argumentsList[0],
          Number(argumentsList[1]),
          Number(argumentsList[2]),
          Number(argumentsList[3]),
          Number(argumentsList[4]),
          Number(argumentsList[5]),
        );
      }
      if (name === 'eig' && argumentsList.length === 1) return symmetricEigenvalues(argumentsList[0]);
      if (name === 'pinv' && argumentsList.length === 1) return pseudoinverseMatrix(argumentsList[0]);
      if (name === 'cond' && argumentsList.length === 1) return conditionNumber(argumentsList[0]);
      if (name === 'minimize' && argumentsList.length === 3) {
        return goldenSectionMinimize(String(argumentsList[2]), Number(argumentsList[0]), Number(argumentsList[1]));
      }
      if (name === 'milp' && argumentsList.length === 6) {
        return boundedMixedIntegerLinearProgram(
          argumentsList[0],
          argumentsList[1],
          argumentsList[2],
          argumentsList[3],
          argumentsList[4],
          argumentsList[5],
        );
      }
      if (name === 'conv2' && argumentsList.length === 2) return convolve2d(argumentsList[0], argumentsList[1]);
      if (name === 'movavg' && argumentsList.length === 2) return movingAverage(argumentsList[0], Number(argumentsList[1]));
      if (name === 'ar1' && argumentsList.length === 2) return ar1Forecast(argumentsList[0], Number(argumentsList[1])).forecast;
      if (name === 'neural' && argumentsList.length === 3) return tanhNeuralForward(argumentsList[0], argumentsList[1], argumentsList[2]);
      if (name === 'montecarlo' && (argumentsList.length === 1 || argumentsList.length === 2)) {
        return monteCarloUnitSquare(Number(argumentsList[0]), argumentsList.length === 2 ? Number(argumentsList[1]) : 123456789);
      }
      if (name === 'dot' && argumentsList.length === 2) {
        const first = argumentsList[0].flat(Infinity);
        const second = argumentsList[1].flat(Infinity);
        if (first.length !== second.length) throw new RangeError('dot benötigt gleich lange Vektoren.');
        return first.reduce((total, value, index) => total + Number(value) * Number(second[index]), 0);
      }
      if (name === 'linspace' && argumentsList.length === 3) {
        const first = Number(argumentsList[0]);
        const last = Number(argumentsList[1]);
        const count = Number(argumentsList[2]);
        if (![first, last, count].every(Number.isFinite) || !Number.isInteger(count) || count < 2 || count > 1000) {
          throw new RangeError('linspace benötigt eine ganzzahlige Anzahl von 2 bis 1.000.');
        }
        return Array.from({ length: count }, (_, index) => first + (last - first) * index / (count - 1));
      }
      throw new RangeError(`Unbekannte Skriptfunktion: ${call[1]}`);
    }

    if (Object.prototype.hasOwnProperty.call(variables, trimmed)) return clone(variables[trimmed]);
    return scalarExpression(trimmed, variables);
  }

  const result = executeBlock(0, null);
  output.push(...result.output);
  return {
    variables: { ...variables },
    output,
  };
}
