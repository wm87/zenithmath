const FUNCTIONS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  exp: Math.exp, ln: Math.log, log: Math.log10, sqrt: Math.sqrt, abs: Math.abs,
};

function number(value) {
  return { type: 'number', value };
}

function variable(name) {
  return { type: 'variable', name };
}

function unary(operator, argument) {
  return { type: 'unary', operator, argument };
}

function binary(operator, left, right) {
  return { type: 'binary', operator, left, right };
}

function call(name, argument) {
  return { type: 'call', name, argument };
}

function tokenize(source) {
  const normalized = source.replaceAll('π', 'pi').replaceAll('−', '-').replaceAll('×', '*')
    .replaceAll('÷', '/').replaceAll('²', '^2').replaceAll('³', '^3').replace(/(\d),(\d)/g, '$1.$2');
  const tokens = normalized.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|[a-zA-Z]+|[()+\-*/^]/gi);
  if (!tokens || tokens.join('') !== normalized.replace(/\s+/g, '')) {
    throw new Error('Unbekanntes Zeichen im mathematischen Ausdruck.');
  }
  return tokens;
}

export function parseAlgebra(source) {
  const tokens = tokenize(source);
  if (!tokens.length) throw new Error('Gib einen mathematischen Ausdruck ein.');
  let position = 0;
  const peek = () => tokens[position];
  const take = () => tokens[position++];

  function parseSum() {
    let result = parseProduct();
    while (peek() === '+' || peek() === '-') {
      result = binary(take(), result, parseProduct());
    }
    return result;
  }

  function startsPrimary(token) {
    return token === '(' || /^[a-z]+$/i.test(token ?? '') || /^(?:\d|\.)/.test(token ?? '');
  }

  function parseProduct() {
    let result = parseUnary();
    while (peek() === '*' || peek() === '/' || startsPrimary(peek())) {
      const operator = peek() === '*' || peek() === '/' ? take() : '*';
      result = binary(operator, result, parseUnary());
    }
    return result;
  }

  function parseUnary() {
    if (peek() === '+' || peek() === '-') {
      const operator = take();
      const argument = parseUnary();
      return operator === '-' ? unary(operator, argument) : argument;
    }
    return parsePower();
  }

  function parsePower() {
    const base = parsePrimary();
    return peek() === '^' ? binary(take(), base, parseUnary()) : base;
  }

  function parsePrimary() {
    const token = take();
    if (!token) throw new Error('Am Ende des Ausdrucks fehlt ein Wert.');
    if (token === '(') {
      const result = parseSum();
      if (take() !== ')') throw new Error('Eine schließende Klammer fehlt.');
      return result;
    }
    if (/^(?:\d|\.)/.test(token)) {
      const value = Number(token);
      if (!Number.isFinite(value)) throw new Error('Die Zahl liegt außerhalb des darstellbaren Bereichs.');
      return number(value);
    }
    const name = token.toLowerCase();
    if (name === 'pi') return number(Math.PI);
    if (name === 'e') return number(Math.E);
    if (!Object.hasOwn(FUNCTIONS, name)) {
      if (name.length === 1) return variable(name);
      throw new Error(`„${token}“ ist keine unterstützte Variable oder Funktion.`);
    }
    if (take() !== '(') throw new Error(`Für ${name} fehlt eine öffnende Klammer.`);
    const argument = parseSum();
    if (take() !== ')') throw new Error(`Für ${name} fehlt eine schließende Klammer.`);
    return call(name, argument);
  }

  const result = parseSum();
  if (position !== tokens.length) throw new Error(`Unerwartetes Zeichen „${peek()}“ im Ausdruck.`);
  return simplifyAlgebra(result);
}

export function simplifyAlgebra(node) {
  if (node.type === 'number' || node.type === 'variable') return node;
  if (node.type === 'unary') {
    const argument = simplifyAlgebra(node.argument);
    if (argument.type === 'number') return number(-argument.value);
    if (argument.type === 'unary') return argument.argument;
    return unary(node.operator, argument);
  }
  if (node.type === 'call') {
    return call(node.name, simplifyAlgebra(node.argument));
  }

  const left = simplifyAlgebra(node.left);
  const right = simplifyAlgebra(node.right);
  if (left.type === 'number' && right.type === 'number') {
    const values = {
      '+': () => left.value + right.value,
      '-': () => left.value - right.value,
      '*': () => left.value * right.value,
      '/': () => left.value / right.value,
      '^': () => left.value ** right.value,
    };
    const value = values[node.operator]();
    return Number.isFinite(value) ? number(value) : binary(node.operator, left, right);
  }
  if (node.operator === '+') {
    if (isNumber(left, 0)) return right;
    if (isNumber(right, 0)) return left;
  } else if (node.operator === '-') {
    if (isNumber(right, 0)) return left;
    if (isNumber(left, 0)) return simplifyAlgebra(unary('-', right));
  } else if (node.operator === '*') {
    if (isNumber(left, 0) || isNumber(right, 0)) return number(0);
    if (isNumber(left, 1)) return right;
    if (isNumber(right, 1)) return left;
  } else if (node.operator === '/') {
    if (isNumber(left, 0)) return number(0);
    if (isNumber(right, 1)) return left;
  } else if (node.operator === '^') {
    if (isNumber(right, 0)) return number(1);
    if (isNumber(right, 1)) return left;
  }
  const simplified = binary(node.operator, left, right);
  if (collectAlgebraVariables(simplified).some((name) => name !== 'x')) return simplified;
  const polynomial = polynomialCoefficients(simplified);
  return polynomial ? polynomialToAlgebra(polynomial) : binary(node.operator, left, right);
}

