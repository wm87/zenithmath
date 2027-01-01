import './styles.css';
import { createModuleSuite } from './modules/suite.js';
import { traceImplicitContours } from './engines/implicit.js';
import { sampleParametricCurve } from './engines/parametric.js';
import { findFunctionIntersections } from './engines/function-intersections.js';
import { circleCircleIntersections, lineCircleIntersections, lineLineIntersection } from './engines/intersection.js';
import { angleDegrees, angleSweep } from './engines/angle.js';
import { regularPolygonVertices } from './engines/regular-polygon.js';
import { renderPaginatedList } from './ui/pagination.js';

const urlParameters = new URLSearchParams(window.location.search);
const isEmbedded = urlParameters.has('embedded');
if ('serviceWorker' in navigator && import.meta.env.PROD && !isEmbedded) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, {
      scope: import.meta.env.BASE_URL,
    }).catch(() => {});
  });
}

const COLORS = ['#4169e1', '#9a6be8', '#ed9b42', '#10a783', '#e56578'];
const RELATION_COLORS = ['#d27a4d', '#20a381', '#9568d5', '#d86476', '#4b85bb', '#a28a3f', '#cb638f', '#5f8b74'];
const PARAMETRIC_COLORS = ['#18a69a', '#db6f91', '#8a69d6', '#d79735', '#5383cf', '#69945a', '#b35eaa', '#4e9aaf'];
const MAX_PARAMETRIC_CURVES = 8;
const TOOL_HINTS = {
  select: 'Ziehe Punkte, um die Konstruktion live zu verändern.',
  point: 'Klicke ins Koordinatensystem, um einen Punkt zu setzen.',
  segment: 'Klicke zwei Punkte an – oder setze neue Endpunkte.',
  line: 'Klicke zwei Punkte an – die Gerade läuft in beide Richtungen weiter.',
  circle: 'Klicke den Mittelpunkt und danach einen Punkt auf dem Kreis.',
  polygon: 'Klicke mindestens drei Eckpunkte; Doppelklick oder Startpunkt schließt das Polygon.',
  'regular-polygon': 'Klicke den Mittelpunkt und danach den ersten Eckpunkt.',
  midpoint: 'Klicke zwei Punkte an – der abhängige Mittelpunkt wird konstruiert.',
  intersection: 'Klicke zwei Geraden oder eine Gerade und einen Kreis an.',
  parallel: 'Klicke eine Gerade und danach einen Durchgangspunkt.',
  perpendicular: 'Klicke eine Gerade und danach einen Durchgangspunkt.',
  angle: 'Wähle drei Punkte – der zweite Punkt ist der Scheitel.',
};
const state = {
  functions: [],
  implicitRelations: [],
  parametricCurves: [],
  objects: [],
  parameter: 1,
  view: { xMin: -10, xMax: 10, yMin: -6, yMax: 6 },
  initialView: { xMin: -10, xMax: 10, yMin: -6, yMax: 6 },
  tableRows: 11,
  mode: 'select',
  selectedId: null,
  pendingPoints: [],
  history: [],
  activePreset: null,
  activeModule: 'geometry',
  graphTrace: null,
};

const canvas = document.querySelector('#graph-canvas');
const context = canvas.getContext('2d');
const canvasWrap = document.querySelector('#canvas-wrap');
const functionList = document.querySelector('#function-list');
const implicitRelationList = document.querySelector('#implicit-relations-list');
const parametricCurveList = document.querySelector('#parametric-curves-list');
const objectList = document.querySelector('#object-list');
const toast = document.querySelector('#toast');
let compiledFunctions = [];
let compiledImplicitRelations = [];
let compiledParametricCurves = [];
let pointerState = null;
let toastTimer;
let renderFrame = 0;
let resizeObserver;
let functionIntersections = [];

const workspace = document.querySelector('.workspace');
const sidebarToggle = document.querySelector('#sidebar-toggle');
sidebarToggle.addEventListener('click', () => {
  const isCollapsed = workspace.classList.toggle('sidebar-collapsed');
  const label = isCollapsed ? 'Seitenleiste ausklappen' : 'Seitenleiste einklappen';
  sidebarToggle.setAttribute('aria-expanded', String(!isCollapsed));
  sidebarToggle.setAttribute('aria-label', label);
  sidebarToggle.title = label;
});

function tokenize(source) {
  const normalized = source.replaceAll('π', 'pi').replaceAll('×', '*').replaceAll('÷', '/')
    .replaceAll('−', '-').replaceAll('–', '-').replaceAll('²', '^2').replaceAll('³', '^3')
    .replace(/(\d),(\d)/g, '$1.$2');
  const tokens = normalized.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|[a-zA-Z]+|[()+\-*/^,]/gi);
  if (!tokens || tokens.join('') !== normalized.replace(/\s+/g, '')) {
    throw new Error('Unbekanntes Zeichen im Ausdruck.');
  }
  return tokens;
}

function compileExpression(source) {
  const tokens = tokenize(source);
  let position = 0;
  const peek = () => tokens[position];
  const take = () => tokens[position++];
  const functions = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan,
    asin: Math.asin, acos: Math.acos, atan: Math.atan,
    sqrt: Math.sqrt, abs: Math.abs, ln: Math.log, log: Math.log10,
    exp: Math.exp, floor: Math.floor, ceil: Math.ceil, round: Math.round,
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  };
  const constants = { pi: Math.PI, e: Math.E };

  function parseExpression() {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const operator = take();
      const right = parseTerm();
      const previous = left;
      left = (x, parameter) => operator === '+'
        ? previous(x, parameter) + right(x, parameter)
        : previous(x, parameter) - right(x, parameter);
    }
    return left;
  }

  function beginsValue(token) {
    if (!token) return false;
    return token === '(' || /^[a-z]+$/i.test(token) || /^\d|\./.test(token);
  }

  function parseTerm() {
    let left = parseUnary();
    while (true) {
      if (peek() === '*' || peek() === '/') {
        const operator = take();
        const right = parseUnary();
        const previous = left;
        left = (x, parameter) => {
          const a = previous(x, parameter);
          const b = right(x, parameter);
          return operator === '*' ? a * b : a / b;
        };
      } else if (beginsValue(peek())) {
        const right = parseUnary();
        const previous = left;
        left = (x, parameter) => previous(x, parameter) * right(x, parameter);
      } else {
        return left;
      }
    }
  }

  function parseUnary() {
    if (peek() === '+' || peek() === '-') {
      const sign = take() === '-' ? -1 : 1;
      const operand = parseUnary();
      return (x, parameter) => sign * operand(x, parameter);
    }
    return parsePower();
  }

  function parsePower() {
    const base = parsePrimary();
    if (peek() !== '^') return base;
    take();
    const exponent = parseUnary();
    return (x, parameter) => base(x, parameter) ** exponent(x, parameter);
  }

  function parsePrimary() {
    const token = take();
    if (!token) throw new Error('Am Ende des Ausdrucks fehlt ein Wert.');
    if (token === '(') {
      const inner = parseExpression();
      if (take() !== ')') throw new Error('Eine schließende Klammer fehlt.');
      return inner;
    }
    if (/^(?:\d|\.)/.test(token)) {
      const value = Number(token);
      if (!Number.isFinite(value)) throw new Error('Die Zahl ist außerhalb des gültigen Bereichs.');
      return () => value;
    }
    const name = token.toLowerCase();
    if (name === 'x') return (x) => x;
    if (name === 'a') return (_x, parameter) => parameter;
    if (Object.hasOwn(constants, name)) return () => constants[name];
    if (Object.hasOwn(functions, name)) {
      if (take() !== '(') throw new Error(`Für ${name} fehlt eine öffnende Klammer.`);
      const argument = parseExpression();
      if (take() !== ')') throw new Error(`Für ${name} fehlt eine schließende Klammer.`);
      return (x, parameter) => functions[name](argument(x, parameter));
    }
    throw new Error(`„${token}“ ist keine unterstützte Variable oder Funktion.`);
  }

  if (!tokens.length) throw new Error('Gib einen Funktionsterm ein.');
  const evaluator = parseExpression();
  if (position !== tokens.length) throw new Error(`Unerwartetes Zeichen „${peek()}“ im Ausdruck.`);
  return (x, parameter = 1) => {
    const result = evaluator(x, parameter);
    return Number.isFinite(result) ? result : NaN;
  };
}

function compileFunctions(renderSidebar = true) {
  compiledFunctions = state.functions.map((fn) => {
    try {
      return { ...fn, evaluate: compileExpression(fn.expression), error: '' };
    } catch (error) {
      return { ...fn, evaluate: () => NaN, error: error.message };
    }
  });
  if (renderSidebar) renderFunctionList();
}

function compileImplicitExpression(source) {
  if (typeof source !== 'string' || source.length > 160) {
    throw new Error('Eine implizite Gleichung darf höchstens 160 Zeichen enthalten.');
  }
  const sides = source.trim().split('=');
  if (sides.length > 2 || sides.some((side) => !side.trim())) {
    throw new Error('Eine implizite Gleichung muss die Form F(x, y) = G(x, y) haben.');
  }
  if (/(^|[^a-zA-Z])a($|[^a-zA-Z])/i.test(source)) {
    throw new Error('Implizite Gleichungen verwenden x und y; der freie Parameter a ist hier nicht verfügbar.');
  }
  const left = compileExpression(sides[0].replace(/\by\b/gi, 'a'));
  const right = compileExpression((sides[1] ?? '0').replace(/\by\b/gi, 'a'));
  return (x, y) => left(x, y) - right(x, y);
}

function compileImplicitRelations() {
  compiledImplicitRelations = state.implicitRelations.map((relation) => {
    try {
      return { ...relation, evaluate: compileImplicitExpression(relation.expression), error: '' };
    } catch (error) {
      return { ...relation, evaluate: () => NaN, error: error.message };
    }
  });
}

function compileParametricCurve(curve) {
  if (typeof curve.xExpression !== 'string' || typeof curve.yExpression !== 'string' ||
    !curve.xExpression.trim() || !curve.yExpression.trim() ||
    curve.xExpression.length > 160 || curve.yExpression.length > 160) {
    throw new Error('Beide Terme müssen ausgefüllt sein und dürfen höchstens 160 Zeichen enthalten.');
  }
  if (!Number.isFinite(curve.tMin) || !Number.isFinite(curve.tMax) ||
    Math.abs(curve.tMin) > 10_000 || Math.abs(curve.tMax) > 10_000 || curve.tMax <= curve.tMin) {
    throw new Error('Der t-Bereich muss gültige, aufsteigende Grenzen zwischen −10000 und 10000 haben.');
  }
  const x = compileExpression(curve.xExpression.replace(/\bt\b/gi, 'x'));
  const y = compileExpression(curve.yExpression.replace(/\bt\b/gi, 'x'));
  return (t, parameter) => ({ x: x(t, parameter), y: y(t, parameter) });
}

function compileParametricCurves() {
  compiledParametricCurves = state.parametricCurves.map((curve) => {
    try {
      return { ...curve, evaluate: compileParametricCurve(curve), error: '' };
    } catch (error) {
      return { ...curve, evaluate: () => ({ x: NaN, y: NaN }), error: error.message };
    }

  });
}

function resolveIntersectionPoints(firstObject, secondObject, objects = state.objects) {
  const first = firstObject.type === 'line'
    ? getLineEndpoints(firstObject, objects)
    : { center: getPoint(firstObject.center, objects), radius: Math.hypot(
      getPoint(firstObject.radiusPoint, objects).x - getPoint(firstObject.center, objects).x,
      getPoint(firstObject.radiusPoint, objects).y - getPoint(firstObject.center, objects).y,
    ) };
  const second = secondObject.type === 'line'
    ? getLineEndpoints(secondObject, objects)
    : { center: getPoint(secondObject.center, objects), radius: Math.hypot(
      getPoint(secondObject.radiusPoint, objects).x - getPoint(secondObject.center, objects).x,
      getPoint(secondObject.radiusPoint, objects).y - getPoint(secondObject.center, objects).y,
    ) };
  if (firstObject.type === 'line' && secondObject.type === 'line') {
    return lineLineIntersection(first, second);
  }
  if (firstObject.type === 'line' && secondObject.type === 'circle') {
    return lineCircleIntersections(first, second);
  }
  if (firstObject.type === 'circle' && secondObject.type === 'line') {
    return lineCircleIntersections(second, first);
  }
  if (firstObject.type === 'circle' && secondObject.type === 'circle') {
    return circleCircleIntersections(first, second);
  }
  return [];
}

function getPoint(id, objects = state.objects) {
  return objects.find((object) => object.id === id && object.type === 'point');
}

function getLineEndpoints(line, objects = state.objects) {
  if (line.parallelTo || line.perpendicularTo) {
    const through = getPoint(line.through, objects);
    const reference = objects.find((object) => object.id === (line.parallelTo ?? line.perpendicularTo));
    if (!through || !reference || reference.type !== 'line') return null;
    const referenceEndpoints = getLineEndpoints(reference, objects);
    if (!referenceEndpoints) return null;
    let dx = referenceEndpoints.to.x - referenceEndpoints.from.x;
    let dy = referenceEndpoints.to.y - referenceEndpoints.from.y;
    const length = Math.hypot(dx, dy);
    if (length < 1e-8) return null;
    dx /= length;
    dy /= length;
    if (line.perpendicularTo) [dx, dy] = [-dy, dx];
    return { from: through, to: { x: through.x + dx, y: through.y + dy } };
  }
  const from = getPoint(line.from, objects);
  const to = getPoint(line.to, objects);
  return from && to ? { from, to } : null;
}

function getObjectMeasurement(object) {
  if (object.type === 'point') {
    const position = getPoint(object.id);
    const coordinates = `(${formatNumber(position.x, 2)}; ${formatNumber(position.y, 2)})`;
    if (object.intersectionOf) return `${coordinates} · Schnittpunkt`;
    if (object.regularPolygonOf) return `${coordinates} · regelmäßiges ${object.regularPolygonOf[3]}-Eck`;
    if (!object.midpointOf) return coordinates;
    const [first, second] = object.midpointOf.map(getPoint);
    return `${coordinates} · Mittelpunkt ${first?.name ?? '?'}–${second?.name ?? '?'}`;
  }
  if (object.type === 'segment' || object.type === 'line') {
    const endpoints = object.type === 'line' ? getLineEndpoints(object) : {
      from: getPoint(object.from), to: getPoint(object.to),
    };
    if (!endpoints?.from || !endpoints?.to) return '';
    const { from, to } = endpoints;
    if (object.type === 'line') {
      return `m = ${Math.abs(to.x - from.x) < 1e-8 ? '∞' : formatNumber((to.y - from.y) / (to.x - from.x), 2)}`;
    }
    return `Länge ${formatNumber(Math.hypot(to.x - from.x, to.y - from.y), 2)}`;
  }
  if (object.type === 'circle') {
    const center = getPoint(object.center);
    const radius = getPoint(object.radiusPoint);
    if (!center || !radius) return '';
    return `r = ${formatNumber(Math.hypot(radius.x - center.x, radius.y - center.y), 2)}`;
  }
  if (object.type === 'polygon') {
    const points = object.points.map(getPoint);
    if (points.some((point) => !point)) return '';
    const area = Math.abs(points.reduce((sum, point, index) => {
      const next = points[(index + 1) % points.length];
      return sum + point.x * next.y - next.x * point.y;
    }, 0) / 2);
    return `Fläche ${formatNumber(area, 2)}`;
  }
  if (object.type === 'angle') {
    const points = object.points.map(getPoint);
    if (points.some((point) => !point)) return '';
    return `${formatNumber(angleDegrees(points[0], points[1], points[2]), 1)}°`;
  }
  return '';
}