export function collectAlgebraVariables(node) {
  if (node.type === 'number') return [];
  if (node.type === 'variable') return [node.name];
  if (node.type === 'unary') return collectAlgebraVariables(node.argument);
  if (node.type === 'call') return collectAlgebraVariables(node.argument);
  return [...new Set([
    ...collectAlgebraVariables(node.left),
    ...collectAlgebraVariables(node.right),
  ])].sort();
}

function isNumber(node, value) {
  return node.type === 'number' && node.value === value;
}

export function differentiateAlgebra(node, variableName = 'x') {
  if (!/^[a-z]$/.test(variableName)) throw new RangeError('Die Ableitungsvariable muss ein einzelner lateinischer Buchstabe sein.');
  if (node.type === 'number') return number(0);
  if (node.type === 'variable') return number(node.name === variableName ? 1 : 0);
  if (node.type === 'unary') return unary('-', differentiateAlgebra(node.argument, variableName));
  if (node.type === 'call') {
    const inner = node.argument;
    const innerDerivative = differentiateAlgebra(inner, variableName);
    const derivatives = {
      sin: () => call('cos', inner),
      cos: () => unary('-', call('sin', inner)),
      tan: () => binary('/', number(1), binary('^', call('cos', inner), number(2))),
      exp: () => call('exp', inner),
      ln: () => binary('/', number(1), inner),
      log: () => binary('/', number(1), binary('*', inner, number(Math.LN10))),
      sqrt: () => binary('/', number(1), binary('*', number(2), call('sqrt', inner))),
    };
    if (!Object.hasOwn(derivatives, node.name)) {
      throw new Error(`Eine symbolische Ableitung von ${node.name} wird noch nicht unterstützt.`);
    }
    return simplifyAlgebra(binary('*', derivatives[node.name](), innerDerivative));
  }

  const { left, right, operator } = node;
  const leftDerivative = differentiateAlgebra(left, variableName);
  const rightDerivative = differentiateAlgebra(right, variableName);
  if (operator === '+') return simplifyAlgebra(binary('+', leftDerivative, rightDerivative));
  if (operator === '-') return simplifyAlgebra(binary('-', leftDerivative, rightDerivative));
  if (operator === '*') {
    return simplifyAlgebra(binary('+', binary('*', leftDerivative, right), binary('*', left, rightDerivative)));
  }
  if (operator === '/') {
    return simplifyAlgebra(binary('/', binary('-', binary('*', leftDerivative, right), binary('*', left, rightDerivative)), binary('^', right, number(2))));
  }
  if (right.type === 'number') {
    return simplifyAlgebra(binary('*', binary('*', right, binary('^', left, number(right.value - 1))), leftDerivative));
  }
  return simplifyAlgebra(binary('*', binary('^', left, right), binary('+',
    binary('*', rightDerivative, call('ln', left)),
    binary('/', binary('*', right, leftDerivative), left)
  )));
}

export function integrateAlgebra(node, variableName = 'x') {
  if (!/^[a-z]$/.test(variableName)) throw new RangeError('Die Integrationsvariable muss ein einzelner lateinischer Buchstabe sein.');
  if (!containsVariable(node, variableName)) {
    return simplifyAlgebra(binary('*', node, variable(variableName)));
  }
  if (node.type === 'variable') {
    return binary('/', binary('^', variable(variableName), number(2)), number(2));
  }
  if (node.type === 'unary') return unary('-', integrateAlgebra(node.argument, variableName));
  if (node.type === 'call') {
    const argument = node.argument;
    const affine = affineCoefficients(argument, variableName);
    if (!affine) throw new Error('Die Stammfunktion nichtlinear zusammengesetzter Funktionen ist nicht implementiert.');
    if (affine.slope === 0) return simplifyAlgebra(binary('*', node, variable(variableName)));
    const integrals = {
      sin: () => unary('-', call('cos', argument)),
      cos: () => call('sin', argument),
      tan: () => unary('-', call('ln', call('abs', call('cos', argument)))),
      exp: () => call('exp', argument),
      ln: () => binary('-', binary('*', argument, call('ln', call('abs', argument))), argument),
      sqrt: () => binary('*', number(2 / 3), binary('^', argument, number(1.5))),
    };
    if (!Object.hasOwn(integrals, node.name)) throw new Error(`Eine Stammfunktion von ${node.name} wird noch nicht unterstützt.`);
    return simplifyAlgebra(binary('*', number(1 / affine.slope), integrals[node.name]()));
  }
  const { left, right, operator } = node;
  if (operator === '+') return binary('+', integrateAlgebra(left, variableName), integrateAlgebra(right, variableName));
  if (operator === '-') return binary('-', integrateAlgebra(left, variableName), integrateAlgebra(right, variableName));
  if (operator === '*') {
    if (!containsVariable(left, variableName)) return binary('*', left, integrateAlgebra(right, variableName));
    if (!containsVariable(right, variableName)) return binary('*', right, integrateAlgebra(left, variableName));
  }
  if (operator === '^' && right.type === 'number') {
    const affine = affineCoefficients(left, variableName);
    if (affine && affine.slope !== 0) {
      if (right.value === -1) {
        return simplifyAlgebra(binary('*', number(1 / affine.slope), call('ln', call('abs', left))));
      }
      return simplifyAlgebra(binary('*',
        number(1 / (affine.slope * (right.value + 1))),
        binary('^', left, number(right.value + 1)),
      ));
    }
  }
  throw new Error('Diese Stammfunktion ist noch nicht implementiert.');
}

function affineCoefficients(node, variableName) {
  if (node.type === 'number') return { slope: 0, intercept: node.value };
  if (node.type === 'variable') return node.name === variableName
    ? { slope: 1, intercept: 0 }
    : null;
  if (node.type === 'unary') {
    const value = affineCoefficients(node.argument, variableName);
    return value && { slope: -value.slope, intercept: -value.intercept };
  }
  if (node.type === 'binary') {
    const left = affineCoefficients(node.left, variableName);
    const right = affineCoefficients(node.right, variableName);
    if (node.operator === '+' || node.operator === '-') {
      if (!left || !right) return null;
      const direction = node.operator === '+' ? 1 : -1;
      return {
        slope: left.slope + direction * right.slope,
        intercept: left.intercept + direction * right.intercept,
      };
    }
    if (node.operator === '*' && left && right) {
      if (left.slope === 0) {
        return { slope: right.slope * left.intercept, intercept: right.intercept * left.intercept };
      }
      if (right.slope === 0) {
        return { slope: left.slope * right.intercept, intercept: left.intercept * right.intercept };
      }
    }
    if (node.operator === '/' && left && right?.slope === 0 && right.intercept !== 0) {
      return { slope: left.slope / right.intercept, intercept: left.intercept / right.intercept };
    }
  }
  return null;
}

export function differentiateNumericallyAlgebra(node, x) {
  if (!Number.isFinite(x)) throw new RangeError('Der Auswertungspunkt muss endlich sein.');
  const step = Number.EPSILON ** 0.2 * Math.max(1, Math.abs(x));
  const samples = [
    evaluateAlgebra(node, x - 2 * step),
    evaluateAlgebra(node, x - step),
    evaluateAlgebra(node, x + step),
    evaluateAlgebra(node, x + 2 * step),
  ];
  if (samples.some((value) => !Number.isFinite(value))) {
    throw new RangeError('Die Funktion ist in der Umgebung des Auswertungspunkts nicht definiert.');
  }
  const derivative =
    (samples[0] - 8 * samples[1] + 8 * samples[2] - samples[3]) / (12 * step);
  if (!Number.isFinite(derivative)) throw new RangeError('Die numerische Ableitung ist nicht endlich.');
  return derivative;
}

export function integrateNumericallyAlgebra(node, lower, upper, intervals = 1024) {
  if (!Number.isFinite(lower) || !Number.isFinite(upper) || lower === upper) {
    if (Number.isFinite(lower) && lower === upper) return 0;
    throw new RangeError('Die Integrationsgrenzen müssen endlich sein.');
  }
  if (!Number.isInteger(intervals) || intervals < 2 || intervals > 100_000 || intervals % 2 !== 0) {
    throw new RangeError('Die Simpson-Integration benötigt eine gerade Schrittzahl von 2 bis 100.000.');
  }
  const direction = upper < lower ? -1 : 1;
  const start = Math.min(lower, upper);
  const end = Math.max(lower, upper);
  const step = (end - start) / intervals;
  let sum = evaluateAlgebra(node, start) + evaluateAlgebra(node, end);
  if (!Number.isFinite(sum)) throw new RangeError('Die Funktion ist an einer Integrationsgrenze nicht definiert.');
  for (let index = 1; index < intervals; index++) {
    const value = evaluateAlgebra(node, start + index * step);
    if (!Number.isFinite(value)) {
      throw new RangeError('Die Funktion ist innerhalb des Integrationsintervalls nicht definiert.');
    }
    sum += (index % 2 === 0 ? 2 : 4) * value;
  }
  const result = direction * sum * step / 3;
  if (!Number.isFinite(result)) throw new RangeError('Das bestimmte Integral ist nicht endlich.');
  return result;
}