function renderObjectList() {
  document.querySelector('#object-count').textContent = String(state.objects.length);
  renderPaginatedList(objectList, state.objects, (object) => {
    const item = document.createElement('div');
    item.className = `object-row${object.visible ? '' : ' is-hidden'}${state.selectedId === object.id ? ' is-selected' : ''}`;
    item.innerHTML = `
      <button class="object-select" data-object-id="${escapeHtml(object.id)}" aria-label="${escapeHtml(object.name)} auswählen">
        <span class="object-symbol object-symbol-${object.type}">${object.type === 'point' ? object.intersectionOf ? '×' : object.midpointOf ? '⊙' : '●' : object.type === 'segment' ? '╱' : object.type === 'line' ? '⟷' : object.type === 'circle' ? '◯' : object.type === 'angle' ? '∠' : '⬠'}</span>
        <span class="object-copy"><strong>${escapeHtml(object.name)}</strong><small>${escapeHtml(getObjectMeasurement(object))}</small></span>
      </button>
      <button class="object-visibility" data-action="visibility" data-object-id="${escapeHtml(object.id)}" title="${object.visible ? 'Ausblenden' : 'Einblenden'}" aria-label="${object.visible ? 'Ausblenden' : 'Einblenden'} ${escapeHtml(object.name)}">${object.visible ? '◉' : '○'}</button>
      <button class="object-remove" data-action="remove" data-object-id="${escapeHtml(object.id)}" title="${escapeHtml(object.name)} entfernen" aria-label="${escapeHtml(object.name)} entfernen">×</button>`;
    return item;
  }, {
    label: 'Geometrische Objekte',
    emptyMessage: 'Noch keine Objekte. Wähle ein Werkzeug und beginne zu konstruieren.',
    emptyClassName: 'objects-empty',
  });
}

function renderFunctionList() {
  renderPaginatedList(functionList, state.functions, (fn, index) => {
    const row = document.createElement('article');
    row.className = `function-card${fn.visible ? '' : ' is-hidden'}`;
    row.style.setProperty('--curve-color', fn.color);
    const isInvalid = compiledFunctions[index]?.error;
    row.innerHTML = `
      <div class="function-card-head">
        <label class="visibility-switch" aria-label="${fn.visible ? 'Funktion ausblenden' : 'Funktion einblenden'}">
          <input type="checkbox" data-action="visibility" data-index="${index}" ${fn.visible ? 'checked' : ''}>
          <span class="switch-track"></span>
        </label>
        <span class="function-name">${escapeHtml(fn.name)}</span>
        <span class="function-color"></span>
        <button class="function-remove" data-action="remove" data-index="${index}" aria-label="Funktion ${escapeHtml(fn.name)} entfernen" title="Entfernen">×</button>
      </div>
      <label class="expression-label" for="expression-${index}">${escapeHtml(fn.name)}(x) =</label>
      <input id="expression-${index}" class="expression-input${isInvalid ? ' input-invalid' : ''}" data-action="expression" data-index="${index}" spellcheck="false" autocomplete="off" value="${escapeHtml(fn.expression)}" aria-label="Ausdruck für ${escapeHtml(fn.name)}"${isInvalid ? ` aria-invalid="true" title="${escapeHtml(isInvalid)}"` : ''}>
      ${isInvalid ? `<span class="expression-error">${escapeHtml(isInvalid)}</span>` : '<span class="expression-help">x, a, π, e · sin, cos, tan, sqrt, ln…</span>'}`;
    return row;
  }, {
    label: 'Funktionsgraphen',
    emptyMessage: 'Keine Funktionsgraphen. Füge eine Funktion hinzu, um zu starten.',
    emptyClassName: 'function-list-empty',
  });
  const activeCount = state.functions.filter((fn) => fn.visible).length;
  document.querySelector('#function-count').textContent = `${activeCount} aktiv`;
  updateHistoryControls();
  renderObjectList();
  renderLegend();
  renderAnalysis();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function renderImplicitRelations() {
  renderPaginatedList(implicitRelationList, state.implicitRelations, (relation) => {
    const row = document.createElement('article');
    row.className = `implicit-relation${relation.visible ? '' : ' is-hidden'}`;
    row.style.setProperty('--curve-color', relation.color);
    row.innerHTML = `
      <label class="visibility-switch" aria-label="${relation.visible ? 'Gleichung ausblenden' : 'Gleichung einblenden'}">
        <input type="checkbox" data-action="visibility" data-relation-id="${escapeHtml(relation.id)}" ${relation.visible ? 'checked' : ''}>
        <span class="switch-track"></span>
      </label>
      <span class="implicit-equation" title="${escapeHtml(relation.expression)}">${escapeHtml(relation.expression)}</span>
      <button class="function-remove" data-action="remove" data-relation-id="${escapeHtml(relation.id)}" aria-label="Gleichung entfernen" title="Entfernen">×</button>`;
    return row;
  }, { label: 'Implizite Gleichungen' });
  document.querySelector('#implicit-count').textContent = String(state.implicitRelations.length);
}

function renderParametricCurves() {
  renderPaginatedList(parametricCurveList, state.parametricCurves, (curve) => {
    const row = document.createElement('article');
    row.className = `parametric-curve${curve.visible ? '' : ' is-hidden'}`;
    row.style.setProperty('--curve-color', curve.color);
    row.innerHTML = `
      <label class="visibility-switch" aria-label="${curve.visible ? 'Kurve ausblenden' : 'Kurve einblenden'}">
        <input type="checkbox" data-action="visibility" data-curve-id="${escapeHtml(curve.id)}" ${curve.visible ? 'checked' : ''}>
        <span class="switch-track"></span>
      </label>
      <span class="parametric-copy" title="x(t) = ${escapeHtml(curve.xExpression)}; y(t) = ${escapeHtml(curve.yExpression)}">
        <strong>x(t) = ${escapeHtml(curve.xExpression)}</strong>
        <strong>y(t) = ${escapeHtml(curve.yExpression)}</strong>
        <small>t ∈ [${formatNumber(curve.tMin, 2)}; ${formatNumber(curve.tMax, 2)}]</small>
      </span>
      <button class="function-remove" data-action="remove" data-curve-id="${escapeHtml(curve.id)}" aria-label="Parametrische Kurve entfernen" title="Entfernen">×</button>`;
    return row;
  }, { label: 'Parametrische Kurven' });
  document.querySelector('#parametric-count').textContent = String(state.parametricCurves.length);
}

function resetParametricEditor() {
  document.querySelector('#parametric-x-expression').value = 'cos(t)';
  document.querySelector('#parametric-y-expression').value = 'sin(t)';
  document.querySelector('#parametric-t-min').value = '-6.28';
  document.querySelector('#parametric-t-max').value = '6.28';
  document.querySelectorAll('.parametric-editor input').forEach((input) => input.removeAttribute('aria-invalid'));
}

function setupImplicitInteractions() {
  implicitRelationList.addEventListener('change', (event) => {
    const input = event.target.closest('[data-action="visibility"]');
    if (!input) return;
    const relation = state.implicitRelations.find((item) => item.id === input.dataset.relationId);
    if (!relation) return;
    relation.visible = input.checked;
    compileImplicitRelations();
    renderImplicitRelations();
    renderLegend();
    scheduleDraw();
  });
  implicitRelationList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action="remove"]');
    if (!button) return;
    state.implicitRelations = state.implicitRelations.filter((item) => item.id !== button.dataset.relationId);
    renderApp();
  });
  const addRelation = () => {
    const input = document.querySelector('#implicit-expression');
    const expression = input.value.trim();
    if (state.implicitRelations.length >= 8) {
      showToast('Der Workspace unterstützt bis zu acht implizite Gleichungen.');
      return;
    }
    try {
      compileImplicitExpression(expression);
    } catch (error) {
      input.setAttribute('aria-invalid', 'true');
      showToast(`Implizite Gleichung ungültig: ${error.message}`);
      return;
    }
    input.setAttribute('aria-invalid', 'false');
    state.implicitRelations.push({
      id: `relation-${crypto.randomUUID()}`,
      expression,
      color: RELATION_COLORS[state.implicitRelations.length],
      visible: true,
    });
    renderApp();
    input.value = '';
  };
  document.querySelector('#add-implicit-relation').addEventListener('click', addRelation);
  document.querySelector('#implicit-expression').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') addRelation();
  });
}

function setupParametricInteractions() {
  parametricCurveList.addEventListener('change', (event) => {
    const input = event.target.closest('[data-action="visibility"]');
    if (!input) return;
    const curve = state.parametricCurves.find((item) => item.id === input.dataset.curveId);
    if (!curve) return;
    curve.visible = input.checked;
    compileParametricCurves();
    renderParametricCurves();
    renderLegend();
    scheduleDraw();
  });
  parametricCurveList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action="remove"]');
    if (!button) return;
    state.parametricCurves = state.parametricCurves.filter((curve) => curve.id !== button.dataset.curveId);
    renderApp();
  });

  const inputs = [
    document.querySelector('#parametric-x-expression'),
    document.querySelector('#parametric-y-expression'),
    document.querySelector('#parametric-t-min'),
    document.querySelector('#parametric-t-max'),
  ];
  const addCurve = () => {
    if (state.parametricCurves.length >= MAX_PARAMETRIC_CURVES) {
      showToast(`Der Workspace unterstützt bis zu ${MAX_PARAMETRIC_CURVES} parametrische Kurven.`);
      return;
    }
    if (inputs[2].value.trim() === '' || inputs[3].value.trim() === '') {
      inputs[2].setAttribute('aria-invalid', 'true');
      inputs[3].setAttribute('aria-invalid', 'true');
      showToast('Gib beide Grenzen des t-Bereichs ein.');
      return;
    }
    const curve = {
      id: `parametric-${crypto.randomUUID()}`,
      xExpression: inputs[0].value.trim(),
      yExpression: inputs[1].value.trim(),
      tMin: Number(inputs[2].value),
      tMax: Number(inputs[3].value),
      color: PARAMETRIC_COLORS[state.parametricCurves.length],
      visible: true,
    };
    try {
      compileParametricCurve(curve);
    } catch (error) {
      inputs.forEach((input) => input.setAttribute('aria-invalid', 'true'));
      showToast(`Parametrische Kurve ungültig: ${error.message}`);
      return;
    }
    inputs.forEach((input) => input.setAttribute('aria-invalid', 'false'));
    state.parametricCurves.push(curve);
    renderApp();
    resetParametricEditor();
  };
  document.querySelector('#add-parametric-curve').addEventListener('click', addCurve);
  inputs.slice(0, 2).forEach((input) => input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') addCurve();
  }));
  inputs.forEach((input) => input.addEventListener('input', () => input.removeAttribute('aria-invalid')));
}

function visibleImplicitRelations() {
  return compiledImplicitRelations.filter((relation) => relation.visible && !relation.error);
}

function visibleParametricCurves() {
  return compiledParametricCurves.filter((curve) => curve.visible && !curve.error);
}

function visibleCurves() {
  return compiledFunctions.filter((fn) => fn.visible);
}

function getActiveCurve() {
  return visibleCurves().find((fn) => !fn.error) ?? null;
}

function formatNumber(value, digits = 3) {
  if (!Number.isFinite(value)) return 'nicht definiert';
  if (Math.abs(value) < 1e-10) return '0';
  if (Math.abs(value) >= 1e6 || Math.abs(value) < 1e-4) return value.toExponential(2).replace('.', ',');
  return Number(value.toFixed(digits)).toString().replace('.', ',').replace('-', '−');
}

function renderLegend() {
  const legend = document.querySelector('#legend');
  const curveItems = visibleCurves().map((fn) =>
    `<span class="legend-item"><i style="--curve-color:${fn.color}"></i>${escapeHtml(fn.name)}(x)</span>`
  );
  const relationItems = visibleImplicitRelations().map((relation) =>
    `<span class="legend-item"><i style="--curve-color:${relation.color}"></i>${escapeHtml(relation.expression)}</span>`
  );
  const parametricItems = visibleParametricCurves().map((curve) =>
    `<span class="legend-item"><i style="--curve-color:${curve.color}"></i>${escapeHtml(curve.xExpression)}, ${escapeHtml(curve.yExpression)}</span>`
  );
  legend.innerHTML = [...curveItems, ...relationItems, ...parametricItems].join('') ||
    '<span class="legend-empty">Blende eine Funktion oder Gleichung ein, um ihren Graphen zu sehen.</span>';
}