export function taylorPolynomialAlgebra(node, center, order, variableName = 'x') {
  if (!Number.isFinite(center)) throw new RangeError('Der Entwicklungspunkt muss endlich sein.');
  if (!Number.isInteger(order) || order < 0 || order > 8) {
    throw new RangeError('Die Taylorordnung muss eine ganze Zahl zwischen 0 und 8 sein.');
  }
  if (!/^[a-z]$/.test(variableName)) throw new RangeError('Die Taylorvariable muss ein einzelner lateinischer Buchstabe sein.');
  let derivative = node;
  let factorial = 1;
  let polynomial = number(0);
  const offset = binary('-', variable(variableName), number(center));
  for (let degree = 0; degree <= order; degree++) {
    if (degree > 0) {
      derivative = simplifyAlgebra(differentiateAlgebra(derivative, variableName));
      factorial *= degree;
    }
    const coefficient = evaluateAlgebra(derivative, { [variableName]: center }) / factorial;
    if (!Number.isFinite(coefficient)) {
      throw new RangeError('Die Ableitung ist am Entwicklungspunkt nicht endlich.');
    }
    if (coefficient === 0) continue;
    const term = degree === 0 ? number(coefficient)
      : binary('*', number(coefficient), degree === 1 ? offset : binary('^', offset, number(degree)));
    polynomial = isNumber(polynomial, 0) ? term : binary('+', polynomial, term);
  }
  return simplifyAlgebra(polynomial);
}

function containsVariable(node, variableName = 'x') {
  return node.type === 'variable' && node.name === variableName ||
    node.type === 'unary' && containsVariable(node.argument, variableName) ||
    node.type === 'call' && containsVariable(node.argument, variableName) ||
    node.type === 'binary' &&
      (containsVariable(node.left, variableName) || containsVariable(node.right, variableName));
}

export function evaluateAlgebra(node, x = 0) {
  if (node.type === 'number') return node.value;
  if (node.type === 'variable') {
    if (typeof x === 'number') {
      if (node.name !== 'x') throw new RangeError(`Für die Variable „${node.name}“ fehlt ein Wert.`);
      return x;
    }
    if (x && typeof x === 'object' && Object.hasOwn(x, node.name) && Number.isFinite(x[node.name])) {
      return x[node.name];
    }
    throw new RangeError(`Für die Variable „${node.name}“ fehlt ein endlicher Wert.`);
  }
  if (node.type === 'unary') return -evaluateAlgebra(node.argument, x);
  if (node.type === 'call') return FUNCTIONS[node.name](evaluateAlgebra(node.argument, x));
  const left = evaluateAlgebra(node.left, x);
  const right = evaluateAlgebra(node.right, x);
  if (node.operator === '+') return left + right;
  if (node.operator === '-') return left - right;
  if (node.operator === '*') return left * right;
  if (node.operator === '/') return left / right;
  return left ** right;
}

function validateMultivariableInputs(variables, coordinates) {
  if (!Array.isArray(variables) || variables.length < 1 || variables.length > 3 ||
      variables.some((name) => typeof name !== 'string' || !/^[xyz]$/.test(name)) ||
      new Set(variables).size !== variables.length) {
    throw new RangeError('Wähle ein bis drei verschiedene Variablen aus x, y und z.');
  }
  if (!coordinates || typeof coordinates !== 'object' ||
      variables.some((name) => !Number.isFinite(coordinates[name]))) {
    throw new RangeError('Für jede Variable wird ein endlicher Auswertungspunkt benötigt.');
  }
}

export function gradientAlgebra(node, variables, coordinates) {
  validateMultivariableInputs(variables, coordinates);
  const gradient = variables.map((name) =>
    evaluateAlgebra(differentiateAlgebra(node, name), coordinates)
  );
  if (gradient.some((value) => !Number.isFinite(value))) {
    throw new RangeError('Der Gradient ist am Auswertungspunkt nicht endlich.');
  }
  return gradient;
}

export function hessianAlgebra(node, variables, coordinates) {
  validateMultivariableInputs(variables, coordinates);
  const hessian = variables.map((rowVariable) => {
    const firstDerivative = differentiateAlgebra(node, rowVariable);
    return variables.map((columnVariable) =>
      evaluateAlgebra(differentiateAlgebra(firstDerivative, columnVariable), coordinates)
    );
  });
  if (hessian.some((row) => row.some((value) => !Number.isFinite(value)))) {
    throw new RangeError('Die Hesse-Matrix ist am Auswertungspunkt nicht endlich.');
  }
  return hessian;
}

export function jacobianAlgebra(expressions, variables, coordinates) {
  validateMultivariableInputs(variables, coordinates);
  if (!Array.isArray(expressions) || expressions.length < 1 || expressions.length > 20) {
    throw new RangeError('Ein Vektorfeld muss zwischen 1 und 20 Komponenten enthalten.');
  }
  return expressions.map((expression) => gradientAlgebra(expression, variables, coordinates));
}

export function minimizeBoxConstrainedAlgebra(
  node,
  variables,
  initialPoint,
  bounds,
  { tolerance = 1e-8, maxIterations = 500 } = {},
) {
  validateMultivariableInputs(variables, initialPoint);
  if (!Number.isFinite(tolerance) || tolerance <= 0 ||
      !Number.isInteger(maxIterations) || maxIterations < 1 || maxIterations > 10_000) {
    throw new RangeError('Optimierungstoleranz oder Iterationsgrenze ist ungültig.');
  }
  const ranges = Object.fromEntries(variables.map((name) => {
    const range = bounds?.[name];
    if (!Array.isArray(range) || range.length !== 2 ||
        !range.every(Number.isFinite) || range[0] >= range[1]) {
      throw new RangeError(`Für ${name} werden aufsteigende, endliche Schranken benötigt.`);
    }
    if (initialPoint[name] < range[0] || initialPoint[name] > range[1]) {
      throw new RangeError(`Der Startwert für ${name} liegt außerhalb seiner Schranken.`);
    }
    return [name, range];
  }));
  const point = Object.fromEntries(variables.map((name) => [name, initialPoint[name]]));
  let value = evaluateAlgebra(node, point);
  if (!Number.isFinite(value)) throw new RangeError('Der Zielfunktionswert am Startpunkt ist nicht endlich.');

  for (let iteration = 0; iteration <= maxIterations; iteration++) {
    const gradient = gradientAlgebra(node, variables, point);
    const direction = Object.fromEntries(variables.map((name, index) => {
      const [lower, upper] = ranges[name];
      const projected = Math.max(lower, Math.min(upper, point[name] - gradient[index]));
      return [name, projected - point[name]];
    }));
    const projectedGradientNorm = Math.max(...variables.map((name) => Math.abs(direction[name])));
    if (projectedGradientNorm <= tolerance) {
      return { point, value, iterations: iteration, projectedGradientNorm, converged: true };
    }
    if (iteration === maxIterations) {
      return { point, value, iterations: iteration, projectedGradientNorm, converged: false };
    }

    const directionalDerivative = variables.reduce(
      (sum, name, index) => sum + gradient[index] * direction[name],
      0,
    );
    let step = 1;
    let acceptedPoint = null;
    let acceptedValue = null;
    for (let attempt = 0; attempt < 60; attempt++, step *= 0.5) {
      const candidate = Object.fromEntries(variables.map((name) => {
        const [lower, upper] = ranges[name];
        const next = point[name] + step * direction[name];
        return [name, Math.max(lower, Math.min(upper, next))];
      }));
      const candidateValue = evaluateAlgebra(node, candidate);
      if (Number.isFinite(candidateValue) &&
          candidateValue <= value + 1e-4 * step * directionalDerivative) {
        acceptedPoint = candidate;
        acceptedValue = candidateValue;
        break;
      }
    }
    if (acceptedPoint === null || acceptedValue === null) {
      return { point, value, iterations: iteration, projectedGradientNorm, converged: false };
    }
    Object.assign(point, acceptedPoint);
    value = acceptedValue;
  }
  throw new Error('Unerreichbarer Optimierungszustand.');
}

export function integrateMultipleAlgebra(node, variables, bounds, intervals = 16) {
  if (!Array.isArray(variables) || variables.length < 1 || variables.length > 3 ||
      variables.some((name) => typeof name !== 'string' || !/^[xyz]$/.test(name)) ||
      new Set(variables).size !== variables.length) {
    throw new RangeError('Wähle ein bis drei verschiedene Integrationsvariablen aus x, y und z.');
  }
  if (!Number.isInteger(intervals) || intervals < 2 || intervals > 128 || intervals % 2 !== 0) {
    throw new RangeError('Die Simpson-Integration benötigt eine gerade Schrittzahl von 2 bis 128.');
  }
  if ((intervals + 1) ** variables.length > 1_000_000) {
    throw new RangeError('Zu viele Stützstellen; reduziere die Schrittzahl oder Integrationsdimension.');
  }
  const widths = variables.map((name) => {
    const range = bounds?.[name];
    if (!Array.isArray(range) || range.length !== 2 ||
        !range.every(Number.isFinite)) {
      throw new RangeError(`Für ${name} werden zwei endliche Integrationsgrenzen benötigt.`);
    }
    return (range[1] - range[0]) / intervals;
  });
  if (widths.some((width) => width === 0)) return 0;
  const point = {};
  let weightedSum = 0;
  const accumulate = (dimension, weight) => {
    if (dimension === variables.length) {
      const value = evaluateAlgebra(node, point);
      if (!Number.isFinite(value)) {
        throw new RangeError('Der Integrand ist an einer Simpson-Stützstelle nicht endlich.');
      }
      weightedSum += weight * value;
      return;
    }
    const name = variables[dimension];
    const [lower] = bounds[name];
    const step = widths[dimension];
    for (let index = 0; index <= intervals; index++) {
      point[name] = lower + index * step;
      const simpsonWeight = index === 0 || index === intervals ? 1 : index % 2 === 0 ? 2 : 4;
      accumulate(dimension + 1, weight * simpsonWeight);
    }
  };
  accumulate(0, 1);
  const scale = widths.reduce((product, width) => product * width / 3, 1);
  const result = weightedSum * scale;
  if (!Number.isFinite(result)) throw new RangeError('Das Mehrfachintegral ist nicht endlich.');
  return result;
}