function measureCanvas() {
  const bounds = canvas.getBoundingClientRect();
  if (bounds.width < 1 || bounds.height < 1) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.round(bounds.width * ratio);
  const height = Math.round(bounds.height * ratio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  drawGraph(bounds.width, bounds.height);
}

function worldToCanvas(x, y, width, height) {
  const scale = Math.min(width / (state.view.xMax - state.view.xMin), height / (state.view.yMax - state.view.yMin));
  const centerX = (state.view.xMin + state.view.xMax) / 2;
  const centerY = (state.view.yMin + state.view.yMax) / 2;
  return {
    x: width / 2 + (x - centerX) * scale,
    y: height / 2 - (y - centerY) * scale,
  };
}

function visibleWorldBounds(width, height) {
  const scale = Math.min(width / (state.view.xMax - state.view.xMin), height / (state.view.yMax - state.view.yMin));
  const centerX = (state.view.xMin + state.view.xMax) / 2;
  const centerY = (state.view.yMin + state.view.yMax) / 2;
  return {
    xMin: centerX - width / (2 * scale),
    xMax: centerX + width / (2 * scale),
    yMin: centerY - height / (2 * scale),
    yMax: centerY + height / (2 * scale),
  };
}

function canvasToWorld(x, y, width, height) {
  const scale = Math.min(width / (state.view.xMax - state.view.xMin), height / (state.view.yMax - state.view.yMin));
  return {
    x: (x - width / 2) / scale + (state.view.xMin + state.view.xMax) / 2,
    y: (height / 2 - y) / scale + (state.view.yMin + state.view.yMax) / 2,
  };
}

function niceStep(span, targetLines) {
  const rough = span / targetLines;
  const power = 10 ** Math.floor(Math.log10(rough));
  const fraction = rough / power;
  return (fraction < 1.5 ? 1 : fraction < 3.5 ? 2 : fraction < 7.5 ? 5 : 10) * power;
}

function parametricScreenSegments(curve, width, height) {
  const sampleCount = Math.min(2400, Math.max(600, Math.ceil(width * 1.5)));
  const samples = sampleParametricCurve(
    (t) => curve.evaluate(t, state.parameter), curve.tMin, curve.tMax, sampleCount
  );
  const segments = [];
  let segment = [];
  let previous = null;
  const finishSegment = () => {
    if (segment.length > 1) segments.push(segment);
    segment = [];
    previous = null;
  };
  samples.forEach((sample) => {
    if (!sample) {
      finishSegment();
      return;
    }
    const point = worldToCanvas(sample.x, sample.y, width, height);
    if (point.x < -width * 8 || point.x > width * 9 || point.y < -height * 8 || point.y > height * 9) {
      finishSegment();
      return;
    }
    if (previous && Math.hypot(point.x - previous.x, point.y - previous.y) > Math.max(width, height) * 1.2) {
      finishSegment();
    }
    segment.push(point);
    previous = point;
  });
  finishSegment();
  return segments;
}

function drawGraph(width, height) {
  const ctx = context;
  const { xMin, xMax, yMin, yMax } = state.view;
  const background = getComputedStyle(document.documentElement);
  const colors = {
    surface: background.getPropertyValue('--surface').trim(),
    grid: background.getPropertyValue('--grid').trim(),
    axis: background.getPropertyValue('--axis').trim(),
    muted: background.getPropertyValue('--muted').trim(),
  };
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = colors.surface;
  ctx.fillRect(0, 0, width, height);
  const xStep = niceStep(xMax - xMin, Math.max(4, width / 78));
  const yStep = niceStep(yMax - yMin, Math.max(4, height / 58));
  const xAxis = worldToCanvas(0, 0, width, height);
  const axisX = Math.max(0, Math.min(width, xAxis.x));
  const axisY = Math.max(0, Math.min(height, xAxis.y));

  ctx.lineWidth = 1;
  ctx.strokeStyle = colors.grid;
  ctx.fillStyle = colors.muted;
  ctx.font = '10px "SFMono-Regular", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let x = Math.ceil(xMin / xStep) * xStep; x <= xMax; x += xStep) {
    const point = worldToCanvas(x, 0, width, height);
    ctx.beginPath();
    ctx.moveTo(Math.round(point.x) + 0.5, 0);
    ctx.lineTo(Math.round(point.x) + 0.5, height);
    ctx.stroke();
    if (Math.abs(point.x - axisX) > 18 && point.x > 18 && point.x < width - 18) {
      ctx.fillText(formatAxis(x), point.x, Math.min(height - 17, axisY + 9));
    }
  }
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let y = Math.ceil(yMin / yStep) * yStep; y <= yMax; y += yStep) {
    const point = worldToCanvas(0, y, width, height);
    ctx.beginPath();
    ctx.moveTo(0, Math.round(point.y) + 0.5);
    ctx.lineTo(width, Math.round(point.y) + 0.5);
    ctx.stroke();
    if (Math.abs(point.y - axisY) > 12 && point.y > 8 && point.y < height - 8) {
      ctx.fillText(formatAxis(y), Math.max(27, axisX - 9), point.y);
    }
  }

  ctx.strokeStyle = colors.axis;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(0, Math.round(axisY) + 0.5);
  ctx.lineTo(width, Math.round(axisY) + 0.5);
  ctx.moveTo(Math.round(axisX) + 0.5, 0);
  ctx.lineTo(Math.round(axisX) + 0.5, height);
  ctx.stroke();
  drawArrow(ctx, width - 8, axisY, 'right', colors.axis, width, height);
  drawArrow(ctx, axisX, 8, 'up', colors.axis, width, height);
  ctx.fillStyle = colors.axis;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  if (axisY > 13 && axisY < height - 8) ctx.fillText('x', width - 16, axisY - 5);
  ctx.textAlign = 'left';
  if (axisX < width - 10) ctx.fillText('y', axisX + 6, 14);
  if (axisX > 24 && axisY > 14 && axisY < height - 9) {
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = colors.muted;
    ctx.fillText('0', axisX - 8, axisY + 7);
  }

  if (state.activeModule !== 'graphing') drawConstruction(ctx, width, height);
  drawImplicitRelations(ctx, width, height);

  visibleParametricCurves().forEach((curve) => {
    const segments = parametricScreenSegments(curve, width, height);
    if (!segments.length) return;
    ctx.beginPath();
    segments.forEach((segment) => {
      ctx.moveTo(segment[0].x, segment[0].y);
      segment.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
    });
    ctx.strokeStyle = curve.color;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  });

  visibleCurves().forEach((fn) => {
    if (fn.error) return;
    ctx.strokeStyle = fn.color;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    let previousY = null;
    let drawing = false;
    const step = Math.max(1, width > 900 ? 1 : 1);
    for (let px = 0; px <= width; px += step) {
      const x = xMin + (px / width) * (xMax - xMin);
      const value = fn.evaluate(x, state.parameter);
      const point = worldToCanvas(x, value, width, height);
      if (!Number.isFinite(value) || point.y < -height * 8 || point.y > height * 9 ||
        (previousY !== null && Math.abs(point.y - previousY) > height * 1.2)) {
        drawing = false;
        previousY = Number.isFinite(point.y) ? point.y : null;
        continue;
      }
      if (!drawing) ctx.moveTo(px, point.y);
      else ctx.lineTo(px, point.y);
      drawing = true;
      previousY = point.y;
    }
    ctx.stroke();
  });

  if (state.activeModule === 'graphing') {
    functionIntersections.forEach((intersection) => {
      if (intersection.x < xMin || intersection.x > xMax ||
        intersection.y < yMin || intersection.y > yMax) return;
      const point = worldToCanvas(intersection.x, intersection.y, width, height);
      ctx.beginPath();
      ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = colors.surface;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#263a5c';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(point.x, point.y, 1.7, 0, Math.PI * 2);
      ctx.fillStyle = '#263a5c';
      ctx.fill();
    });
    if (state.graphTrace) {
      const point = worldToCanvas(state.graphTrace.x, state.graphTrace.y, width, height);
      if (point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= height) {
        ctx.save();
        ctx.strokeStyle = `${state.graphTrace.color}99`;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(point.x, 0);
        ctx.lineTo(point.x, height);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(point.x, point.y, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = colors.surface;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = state.graphTrace.color;
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  if (state.activeModule !== 'graphing') drawConstructionPoints(ctx, width, height);

  const curve = getActiveCurve();
  if (curve) {
    findRoots(curve, xMin, xMax).slice(0, 8).forEach((root) => {
      const point = worldToCanvas(root, 0, width, height);
      if (point.x < 0 || point.x > width || point.y < 0 || point.y > height) return;
      ctx.beginPath();
      ctx.arc(point.x, point.y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = curve.color;
      ctx.fill();
      ctx.strokeStyle = colors.surface;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
  }
}

function relationSegments(relation, width, height) {
  const bounds = visibleWorldBounds(width, height);
  return traceImplicitContours(
    relation.evaluate, bounds.xMin, bounds.xMax, bounds.yMin, bounds.yMax, width, height, 12
  );
}

function drawImplicitRelations(ctx, width, height) {
  visibleImplicitRelations().forEach((relation) => {
    const segments = relationSegments(relation, width, height);
    if (!segments.length) return;
    ctx.beginPath();
    segments.forEach(([first, second]) => {
      ctx.moveTo(first.x, first.y);
      ctx.lineTo(second.x, second.y);
    });
    ctx.strokeStyle = relation.color;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  });
}

function drawConstruction(ctx, width, height) {
  const visible = state.objects.filter((object) => object.visible && object.type !== 'point');
  visible.forEach((object) => {
    ctx.save();
    ctx.strokeStyle = object.type === 'polygon' ? '#6d83d8' : '#7188ce';
    ctx.fillStyle = object.type === 'polygon' ? 'rgba(91, 119, 222, .09)' : 'transparent';
    ctx.lineWidth = object.id === state.selectedId ? 2.5 : 1.8;
    ctx.setLineDash([]);
    ctx.beginPath();
    if (object.type === 'segment' || object.type === 'line') {
      const endpoints = object.type === 'line' ? getLineEndpoints(object) : {
        from: getPoint(object.from), to: getPoint(object.to),
      };
      if (endpoints?.from && endpoints?.to) {
        const { from, to } = endpoints;
        const start = worldToCanvas(from.x, from.y, width, height);
        const end = worldToCanvas(to.x, to.y, width, height);
        const [first, last] = object.type === 'line'
          ? clipLineToCanvas(start, end, width, height)
          : [start, end];
        if (first && last) {
          ctx.moveTo(first.x, first.y);
          ctx.lineTo(last.x, last.y);
        }
      }
    } else if (object.type === 'circle') {
      const center = getPoint(object.center);
      const radiusPoint = getPoint(object.radiusPoint);
      if (center && radiusPoint) {
        const origin = worldToCanvas(center.x, center.y, width, height);
        const edge = worldToCanvas(radiusPoint.x, radiusPoint.y, width, height);
        ctx.arc(origin.x, origin.y, Math.hypot(edge.x - origin.x, edge.y - origin.y), 0, Math.PI * 2);
      }
    } else if (object.type === 'polygon') {
      const points = object.points.map(getPoint);
      if (points.length >= 3 && points.every(Boolean)) {
        const first = worldToCanvas(points[0].x, points[0].y, width, height);
        ctx.moveTo(first.x, first.y);
        points.slice(1).forEach((point) => {
          const next = worldToCanvas(point.x, point.y, width, height);
          ctx.lineTo(next.x, next.y);
        });
        ctx.closePath();
        ctx.fill();
      }
    } else if (object.type === 'angle') {
      const geometry = angleArcGeometry(object.points, width, height);
      if (!geometry) return;
      ctx.arc(geometry.vertex.x, geometry.vertex.y, 25, geometry.start,
        geometry.start + geometry.sweep * geometry.direction, geometry.direction < 0);
      ctx.stroke();
      ctx.fillStyle = '#345bd0';
      ctx.font = '600 10px "DM Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${formatNumber(geometry.degree, 1)}°`, geometry.label.x, geometry.label.y);
    }
    ctx.stroke();
    ctx.restore();
  });
}

function angleArcGeometry(pointIds, width, height) {
  const points = pointIds.map(getPoint);
  if (points.some((point) => !point)) return null;
  const [first, vertex, second] = points;
  const firstCanvas = worldToCanvas(first.x, first.y, width, height);
  const vertexCanvas = worldToCanvas(vertex.x, vertex.y, width, height);
  const secondCanvas = worldToCanvas(second.x, second.y, width, height);
  const firstAngle = Math.atan2(firstCanvas.y - vertexCanvas.y, firstCanvas.x - vertexCanvas.x);
  const secondAngle = Math.atan2(secondCanvas.y - vertexCanvas.y, secondCanvas.x - vertexCanvas.x);
  const sweep = angleSweep(firstAngle, secondAngle);
  const middle = sweep.start + sweep.sweep * sweep.direction / 2;
  return {
    vertex: vertexCanvas,
    start: sweep.start,
    sweep: sweep.sweep,
    direction: sweep.direction,
    degree: angleDegrees(first, vertex, second),
    label: {
      x: vertexCanvas.x + 37 * Math.cos(middle),
      y: vertexCanvas.y + 37 * Math.sin(middle),
    },
  };
}

function clipLineToCanvas(start, end, width, height) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (Math.hypot(dx, dy) < 1e-8) return [];
  const intersections = [];
  if (Math.abs(dx) > 1e-8) {
    [0, width].forEach((x) => {
      const t = (x - start.x) / dx;
      const y = start.y + t * dy;
      if (y >= 0 && y <= height) intersections.push({ x, y });
    });
  }
  if (Math.abs(dy) > 1e-8) {
    [0, height].forEach((y) => {
      const t = (y - start.y) / dy;
      const x = start.x + t * dx;
      if (x >= 0 && x <= width) intersections.push({ x, y });
    });
  }
  const unique = intersections.filter((point, index) =>
    intersections.findIndex((other) => Math.hypot(other.x - point.x, other.y - point.y) < 0.1) === index
  );
  return unique.slice(0, 2);
}

function drawConstructionPoints(ctx, width, height) {
  state.objects.filter((object) => object.type === 'point' && object.visible).forEach((point) => {
    const resolved = getPoint(point.id);
    const position = worldToCanvas(resolved.x, resolved.y, width, height);
    ctx.beginPath();
    ctx.arc(position.x, position.y, state.selectedId === point.id ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fillStyle = state.selectedId === point.id ? '#345bd0' : '#fff';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#4169e1';
    ctx.stroke();
    ctx.fillStyle = '#3f5274';
    ctx.font = '600 10px "DM Sans", sans-serif';
    ctx.textAlign = position.x > width - 35 ? 'right' : 'left';
    ctx.textBaseline = position.y < 24 ? 'top' : 'bottom';
    ctx.fillText(point.name, position.x + (position.x > width - 35 ? -8 : 8), position.y + (position.y < 24 ? 7 : -7));
  });
}

function drawArrow(ctx, x, y, direction, color, width, height) {
  ctx.fillStyle = color;
  ctx.beginPath();
  if (direction === 'right' && y >= 4 && y <= height - 4) {
    ctx.moveTo(x, y); ctx.lineTo(x - 6, y - 3.5); ctx.lineTo(x - 6, y + 3.5);
  } else if (direction === 'up' && x >= 4 && x <= width - 4) {
    ctx.moveTo(x, y); ctx.lineTo(x - 3.5, y + 6); ctx.lineTo(x + 3.5, y + 6);
  } else return;
  ctx.closePath();
  ctx.fill();
}

function formatAxis(value) {
  return Number(value.toPrecision(3)).toString().replace('-', '−');
}

function findRoots(fn, minimum, maximum) {
  const roots = [];
  const segments = 500;
  const step = (maximum - minimum) / segments;
  let leftX = minimum;
  let leftY = fn.evaluate(leftX, state.parameter);
  for (let index = 1; index <= segments; index++) {
    const rightX = minimum + step * index;
    const rightY = fn.evaluate(rightX, state.parameter);
    if (Number.isFinite(leftY) && Number.isFinite(rightY)) {
      if (Math.abs(leftY) < 1e-8 && (!roots.length || Math.abs(leftX - roots.at(-1)) > step * 2)) {
        roots.push(leftX);
      } else if (leftY * rightY < 0) {
        let low = leftX;
        let high = rightX;
        let lowY = leftY;
        for (let iteration = 0; iteration < 36; iteration++) {
          const middle = (low + high) / 2;
          const middleY = fn.evaluate(middle, state.parameter);
          if (!Number.isFinite(middleY)) break;
          if (lowY * middleY <= 0) high = middle;
          else { low = middle; lowY = middleY; }
        }
        const root = (low + high) / 2;
        if (!roots.length || Math.abs(root - roots.at(-1)) > step * 2) roots.push(root);
      }
    }
    leftX = rightX;
    leftY = rightY;
  }
  return roots;
}

function derivative(fn, x) {
  const step = Math.cbrt(Number.EPSILON) * Math.max(1, Math.abs(x));
  return (fn.evaluate(x + step, state.parameter) - fn.evaluate(x - step, state.parameter)) / (2 * step);
}

function simpson(fn, from, to, intervals = 400) {
  const step = (to - from) / intervals;
  let sum = fn.evaluate(from, state.parameter) + fn.evaluate(to, state.parameter);
  for (let i = 1; i < intervals; i++) {
    const value = fn.evaluate(from + i * step, state.parameter);
    if (!Number.isFinite(value)) return NaN;
    sum += (i % 2 === 0 ? 2 : 4) * value;
  }
  return (step / 3) * sum;
}

function renderAnalysis() {
  const curve = getActiveCurve();
  const derivativeValue = document.querySelector('#derivative-value');
  const derivativeCaption = document.querySelector('#derivative-caption');
  const integralValue = document.querySelector('#integral-value');
  const rootsContent = document.querySelector('#roots-content');
  const intersectionsContent = document.querySelector('#function-intersections');
  const validFunctions = visibleCurves().filter((fn) => !fn.error);
  intersectionsContent.innerHTML = functionIntersections.length
    ? functionIntersections.slice(0, 4).map((point) =>
      `<span class="root-chip">${escapeHtml(point.firstName)} = ${escapeHtml(point.secondName)} <b>(${formatNumber(point.x, 2)}; ${formatNumber(point.y, 2)})</b></span>`
    ).join('')
    : validFunctions.length < 2
      ? '<span class="analysis-empty">Blende mindestens zwei gültige Funktionen ein</span>'
      : '<span class="analysis-empty">Keine Schnittpunkte im sichtbaren Bereich</span>';
  if (!curve) {
    derivativeValue.textContent = '—';
    derivativeCaption.textContent = 'Blende eine gültige Funktion ein';
    integralValue.textContent = '—';
    rootsContent.innerHTML = '<span class="analysis-empty">Keine aktive Funktion</span>';
    renderTable();
    return;
  }

  const slope = derivative(curve, 0);
  const area = simpson(curve, -2, 2);
  derivativeValue.textContent = Number.isFinite(slope) ? formatNumber(slope) : 'nicht definiert';
  derivativeCaption.textContent = `${curve.name}′(0) numerisch angenähert`;
  integralValue.textContent = formatNumber(area);
  const roots = findRoots(curve, -10, 10);
  rootsContent.innerHTML = roots.length
    ? roots.slice(0, 4).map((root) => `<span class="root-chip">${escapeHtml(curve.name)} <b>${formatNumber(root, 2)}</b></span>`).join('')
    : '<span class="analysis-empty">Keine Nullstelle im sichtbaren Bereich</span>';
  renderTable();
}

function renderTable() {
  const tbody = document.querySelector('#table-body');
  const step = Number(document.querySelector('#table-step').value);
  const rows = state.tableRows;
  const start = -Math.floor(rows / 2) * step;
  const active = state.functions.map((fn, index) => ({ ...fn, evaluate: compiledFunctions[index]?.evaluate, error: compiledFunctions[index]?.error }));
  tbody.innerHTML = Array.from({ length: rows }, (_, row) => {
    const x = start + step * row;
    const values = active.map((fn) => {
      if (!fn.visible) return '<td class="inactive-cell">—</td>';
      const value = fn.error ? NaN : fn.evaluate(x, state.parameter);
      return `<td style="--curve-color:${fn.color}">${formatNumber(value, 3)}</td>`;
    });
    return `<tr><th scope="row">${formatNumber(x, 2)}</th>${values.join('')}${Array.from({ length: Math.max(0, 3 - values.length) }, () => '<td class="inactive-cell">—</td>').join('')}</tr>`;
  }).join('');
  const end = start + step * (rows - 1);
  document.querySelector('#table-range').textContent = `${rows} Werte · x = ${formatNumber(start, 2)} bis ${formatNumber(end, 2)}`;
}

function updateViewLabels() {
  const view = state.view;
  const initialSpan = state.initialView.xMax - state.initialView.xMin;
  const currentSpan = view.xMax - view.xMin;
  const percentage = Math.max(1, Math.round((initialSpan / currentSpan) * 100));
  document.querySelector('#zoom-label').textContent = `${percentage}%`;
  document.querySelector('#canvas-coordinates').innerHTML = `x: ${formatNumber(view.xMin, 2)} bis ${formatNumber(view.xMax, 2)} <span>·</span> y: ${formatNumber(view.yMin, 2)} bis ${formatNumber(view.yMax, 2)}`;
  scheduleDraw();
}

function scaleView(factor, center = { x: (state.view.xMin + state.view.xMax) / 2, y: (state.view.yMin + state.view.yMax) / 2 }) {
  const view = state.view;
  const scale = (minimum, maximum, focus) => [focus + (minimum - focus) * factor, focus + (maximum - focus) * factor];
  [view.xMin, view.xMax] = scale(view.xMin, view.xMax, center.x);
  [view.yMin, view.yMax] = scale(view.yMin, view.yMax, center.y);
  updateViewLabels();
  refreshFunctionIntersections();
}

function scheduleDraw() {
  cancelAnimationFrame(renderFrame);
  renderFrame = requestAnimationFrame(measureCanvas);
}

function renderApp() {
  compileFunctions();
  compileImplicitRelations();
  compileParametricCurves();
  renderImplicitRelations();
  renderParametricCurves();
  refreshFunctionIntersections();
  renderLegend();
  updateViewLabels();
}

function refreshFunctionIntersections() {
  const functions = visibleCurves().filter((fn) => !fn.error);
  functionIntersections = [];
  for (let firstIndex = 0; firstIndex < functions.length; firstIndex++) {
    for (let secondIndex = firstIndex + 1; secondIndex < functions.length; secondIndex++) {
      const first = functions[firstIndex];
      const second = functions[secondIndex];
      findFunctionIntersections(
        first.evaluate,
        second.evaluate,
        state.view.xMin,
        state.view.xMax,
        state.parameter,
      ).forEach((point) => functionIntersections.push({
        ...point,
        firstName: first.name,
        secondName: second.name,
      }));
    }
  }
  renderAnalysis();
  scheduleDraw();
}

function pushHistory() {
  state.history.push(JSON.stringify(state.objects));
  if (state.history.length > 50) state.history.shift();
  updateHistoryControls();
}

function updateHistoryControls() {
  document.querySelectorAll('#undo-button, #undo-canvas').forEach((button) => {
    button.disabled = state.history.length === 0;
  });
}

function undoConstruction() {
  const previous = state.history.pop();
  if (!previous) return;
  state.objects = JSON.parse(previous);
  state.selectedId = null;
  state.pendingPoints = [];
  renderFunctionList();
  scheduleDraw();
}

function nextPointName() {
  const used = new Set(state.objects.filter((object) => object.type === 'point').map((point) => point.name));
  for (let index = 0; index < 26; index++) {
    const name = String.fromCharCode(65 + index);
    if (!used.has(name)) return name;
  }
  return `P${state.objects.filter((object) => object.type === 'point').length + 1}`;
}

function addPoint(x, y) {
  const point = {
    id: `point-${crypto.randomUUID()}`,
    type: 'point',
    name: nextPointName(),
    x: Math.round(x * 10000) / 10000,
    y: Math.round(y * 10000) / 10000,
    visible: true,
  };
  pushHistory();
  state.objects.push(point);
  state.selectedId = point.id;
  renderFunctionList();
  scheduleDraw();
  return point;
}

function addMidpoint(first, second) {
  const usedNames = new Set(state.objects.map((object) => object.name));
  let index = 1;
  while (usedNames.has(`M${index}`)) index++;
  const point = {
    id: `point-${crypto.randomUUID()}`,
    type: 'point',
    name: `M${index}`,
    x: (first.x + second.x) / 2,
    y: (first.y + second.y) / 2,
    midpointOf: [first.id, second.id],
    visible: true,
  };
  pushHistory();
  state.objects.push(point);
  state.selectedId = point.id;
  refreshDependentPoints();
  renderFunctionList();
  scheduleDraw();
}

function addRegularPolygon(center, firstVertex, sides) {
  if (Math.hypot(firstVertex.x - center.x, firstVertex.y - center.y) < 1e-8) {
    throw new RangeError('Der Radius muss größer als null sein.');
  }
  const vertices = regularPolygonVertices(center, firstVertex, sides);
  const polygonId = `object-${crypto.randomUUID()}`;
  const polygonPoints = [firstVertex.id];

  pushHistory();
  vertices.slice(1).forEach((position, offset) => {
    const index = offset + 1;
    const point = {
      id: `point-${crypto.randomUUID()}`,
      type: 'point',
      name: nextPointName(),
      ...position,
      regularPolygonOf: [center.id, firstVertex.id, index, sides],
      regularPolygonId: polygonId,
      visible: true,
    };
    state.objects.push(point);
    polygonPoints.push(point.id);
  });
  state.objects.push({
    id: polygonId,
    type: 'polygon',
    name: `R${state.objects.filter((object) => object.type === 'polygon').length + 1}`,
    points: polygonPoints,
    regularSides: sides,
    visible: true,
  });
  state.selectedId = polygonId;
  state.pendingPoints = [];
  refreshDependentPoints();
  renderFunctionList();
  scheduleDraw();
}

function addIntersectionPoints(firstObject, secondObject) {
  const positions = resolveIntersectionPoints(firstObject, secondObject);
  if (!positions.length) {
    showToast('Die beiden Objekte haben keinen Schnittpunkt.');
    return;
  }
  pushHistory();
  const usedNames = new Set(state.objects.map((object) => object.name));
  positions.forEach((position, index) => {
    let number = 1;
    while (usedNames.has(`S${number}`)) number++;
    const name = `S${number}`;
    usedNames.add(name);
    state.objects.push({
      id: `point-${crypto.randomUUID()}`,
      type: 'point',
      name,
      x: position.x,
      y: position.y,
      intersectionOf: [firstObject.id, secondObject.id, index],
      visible: true,
    });
  });
  state.selectedId = state.objects.at(-1).id;
  state.pendingPoints = [];
  refreshDependentPoints();
  renderFunctionList();
  scheduleDraw();
}

function refreshDependentPoints() {
  state.objects.filter((object) => object.type === 'point' && object.midpointOf).forEach((point) => {
    const [first, second] = point.midpointOf.map(getPoint);
    if (!first || !second) return;
    point.x = (first.x + second.x) / 2;
    point.y = (first.y + second.y) / 2;
  });
  state.objects.filter((object) => object.type === 'point' && object.intersectionOf).forEach((point) => {
    const [firstId, secondId, index] = point.intersectionOf;
    const firstObject = state.objects.find((object) => object.id === firstId);
    const secondObject = state.objects.find((object) => object.id === secondId);
    if (!firstObject || !secondObject) return;
    const position = resolveIntersectionPoints(firstObject, secondObject)[index];
    if (!position) return;
    point.x = position.x;
    point.y = position.y;
  });
  state.objects.filter((object) => object.type === 'point' && object.regularPolygonOf).forEach((point) => {
    const [centerId, firstVertexId, index, sides] = point.regularPolygonOf;
    const center = getPoint(centerId);
    const firstVertex = getPoint(firstVertexId);
    if (!center || !firstVertex) return;
    const position = regularPolygonVertices(center, firstVertex, sides)[index];
    point.x = position.x;
    point.y = position.y;
  });
}

function pointAt(x, y, includeDependent = true) {
  const bounds = canvas.getBoundingClientRect();
  let nearest = null;
  let distance = 13;
  state.objects.filter((object) => object.type === 'point' && object.visible &&
    (includeDependent || (!object.midpointOf && !object.intersectionOf))).forEach((point) => {
    const position = worldToCanvas(point.x, point.y, bounds.width, bounds.height);
    const currentDistance = Math.hypot(position.x - x, position.y - y);
    if (currentDistance < distance) {
      nearest = point;
      distance = currentDistance;
    }
  });
  return nearest;
}

function pickOrCreatePoint(world) {
  const bounds = canvas.getBoundingClientRect();
  const position = worldToCanvas(world.x, world.y, bounds.width, bounds.height);
  return pointAt(position.x, position.y) ?? addPoint(world.x, world.y);
}

function addConstructionObject(object) {
  pushHistory();
  state.objects.push({ id: `object-${crypto.randomUUID()}`, visible: true, ...object });
  state.selectedId = state.objects.at(-1).id;
  state.pendingPoints = [];
  renderFunctionList();
  scheduleDraw();
}

function objectAt(x, y, allowedTypes = ['line', 'circle', 'segment']) {
  const bounds = canvas.getBoundingClientRect();
  const world = canvasToWorld(x, y, bounds.width, bounds.height);
  let nearest = null;
  let distance = 13;
  state.objects.filter((object) => object.visible && allowedTypes.includes(object.type)).forEach((object) => {
    let currentDistance = Infinity;
    if (object.type === 'line' || object.type === 'segment') {
      const endpoints = object.type === 'line' ? getLineEndpoints(object) : {
        from: getPoint(object.from), to: getPoint(object.to),
      };
      if (!endpoints?.from || !endpoints?.to) return;
      const { from, to } = endpoints;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const lengthSquared = dx * dx + dy * dy;
      if (lengthSquared < 1e-12) return;
      let ratio = ((world.x - from.x) * dx + (world.y - from.y) * dy) / lengthSquared;
      if (object.type === 'segment') ratio = Math.max(0, Math.min(1, ratio));
      currentDistance = Math.hypot(
        world.x - (from.x + ratio * dx),
        world.y - (from.y + ratio * dy),
      ) * Math.min(bounds.width / (state.view.xMax - state.view.xMin), bounds.height / (state.view.yMax - state.view.yMin));
    } else {
      const center = getPoint(object.center);
      const radiusPoint = getPoint(object.radiusPoint);
      if (!center || !radiusPoint) return;
      const radius = Math.hypot(radiusPoint.x - center.x, radiusPoint.y - center.y);
      currentDistance = Math.abs(Math.hypot(world.x - center.x, world.y - center.y) - radius) *
        Math.min(bounds.width / (state.view.xMax - state.view.xMin), bounds.height / (state.view.yMax - state.view.yMin));
    }
    if (currentDistance < distance) {
      nearest = object;
      distance = currentDistance;
    }
  });
  return nearest;
}

function constructionClick(event) {
  const bounds = canvas.getBoundingClientRect();
  const screenX = event.clientX - bounds.left;
  const screenY = event.clientY - bounds.top;
  const world = canvasToWorld(screenX, screenY, bounds.width, bounds.height);
  if (state.mode === 'point') {
    addPoint(world.x, world.y);
    return;
  }
  if (state.mode === 'regular-polygon') {
    const sides = Number(document.querySelector('#regular-polygon-sides').value);
    if (!Number.isInteger(sides) || sides < 3 || sides > 32) {
      showToast('Die Seitenzahl muss eine ganze Zahl von 3 bis 32 sein.');
      return;
    }
    const point = pickOrCreatePoint(world);
    if (!state.pendingPoints.length) {
      state.pendingPoints.push(point);
      document.querySelector('#construction-instructions').textContent = 'Wähle jetzt den ersten Eckpunkt.';
      return;
    }
    const center = state.pendingPoints[0];
    if (point.id === center.id) {
      showToast('Mittelpunkt und erster Eckpunkt müssen verschieden sein.');
      return;
    }
    try {
      addRegularPolygon(center, point, sides);
      document.querySelector('#construction-instructions').textContent = TOOL_HINTS['regular-polygon'];
    } catch (error) {
      state.pendingPoints = [center];
      document.querySelector('#construction-instructions').textContent = 'Wähle einen Eckpunkt mit positivem Abstand zum Mittelpunkt.';
      showToast(error.message);
    }
    return;
  }
  if (state.mode === 'angle') {
    const point = pickOrCreatePoint(world);
    if (state.pendingPoints.some((current) => current.id === point.id)) return;
    state.pendingPoints.push(point);
    if (state.pendingPoints.length < 3) {
      document.querySelector('#construction-instructions').textContent =
        state.pendingPoints.length === 1 ? 'Wähle jetzt den Scheitelpunkt.' : 'Wähle jetzt den zweiten Schenkelpunkt.';
      return;
    }
    const [first, vertex, second] = state.pendingPoints;
    addConstructionObject({
      type: 'angle',
      name: `α${state.objects.filter((object) => object.type === 'angle').length + 1}`,
      points: [first.id, vertex.id, second.id],
    });
    document.querySelector('#construction-instructions').textContent = TOOL_HINTS.angle;
    return;
  }
  if (state.mode === 'parallel' || state.mode === 'perpendicular') {
    if (!state.pendingPoints.length) {
      const reference = objectAt(screenX, screenY, ['line']);
      if (!reference) return;
      state.pendingPoints.push(reference);
      document.querySelector('#construction-instructions').textContent = 'Wähle jetzt einen Durchgangspunkt.';
      return;
    }
    const reference = state.pendingPoints[0];
    const through = pickOrCreatePoint(world);
    const relation = state.mode === 'parallel' ? 'parallelTo' : 'perpendicularTo';
    addConstructionObject({
      type: 'line',
      name: `g${state.objects.filter((object) => object.type === 'line').length + 1}`,
      through: through.id,
      [relation]: reference.id,
    });
    document.querySelector('#construction-instructions').textContent = TOOL_HINTS[state.mode];
    return;
  }
  if (state.mode === 'intersection') {
    const object = objectAt(screenX, screenY, ['line', 'circle']);
    if (!object || state.pendingPoints.some((current) => current.id === object.id)) return;
    state.pendingPoints.push(object);
    if (state.pendingPoints.length === 1) {
      document.querySelector('#construction-instructions').textContent = 'Wähle jetzt das zweite Objekt.';
      return;
    }
    const [first, second] = state.pendingPoints;
    if (!['line', 'circle'].includes(first.type) || !['line', 'circle'].includes(second.type)) {
      state.pendingPoints = [];
      showToast('Schnittpunkte werden für Geraden und Kreise unterstützt.');
      document.querySelector('#construction-instructions').textContent = TOOL_HINTS.intersection;
      return;
    }
    addIntersectionPoints(first, second);
    document.querySelector('#construction-instructions').textContent = TOOL_HINTS.intersection;
    return;
  }
  const point = pickOrCreatePoint(world);
  if (state.mode === 'midpoint') {
    if (state.pendingPoints.some((current) => current.id === point.id)) return;
    state.pendingPoints.push(point);
    if (state.pendingPoints.length === 2) {
      const [first, second] = state.pendingPoints;
      addMidpoint(first, second);
      state.pendingPoints = [];
      document.querySelector('#construction-instructions').textContent = TOOL_HINTS.midpoint;
    } else {
      document.querySelector('#construction-instructions').textContent = 'Wähle jetzt den zweiten Punkt.';
    }
    return;
  }
  if (state.mode === 'segment' || state.mode === 'line' || state.mode === 'circle') {
    if (state.pendingPoints.some((current) => current.id === point.id)) return;
    state.pendingPoints.push(point);
    if (state.pendingPoints.length < 2) {
      document.querySelector('#construction-instructions').textContent =
        state.mode === 'circle' ? 'Wähle jetzt einen Punkt auf dem Kreis.' : 'Wähle jetzt den zweiten Punkt.';
      return;
    }
    const [first, second] = state.pendingPoints;
    if (state.mode === 'segment') {
      addConstructionObject({ type: 'segment', name: `${first.name}${second.name}`, from: first.id, to: second.id });
    } else if (state.mode === 'line') {
      addConstructionObject({ type: 'line', name: `g${state.objects.filter((object) => object.type === 'line').length + 1}`, from: first.id, to: second.id });
    } else {
      const radius = Math.hypot(second.x - first.x, second.y - first.y);
      if (radius < 1e-8) {
        state.pendingPoints = [first];
        showToast('Der Radius muss größer als null sein.');
        return;
      }
      addConstructionObject({ type: 'circle', name: `K${state.objects.filter((object) => object.type === 'circle').length + 1}`, center: first.id, radiusPoint: second.id });
    }
    document.querySelector('#construction-instructions').textContent = TOOL_HINTS[state.mode];
    return;
  }
  if (state.mode === 'polygon') {
    const selected = state.pendingPoints;
    if (event.detail >= 2 && selected.length >= 3) {
      if (!selected.some((current) => current.id === point.id)) selected.push(point);
      if (selected.length >= 3) {
        const name = selected.map((vertex) => vertex.name).join('');
        addConstructionObject({ type: 'polygon', name, points: selected.map((vertex) => vertex.id) });
      }
      return;
    }
    if (selected.some((current) => current.id === point.id)) {
      if (selected.length >= 3 && selected[0].id === point.id) {
        const name = selected.map((vertex) => vertex.name).join('');
        addConstructionObject({ type: 'polygon', name, points: selected.map((vertex) => vertex.id) });
      }
      return;
    }
    selected.push(point);
    document.querySelector('#construction-instructions').textContent =
      selected.length < 3 ? `Noch ${3 - selected.length} Eckpunkt${selected.length === 2 ? '' : 'e'} setzen.` : 'Doppelklick oder ersten Punkt anklicken, um das Polygon zu schließen.';
  }
}

function exportSvg() {
  const bounds = canvas.getBoundingClientRect();
  const width = Math.max(1, Math.round(bounds.width));
  const height = Math.max(1, Math.round(bounds.height));
  const axesX = worldToCanvas(0, 0, width, height).x;
  const axesY = worldToCanvas(0, 0, width, height).y;
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#fff"/>`];
  const xStep = niceStep(state.view.xMax - state.view.xMin, width / 78);
  const yStep = niceStep(state.view.yMax - state.view.yMin, height / 58);
  for (let x = Math.ceil(state.view.xMin / xStep) * xStep; x <= state.view.xMax; x += xStep) {
    const px = worldToCanvas(x, 0, width, height).x;
    parts.push(`<path d="M${px} 0v${height}" stroke="#edf0f5"/>`);
  }
  for (let y = Math.ceil(state.view.yMin / yStep) * yStep; y <= state.view.yMax; y += yStep) {
    const py = worldToCanvas(0, y, width, height).y;
    parts.push(`<path d="M0 ${py}h${width}" stroke="#edf0f5"/>`);
  }
  parts.push(`<path d="M0 ${axesY}h${width}M${axesX} 0v${height}" stroke="#7f8ba0" stroke-width="1.2"/>`);
  state.objects.filter((object) => state.activeModule !== 'graphing' && object.visible && object.type !== 'point').forEach((object) => {
    if (object.type === 'segment' || object.type === 'line') {
      const endpoints = object.type === 'line' ? getLineEndpoints(object) : {
        from: getPoint(object.from), to: getPoint(object.to),
      };
      if (endpoints?.from && endpoints?.to) {
        const { from, to } = endpoints;
        const start = worldToCanvas(from.x, from.y, width, height);
        const end = worldToCanvas(to.x, to.y, width, height);
        const [first, last] = object.type === 'line' ? clipLineToCanvas(start, end, width, height) : [start, end];
        if (first && last) parts.push(`<path d="M${first.x} ${first.y}L${last.x} ${last.y}" fill="none" stroke="#7188ce" stroke-width="1.8"/>`);
      }
    }
    if (object.type === 'circle') {
      const center = getPoint(object.center);
      const radiusPoint = getPoint(object.radiusPoint);
      if (center && radiusPoint) {
        const origin = worldToCanvas(center.x, center.y, width, height);
        const edge = worldToCanvas(radiusPoint.x, radiusPoint.y, width, height);
        parts.push(`<circle cx="${origin.x}" cy="${origin.y}" r="${Math.hypot(edge.x - origin.x, edge.y - origin.y)}" fill="none" stroke="#7188ce" stroke-width="1.8"/>`);
      }
    }
    if (object.type === 'polygon') {
      const points = object.points.map(getPoint);
      if (points.length >= 3 && points.every(Boolean)) {
        const coordinates = points.map((point) => {
          const position = worldToCanvas(point.x, point.y, width, height);
          return `${position.x},${position.y}`;
        }).join(' ');
        parts.push(`<polygon points="${coordinates}" fill="#5b77de" fill-opacity=".09" stroke="#6d83d8" stroke-width="1.8"/>`);
      }
    }
    if (object.type === 'angle') {
      const geometry = angleArcGeometry(object.points, width, height);
      if (geometry) {
        const start = { x: geometry.vertex.x + 25 * Math.cos(geometry.start), y: geometry.vertex.y + 25 * Math.sin(geometry.start) };
        const endAngle = geometry.start + geometry.sweep * geometry.direction;
        const end = { x: geometry.vertex.x + 25 * Math.cos(endAngle), y: geometry.vertex.y + 25 * Math.sin(endAngle) };
        const sweepFlag = geometry.direction > 0 ? 1 : 0;
        parts.push(`<path d="M${start.x} ${start.y}A25 25 0 0 ${sweepFlag} ${end.x} ${end.y}" fill="none" stroke="#7188ce" stroke-width="1.8"/>`);
        parts.push(`<text x="${geometry.label.x}" y="${geometry.label.y}" fill="#345bd0" font-family="sans-serif" font-size="10" font-weight="600" text-anchor="middle" dominant-baseline="middle">${formatNumber(geometry.degree, 1)}°</text>`);
      }
    }
  });
  visibleImplicitRelations().forEach((relation) => {
    const path = relationSegments(relation, width, height)
      .map(([first, second]) => `M${first.x} ${first.y}L${second.x} ${second.y}`).join('');
    if (path) parts.push(`<path d="${path}" fill="none" stroke="${relation.color}" stroke-width="2.2"/>`);
  });
  visibleParametricCurves().forEach((curve) => {
    const path = parametricScreenSegments(curve, width, height)
      .map((segment) => `M${segment.map((point) => `${point.x} ${point.y}`).join('L')}`).join('');
    if (path) parts.push(`<path d="${path}" fill="none" stroke="${curve.color}" stroke-width="2.5" stroke-linecap="round"/>`);
  });
  visibleCurves().forEach((fn) => {
    if (fn.error) return;
    let path = '';
    let drawing = false;
    for (let px = 0; px <= width; px += 2) {
      const x = state.view.xMin + (px / width) * (state.view.xMax - state.view.xMin);
      const value = fn.evaluate(x, state.parameter);
      const point = worldToCanvas(x, value, width, height);
      if (!Number.isFinite(value) || point.y < -height * 8 || point.y > height * 9) {
        drawing = false;
        continue;
      }
      path += `${drawing ? 'L' : 'M'}${px} ${point.y}`;
      drawing = true;
    }
    if (path) parts.push(`<path d="${path}" fill="none" stroke="${fn.color}" stroke-width="2.5" stroke-linecap="round"/>`);
  });
  state.objects.filter((object) => state.activeModule !== 'graphing' && object.type === 'point' && object.visible).forEach((point) => {
    const resolved = getPoint(point.id);
    const position = worldToCanvas(resolved.x, resolved.y, width, height);
    parts.push(`<circle cx="${position.x}" cy="${position.y}" r="4.5" fill="#fff" stroke="#4169e1" stroke-width="2"/>`);
    parts.push(`<text x="${position.x + 8}" y="${position.y - 7}" fill="#3f5274" font-family="sans-serif" font-size="10" font-weight="600">${escapeHtml(point.name)}</text>`);
  });
  parts.push('</svg>');
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([parts.join('')], { type: 'image/svg+xml;charset=utf-8' }));
  link.href = url;
  link.download = 'geolab-konstruktion.svg';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Konstruktion als maßstabsgetreue SVG-Datei exportiert.');
}

function setFunctions(functions, presetName = null) {
  state.functions = functions.map((fn, index) => ({
    name: ['f', 'g', 'h', 'p', 'q'][index] ?? `f${index + 1}`,
    expression: fn.expression,
    visible: fn.visible ?? true,
    color: COLORS[index % COLORS.length],
  }));
  state.activePreset = presetName;
  document.querySelectorAll('.preset').forEach((button) => {
    button.classList.toggle('selected', button.dataset.preset === presetName);
  });
  renderApp();
}

function setupGeometryPresetInteractions() {
  document.querySelectorAll('[data-geometry2d-preset]').forEach((button) => {
    button.addEventListener('click', () => {
      pushHistory();
      const id = button.dataset.geometry2dPreset;
      const point = (name, x, y) => ({ id: `preset-${name}-${Date.now()}`, type: 'point', name, x, y, visible: true });
      let objects = [];
      if (id === 'triangle') {
        const points = [point('A', -3, 0), point('B', 0, 3), point('C', 3, 0)];
        objects = [...points, { id: `preset-triangle-${Date.now()}`, type: 'polygon', name: 'Dreieck ABC', points: points.map((item) => item.id), visible: true }];
      } else if (id === 'rectangle') {
        const points = [point('A', -4, -2), point('B', 4, -2), point('C', 4, 2), point('D', -4, 2)];
        objects = [...points, { id: `preset-rectangle-${Date.now()}`, type: 'polygon', name: 'Rechteck ABCD', points: points.map((item) => item.id), visible: true }];
      } else if (id === 'square') {
        const points = [point('A', -2, -2), point('B', 2, -2), point('C', 2, 2), point('D', -2, 2)];
        objects = [...points, { id: `preset-square-${Date.now()}`, type: 'polygon', name: 'Quadrat ABCD', points: points.map((item) => item.id), visible: true }];
      } else if (id === 'circle') {
        const center = point('M', 0, 0);
        const radius = point('R', 3, 0);
        objects = [center, radius, { id: `preset-circle-${Date.now()}`, type: 'circle', name: 'Kreis k', center: center.id, radiusPoint: radius.id, visible: true }];
      } else if (id === 'diamond') {
        const points = [point('A', 0, 3), point('B', 3, 0), point('C', 0, -3), point('D', -3, 0)];
        objects = [...points, { id: `preset-diamond-${Date.now()}`, type: 'polygon', name: 'Raute ABCD', points: points.map((item) => item.id), visible: true }];
      } else if (id === 'coordinate') {
        const left = point('X1', -5, 0);
        const right = point('X2', 5, 0);
        const bottom = point('Y1', 0, -5);
        const top = point('Y2', 0, 5);
        objects = [
          left, right, bottom, top,
          { id: `preset-x-axis-${Date.now()}`, type: 'line', name: 'x-Achse', from: left.id, to: right.id, visible: true },
          { id: `preset-y-axis-${Date.now()}`, type: 'line', name: 'y-Achse', from: bottom.id, to: top.id, visible: true },
        ];
      }
      state.objects = objects;
      state.selectedId = null;
      state.pendingPoints = [];
      setMode('select');
      renderApp();
      scheduleDraw();
      showToast('2D-Schnellstart geladen.');
    });
  });
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 2600);
}

const moduleSuite = createModuleSuite({
  compileExpression,
  getGeoGebraDocument: () => ({
    objects: state.objects,
    functions: state.functions,
    view: state.view,
  }),
  onImportGeoGebra: (geometry) => {
    const objects = normalizeObjects(geometry.objects);
    geometry.functions.forEach((fn) => compileExpression(fn.expression));
    state.objects = objects;
    setFunctions(geometry.functions);
    state.activeModule = 'geometry';
    moduleSuite.switchModule('geometry');
    state.view = geometry.view ?? state.view;
    updateViewLabels();
    renderApp();
    scheduleDraw();
    saveWorkspace('GeoGebra-Konstruktion in diesem Browser gespeichert.');
  },
  onModuleChange: (name) => {
    state.activeModule = name;
    if ((name === 'geometry' || name === 'graphing') && state.mode !== 'select') setMode('select');
    state.graphTrace = null;
    document.querySelector('#cursor-readout').hidden = true;
    if (name === 'geometry' || name === 'graphing') {
      const clearButton = document.querySelector('#clear-diagram-button');
      const label = name === 'geometry' ? 'Konstruktion leeren' : 'Graphen leeren';
      clearButton.querySelector('span').textContent = label;
      clearButton.setAttribute('aria-label', label);
    }
    document.querySelector('.canvas-hint').innerHTML = name === 'graphing'
      ? '<span class="mouse-icon">⌖</span> Bewege den Zeiger über einen Graphen für x- und y-Werte <span class="hint-dot">·</span> Ziehen zum Verschieben'
      : `<span class="mouse-icon">↔</span> ${TOOL_HINTS[state.mode]} <span class="hint-dot">·</span> Scrollen zum Zoomen`;
    renderApp();
    scheduleDraw();
  },
  toast: showToast,
});

function currentShareUrl() {
  const modules = moduleSuite.serialize();
  delete modules.tasks;
  delete modules.examEndsAt;
  const data = {
    functions: state.functions, objects: state.objects, parameter: state.parameter,
    view: state.view, tableRows: state.tableRows, implicitRelations: state.implicitRelations,
    parametricCurves: state.parametricCurves, modules,
  };
  const url = new URL(location.href);
  url.searchParams.set('workspace', btoa(unescape(encodeURIComponent(JSON.stringify(data)))));
  return url.toString();
}

let commandSelection = 0;

function commandDefinitions() {
  const moduleCommands = [
    { label: 'Geometrie 2D öffnen', detail: 'Konstruktionen und abhängige Objekte', icon: '△', shortcut: '1', run: () => moduleSuite.switchModule('geometry') },
    { label: 'Graphing 2D öffnen', detail: 'Funktionen, Trace, Schnittpunkte und Tabellen', icon: 'ƒ', shortcut: '2', run: () => moduleSuite.switchModule('graphing') },
    { label: '3D-Raum öffnen', detail: 'Funktionenflächen, Körper und Transformationen', icon: '3D', shortcut: '3', run: () => moduleSuite.switchModule('space3d') },
    { label: 'CAS öffnen', detail: 'Ableiten, integrieren, lösen und Taylor', icon: 'CAS', shortcut: '4', run: () => moduleSuite.switchModule('cas') },
    { label: 'Tabellenkalkulation öffnen', detail: 'Zellen, Formeln und Zellbereiche', icon: '▦', shortcut: '5', run: () => moduleSuite.switchModule('spreadsheet') },
    { label: 'Skripte öffnen', detail: 'Sichere, reproduzierbare Berechnungsskripte', icon: '⌨', shortcut: '6', run: () => moduleSuite.switchModule('script') },
    { label: 'Unterricht öffnen', detail: 'Aufgaben, Kursräume und Training', icon: 'Aa', shortcut: isEmbedded ? '7' : '8', run: () => moduleSuite.switchModule('classroom') },
  ];

  return [
    ...moduleCommands,
    { label: 'Arbeitsfläche speichern', detail: 'Lokale Browserkopie aktualisieren', icon: '▣', shortcut: 'Ctrl S', run: () => saveWorkspace() },
    { label: 'Projekt als JSON exportieren', detail: 'Reproduzierbares ZenithMath-Projekt', icon: '↓', shortcut: 'Export', run: downloadProjectFile },
    { label: 'Projekt aus JSON importieren', detail: 'Versioniertes ZenithMath-Projekt öffnen', icon: '↑', run: () =>
      document.querySelector('#project-import-file').click() },
    { label: 'Arbeitsfläche teilen', detail: 'Teilbaren Link kopieren', icon: '↗', run: async () => {
      try {
        await navigator.clipboard.writeText(currentShareUrl());
        showToast('Teilbarer Link in die Zwischenablage kopiert.');
      } catch {
        showToast('Link konnte nicht kopiert werden.');
      }
    } },
    { label: 'Hilfe öffnen', detail: 'Tastenkürzel und Werkzeugreferenz', icon: '?', shortcut: '?', run: () => document.querySelector('#help-dialog').showModal() },
  ];
}

function openCommandPalette() {
  const dialog = document.querySelector('#command-dialog');
  const input = document.querySelector('#command-input');
  commandSelection = 0;
  input.value = '';
  renderCommandList('');
  if (!dialog.open) dialog.showModal();
  requestAnimationFrame(() => input.focus());
}

function renderCommandList(query) {
  const list = document.querySelector('#command-list');
  const normalized = query.trim().toLocaleLowerCase('de-DE');
  const commands = commandDefinitions().filter((command) =>
    `${command.label} ${command.detail}`.toLocaleLowerCase('de-DE').includes(normalized));
  commandSelection = Math.max(0, Math.min(commandSelection, commands.length - 1));
  if (!commands.length) {
    list.innerHTML = '<div class="command-empty">Keine passenden Befehle gefunden.</div>';
    return;
  }
  list.innerHTML = commands.map((command, index) => `
    <button type="button" class="command-item${index === commandSelection ? ' active' : ''}" role="option" aria-selected="${index === commandSelection}" data-command-index="${index}">
      <span class="command-item-icon">${command.icon}</span>
      <span class="command-item-copy"><strong>${command.label}</strong><small>${command.detail}</small></span>
      ${command.shortcut ? `<span class="command-item-shortcut">${command.shortcut}</span>` : ''}
    </button>`).join('');
  list.querySelectorAll('[data-command-index]').forEach((button) => {
    button.addEventListener('mouseenter', () => {
      commandSelection = Number(button.dataset.commandIndex);
      renderCommandList(document.querySelector('#command-input').value);
    });
    button.addEventListener('click', () => executeCommand(commands, Number(button.dataset.commandIndex)));
  });
}

function executeCommand(commands, index) {
  const command = commands[index];
  if (!command) return;
  document.querySelector('#command-dialog').close();
  Promise.resolve(command.run()).catch((error) => showToast(error.message));
}

function saveWorkspace(successMessage = 'Konstruktion sicher in diesem Browser gespeichert.') {
  const data = {
    functions: state.functions, objects: state.objects, parameter: state.parameter,
    view: state.view, tableRows: state.tableRows, implicitRelations: state.implicitRelations,
    parametricCurves: state.parametricCurves, modules: moduleSuite.serialize(),
    savedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem('geolab-workspace', JSON.stringify(data));
    showToast(successMessage);
    return true;
  } catch (error) {
    showToast(`Speichern fehlgeschlagen: ${error.message}`);
    return false;
  }
}

function createProjectDocument() {
  return {
    format: 'geolab-project',
    version: 1,
    exportedAt: new Date().toISOString(),
    geometry: {
      functions: state.functions,
      objects: state.objects,
      parameter: state.parameter,
      view: state.view,
      tableRows: state.tableRows,
      implicitRelations: state.implicitRelations,
      parametricCurves: state.parametricCurves,
    },
    modules: moduleSuite.serialize(),
  };
}

function downloadProjectFile() {
  const blob = new Blob([JSON.stringify(createProjectDocument(), null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `zenithmath-projekt-${new Date().toISOString().slice(0, 10)}.geolab.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Reproduzierbares ZenithMath-Projekt exportiert.');
}

function applyImportedProject(data) {
  if (!data || typeof data !== 'object') throw new Error('Die Projektdatei enthält keine gültige Struktur.');
  if (data.format && data.format !== 'geolab-project') throw new Error('Das Dateiformat wird nicht unterstützt.');
  const geometry = data.geometry ?? data;
  if (!Array.isArray(geometry.functions) || geometry.functions.length > 5) {
    throw new Error('Das Projekt darf höchstens 5 Funktionen enthalten.');
  }
  if (geometry.functions.some((fn) => typeof fn.expression !== 'string' || fn.expression.length > 160)) {
    throw new Error('Ein Funktionsterm ist ungültig oder zu lang.');
  }
  state.objects = Array.isArray(geometry.objects) ? normalizeObjects(geometry.objects) : [];
  if (Array.isArray(geometry.implicitRelations)) {
    state.implicitRelations = normalizeImplicitRelations(geometry.implicitRelations);
  }
  if (geometry.parametricCurves !== undefined) {
    state.parametricCurves = normalizeParametricCurves(geometry.parametricCurves);
  }
  if (geometry.view && ['xMin', 'xMax', 'yMin', 'yMax'].every((key) =>
    Number.isFinite(geometry.view[key]) && Math.abs(geometry.view[key]) <= 1e6) &&
    geometry.view.xMax - geometry.view.xMin >= 1e-4 &&
    geometry.view.yMax - geometry.view.yMin >= 1e-4) {
    state.view = {
      xMin: geometry.view.xMin,
      xMax: geometry.view.xMax,
      yMin: geometry.view.yMin,
      yMax: geometry.view.yMax,
    };
  }
  if (Number.isInteger(geometry.tableRows)) {
    state.tableRows = Math.max(1, Math.min(31, geometry.tableRows));
  }
  setFunctions(geometry.functions);
  if (Number.isFinite(geometry.parameter)) {
    setParameter(Math.min(3, Math.max(0.2, geometry.parameter)));
  }
  if (data.modules) {
    moduleSuite.restore(data.modules);
  }
  updateViewLabels();
  renderApp();
  scheduleDraw();
  saveWorkspace('Importiertes Projekt in diesem Browser gespeichert.');
}

async function importProjectFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  if (file.size > 4 * 1024 * 1024) {
    showToast('Die Projektdatei darf höchstens 4 MB groß sein.');
    event.target.value = '';
    return;
  }
  try {
    const data = JSON.parse(await file.text());
    applyImportedProject(data);
    showToast('ZenithMath-Projekt erfolgreich importiert.');
  } catch (error) {
    showToast(`Projektimport fehlgeschlagen: ${error.message}`);
  } finally {
    event.target.value = '';
  }
}

function exportCsv() {
  const curveList = visibleCurves();
  if (!curveList.length) {
    showToast('Blende mindestens eine Funktion ein, um Daten zu exportieren.');
    return;
  }
  const step = Number(document.querySelector('#table-step').value);
  const count = state.tableRows;
  const start = -Math.floor(count / 2) * step;
  const rows = [['x', ...curveList.map((fn) => `${fn.name}(x)`)]];
  for (let index = 0; index < count; index++) {
    const x = start + index * step;
    rows.push([x, ...curveList.map((fn) => fn.error ? '' : fn.evaluate(x, state.parameter))]);
  }
  const csv = `\uFEFF${rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(';')).join('\r\n')}`;
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  link.href = url;
  link.download = 'matrixpro-wertetabelle.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Wertetabelle als CSV exportiert.');
}

function loadSavedWorkspace() {
  const urlData = new URL(location.href).searchParams.get('workspace');
  const applyWorkspace = (data) => {
    if (!Array.isArray(data.functions) || data.functions.length > 5) {
      throw new Error('Der Workspace darf höchstens 5 Funktionen enthalten.');
    }
    if (data.functions.some((fn) => typeof fn.expression !== 'string' || fn.expression.length > 160)) {
      throw new Error('Ein Funktionsterm ist ungültig oder zu lang.');
    }
    state.objects = Array.isArray(data.objects) ? normalizeObjects(data.objects) : [];
    if (Array.isArray(data.implicitRelations)) state.implicitRelations = normalizeImplicitRelations(data.implicitRelations);
    if (data.parametricCurves !== undefined) state.parametricCurves = normalizeParametricCurves(data.parametricCurves);
    if (data.view && ['xMin', 'xMax', 'yMin', 'yMax'].every((key) => Number.isFinite(data.view[key]) && Math.abs(data.view[key]) <= 1e6) &&
      data.view.xMax - data.view.xMin >= 1e-4 && data.view.yMax - data.view.yMin >= 1e-4) {
      state.view = { xMin: data.view.xMin, xMax: data.view.xMax, yMin: data.view.yMin, yMax: data.view.yMax };
    }
    if (Number.isInteger(data.tableRows)) state.tableRows = Math.max(1, Math.min(31, data.tableRows));
    setFunctions(data.functions);
    if (Number.isFinite(data.parameter)) setParameter(Math.min(3, Math.max(0.2, data.parameter)));
    if (data.modules) moduleSuite.restore(data.modules);
    updateViewLabels();
  };
  if (urlData) {
    try {
      const data = JSON.parse(decodeURIComponent(escape(atob(urlData))));
      applyWorkspace(data);
      return;
    } catch (error) {
      showToast(`Der geteilte Workspace ist ungültig: ${error.message}`);
    }
  }
  try {
    const saved = JSON.parse(localStorage.getItem('geolab-workspace'));
    if (saved) applyWorkspace(saved);
  } catch (error) {
    showToast(`Gespeicherter Workspace konnte nicht geladen werden: ${error.message}`);
  }
}

function normalizeImplicitRelations(relations) {
  if (relations.length > 8) throw new Error('Ein Workspace darf höchstens 8 implizite Gleichungen enthalten.');
  const ids = new Set();
  return relations.map((relation, index) => {
    if (!relation || typeof relation.id !== 'string' || relation.id.length > 80 || ids.has(relation.id)) {
      throw new Error('Eine implizite Gleichung hat eine ungültige ID.');
    }
    if (typeof relation.expression !== 'string' || !relation.expression.trim() || relation.expression.length > 160) {
      throw new Error('Eine implizite Gleichung ist leer oder zu lang.');
    }
    compileImplicitExpression(relation.expression);
    ids.add(relation.id);
    return {
      id: relation.id,
      expression: relation.expression.trim(),
      color: RELATION_COLORS[index],
      visible: relation.visible !== false,
    };
  });
}

function normalizeParametricCurves(curves) {
  if (!Array.isArray(curves) || curves.length > MAX_PARAMETRIC_CURVES) {
    throw new Error(`Ein Workspace darf höchstens ${MAX_PARAMETRIC_CURVES} parametrische Kurven enthalten.`);
  }
  const ids = new Set();
  return curves.map((curve, index) => {
    if (!curve || typeof curve.id !== 'string' || curve.id.length > 80 || ids.has(curve.id)) {
      throw new Error('Eine parametrische Kurve hat eine ungültige ID.');
    }
    const normalized = {
      id: curve.id,
      xExpression: curve.xExpression,
      yExpression: curve.yExpression,
      tMin: curve.tMin,
      tMax: curve.tMax,
      color: PARAMETRIC_COLORS[index],
      visible: curve.visible !== false,
    };
    compileParametricCurve(normalized);
    ids.add(curve.id);
    return normalized;
  });
}

function normalizeObjects(objects) {
  if (objects.length > 200) throw new Error('Eine Konstruktion darf höchstens 200 Objekte enthalten.');
  const ids = new Set();
  const pointIds = new Set();
  objects.forEach((object) => {
    if (!object || typeof object.id !== 'string' || object.id.length > 80 || ids.has(object.id)) {
      throw new Error('Die Konstruktion enthält eine ungültige Objekt-ID.');
    }
    ids.add(object.id);
    if (object.type === 'point') {
      if (!Number.isFinite(object.x) || !Number.isFinite(object.y) || Math.abs(object.x) > 1e6 || Math.abs(object.y) > 1e6) {
        throw new Error(`Punkt ${String(object.name)} hat ungültige Koordinaten.`);
      }
      if (object.midpointOf && (!Array.isArray(object.midpointOf) || object.midpointOf.length !== 2 ||
        object.midpointOf.some((id) => !pointIds.has(id)) || object.midpointOf[0] === object.midpointOf[1])) {
        throw new Error(`Mittelpunkt ${String(object.name)} verweist auf ungültige oder noch nicht konstruierte Punkte.`);
      }
      if (object.regularPolygonOf && (!Array.isArray(object.regularPolygonOf) || object.regularPolygonOf.length !== 4 ||
        object.regularPolygonOf.slice(0, 2).some((id) => !pointIds.has(id)) ||
        object.regularPolygonOf[0] === object.regularPolygonOf[1] ||
        !Number.isInteger(object.regularPolygonOf[2]) || !Number.isInteger(object.regularPolygonOf[3]) ||
        object.regularPolygonOf[3] < 3 || object.regularPolygonOf[3] > 32 ||
        object.regularPolygonOf[2] < 1 || object.regularPolygonOf[2] >= object.regularPolygonOf[3] ||
        typeof object.regularPolygonId !== 'string' || object.midpointOf || object.intersectionOf)) {
        throw new Error(`Eckpunkt ${String(object.name)} verweist auf ein ungültiges regelmäßiges Polygon.`);
      }
      if (object.regularPolygonId && !object.regularPolygonOf) {
        throw new Error(`Punkt ${String(object.name)} hat eine ungültige Polygon-Abhängigkeit.`);
      }
      pointIds.add(object.id);
    } else if (!['segment', 'line', 'circle', 'polygon', 'angle'].includes(object.type)) {
      throw new Error(`Objekttyp „${String(object.type)}“ wird nicht unterstützt.`);
    }
  });
  const objectById = new Map(objects.map((object) => [object.id, object]));
  objects.filter((object) => object.type === 'line' && (object.parallelTo || object.perpendicularTo)).forEach((line) => {
    const relation = line.parallelTo ?? line.perpendicularTo;
    const reference = objectById.get(relation);
    const through = objectById.get(line.through);
    if (!reference || reference.type !== 'line' || !through || through.type !== 'point' ||
      line.parallelTo && line.perpendicularTo) {
      throw new Error(`Abhängige Gerade ${String(line.name)} verweist auf ungültige Objekte.`);
    }
  });
  const visiting = new Set();
  const visited = new Set();
  const visitLine = (id) => {
    if (visiting.has(id)) throw new Error('Abhängige Geraden enthalten einen Zirkelbezug.');
    if (visited.has(id)) return;
    visiting.add(id);
    const line = objectById.get(id);
    const reference = line && (line.parallelTo ?? line.perpendicularTo);
    if (reference) visitLine(reference);
    visiting.delete(id);
    visited.add(id);
  };
  objects.filter((object) => object.type === 'line').forEach((line) => visitLine(line.id));
  objects.filter((object) => object.type === 'point' && object.intersectionOf).forEach((point) => {
    const refs = point.intersectionOf;
    const first = refs && objectById.get(refs[0]);
    const second = refs && objectById.get(refs[1]);
    if (!Array.isArray(refs) || refs.length !== 3 ||
      !first || !second || !['line', 'circle'].includes(first.type) || !['line', 'circle'].includes(second.type) ||
      !Number.isInteger(refs[2]) || refs[2] < 0 || refs[2] > 1) {
      throw new Error(`Schnittpunkt ${String(point.name)} verweist auf ungültige Objekte.`);
    }
  });
  const normalized = objects.map((object) => {
    if (object.type === 'point') {
      const point = {
        id: object.id, type: 'point',
        name: typeof object.name === 'string' ? object.name.slice(0, 20) : 'P',
        x: object.x, y: object.y, visible: object.visible !== false,
      };
      if (object.midpointOf) return { ...point, midpointOf: object.midpointOf.slice() };
      if (object.intersectionOf) return { ...point, intersectionOf: object.intersectionOf.slice() };
      if (object.regularPolygonOf) {
        return {
          ...point, regularPolygonOf: object.regularPolygonOf.slice(),
          regularPolygonId: object.regularPolygonId,
        };
      }
      return point;
    }
    const directLine = object.type === 'line' && (object.parallelTo || object.perpendicularTo);
    const pointRefs = directLine ? [object.through]
      : object.type === 'segment' || object.type === 'line' ? [object.from, object.to]
      : object.type === 'circle' ? [object.center, object.radiusPoint] : object.points;
    const requiredRefs = object.type === 'polygon' || object.type === 'angle' ? 3 : 2;
    if (!Array.isArray(pointRefs) || (!directLine && pointRefs.length < requiredRefs) ||
      pointRefs.some((id) => !pointIds.has(id))) {
      throw new Error(`Objekt ${String(object.name)} verweist auf einen ungültigen Punkt.`);
    }
    const base = {
      id: object.id, type: object.type,
      name: typeof object.name === 'string' ? object.name.slice(0, 40) : 'Objekt',
      visible: object.visible !== false,
    };
    if (object.type === 'segment') return { ...base, from: object.from, to: object.to };
    if (object.type === 'line') {
      if (directLine) {
        return {
          ...base, through: object.through,
          ...(object.parallelTo ? { parallelTo: object.parallelTo } : { perpendicularTo: object.perpendicularTo }),
        };
      }
      return { ...base, from: object.from, to: object.to };
    }
    if (object.type === 'circle') return { ...base, center: object.center, radiusPoint: object.radiusPoint };
    if (object.type === 'angle') return { ...base, points: object.points.slice(0, 3) };
    if (object.regularSides !== undefined &&
      (!Number.isInteger(object.regularSides) || object.regularSides < 3 || object.regularSides > 32)) {
      throw new Error(`Polygon ${String(object.name)} hat eine ungültige Seitenzahl.`);
    }
    if (object.type === 'polygon') {
      return {
        ...base,
        points: object.points.slice(0, 100),
        ...(object.regularSides !== undefined ? { regularSides: object.regularSides } : {}),
      };
    }
    return { ...base, points: object.points.slice(0, 100) };
  });
  const normalizedById = new Map(normalized.map((object) => [object.id, object]));
  normalized.filter((object) => object.type === 'point' && object.regularPolygonOf).forEach((point) => {
    const parent = normalizedById.get(point.regularPolygonId);
    if (parent?.type !== 'polygon' || parent.regularSides !== point.regularPolygonOf[3] ||
      !parent.points.includes(point.id)) {
      throw new Error(`Eckpunkt ${String(point.name)} gehört zu keinem passenden regelmäßigen Polygon.`);
    }
  });
  const pointsById = new Map(normalized.filter((object) => object.type === 'point').map((point) => [point.id, point]));
  normalized.filter((point) => point.type === 'point' && point.midpointOf).forEach((point) => {
    const [first, second] = point.midpointOf.map((id) => pointsById.get(id));
    point.x = (first.x + second.x) / 2;
    point.y = (first.y + second.y) / 2;
  });
  normalized.filter((point) => point.type === 'point' && point.regularPolygonOf).forEach((point) => {
    const [centerId, firstVertexId, index, sides] = point.regularPolygonOf;
    const center = pointsById.get(centerId);
    const firstVertex = pointsById.get(firstVertexId);
    const position = regularPolygonVertices(center, firstVertex, sides)[index];
    point.x = position.x;
    point.y = position.y;
  });
  normalized.filter((point) => point.type === 'point' && point.intersectionOf).forEach((point) => {
    const [firstId, secondId, index] = point.intersectionOf;
    const firstObject = normalized.find((object) => object.id === firstId);
    const secondObject = normalized.find((object) => object.id === secondId);
    const position = firstObject && secondObject
      ? resolveIntersectionPoints(firstObject, secondObject, normalized)[index]
      : null;
    if (position) {
      point.x = position.x;
      point.y = position.y;
    }
  });
  return normalized;
}

function setParameter(value) {
  state.parameter = value;
  state.graphTrace = null;
  document.querySelector('#cursor-readout').hidden = true;
  document.querySelector('#parameter-slider').value = value;
  document.querySelector('#parameter-value').textContent = value.toFixed(1);
  renderFunctionList();
  refreshFunctionIntersections();
}

function clearGeometryDiagram() {
  if (!state.objects.length) {
    showToast('Die geometrische Konstruktion ist bereits leer.');
    return;
  }
  pushHistory();
  state.objects = [];
  state.selectedId = null;
  state.pendingPoints = [];
  state.graphTrace = null;
  state.view = { ...state.initialView };
  setMode('select');
  renderApp();
  updateViewLabels();
  saveWorkspace('Konstruktion geleert und lokal gespeichert. Mit Rückgängig kannst du sie wiederherstellen.');
}

function clearGraphingDiagram() {
  const hasDraft = document.querySelector('#implicit-expression').value.trim() ||
    document.querySelector('#parametric-x-expression').value.trim() ||
    document.querySelector('#parametric-y-expression').value.trim();
  if (!state.functions.length && !state.implicitRelations.length && !state.parametricCurves.length && !hasDraft) {
    showToast('Die Graphing-Arbeitsfläche ist bereits leer.');
    return;
  }
  state.functions = [];
  state.implicitRelations = [];
  state.parametricCurves = [];
  state.activePreset = null;
  state.graphTrace = null;
  document.querySelector('#cursor-readout').hidden = true;
  state.parameter = 1;
  state.view = { ...state.initialView };
  document.querySelectorAll('.preset').forEach((button) => button.classList.remove('selected'));
  resetParametricEditor();
  document.querySelector('#implicit-expression').value = '';
  document.querySelector('#parametric-x-expression').value = '';
  document.querySelector('#parametric-y-expression').value = '';
  renderApp();
  setParameter(1);
  updateViewLabels();
  saveWorkspace('Graphing-Arbeitsfläche geleert und lokal gespeichert.');
}

function clearCurrentDiagram() {
  if (state.activeModule === 'geometry') clearGeometryDiagram();
  else if (state.activeModule === 'graphing') clearGraphingDiagram();
}

function setupInteractions() {
  setupImplicitInteractions();
  setupParametricInteractions();
  setupGeometryPresetInteractions();
  functionList.addEventListener('change', (event) => {
    const input = event.target.closest('[data-action]');
    if (!input) return;
    const index = Number(input.dataset.index);
    if (input.dataset.action === 'visibility') {
      state.functions[index].visible = input.checked;
      renderFunctionList();
      refreshFunctionIntersections();
    }
  });

  functionList.addEventListener('input', (event) => {
    const input = event.target.closest('[data-action="expression"]');
    if (!input) return;
    state.functions[Number(input.dataset.index)].expression = input.value;
    compileFunctions(false);
    const currentFunction = compiledFunctions[Number(input.dataset.index)];
    input.classList.toggle('input-invalid', Boolean(currentFunction?.error));
    input.setAttribute('aria-invalid', currentFunction?.error ? 'true' : 'false');
    input.title = currentFunction?.error ?? '';
    renderLegend();
    refreshFunctionIntersections();
  });

  objectList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-object-id]');
    if (!button) return;
    const object = state.objects.find((item) => item.id === button.dataset.objectId);
    if (!object) return;
    if (button.dataset.action === 'visibility') {
      pushHistory();
      object.visible = !object.visible;
      renderFunctionList();
      scheduleDraw();
    } else if (button.dataset.action === 'remove') {
      pushHistory();
      const removedIds = new Set([object.id]);
      let changed = true;
      while (changed) {
        changed = false;
        state.objects.forEach((item) => {
          const references = item.type === 'point'
            ? [...(item.midpointOf ?? []), ...(item.intersectionOf?.slice(0, 2) ?? []),
              ...(item.regularPolygonOf?.slice(0, 2) ?? []), ...(item.regularPolygonId ? [item.regularPolygonId] : [])]
            : item.type === 'segment' ? [item.from, item.to]
              : item.type === 'line'
                ? item.parallelTo || item.perpendicularTo
                  ? [item.through, item.parallelTo ?? item.perpendicularTo]
                  : [item.from, item.to]
              : item.type === 'circle' ? [item.center, item.radiusPoint] : item.points;
          if (!removedIds.has(item.id) && references.some((id) => removedIds.has(id))) {
            removedIds.add(item.id);
            changed = true;
          }
        });
      }
      state.objects = state.objects.filter((item) => !removedIds.has(item.id));
      if (removedIds.has(state.selectedId)) state.selectedId = null;
      state.pendingPoints = [];
      renderFunctionList();
      scheduleDraw();
    } else {
      state.selectedId = object.id;
      if (object.type === 'point') setMode('select');
      renderFunctionList();
      scheduleDraw();
    }
  });

  functionList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action="remove"]');
    if (!button) return;
    state.functions.splice(Number(button.dataset.index), 1);
    renderApp();
  });

  document.querySelector('#add-function').addEventListener('click', () => {
    if (state.functions.length >= 5) {
      showToast('Der Workspace unterstützt bis zu fünf Funktionen.');
      return;
    }
    state.functions.push({
      name: ['f', 'g', 'h', 'p', 'q'][state.functions.length],
      expression: 'cos(x)',
      color: COLORS[state.functions.length % COLORS.length],
      visible: true,
    });
    renderApp();
    document.querySelector(`#expression-${state.functions.length - 1}`).focus();
  });

  document.querySelector('#parameter-slider').addEventListener('input', (event) => {
    setParameter(Number(event.target.value));
  });

  document.querySelectorAll('.preset').forEach((button) => {
    button.addEventListener('click', () => {
      const presets = {
        parabola: [{ expression: 'x^2 - 4' }, { expression: '0.5*x + 1', visible: false }],
        trig: [{ expression: 'sin(a*x)' }, { expression: 'cos(x)' }],
        polynomial: [{ expression: '0.2*x^3 - 1.2*x' }, { expression: '0.6*x^2 - 1', visible: false }],
      };
      setParameter(1);
      setFunctions(presets[button.dataset.preset], button.dataset.preset);
      showToast('Beispiel geladen — passe die Funktionen direkt an.');
    });
  });

  document.querySelector('#zoom-in').addEventListener('click', () => scaleView(0.8));
  document.querySelector('#zoom-out').addEventListener('click', () => scaleView(1.25));
  document.querySelector('#fit-view').addEventListener('click', () => {
    state.view = { ...state.initialView };
    updateViewLabels();
    refreshFunctionIntersections();
  });
  document.querySelector('#reset-button').addEventListener('click', () => {
    state.view = { ...state.initialView };
    state.graphTrace = null;
    document.querySelector('#cursor-readout').hidden = true;
    updateViewLabels();
    refreshFunctionIntersections();
    showToast('Ansicht zurückgesetzt; deine Zeichnungen bleiben erhalten.');
  });

  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const focus = canvasToWorld(event.clientX - rect.left, event.clientY - rect.top, rect.width, rect.height);
    scaleView(event.deltaY < 0 ? 0.9 : 1.1, focus);
  }, { passive: false });

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const screenX = event.clientX - rect.left;
    const screenY = event.clientY - rect.top;
    const target = state.mode === 'select' ? pointAt(screenX, screenY, false) : null;
    pointerState = {
      x: event.clientX, y: event.clientY, view: { ...state.view }, moved: false,
      targetId: target?.id ?? null,
      pointOrigin: target ? { x: target.x, y: target.y } : null,
      historyPushed: false,
    };
    if (state.activeModule === 'graphing') {
      state.graphTrace = null;
      document.querySelector('#cursor-readout').hidden = true;
    }
    canvas.setPointerCapture(event.pointerId);
    if (target) {
      state.selectedId = target.id;
      renderObjectList();
      scheduleDraw();
    } else if (state.mode === 'select') {
      canvas.classList.add('is-dragging');
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    if (pointerState && event.buttons === 1 && state.mode === 'select') {
      const dx = event.clientX - pointerState.x;
      const dy = event.clientY - pointerState.y;
      if (Math.hypot(dx, dy) < 3) return;
      pointerState.moved = true;
      if (pointerState.targetId) {
        if (!pointerState.historyPushed) {
          pushHistory();
          pointerState.historyPushed = true;
        }
        const point = getPoint(pointerState.targetId);
        const original = canvasToWorld(
          pointerState.x - rect.left, pointerState.y - rect.top, rect.width, rect.height
        );
        const current = canvasToWorld(
          event.clientX - rect.left, event.clientY - rect.top, rect.width, rect.height
        );
        if (point && pointerState.pointOrigin) {
          point.x = Math.round((pointerState.pointOrigin.x + current.x - original.x) * 10000) / 10000;
          point.y = Math.round((pointerState.pointOrigin.y + current.y - original.y) * 10000) / 10000;
          refreshDependentPoints();
          renderObjectList();
          scheduleDraw();
        }
      } else {
        const scale = Math.min(
          rect.width / (pointerState.view.xMax - pointerState.view.xMin),
          rect.height / (pointerState.view.yMax - pointerState.view.yMin)
        );
        const worldDx = dx / scale;
        const worldDy = dy / scale;
        state.view = {
          ...pointerState.view,
          xMin: pointerState.view.xMin - worldDx,
          xMax: pointerState.view.xMax - worldDx,
          yMin: pointerState.view.yMin + worldDy,
          yMax: pointerState.view.yMax + worldDy,
        };
        updateViewLabels();
      }
    } else if (!pointerState && state.mode === 'point') {
      const world = canvasToWorld(event.clientX - rect.left, event.clientY - rect.top, rect.width, rect.height);
      const readout = document.querySelector('#cursor-readout');
      readout.textContent = `Punkt  (${formatNumber(world.x, 2)}; ${formatNumber(world.y, 2)})`;
      readout.hidden = false;
      readout.style.left = `${Math.max(8, Math.min(rect.width - 190, event.clientX - rect.left + 12))}px`;
      readout.style.top = `${Math.max(8, Math.min(rect.height - 37, event.clientY - rect.top - 35))}px`;
    } else if (!pointerState && state.activeModule === 'graphing') {
      const screenX = event.clientX - rect.left;
      const screenY = event.clientY - rect.top;
      const world = canvasToWorld(screenX, screenY, rect.width, rect.height);
      const nearest = visibleCurves().filter((fn) => !fn.error)
        .map((fn) => {
          const y = fn.evaluate(world.x, state.parameter);
          const point = Number.isFinite(y) ? worldToCanvas(world.x, y, rect.width, rect.height) : null;
          return point ? { fn, y, point, distance: Math.abs(point.y - screenY) } : null;
        })
        .filter(Boolean)
        .sort((first, second) => first.distance - second.distance)[0];
      const readout = document.querySelector('#cursor-readout');
      if (nearest && nearest.distance <= 48) {
        state.graphTrace = { x: world.x, y: nearest.y, color: nearest.fn.color };
        readout.textContent = `${nearest.fn.name}(${formatNumber(world.x, 2)}) = ${formatNumber(nearest.y, 3)}`;
        readout.hidden = false;
        readout.style.left = `${Math.max(8, Math.min(rect.width - 220, screenX + 12))}px`;
        readout.style.top = `${Math.max(8, Math.min(rect.height - 37, nearest.point.y - 34))}px`;
      } else {
        state.graphTrace = null;
        readout.hidden = true;
      }
      scheduleDraw();
    }
  });
  let suppressCanvasClick = false;
  canvas.addEventListener('pointerup', () => {
    suppressCanvasClick = Boolean(pointerState?.moved);
    const panned = Boolean(pointerState?.moved && !pointerState.targetId);
    if (pointerState?.moved && pointerState.targetId) {
      renderFunctionList();
      scheduleDraw();
    }
    pointerState = null;
    canvas.classList.remove('is-dragging');
    if (panned) refreshFunctionIntersections();
  });
  canvas.addEventListener('pointercancel', () => {
    pointerState = null;
    canvas.classList.remove('is-dragging');
  });
  canvas.addEventListener('click', (event) => {
    if (suppressCanvasClick) {
      suppressCanvasClick = false;
      return;
    }
    if (state.mode !== 'select') constructionClick(event);
  });
  canvas.addEventListener('pointerleave', () => {
    if (!pointerState) {
      document.querySelector('#cursor-readout').hidden = true;
      state.graphTrace = null;
      if (state.activeModule === 'graphing') scheduleDraw();
    }
  });

  document.querySelectorAll('[data-mode]').forEach((button) => {
    button.addEventListener('click', () => setMode(button.dataset.mode));
  });
  document.querySelector('#graph-mode').addEventListener('click', () => setMode('select'));
  document.querySelector('#point-mode').addEventListener('click', () => setMode('point'));
  document.querySelector('#segment-mode').addEventListener('click', () => setMode('segment'));
  document.querySelector('#line-mode').addEventListener('click', () => setMode('line'));
  document.querySelector('#circle-mode').addEventListener('click', () => setMode('circle'));
  document.querySelector('#polygon-mode').addEventListener('click', () => setMode('polygon'));
  document.querySelector('#regular-polygon-mode').addEventListener('click', () => setMode('regular-polygon'));
  document.querySelector('#midpoint-mode').addEventListener('click', () => setMode('midpoint'));
  document.querySelector('#intersection-mode').addEventListener('click', () => setMode('intersection'));
  document.querySelector('#parallel-mode').addEventListener('click', () => setMode('parallel'));
  document.querySelector('#perpendicular-mode').addEventListener('click', () => setMode('perpendicular'));
  document.querySelector('#angle-mode').addEventListener('click', () => setMode('angle'));
  document.querySelector('#undo-button').addEventListener('click', undoConstruction);
  document.querySelector('#undo-canvas').addEventListener('click', undoConstruction);
  document.querySelector('#clear-diagram-button').addEventListener('click', clearCurrentDiagram);
  document.addEventListener('keydown', (event) => {
    const editing = event.target instanceof HTMLElement &&
      (event.target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName));
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openCommandPalette();
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      saveWorkspace();
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !editing) {
      event.preventDefault();
      undoConstruction();
    } else if (event.key === 'Escape') {
      const helpDialog = document.querySelector('#help-dialog');
      if (helpDialog.open) {
        helpDialog.close();
      } else {
        state.pendingPoints = [];
        document.querySelector('#construction-instructions').textContent = TOOL_HINTS[state.mode];
      }
    } else if (event.key === 'Enter' && state.mode === 'polygon' && state.pendingPoints.length >= 3) {
      const name = state.pendingPoints.map((point) => point.name).join('');
      addConstructionObject({ type: 'polygon', name, points: state.pendingPoints.map((point) => point.id) });
      document.querySelector('#construction-instructions').textContent = TOOL_HINTS.polygon;
    } else if (!editing && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const modes = { v: 'select', p: 'point', s: 'segment', l: 'line', c: 'circle', g: 'polygon', r: 'regular-polygon', m: 'midpoint', i: 'intersection', q: 'parallel', n: 'perpendicular', a: 'angle' };
      if (modes[event.key.toLowerCase()]) setMode(modes[event.key.toLowerCase()]);
      if (event.key === '?') document.querySelector('#help-dialog').showModal();
    }
  });

  const helpDialog = document.querySelector('#help-dialog');
  document.querySelector('#help-button').addEventListener('click', () => helpDialog.showModal());
  document.querySelector('#mobile-help-button').addEventListener('click', () => helpDialog.showModal());
  document.querySelector('#close-help').addEventListener('click', () => helpDialog.close());
  document.querySelector('#help-done').addEventListener('click', () => helpDialog.close());
  helpDialog.addEventListener('click', (event) => {
    if (event.target === helpDialog) helpDialog.close();
  });
  const commandDialog = document.querySelector('#command-dialog');
  const commandInput = document.querySelector('#command-input');
  commandInput.addEventListener('input', () => {
    commandSelection = 0;
    renderCommandList(commandInput.value);
  });
  commandInput.addEventListener('keydown', (event) => {
    const normalized = commandInput.value.trim().toLocaleLowerCase('de-DE');
    const commands = commandDefinitions().filter((command) =>
      `${command.label} ${command.detail}`.toLocaleLowerCase('de-DE').includes(normalized));
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      commandSelection = Math.min(commands.length - 1, commandSelection + 1);
      renderCommandList(commandInput.value);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      commandSelection = Math.max(0, commandSelection - 1);
      renderCommandList(commandInput.value);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      executeCommand(commands, commandSelection);
    }
  });
  commandDialog.addEventListener('click', (event) => {
    if (event.target === commandDialog) commandDialog.close();
  });
  document.querySelector('#table-step').addEventListener('change', renderTable);
  document.querySelector('#show-more').addEventListener('click', (event) => {
    state.tableRows = state.tableRows >= 31 ? 11 : state.tableRows + 10;
    event.currentTarget.textContent = state.tableRows >= 31 ? 'Weniger Werte anzeigen ↑' : 'Mehr Werte anzeigen ↓';
    renderTable();
  });
  document.querySelector('#copy-table').addEventListener('click', async () => {
    try {
      const text = [...document.querySelectorAll('table tr')]
        .map((row) => [...row.cells].map((cell) => cell.textContent.trim()).join('\t')).join('\n');
      await navigator.clipboard.writeText(text);
      showToast('Wertetabelle in die Zwischenablage kopiert.');
    } catch {
      showToast('Zwischenablage nicht verfügbar. Verwende den CSV-Export.');
    }
  });

  document.querySelector('#export-button').addEventListener('click', exportCsv);
  document.querySelector('#export-svg-button').addEventListener('click', exportSvg);
  document.querySelector('#save-button').addEventListener('click', () => saveWorkspace());
  document.querySelector('#project-import-file').addEventListener('change', importProjectFile);
  document.querySelector('#share-button').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(currentShareUrl());
      showToast('Teilbarer Link in die Zwischenablage kopiert.');
    } catch {
      showToast('Link konnte nicht kopiert werden. Prüfe die Browser-Berechtigungen.');
    }
  });
}