export function formatAlgebra(node, parentPrecedence = 0) {
  if (node.type === 'number') {
    return Number.isInteger(node.value) ? String(node.value) : Number(node.value.toPrecision(8)).toString();
  }
  if (node.type === 'variable') return node.name;
  if (node.type === 'call') return `${node.name}(${formatAlgebra(node.argument)})`;
  if (node.type === 'unary') return `−${formatAlgebra(node.argument, 3)}`;
  const precedence = node.operator === '+' || node.operator === '-' ? 1
    : node.operator === '*' || node.operator === '/' ? 2 : 4;
  const left = formatAlgebra(node.left, precedence);
  const right = formatAlgebra(node.right, precedence + (node.operator === '-' || node.operator === '/' ? 1 : 0));
  const result = `${left} ${node.operator} ${right}`;
  return precedence < parentPrecedence ? `(${result})` : result;
}

export function findAlgebraRoots(node, minimum = -10, maximum = 10, samples = 800) {
  if (!Number.isFinite(minimum) || !Number.isFinite(maximum) || maximum <= minimum) {
    throw new RangeError('Das Suchintervall muss endlich und aufsteigend sein.');
  }
  if (!Number.isInteger(samples) || samples < 100 || samples > 20_000) {
    throw new RangeError('Die Abtastzahl muss eine ganze Zahl zwischen 100 und 20.000 sein.');
  }
  const roots = [];
  const step = (maximum - minimum) / samples;
  let previousX = minimum;
  let previousY = evaluateAlgebra(node, previousX);
  for (let index = 1; index <= samples; index++) {
    const nextX = minimum + step * index;
    const nextY = evaluateAlgebra(node, nextX);
    if (Number.isFinite(previousY) && Number.isFinite(nextY) && previousY * nextY < 0) {
      let low = previousX;
      let high = nextX;
      let lowY = previousY;
      for (let iteration = 0; iteration < 45; iteration++) {
        const midpoint = (low + high) / 2;
        const midpointY = evaluateAlgebra(node, midpoint);
        if (!Number.isFinite(midpointY)) break;
        if (lowY * midpointY <= 0) high = midpoint;
        else { low = midpoint; lowY = midpointY; }
      }
      const root = (low + high) / 2;
      if (!roots.length || Math.abs(root - roots.at(-1)) > step * 2) roots.push(root);
    } else if (Number.isFinite(nextY) && Math.abs(nextY) < 1e-10 &&
      (!roots.length || Math.abs(nextX - roots.at(-1)) > step * 2)) {
      roots.push(nextX);
    }
    previousX = nextX;
    previousY = nextY;
  }
  return roots;
}

export function numericLimit(source, at, direction = 'both') {
  if (!Number.isFinite(at)) throw new RangeError('Der Grenzwertpunkt muss endlich sein.');
  if (!['both', 'left', 'right'].includes(direction)) throw new RangeError('Die Richtung muss both, left oder right sein.');
  const expression = parseAlgebra(source);
  const exact = exactRationalLimit(expression, at, direction);
  if (exact !== null) return exact;
  const deltas = [1e-2, 3e-3, 1e-4, 3e-5, 1e-6, 3e-7, 1e-8];
  const sides = direction === 'both' ? [-1, 1] : direction === 'left' ? [-1] : [1];
  const estimates = [];
  for (const side of sides) {
    for (const delta of deltas) {
      const value = evaluateAlgebra(expression, at + side * delta);
      if (Number.isFinite(value)) estimates.push(value);
    }
  }
  if (!estimates.length) throw new RangeError('Der Grenzwert konnte im endlichen Bereich nicht ausgewertet werden.');
  const median = [...estimates].sort((a, b) => a - b)[Math.floor(estimates.length / 2)];
  if (direction === 'both' && sides.length === 2) {
    const left = estimates.slice(0, deltas.length).filter(Number.isFinite);
    const right = estimates.slice(deltas.length).filter(Number.isFinite);
    if (left.length && right.length &&
      Math.abs(left.at(-1) - right.at(-1)) > 1e-4 * Math.max(1, Math.abs(median))) {
      throw new RangeError('Der zweiseitige Grenzwert existiert nicht.');
    }
  }
  return median;
}

function exactRationalLimit(expression, at, direction) {
  const rational = rationalPolynomialCoefficients(expression);
  if (!rational) return null;
  const denominator = shiftedPolynomial(rational.denominator, at);
  if ([...denominator.coefficients, ...denominator.tolerances].some((value) => !Number.isFinite(value))) return null;
  const denominatorOrder = denominator.coefficients.findIndex((value, index) =>
    Math.abs(value) > denominator.tolerances[index]);
  if (denominatorOrder < 0) throw new RangeError('Der Grenzwert ist für einen identisch verschwindenden Nenner nicht definiert.');
  const numerator = shiftedPolynomial(rational.numerator, at);
  if ([...numerator.coefficients, ...numerator.tolerances].some((value) => !Number.isFinite(value))) return null;
  const numeratorOrder = numerator.coefficients.findIndex((value, index) =>
    Math.abs(value) > numerator.tolerances[index]);
  if (numeratorOrder < 0 || numeratorOrder > denominatorOrder) return 0;
  const leadingRatio = numerator.coefficients[numeratorOrder] / denominator.coefficients[denominatorOrder];
  if (!Number.isFinite(leadingRatio)) throw new RangeError('Der rationale Grenzwert ist numerisch nicht darstellbar.');
  const orderDifference = numeratorOrder - denominatorOrder;
  if (orderDifference === 0) return leadingRatio;
  if (direction === 'both' && Math.abs(orderDifference) % 2 === 1) {
    throw new RangeError('Der zweiseitige Grenzwert divergiert mit unterschiedlichen Vorzeichen.');
  }
  const leftSide = direction === 'left' || direction === 'both';
  const sign = Math.sign(leadingRatio) *
    (leftSide && Math.abs(orderDifference) % 2 === 1 ? -1 : 1);
  return sign > 0 ? Infinity : -Infinity;
}

function rationalPolynomialCoefficients(node) {
  if (node.type === 'number') return { numerator: [node.value], denominator: [1] };
  if (node.type === 'variable') return node.name === 'x'
    ? { numerator: [0, 1], denominator: [1] }
    : null;
  if (node.type === 'unary') {
    const operand = rationalPolynomialCoefficients(node.argument);
    return operand && {
      numerator: operand.numerator.map((value) => -value),
      denominator: operand.denominator,
    };
  }
  if (node.type === 'call') return null;
  const left = rationalPolynomialCoefficients(node.left);
  const right = rationalPolynomialCoefficients(node.right);
  if (!left || !right) return null;
  if (node.operator === '+' || node.operator === '-') {
    const first = multiplyPolynomials(left.numerator, right.denominator, 8);
    const second = multiplyPolynomials(right.numerator, left.denominator, 8);
    const denominator = multiplyPolynomials(left.denominator, right.denominator, 8);
    if (!first || !second || !denominator) return null;
    const length = Math.max(first.length, second.length);
    const numerator = Array.from({ length }, (_, index) =>
      (first[index] ?? 0) + (node.operator === '+' ? 1 : -1) * (second[index] ?? 0));
    return numerator.every(Number.isFinite) ? { numerator, denominator } : null;
  }
  if (node.operator === '*') {
    const numerator = multiplyPolynomials(left.numerator, right.numerator, 8);
    const denominator = multiplyPolynomials(left.denominator, right.denominator, 8);
    return numerator && denominator ? { numerator, denominator } : null;
  }
  if (node.operator === '/') {
    if (right.numerator.every((value) => value === 0)) {
      throw new RangeError('Der rationale Ausdruck hat einen identisch verschwindenden Divisor.');
    }
    const numerator = multiplyPolynomials(left.numerator, right.denominator, 8);
    const denominator = multiplyPolynomials(left.denominator, right.numerator, 8);
    return numerator && denominator ? { numerator, denominator } : null;
  }
  if (node.operator === '^' && node.right.type === 'number' &&
    Number.isInteger(node.right.value) && Math.abs(node.right.value) <= 8) {
    const exponent = node.right.value;
    if (exponent < 0 && left.numerator.every((value) => value === 0)) {
      throw new RangeError('Eine Nullfunktion kann nicht negativ potenziert werden.');
    }
    let numerator = [1];
    let denominator = [1];
    for (let count = 0; count < Math.abs(exponent); count++) {
      numerator = multiplyPolynomials(numerator, left.numerator, 8);
      denominator = multiplyPolynomials(denominator, left.denominator, 8);
      if (!numerator || !denominator) return null;
    }
    return exponent < 0 ? { numerator: denominator, denominator: numerator } : { numerator, denominator };
  }
  return null;
}

function shiftedPolynomial(coefficients, at) {
  const shifted = [];
  const tolerances = [];
  for (let degree = 0; degree < coefficients.length; degree++) {
    let value = 0;
    let magnitude = 0;
    for (let sourceDegree = degree; sourceDegree < coefficients.length; sourceDegree++) {
      let binomial = 1;
      for (let factor = 1; factor <= degree; factor++) {
        binomial *= (sourceDegree - factor + 1) / factor;
      }
      const term = coefficients[sourceDegree] * binomial * at ** (sourceDegree - degree);
      value += term;
      magnitude += Math.abs(term);
    }
    shifted.push(value);
    tolerances.push(Math.max(Number.MIN_VALUE, magnitude) * Number.EPSILON * 64);
  }
  return { coefficients: shifted, tolerances };
}

export function factorPolynomialAlgebra(source) {
  const expression = parseAlgebra(source);
  const coefficients = polynomialCoefficients(expression);
  if (!coefficients) throw new RangeError('Nur Polynome bis Grad 8 können faktorisiert werden.');
  while (coefficients.length > 1 && coefficients.at(-1) === 0) coefficients.pop();
  if (coefficients.length <= 2) return formatAlgebra(expression);
  const degree = coefficients.length - 1;
  if (degree === 2) {
    const discriminant = coefficients[1] ** 2 - 4 * coefficients[2] * coefficients[0];
    if (discriminant >= 0) {
      const root1 = (-coefficients[1] + Math.sqrt(discriminant)) / (2 * coefficients[2]);
      const root2 = (-coefficients[1] - Math.sqrt(discriminant)) / (2 * coefficients[2]);
      if (Math.abs(root1 - Math.round(root1)) < 1e-10 &&
          Math.abs(root2 - Math.round(root2)) < 1e-10) {
        return `${coefficients[2]}(x - ${formatValue(root1)})(x - ${formatValue(root2)})`;
      }
    }
  }
  return formatAlgebra(expression);
}