function setMode(mode) {
  state.mode = mode;
  state.pendingPoints = [];
  document.querySelectorAll('.construction-tool').forEach((button) => {
    button.classList.toggle('active', button.dataset.mode === mode);
  });
  document.querySelector('#graph-mode').classList.toggle('active', mode === 'select');
  document.querySelector('#point-mode').classList.toggle('active', mode === 'point');
  document.querySelector('#segment-mode').classList.toggle('active', mode === 'segment');
  document.querySelector('#line-mode').classList.toggle('active', mode === 'line');
  document.querySelector('#circle-mode').classList.toggle('active', mode === 'circle');
  document.querySelector('#polygon-mode').classList.toggle('active', mode === 'polygon');
  document.querySelector('#regular-polygon-mode').classList.toggle('active', mode === 'regular-polygon');
  document.querySelector('#midpoint-mode').classList.toggle('active', mode === 'midpoint');
  document.querySelector('#intersection-mode').classList.toggle('active', mode === 'intersection');
  document.querySelector('#parallel-mode').classList.toggle('active', mode === 'parallel');
  document.querySelector('#perpendicular-mode').classList.toggle('active', mode === 'perpendicular');
  document.querySelector('#angle-mode').classList.toggle('active', mode === 'angle');
  canvas.classList.toggle('point-mode', mode !== 'select');
  document.querySelector('.canvas-hint').innerHTML =
    `<span class="mouse-icon">${mode === 'select' ? '↔' : mode === 'point' ? '●' : '＋'}</span> ${TOOL_HINTS[mode]} <span class="hint-dot">·</span> Scrollen zum Zoomen`;
  document.querySelector('#construction-instructions').textContent = TOOL_HINTS[mode];
}

setupInteractions();
moduleSuite.initialize();
resizeObserver = new ResizeObserver(measureCanvas);
resizeObserver.observe(canvasWrap);
loadSavedWorkspace();
if (isEmbedded) moduleSuite.switchModule('geometry');
renderApp();
setParameter(state.parameter);
setMode('select');
document.querySelectorAll('#undo-button, #undo-canvas').forEach((button) => {
  button.disabled = true;
});
document.documentElement.removeAttribute('data-app-loading');
document.querySelector('#app-loading').hidden = true;