function formatValue(value) {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(10)));
}

export function solveAlgebraEquation(source, { minimum = -10, maximum = 10 } = {}) {
  if (!Number.isFinite(minimum) || !Number.isFinite(maximum) || maximum <= minimum) {
    throw new RangeError('Das Suchintervall muss endlich und aufsteigend sein.');
  }
  const sides = source.split('=');
  if (sides.length > 2) throw new Error('Eine Gleichung darf genau ein Gleichheitszeichen enthalten.');
  const expression = sides.length === 2
    ? parseAlgebra(`(${sides[0]}) - (${sides[1]})`)
    : parseAlgebra(source);
  if (collectAlgebraVariables(expression).some((name) => name !== 'x')) {
    throw new RangeError('Der Gleichungslöser unterstützt derzeit Gleichungen nur in x.');
  }
  const coefficients = polynomialCoefficients(expression);
  if (!coefficients) {
    return { kind: 'numeric', roots: findAlgebraRoots(expression, minimum, maximum), degree: null };
  }

  while (coefficients.length > 1 && coefficients.at(-1) === 0) coefficients.pop();
  const degree = coefficients.length - 1;
  if (degree === 0) {
    return coefficients[0] === 0
      ? { kind: 'all', roots: [], degree }
      : { kind: 'none', roots: [], degree };
  }
  if (degree === 1) {
    return { kind: 'polynomial', roots: [-coefficients[0] / coefficients[1]], degree };
  }
  if (degree === 2) {
    const [constant, linear, quadratic] = coefficients;
    const discriminant = linear ** 2 - 4 * quadratic * constant;
    const tolerance = Number.EPSILON * Math.max(linear ** 2, Math.abs(4 * quadratic * constant)) * 16;
    if (discriminant < -tolerance) return { kind: 'complex', roots: [], degree };
    if (Math.abs(discriminant) <= tolerance) {
      return { kind: 'polynomial', roots: [-linear / (2 * quadratic)], degree };
    }
    const root = Math.sqrt(discriminant);
    const stableNumerator = -0.5 * (linear + Math.sign(linear || 1) * root);
    return {
      kind: 'polynomial',
      roots: [stableNumerator / quadratic, constant / stableNumerator].sort((left, right) => left - right),
      degree,
    };
  }
  return { kind: 'numeric', roots: findAlgebraRoots(expression, minimum, maximum), degree };
}

function polynomialCoefficients(node, maximumDegree = 8) {
  if (node.type === 'number') return [node.value];
  if (node.type === 'variable') return node.name === 'x' ? [0, 1] : null;
  if (node.type === 'unary') {
    const values = polynomialCoefficients(node.argument, maximumDegree);
    return values?.map((value) => -value) ?? null;
  }
  if (node.type === 'call') return null;

  const left = polynomialCoefficients(node.left, maximumDegree);
  const right = polynomialCoefficients(node.right, maximumDegree);
  if (!left || !right) return null;
  if (node.operator === '+' || node.operator === '-') {
    const length = Math.max(left.length, right.length);
    const result = Array.from({ length }, (_, index) =>
      (left[index] ?? 0) + (node.operator === '+' ? 1 : -1) * (right[index] ?? 0));
    return result.every(Number.isFinite) ? result : null;
  }
  if (node.operator === '*') return multiplyPolynomials(left, right, maximumDegree);
  if (node.operator === '/') {
    if (right.length !== 1 || right[0] === 0) return null;
    const result = left.map((value) => value / right[0]);
    return result.every(Number.isFinite) ? result : null;
  }
  if (node.operator === '^') {
    if (right.length !== 1 || !Number.isInteger(right[0]) || right[0] < 0 || right[0] > maximumDegree) return null;
    let result = [1];
    for (let count = 0; count < right[0]; count++) {
      result = multiplyPolynomials(result, left, maximumDegree);
      if (!result) return null;
    }
    return result;
  }
  return null;
}

function multiplyPolynomials(left, right, maximumDegree) {
  if (left.length + right.length - 2 > maximumDegree) return null;
  const result = Array(left.length + right.length - 1).fill(0);
  left.forEach((leftValue, leftDegree) => {
    right.forEach((rightValue, rightDegree) => {
      result[leftDegree + rightDegree] += leftValue * rightValue;
    });
  });
  return result.every(Number.isFinite) ? result : null;
}

function polynomialToAlgebra(coefficients) {
  let expression = null;
  coefficients.forEach((coefficient, degree) => {
    if (coefficient === 0) return;
    const magnitude = Math.abs(coefficient);
    const power = degree === 0 ? null
      : degree === 1 ? variable('x')
        : binary('^', variable('x'), number(degree));
    const term = power === null ? number(magnitude)
      : magnitude === 1 ? power
        : binary('*', number(magnitude), power);
    if (!expression) {
      expression = coefficient < 0 ? unary('-', term) : term;
    } else {
      expression = binary(coefficient < 0 ? '-' : '+', expression, term);
    }
  });
  return expression ?? number(0);
}
