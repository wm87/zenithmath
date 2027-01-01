import {
  collectAlgebraVariables,
  differentiateAlgebra,
  differentiateNumericallyAlgebra,
  evaluateAlgebra,
  factorPolynomialAlgebra,
  gradientAlgebra,
  hessianAlgebra,
  formatAlgebra,
  integrateAlgebra,
  integrateMultipleAlgebra,
  jacobianAlgebra,
  minimizeBoxConstrainedAlgebra,
  integrateNumericallyAlgebra,
  numericLimit,
  parseAlgebra,
  solveAlgebraEquation,
  simplifyAlgebra,
  taylorPolynomialAlgebra,
} from '../engines/algebra.js';
import { columnName, evaluateCell } from '../engines/spreadsheet.js';
import { normalizePoint3D, projectPoint3D } from '../engines/vector3d.js';
import { reflectPoint, rotatePoint, scalePoint, translatePoint } from '../engines/three-d-transform.js';
import { angle3D, distance3D, solidVolume3D, triangleArea3D } from '../engines/three-d-measure.js';
import {
  addVector3D,
  crossVector3D,
  dotVector3D,
  lengthVector3D,
  planeDistancePoint3D,
  planeFromThreePoints,
  subtractVector3D,
  unitVector3D,
} from '../engines/vector3d.js';
import {
  angleLines3D,
  anglePlaneNormal3D,
  lineLineDistance,
  circleCircleIntersections3D,
  planeIntersectionLine,
  planePolyhedronIntersection,
  pointLineDistance,
  pointPlaneDistance,
  sphereLineIntersections,
  spherePlaneCircle,
  sphereSphereIntersection,
} from '../engines/three-d-advanced.js';
import { THREE_D_PRESETS, createThreeDPreset } from '../engines/three-d-presets.js';
import { parsePlaneEquation } from '../engines/three-d-equations.js';
import { mergeImportedTasks } from '../engines/classroom-tasks.js';
import { executeGeoLabScript } from '../engines/script.js';
import { benchmarkMatrixMultiplication } from '../engines/parallel-matrix.js';
import { benchmarkGpuMatrixMultiplication } from '../engines/gpu-matrix.js';
import {
  exportMatlabJson,
  importMatFile,
  exportMatFile,
  exportGeoGebraJson,
  importGeoGebraFile,
  exportGeoGebraFile,
  exportNotebook,
} from '../engines/compatibility.js';
import { renderPaginatedList, setPaginatedListPage } from '../ui/pagination.js';

const MODULES = new Set(['geometry', 'graphing', 'space3d', 'cas', 'spreadsheet', 'script', 'classroom']);
const SHEET_ROWS = 12;
const SHEET_COLUMNS = 8;
const MAX_SCRIPT_HISTORY = 20;
const MAX_SCRIPT_HISTORY_TEXT = 12000;

function createInitialSheet() {
  const grid = Array.from({ length: SHEET_ROWS }, () => Array(SHEET_COLUMNS).fill(''));
  grid[0][0] = 'x';
  grid[0][1] = 'x²';
  [-3, -2, -1, 0, 1, 2, 3].forEach((value, index) => {
    grid[index + 1][0] = String(value);
    grid[index + 1][1] = `=A${index + 2}^2`;
  });
  grid[9][0] = 'Summe';
  grid[9][1] = '=SUM(B2:B8)';
  return grid;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function formatValue(value, digits = 4) {
  if (!Number.isFinite(value)) return 'nicht definiert';
  if (Math.abs(value) < 1e-10) return '0';
  if (Math.abs(value) >= 1e8 || Math.abs(value) < 1e-6) return value.toExponential(3).replace('.', ',');
  return Number(value.toFixed(digits)).toString().replace('.', ',').replace('-', '−');
}

function downloadText(filename, content, mimeType) {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getBackendBaseUrl() {
  const configuredBackendUrl = import.meta.env.VITE_MATRIXPRO_BACKEND_URL?.trim();
  return configuredBackendUrl
    ? configuredBackendUrl.replace(/\/+$/, '')
    : location.port === '5192'
      ? `${location.protocol}//${location.hostname}:5190`
      : '';
}

export function createModuleSuite({
  compileExpression, onModuleChange, toast, getGeoGebraDocument, onImportGeoGebra,
}) {
  const state = {
    module: 'geometry',
    surfaceExpression: 'x^2 + y^2',
    surfaceRange: 5,
    surfaceCamera: { azimuth: -0.65, elevation: 0.62, zoom: 1 },
    geometry3dPoints: [],
    geometry3dVectors: [],
    geometry3dLines: [],
    geometry3dPlanes: [],
    geometry3dSolids: [],
    geometry3dIntersections: [],
    geometry3dMeasurements: [],
    geometry3dTransformResults: [],
    geometry3dConstructions: [],
    geometry3dCircles: [],
    geometry3dPolygons: [],
    geometry3dSnap: false,
    geometry3dSnapSpacing: 1,
    geometry3dSelected: null,
    geometry3dMacros: [],
    geolabVersions: [],
    geometry3dBezierSurfaces: [],
    geometry3dProtocol: [],
    geometry3dNurbsSurfaces: [],
    sheet: createInitialSheet(),
    selectedCell: { row: 0, column: 0 },
    sheetRows: SHEET_ROWS,
    scriptSource: '// ZenithMath-Skript\nlet x = linspace(0, 10, 11)\nlet y = [1, 2, 3, 4, 5]\nprint(mean(y))\nprint(dot([1, 2, 3], [4, 5, 6]))',
    scriptOutput: [],
    scriptHistory: [],
    tasks: [],
    examDuration: 30,
    examEndsAt: 0,
    examInterval: 0,
  };
  const surfaceCanvas = document.querySelector('#surface-canvas');
  const surfaceContext = surfaceCanvas.getContext('2d');
  const surfaceWebglCanvas = document.querySelector('#surface-webgl-canvas');
  let interactionCanvas = surfaceCanvas;
  let threeDRenderer;
  let threeDRendererPromise;
  let threeDCurves;
  let webglLifecycleInstalled = false;
  const sheetGrid = document.querySelector('#sheet-grid');
  const taskList = document.querySelector('#task-list');
  const taskAnswers = new Map();
  const taskResults = new Map();
  let surfaceFunction = compileExpression('x^2 + a^2');
  let surfaceObserver;
  let sectionObserver;
  let surfacePointer = null;
  let surfacePointDrag = null;
  let geometry3dMode = 'select';
  let geometry3dPendingPoints = [];
  let resizeFrame = 0;
  let sceneUpdateFrame = 0;
  let renderGeometry3D = () => {};
  const geometry3dUndoStack = [];
  const geometry3dRedoStack = [];
  let refreshAdvanced3DOptions = () => {};
  const geometry3dHistoryKeys = [
    'geometry3dPoints', 'geometry3dVectors', 'geometry3dLines', 'geometry3dPlanes',
    'geometry3dSolids', 'geometry3dIntersections', 'geometry3dMeasurements',
    'geometry3dTransformResults', 'geometry3dConstructions', 'geometry3dCircles',
    'geometry3dPolygons',
    'geometry3dBezierSurfaces',
    'geometry3dProtocol',
    'geometry3dNurbsSurfaces',
  ];

  function captureGeometry3D() {
    return Object.fromEntries([
      ...geometry3dHistoryKeys.map((key) => [key, structuredClone(state[key])]),
      ['surfaceCamera', { ...state.surfaceCamera }],
    ]);
  }

  function geometry3DStateChanged(snapshot) {
    return geometry3dHistoryKeys.some((key) =>
      JSON.stringify(snapshot[key]) !== JSON.stringify(state[key]));
  }

  function pushGeometry3DUndo(snapshot = captureGeometry3D()) {
    geometry3dUndoStack.push(snapshot);
    if (geometry3dUndoStack.length > 50) geometry3dUndoStack.shift();
    geometry3dRedoStack.length = 0;
    updateGeometry3DHistoryButtons();
  }

  function applyGeometry3DSnapshot(snapshot) {
    geometry3dHistoryKeys.forEach((key) => {
      state[key] = structuredClone(snapshot[key]);
    });
    state.surfaceCamera = { ...snapshot.surfaceCamera };
    renderGeometry3D();
    updateGeometry3DHistoryButtons();
  }

  function updateGeometry3DHistoryButtons() {
    document.querySelector('#geometry3d-undo').disabled = geometry3dUndoStack.length === 0;
    document.querySelector('#geometry3d-redo').disabled = geometry3dRedoStack.length === 0;
  }

  function trackGeometry3DClick(event) {
    const button = event.target.closest('button');
    if (!button || !button.closest('#module-space3d')) return;
    const mutating = button.id.startsWith('geometry3d-add-') ||
      button.id === 'line3d-equation-add' ||
      button.id === 'plane3d-equation-add' ||
      button.id === 'geometry3d-finish-polygon' ||
      button.dataset.action === 'edit' ||
      button.dataset.action === 'visibility' ||
      button.dataset.action === 'remove';
    if (!mutating) return;
    const snapshot = captureGeometry3D();
    requestAnimationFrame(() => {
      if (geometry3DStateChanged(snapshot)) pushGeometry3DUndo(snapshot);
    });
  }

  function switchModule(name) {
    if (!MODULES.has(name)) throw new RangeError(`Unbekanntes Modul: ${name}`);
    state.module = name;
    document.querySelector('.workspace').dataset.module = name;
    document.querySelectorAll('.module-tab').forEach((tab) => {
      const active = tab.dataset.module === name;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    const panel2d = document.querySelector('#module-2d');
    const is2dModule = name === 'geometry' || name === 'graphing';
    panel2d.hidden = !is2dModule;
    if (is2dModule) panel2d.setAttribute('aria-labelledby', `module-tab-${name}`);
    document.querySelectorAll('.module-panel').forEach((panel) => {
      panel.hidden = panel.dataset.panel !== name;
    });
    document.querySelector('#module-desk').hidden = name === 'geometry' || name === 'graphing';
    const headings = {
      geometry: ['Konstruktion entdecken', 'Konstruktion & Funktionen', 'Erstelle Figuren, bewege Punkte und beobachte geometrische Beziehungen.'],
      graphing: ['Graphing 2D', 'Graphing 2D · Funktionen', 'Plotte Funktionen, lies Werte direkt am Graphen ab und untersuche Schnittpunkte.'],
      space3d: ['Raumgeometrie', '3D-Graphing', 'Drehe Funktionenflächen im dreidimensionalen Koordinatensystem.'],
      cas: ['Symbolisches Rechnen', 'CAS · Symbolisches Rechnen', 'Leite ab, integriere, löse Gleichungen und entwickle Taylor-Näherungen.'],
      spreadsheet: ['Tabellenkalkulation', 'Tabellen & Formeln', 'Bearbeite Zellen mit nachvollziehbaren Bezügen und Formeln.'],
      script: ['Skripte & Automatisierung', 'Skripte & Reproduzierbarkeit', 'Automatisiere Berechnungen mit einer sicheren lokalen Skriptsprache.'],
      classroom: ['Lernraum & Prüfung', 'Lernraum & Prüfungsmodus', 'Erstelle Aufgaben und übe mit einer lokalen Zeitsitzung.'],
    };
    document.querySelector('#workspace-title').textContent = headings[name][0];
    document.querySelector('#page-title-text').textContent = headings[name][1];
    document.querySelector('#page-description').textContent = headings[name][2];
    const sidebarContent = {
      space3d: ['3D-Flächen', 'Drehe Funktionenflächen, passe den Bereich an und beobachte Achsen und Perspektive.', '3D · LOKAL'],
      cas: ['CAS-Ausdrücke', 'Symbolische Regeln und numerische Verfahren für Ableitungen, Integrale, Gleichungen und Taylorpolynome.', 'CAS · LOKAL'],
      spreadsheet: ['Zellen & Formeln', 'Bearbeite Bezüge, Bereiche und Formeln mit Zirkelbezugserkennung.', 'TABELLE · LOKAL'],
      script: ['Skripte & Variablen', 'Führe reproduzierbare Berechnungen mit Arrays, Schleifen und Ausgaben aus.', 'SCRIPT · LOKAL'],
      classroom: ['Aufgaben & Prüfung', 'Lokale Übungen und OIDC-Kursräume mit serverseitigen Prüfungsfristen.', 'UNTERRICHT · OIDC'],
    };
    const sidebar = sidebarContent[name];
    document.querySelector('#module-sidebar').hidden = !sidebar;
    if (sidebar) {
      document.querySelector('#module-sidebar-title').textContent = sidebar[0];
      document.querySelector('#module-sidebar-description').textContent = sidebar[1];
      document.querySelector('#module-sidebar-chip').textContent = sidebar[2];
    }
    if (name === 'space3d') {
      if (!threeDRenderer) {
        document.querySelector('#surface-status').textContent =
          `z = ${state.surfaceExpression} · 3D-Engine wird geladen`;
      }
      scheduleSurfaceDraw();
      void ensureThreeDRenderer().then((renderer) => {
        if (!renderer || state.module !== 'space3d') return;
        updateThreeDRendererScene();
        scheduleSurfaceDraw();
      });
    }
    if (name === 'spreadsheet') renderSheet();
    if (name === 'classroom') renderTasks();
    onModuleChange(name);
  }

  function restore(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') return;
    geometry3dUndoStack.length = 0;
    geometry3dRedoStack.length = 0;
    if (Array.isArray(snapshot.sheet) && snapshot.sheet.length <= 100) {
      state.sheet = Array.from({ length: Math.max(SHEET_ROWS, snapshot.sheet.length) }, (_, row) =>
        Array.from({ length: SHEET_COLUMNS }, (_, column) => {
          const value = snapshot.sheet[row]?.[column];
          return typeof value === 'string' || typeof value === 'number' ? String(value).slice(0, 250) : '';
        })
      );
      state.sheetRows = state.sheet.length;
    }
    if (typeof snapshot.scriptSource === 'string' && snapshot.scriptSource.length <= 100000) {
      state.scriptSource = snapshot.scriptSource;
      document.querySelector('#script-editor').value = state.scriptSource;
    }
    if (typeof snapshot.surfaceExpression === 'string' && snapshot.surfaceExpression.length <= 160) {
      state.surfaceExpression = snapshot.surfaceExpression;
      document.querySelector('#surface-expression').value = state.surfaceExpression;
    }
    if (Number.isFinite(snapshot.surfaceRange)) {
      state.surfaceRange = Math.max(2, Math.min(10, snapshot.surfaceRange));
      document.querySelector('#surface-range').value = state.surfaceRange;
      document.querySelector('#surface-range-label').textContent = String(state.surfaceRange);
    }
    if (snapshot.surfaceCamera && ['azimuth', 'elevation', 'zoom'].every((key) => Number.isFinite(snapshot.surfaceCamera[key]))) {
      state.surfaceCamera.azimuth = snapshot.surfaceCamera.azimuth;
      state.surfaceCamera.elevation = Math.max(-1.3, Math.min(1.3, snapshot.surfaceCamera.elevation));
      state.surfaceCamera.zoom = Math.max(0.35, Math.min(3, snapshot.surfaceCamera.zoom));
    }
    if (Array.isArray(snapshot.geometry3dPoints) && snapshot.geometry3dPoints.length <= 100) {
      state.geometry3dPoints = snapshot.geometry3dPoints.map((point, index) => ({
        id: typeof point.id === 'string' ? point.id.slice(0, 80) : `point3d-${index}`,
        ...normalizePoint3D(point),
        visible: point.visible !== false,
      }));
    }
    if (Array.isArray(snapshot.geometry3dVectors) && snapshot.geometry3dVectors.length <= 100) {
      state.geometry3dVectors = snapshot.geometry3dVectors.map((vector, index) => ({
        id: typeof vector.id === 'string' ? vector.id.slice(0, 80) : `vector3d-${index}`,
        ...normalizePoint3D(vector),
        visible: vector.visible !== false,
      }));
    }
    if (Array.isArray(snapshot.geometry3dLines) && snapshot.geometry3dLines.length <= 100) {
      state.geometry3dLines = snapshot.geometry3dLines.map((line, index) => ({
        id: typeof line.id === 'string' ? line.id.slice(0, 80) : `line3d-${index}`,
        from: typeof line.from === 'string' ? line.from : '',
        to: typeof line.to === 'string' ? line.to : '',
        visible: line.visible !== false,
      })).filter((line) =>
        state.geometry3dPoints.some((point) => point.id === line.from) &&
        state.geometry3dPoints.some((point) => point.id === line.to) &&
        line.from !== line.to);
    }
    if (Array.isArray(snapshot.geometry3dPlanes) && snapshot.geometry3dPlanes.length <= 100) {
      state.geometry3dPlanes = snapshot.geometry3dPlanes.map((plane, index) => ({
        id: typeof plane.id === 'string' ? plane.id.slice(0, 80) : `plane3d-${index}`,
        points: Array.isArray(plane.points) ? plane.points.slice(0, 3) : [],
        visible: plane.visible !== false,
      })).filter((plane) => plane.points.length === 3 &&
        new Set(plane.points).size === 3 &&
        plane.points.every((id) => state.geometry3dPoints.some((point) => point.id === id)));
    }
    if (Array.isArray(snapshot.geometry3dSolids) && snapshot.geometry3dSolids.length <= 100) {
      state.geometry3dSolids = snapshot.geometry3dSolids.map((solid, index) => ({
        id: typeof solid.id === 'string' ? solid.id.slice(0, 80) : `solid3d-${index}`,
        kind: ['cube', 'cuboid', 'pyramid', 'prism', 'cylinder', 'cone', 'sphere', 'polyhedron'].includes(solid.kind) ? solid.kind : 'cuboid',
        points: Array.isArray(solid.points) ? solid.points.slice(0,
          solid.kind === 'polyhedron' ? 100 :
            solid.kind === 'pyramid' || solid.kind === 'prism' ? 5 :
            solid.kind === 'cylinder' || solid.kind === 'cone' ? 3 :
              solid.kind === 'sphere' ? 2 : 4) : [],
        faces: Array.isArray(solid.faces) ? solid.faces.slice(0, 100).map((face) =>
          Array.isArray(face) ? face.slice(0, 100) : []) : [],
        sourcePolygon: typeof solid.sourcePolygon === 'string' ? solid.sourcePolygon.slice(0, 80) : '',
        visible: solid.visible !== false,
      })).filter((solid) => {
        const required = solid.kind === 'polyhedron' ? 4 :
          solid.kind === 'pyramid' || solid.kind === 'prism' ? 5 :
          solid.kind === 'cylinder' || solid.kind === 'cone' ? 3 :
            solid.kind === 'sphere' ? 2 : 4;
        const pointsValid = solid.kind === 'polyhedron'
          ? solid.points.length >= required && new Set(solid.points).size === solid.points.length &&
            solid.faces.length >= 4 && solid.faces.every((face) =>
              face.length >= 3 && face.every((index) =>
                Number.isInteger(index) && index >= 0 && index < solid.points.length))
          : solid.points.length === required;
        return pointsValid && new Set(solid.points).size === solid.points.length &&
          solid.points.every((id) => state.geometry3dPoints.some((point) => point.id === id));
      });
    }
    if (Array.isArray(snapshot.geometry3dPolygons) && snapshot.geometry3dPolygons.length <= 100) {
      state.geometry3dPolygons = snapshot.geometry3dPolygons.map((polygon, index) => ({
        id: typeof polygon.id === 'string' ? polygon.id.slice(0, 80) : `polygon3d-${index}`,
        points: Array.isArray(polygon.points) ? polygon.points.slice(0, 100) : [],
        visible: polygon.visible !== false,
      })).filter((polygon) => polygon.points.length >= 3 &&
        new Set(polygon.points).size === polygon.points.length &&
        polygon.points.every((id) => state.geometry3dPoints.some((point) => point.id === id)));
    }
    if (Array.isArray(snapshot.geometry3dConstructions) && snapshot.geometry3dConstructions.length <= 100) {
      state.geometry3dConstructions = snapshot.geometry3dConstructions.map((construction, index) => ({
        id: typeof construction.id === 'string' ? construction.id.slice(0, 80) : `construction3d-${index}`,
        kind: ['parallel-line', 'perpendicular-line', 'normal-line', 'parallel-plane', 'perpendicular-plane', 'tangent-plane', 'tangent-line-sphere', 'tangent-line-circle'].includes(construction.kind)
          ? construction.kind : 'parallel-line',
        reference: typeof construction.reference === 'string' ? construction.reference : '',
        through: typeof construction.through === 'string' ? construction.through : '',
        direction: typeof construction.direction === 'string' ? construction.direction : '',
        targetLine: typeof construction.targetLine === 'string' ? construction.targetLine : '',
        targetPlane: typeof construction.targetPlane === 'string' ? construction.targetPlane : '',
        visible: construction.visible !== false,
      })).filter((construction) =>
        (construction.kind === 'tangent-line-circle' ||
          state.geometry3dLines.some((line) => line.id === construction.reference) ||
          state.geometry3dPlanes.some((plane) => plane.id === construction.reference) ||
          state.geometry3dSolids.some((solid) => solid.id === construction.reference && solid.kind === 'sphere')) &&
        state.geometry3dPoints.some((point) => point.id === construction.through));
    }
    if (Array.isArray(snapshot.geometry3dIntersections) && snapshot.geometry3dIntersections.length <= 100) {
      state.geometry3dIntersections = snapshot.geometry3dIntersections.map((intersection, index) => ({
        id: typeof intersection.id === 'string' ? intersection.id.slice(0, 80) : `intersection3d-${index}`,
        kind: ['line-plane', 'plane-plane', 'line-line', 'sphere-plane', 'sphere-sphere', 'plane-solid'].includes(intersection.kind) ? intersection.kind : 'line-plane',
        first: typeof intersection.first === 'string' ? intersection.first : '',
        second: typeof intersection.second === 'string' ? intersection.second : '',
        visible: intersection.visible !== false,
      })).filter((intersection) => {
        const firstLine = state.geometry3dLines.some((line) => line.id === intersection.first);
        const secondLine = state.geometry3dLines.some((line) => line.id === intersection.second);
        const firstPlane = state.geometry3dPlanes.some((plane) => plane.id === intersection.first);
        const secondPlane = state.geometry3dPlanes.some((plane) => plane.id === intersection.second);
        const sphere = state.geometry3dSolids.some((solid) => solid.id === intersection.first && solid.kind === 'sphere');
        const secondSphere = state.geometry3dSolids.some((solid) => solid.id === intersection.second && solid.kind === 'sphere');
        const secondSolid = state.geometry3dSolids.some((solid) =>
          solid.id === intersection.second && solidMesh(solid));
        return intersection.kind === 'line-plane' ? firstLine && secondPlane
          : intersection.kind === 'plane-plane' ? firstPlane && secondPlane
            : intersection.kind === 'sphere-plane' ? sphere && secondPlane
              : intersection.kind === 'sphere-sphere' ? sphere && secondSphere
                : intersection.kind === 'plane-solid' ? firstPlane && secondSolid
              : firstLine && secondLine;
      });
    }
    if (Array.isArray(snapshot.geometry3dCircles) && snapshot.geometry3dCircles.length <= 100) {
      state.geometry3dCircles = snapshot.geometry3dCircles.map((circle, index) => ({
        id: typeof circle.id === 'string' ? circle.id.slice(0, 80) : `circle3d-${index}`,
        sphere: typeof circle.sphere === 'string' ? circle.sphere : '',
        plane: typeof circle.plane === 'string' ? circle.plane : '',
        points: Array.isArray(circle.points) ? circle.points.slice(0, 3) : undefined,
        visible: circle.visible !== false,
      })).filter((circle) => circle.points
        ? circle.points.length === 3 && new Set(circle.points).size === 3 &&
          circle.points.every((id) => state.geometry3dPoints.some((point) => point.id === id))
        : state.geometry3dSolids.some((solid) => solid.id === circle.sphere && solid.kind === 'sphere') &&
          state.geometry3dPlanes.some((plane) => plane.id === circle.plane));
    }
    if (Array.isArray(snapshot.geometry3dMeasurements) && snapshot.geometry3dMeasurements.length <= 100) {
      state.geometry3dMeasurements = snapshot.geometry3dMeasurements.map((measurement, index) => ({
        id: typeof measurement.id === 'string' ? measurement.id.slice(0, 80) : `measure3d-${index}`,
        kind: ['distance', 'angle', 'area', 'volume'].includes(measurement.kind) ? measurement.kind : 'distance',
        points: Array.isArray(measurement.points) ? measurement.points.slice(0, 3) : [],
        solid: typeof measurement.solid === 'string' ? measurement.solid : '',
        value: Number(measurement.value),
        visible: measurement.visible !== false,
      })).filter((measurement) =>
        Number.isFinite(measurement.value) &&
        (measurement.kind === 'volume'
          ? state.geometry3dSolids.some((solid) => solid.id === measurement.solid)
          : measurement.points.every((id) => state.geometry3dPoints.some((point) => point.id === id))));
    }
    if (Array.isArray(snapshot.geometry3dTransformResults) && snapshot.geometry3dTransformResults.length <= 100) {
      state.geometry3dTransformResults = snapshot.geometry3dTransformResults.map((result, index) => ({
        id: typeof result.id === 'string' ? result.id.slice(0, 80) : `transform3d-${index}`,
        kind: ['translate', 'rotate', 'reflect', 'scale'].includes(result.kind) ? result.kind : 'translate',
        sourceKind: result.sourceKind === 'solid' ? 'solid' : 'point',
        source: typeof result.source === 'string' ? result.source : '',
        targetPointIds: Array.isArray(result.targetPointIds) ? result.targetPointIds.slice(0, 20) : [],
        targetSolidId: typeof result.targetSolidId === 'string' ? result.targetSolidId : '',
        params: result.params && typeof result.params === 'object' ? result.params : {},
        visible: result.visible !== false,
      })).filter((result) =>
        (result.sourceKind === 'point'
          ? state.geometry3dPoints.some((point) => point.id === result.source)
          : state.geometry3dSolids.some((solid) => solid.id === result.source)) &&
        (result.sourceKind === 'point'
          ? result.targetPointIds.length === 1 && result.targetPointIds.every((id) =>
            state.geometry3dPoints.some((point) => point.id === id))
          : result.targetSolidId && state.geometry3dSolids.some((solid) => solid.id === result.targetSolidId)));
    }
    if (Array.isArray(snapshot.tasks) && snapshot.tasks.length <= 100) {
      state.tasks = snapshot.tasks.filter((task) => task && typeof task.id === 'string' &&
        typeof task.title === 'string' && typeof task.prompt === 'string' && typeof task.answer === 'string')
        .map((task) => ({
          id: task.id.slice(0, 80), title: task.title.slice(0, 70), prompt: task.prompt.slice(0, 1000),
          answer: task.answer.slice(0, 200), points: Math.max(1, Math.min(100, Number(task.points) || 1)),
        }));
      persistTasks();
    }
    if ([15, 30, 45, 60].includes(snapshot.examDuration)) {
      state.examDuration = snapshot.examDuration;
      document.querySelector('#exam-duration').value = String(state.examDuration);
    }
    if (Number.isFinite(snapshot.examEndsAt) && snapshot.examEndsAt > Date.now()) {
      state.examEndsAt = snapshot.examEndsAt;
      startExamClock();
    }
    if (Array.isArray(snapshot.geometry3dMacros)) {
      state.geometry3dMacros = snapshot.geometry3dMacros.slice(0, 50);
    }
    if (Array.isArray(snapshot.geolabVersions)) {
      state.geolabVersions = snapshot.geolabVersions.slice(0, 50);
    }
    if (Array.isArray(snapshot.geometry3dBezierSurfaces)) {
      state.geometry3dBezierSurfaces = snapshot.geometry3dBezierSurfaces.slice(0, 20);
    }
    if (Array.isArray(snapshot.geometry3dProtocol)) {
      state.geometry3dProtocol = snapshot.geometry3dProtocol.slice(0, 500);
    }
    if (Array.isArray(snapshot.geometry3dNurbsSurfaces)) {
      state.geometry3dNurbsSurfaces = snapshot.geometry3dNurbsSurfaces.slice(0, 20);
    }
    renderSheet();
    renderTasks();
    renderGeometry3D();
    if (MODULES.has(snapshot.module)) switchModule(snapshot.module);
    scheduleSurfaceDraw();
  }

  function serialize() {
    return {
      module: state.module,
      sheet: state.sheet,
      scriptSource: state.scriptSource,
      surfaceExpression: state.surfaceExpression,
      surfaceRange: state.surfaceRange,
      surfaceCamera: state.surfaceCamera,
      geometry3dPoints: state.geometry3dPoints,
      geometry3dVectors: state.geometry3dVectors,
      geometry3dLines: state.geometry3dLines,
      geometry3dPlanes: state.geometry3dPlanes,
      geometry3dSolids: state.geometry3dSolids,
      geometry3dIntersections: state.geometry3dIntersections,
      geometry3dMeasurements: state.geometry3dMeasurements,
      geometry3dTransformResults: state.geometry3dTransformResults,
      geometry3dConstructions: state.geometry3dConstructions,
      geometry3dCircles: state.geometry3dCircles,
      geometry3dPolygons: state.geometry3dPolygons,
      geometry3dMacros: state.geometry3dMacros,
      geolabVersions: state.geolabVersions,
      geometry3dBezierSurfaces: state.geometry3dBezierSurfaces,
      geometry3dProtocol: state.geometry3dProtocol,
      geometry3dNurbsSurfaces: state.geometry3dNurbsSurfaces,
      tasks: state.tasks,
      examDuration: state.examDuration,
      examEndsAt: state.examEndsAt,
    };
  }

  async function ensureThreeDRenderer() {
    if (threeDRenderer) return threeDRenderer;
    if (threeDRendererPromise) return threeDRendererPromise;

    threeDRendererPromise = (async () => {
      try {
        const [{ createThreeDRenderer }, curves] = await Promise.all([
          import('../engines/three-d-renderer.js'),
          import('../engines/three-d-curves.js'),
        ]);
        threeDCurves = curves;
        threeDRenderer = createThreeDRenderer(surfaceWebglCanvas);
        interactionCanvas = surfaceWebglCanvas;
        surfaceCanvas.parentElement.classList.add('is-webgl-active');

        if (!webglLifecycleInstalled) {
          surfaceWebglCanvas.addEventListener('webglcontextlost', (event) => {
            event.preventDefault();
            threeDRenderer = null;
            threeDRendererPromise = null;
            interactionCanvas = surfaceCanvas;
            surfaceCanvas.parentElement.classList.remove('is-webgl-active');
            document.querySelector('#surface-status').textContent =
              `z = ${state.surfaceExpression} · Canvas-Fallback`;
            toast('Der WebGL-Kontext wurde unterbrochen; Canvas-Fallback aktiv.');
            scheduleSurfaceDraw();
          });
          surfaceWebglCanvas.addEventListener('webglcontextrestored', async () => {
            try {
              const renderer = await ensureThreeDRenderer();
              if (!renderer) return;
              updateThreeDRendererScene();
              scheduleSurfaceDraw();
              toast('Der WebGL-Kontext wurde wiederhergestellt.');
            } catch (error) {
              toast(`WebGL-Wiederherstellung fehlgeschlagen: ${error.message}`);
            }
          });
          webglLifecycleInstalled = true;
        }

        document.querySelector('#surface-status').textContent =
          `z = ${state.surfaceExpression} · Three.js / WebGL`;
        return threeDRenderer;
      } catch (error) {
        surfaceWebglCanvas.remove();
        document.querySelector('#surface-status').textContent =
          `z = ${state.surfaceExpression} · Canvas-Fallback`;
        toast(`GPU-3D-Engine nicht verfügbar; Canvas-Fallback aktiv: ${error.message}`);
        return null;
      }
    })();

    return threeDRendererPromise;
  }

  function initialize() {
    document.addEventListener('click', trackGeometry3DClick, true);
    document.querySelector('#geometry3d-undo').addEventListener('click', () => {
      const previous = geometry3dUndoStack.pop();
      if (!previous) return;
      geometry3dRedoStack.push(captureGeometry3D());
      applyGeometry3DSnapshot(previous);
    });
    document.querySelector('#geometry3d-redo').addEventListener('click', () => {
      const next = geometry3dRedoStack.pop();
      if (!next) return;
      geometry3dUndoStack.push(captureGeometry3D());
      applyGeometry3DSnapshot(next);
    });
    document.addEventListener('keydown', (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target?.matches('input, textarea, select, [contenteditable="true"]')) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' &&
          state.module === 'space3d' && target?.closest('#module-space3d')) {
        event.preventDefault();
        document.querySelector(event.shiftKey ? '#geometry3d-redo' : '#geometry3d-undo').click();
      }
    });
    document.querySelectorAll('.module-tab').forEach((tab) => {
      tab.addEventListener('click', () => switchModule(tab.dataset.module));
      tab.addEventListener('keydown', (event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const tabs = [...document.querySelectorAll('.module-tab')];
        const current = tabs.indexOf(tab);
        const nextIndex = event.key === 'Home' ? 0
          : event.key === 'End' ? tabs.length - 1
            : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        const next = tabs[nextIndex];
        next.focus();
        switchModule(next.dataset.module);
      });
    });
    document.querySelector('#surface-plot').addEventListener('click', updateSurfaceExpression);
    document.querySelector('#surface-expression').addEventListener('keydown', (event) => {
      if (event.key === 'Enter') updateSurfaceExpression();
    });
    document.querySelector('#surface-range').addEventListener('input', (event) => {
      state.surfaceRange = Number(event.target.value);
      document.querySelector('#surface-range-label').textContent = String(state.surfaceRange);
      updateThreeDRendererScene();
      scheduleSurfaceDraw();
    });
    document.querySelector('#surface-reset').addEventListener('click', () => {
      state.surfaceCamera = { azimuth: -0.65, elevation: 0.62, zoom: 1 };
      scheduleSurfaceDraw();
    });
    document.querySelector('#surface-export-png').addEventListener('click', () => {
      drawSurface();
      const exportCanvas = threeDRenderer?.canvas ?? surfaceCanvas;
      exportCanvas.toBlob((blob) => {
        if (!blob) {
          toast('PNG-Export konnte nicht erstellt werden.');
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'geolab-3d.png';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast('3D-Arbeitsfläche als PNG exportiert.');
      }, 'image/png');
    });
    document.querySelector('#surface-export-3d-json').addEventListener('click', () => {
      const documentData = {
        schemaVersion: 1,
        surfaceExpression: state.surfaceExpression,
        surfaceRange: state.surfaceRange,
        surfaceCamera: state.surfaceCamera,
        ...Object.fromEntries(geometry3dHistoryKeys.map((key) => [key, state[key]])),
      };
      downloadText('geolab-3d.json', JSON.stringify(documentData, null, 2), 'application/json;charset=utf-8');
      toast('3D-Arbeitsfläche als JSON exportiert.');
    });
    document.querySelector('#surface-import-3d-json').addEventListener('change', async (event) => {
      const [file] = event.target.files;
      if (!file) return;
      try {
        const imported = JSON.parse(await file.text());
        if (imported.schemaVersion !== 1) {
          throw new RangeError('Die Datei ist kein unterstütztes ZenithMath-3D-Dokument.');
        }
        restore(imported);
        toast('3D-Arbeitsfläche wurde geladen.');
      } catch (error) {
        toast(`3D-Datei konnte nicht geladen werden: ${error.message}`);
      } finally {
        event.target.value = '';
      }
    });
    document.querySelector('#surface-export-obj').addEventListener('click', () => {
      const chunks = ['# ZenithMath local 3D export'];
      let vertexOffset = 0;
      state.geometry3dSolids.forEach((solid, index) => {
        const mesh = solidMesh(solid);
        if (!mesh) return;
        chunks.push(`o ${solid.kind}-${index + 1}`);
        mesh.vertices.forEach((point) => chunks.push(`v ${point.x} ${point.y} ${point.z}`));
        mesh.faces.forEach((face) =>
          chunks.push(`f ${face.map((vertex) => vertex + vertexOffset + 1).join(' ')}`));
        vertexOffset += mesh.vertices.length;
      });
      if (vertexOffset === 0) {
        toast('Für den OBJ-Export wird mindestens ein Polyeder benötigt.');
        return;
      }
      downloadText('geolab-3d.obj', `${chunks.join('\n')}\n`, 'text/plain;charset=utf-8');
      toast('Polyedernetze als OBJ exportiert.');
    });
    document.querySelector('#surface-export-stl').addEventListener('click', async () => {
      const meshes = state.geometry3dSolids.map(solidMesh).filter(Boolean);
      if (!meshes.length) {
        toast('Für den STL-Export wird mindestens ein Körper benötigt.');
        return;
      }
      const { exportBinaryStl } = await import('../engines/three-d-formats.js');
      downloadBlob('geolab-3d.stl', exportBinaryStl(meshes));
      toast('3D-Körper als binäres STL exportiert.');
    });
    document.querySelector('#surface-export-ply').addEventListener('click', async () => {
      const meshes = state.geometry3dSolids.map(solidMesh).filter(Boolean);
      if (!meshes.length) {
        toast('Für den PLY-Export wird mindestens ein Körper benötigt.');
        return;
      }
      const { exportAsciiPly } = await import('../engines/three-d-formats.js');
      downloadBlob('geolab-3d.ply', exportAsciiPly(meshes));
      toast('3D-Körper als PLY exportiert.');
    });
    document.querySelector('#surface-export-gltf').addEventListener('click', async () => {
      const meshes = state.geometry3dSolids.map(solidMesh).filter(Boolean);
      if (!meshes.length) {
        toast('Für den GLB-Export wird mindestens ein Körper benötigt.');
        return;
      }
      try {
        const { exportGltf } = await import('../engines/three-d-formats.js');
        downloadBlob('geolab-3d.glb', await exportGltf(meshes));
        toast('3D-Körper als GLB exportiert.');
      } catch (error) {
        toast(`GLB-Export fehlgeschlagen: ${error.message}`);
      }
    });
    document.querySelector('#surface-import-mesh-button').addEventListener('click', () => {
      document.querySelector('#surface-import-3d-mesh').click();
    });
    document.querySelector('#surface-import-3d-mesh').addEventListener('change', async (event) => {
      const [file] = event.target.files;
      if (!file) return;
      try {
        const buffer = await file.arrayBuffer();
        const formats = await import('../engines/three-d-formats.js');
        let importedMeshes = [];
        if (/\.ply$/i.test(file.name)) importedMeshes = [await formats.parseAsciiOrBinaryPly(buffer)];
        else if (/\.stl$/i.test(file.name)) importedMeshes = [await formats.parseBinaryStl(buffer)];
        else if (/\.glb$/i.test(file.name) || /\.gltf$/i.test(file.name)) importedMeshes = await formats.parseGltf(buffer);
        else throw new RangeError('Unterstützt werden PLY, STL und GLB/GLTF.');
        importedMeshes.forEach((mesh) => {
          if (mesh.vertices.length > 100 || mesh.faces.length > 100) {
            throw new RangeError('Importierte Meshes sind auf 100 Eckpunkte und 100 Flächen begrenzt.');
          }
          const ids = mesh.vertices.map((vertex) => {
            const id = `point3d-${crypto.randomUUID()}`;
            state.geometry3dPoints.push({ id, ...normalizePoint3D(vertex), visible: true });
            return id;
          });
          state.geometry3dSolids.push({
            id: `solid3d-${crypto.randomUUID()}`,
            kind: 'polyhedron',
            points: ids,
            faces: mesh.faces,
            visible: true,
          });
        });
        renderGeometry3D();
        toast(`${importedMeshes.length} Mesh(es) importiert.`);
      } catch (error) {
        toast(`Mesh-Import fehlgeschlagen: ${error.message}`);
      } finally {
        event.target.value = '';
      }
    });
    setupSurfaceInput();
    setupGeometry3D();
    document.querySelectorAll('[data-geometry3d-preset]').forEach((button) => {
      button.addEventListener('click', () => {
        try {
          const preset = createThreeDPreset(button.dataset.geometry3dPreset);
          pushGeometry3DUndo(captureGeometry3D());
          state.geometry3dPoints = structuredClone(preset.points);
          state.geometry3dVectors = structuredClone(preset.vectors);
          state.geometry3dPlanes = structuredClone(preset.planes);
          state.geometry3dSolids = structuredClone(preset.solids);
          state.geometry3dNurbsSurfaces = structuredClone(preset.nurbsSurfaces);
          state.geometry3dLines = structuredClone(preset.lines);
          state.geometry3dIntersections = structuredClone(preset.intersections);
          if (button.dataset.geometry3dPreset === 'section') {
            state.geometry3dIntersections = [{
              id: 'preset-intersection-section',
              kind: 'plane-solid',
              first: preset.planes[0].id,
              second: preset.solids[0].id,
              visible: true,
            }];
          }
          state.geometry3dPolygons = [];
          state.geometry3dCircles = [];
          state.geometry3dConstructions = [];
          state.geometry3dMeasurements = [];
          state.geometry3dTransformResults = [];
          document.querySelectorAll('[data-geometry3d-preset]').forEach((item) =>
            item.classList.toggle('active', item === button));
          const selected = THREE_D_PRESETS.find((item) => item.id === button.dataset.geometry3dPreset);
          document.querySelector('#geometry3d-preset-status').textContent =
            `${selected.name} geladen`;
          renderGeometry3D();
          toast(`${selected.name} als Schnellstart geladen.`);
        } catch (error) {
          toast(error.message);
        }
      });
    });
    document.querySelector('#geometry3d-preset-clear').addEventListener('click', () => {
      const hasObjects = geometry3dHistoryKeys.some((key) =>
        Array.isArray(state[key]) && state[key].length > 0);
      if (!hasObjects) {
        toast('Die Arbeitsfläche ist bereits leer.');
        return;
      }
      pushGeometry3DUndo(captureGeometry3D());
      geometry3dHistoryKeys.forEach((key) => { state[key] = []; });
      state.geometry3dNurbsSurfaces = [];
      document.querySelectorAll('[data-geometry3d-preset]').forEach((item) =>
        item.classList.remove('active'));
      document.querySelector('#geometry3d-preset-status').textContent = 'Arbeitsfläche geleert';
      renderGeometry3D();
      toast('3D-Arbeitsfläche geleert.');
    });
    const refreshBooleanSolids = () => {
      ['geometry3d-bool-a', 'geometry3d-bool-b'].forEach((id) => {
        const select = document.querySelector(`#${id}`);
        const selected = select.value;
        select.replaceChildren();
        state.geometry3dSolids.forEach((solid, index) => {
          const option = document.createElement('option');
          option.value = solid.id;
          option.textContent = `K${index + 1}`;
          select.append(option);
        });
        if ([...select.options].some((option) => option.value === selected)) select.value = selected;
      });
    };
    refreshBooleanSolids();
    document.querySelector('#geometry3d-bool-apply').addEventListener('click', async () => {
      const first = state.geometry3dSolids.find((solid) =>
        solid.id === document.querySelector('#geometry3d-bool-a').value);
      const second = state.geometry3dSolids.find((solid) =>
        solid.id === document.querySelector('#geometry3d-bool-b').value);
      if (!first || !second || first.id === second.id) {
        toast('Wähle zwei verschiedene Körper.');
        return;
      }
      try {
        const { booleanSolidMeshes } = await import('../engines/three-d-csg.js');
        const result = booleanSolidMeshes(
          solidMesh(first),
          solidMesh(second),
          document.querySelector('#geometry3d-bool-operation').value,
        );
        const ids = result.vertices.map((vertex) => {
          const id = `point3d-${crypto.randomUUID()}`;
          state.geometry3dPoints.push({ id, ...vertex, visible: true });
          return id;
        });
        state.geometry3dSolids.push({
          id: `solid3d-${crypto.randomUUID()}`,
          kind: 'polyhedron',
          points: ids,
          faces: result.faces,
          visible: true,
        });
        refreshBooleanSolids();
        renderGeometry3D();
        toast('Boolesches 3D-Mesh wurde erzeugt.');
      } catch (error) {
        toast(`Mesh-Boole fehlgeschlagen: ${error.message}`);
      }
    });
    const refreshMacroList = () => {
      const select = document.querySelector('#geometry3d-macro-list');
      select.replaceChildren();
      state.geometry3dMacros.forEach((macro, index) => {
        const option = document.createElement('option');
        option.value = String(index);
        option.textContent = macro.name;
        select.append(option);
      });
    };
    refreshMacroList();
    document.querySelector('#geometry3d-bezier-add').addEventListener('click', async () => {
      const grid = Array.from({ length: 4 }, (_, row) =>
        Array.from({ length: 4 }, (_, column) => ({
          x: column - 1.5,
          y: row - 1.5,
          z: 2 * (row / 3) * (column / 3),
        })));
      const ids = grid.flat().map((point) => {
        const id = `point3d-${crypto.randomUUID()}`;
        state.geometry3dPoints.push({ id, ...point, visible: false });
        return id;
      });
      state.geometry3dBezierSurfaces.push({
        id: `bezier3d-${crypto.randomUUID()}`,
        pointIds: ids,
        visible: true,
      });
      renderGeometry3D();
      toast('4×4-Tensor-Bezierfläche erzeugt.');
    });
    document.querySelector('#geometry3d-nurbs-add').addEventListener('click', () => {
      const grid = Array.from({ length: 4 }, (_, row) =>
        Array.from({ length: 4 }, (_, column) => ({
          x: column - 1.5,
          y: row - 1.5,
          z: 1.2 + 1.2 * Math.sin(row * Math.PI / 3) * Math.cos(column * Math.PI / 3),
          w: 1,
        })));
      const ids = grid.flat().map((point) => {
        const id = `point3d-${crypto.randomUUID()}`;
        state.geometry3dPoints.push({ id, ...point, visible: false });
        return id;
      });
      state.geometry3dNurbsSurfaces.push({
        id: `nurbs3d-${crypto.randomUUID()}`,
        pointIds: ids,
        degree1: 3,
        degree2: 3,
        visible: true,
      });
      renderGeometry3D();
      toast('Parametrische 4×4-NURBS-Fläche erzeugt.');
    });
    document.querySelector('#geometry3d-nurbs-solid').addEventListener('click', async () => {
      if (!await ensureThreeDRenderer()) return;
      const surface = state.geometry3dNurbsSurfaces.at(-1);
      if (!surface) {
        toast('Erzeuge zuerst eine NURBS-Fläche.');
        return;
      }
      const controlPoints = surface.pointIds.map((id) =>
        state.geometry3dPoints.find((point) => point.id === id));
      if (controlPoints.length !== 16 || controlPoints.some((point) => !point)) {
        toast('Die NURBS-Steuerpunkte sind nicht vollständig.');
        return;
      }
      const grid = Array.from({ length: 4 }, (_, row) =>
        controlPoints.slice(row * 4, row * 4 + 4));
      const definition = threeDCurves.createNurbsSurface(grid, 3, 3);
      const mesh = threeDCurves.sampleNurbsSurface(definition, 6, 6);
      const ids = mesh.vertices.map((vertex) => {
        const id = `point3d-${crypto.randomUUID()}`;
        state.geometry3dPoints.push({ id, ...normalizePoint3D(vertex), visible: true });
        return id;
      });
      const faces = mesh.indices.map((face) => face.map((index) => index));
      state.geometry3dSolids.push({
        id: `solid3d-${crypto.randomUUID()}`,
        kind: 'polyhedron',
        points: ids,
        faces,
        visible: true,
      });
      renderGeometry3D();
      toast('NURBS-Fläche wurde in ein trianguliertes 3D-Mesh umgewandelt.');
    });
    document.querySelector('#geometry3d-macro-save').addEventListener('click', () => {
      const name = document.querySelector('#geometry3d-macro-name').value.trim().slice(0, 80);
      if (!name) {
        toast('Ein Makroname ist erforderlich.');
        return;
      }
      const snapshot = Object.fromEntries(geometry3dHistoryKeys.map((key) =>
        [key, structuredClone(state[key])]));
      state.geometry3dMacros.unshift({ id: crypto.randomUUID(), name, snapshot });
      state.geometry3dMacros = state.geometry3dMacros.slice(0, 50);
      refreshMacroList();
      localStorage.setItem('geolab-3d-macros', JSON.stringify(state.geometry3dMacros));
      toast(`Makro „${name}“ gespeichert.`);
    });
    document.querySelector('#geometry3d-macro-run').addEventListener('click', () => {
      const index = Number(document.querySelector('#geometry3d-macro-list').value);
      const macro = state.geometry3dMacros[index];
      if (!macro?.snapshot) {
        toast('Wähle ein gespeichertes Makro.');
        return;
      }
      geometry3dHistoryKeys.forEach((key) => {
        state[key] = structuredClone(macro.snapshot[key] ?? []);
      });
      renderGeometry3D();
      toast(`Makro „${macro.name}“ ausgeführt.`);
    });
    try {
      const savedMacros = JSON.parse(localStorage.getItem('geolab-3d-macros'));
      if (Array.isArray(savedMacros)) {
        state.geometry3dMacros = savedMacros.slice(0, 50);
        refreshMacroList();
      }
    } catch {
      state.geometry3dMacros = [];
    }

    let collaborationClient = null;
    const collaborationStatus = document.querySelector('#geolab-collaboration-status');
    window.addEventListener('geolab-collaboration-state', (event) => {
      if (event.detail?.state === 'reconnecting') {
        collaborationStatus.textContent = 'Live-Verbindung unterbrochen · Wiederverbinden…';
      } else if (event.detail?.state === 'connected') {
        collaborationStatus.textContent = `Live-Verbindung wiederhergestellt · Raum „${event.detail.roomId}“.`;
      }
    });
    const roomInput = document.querySelector('#geolab-room-id');
    roomInput.value = localStorage.getItem('geolab-room-id') || 'geolab-main';
    document.querySelector('#geolab-auth-login').addEventListener('click', () => {
      window.location.assign(`${getBackendBaseUrl()}/api/classroom/auth/login`);
    });
    const refreshVersions = () => {
      const select = document.querySelector('#geolab-version-list');
      select.replaceChildren();
      state.geolabVersions.forEach((version, index) => {
        const option = document.createElement('option');
        option.value = String(index);
        option.textContent = `${version.createdAt} · ${version.label}`;
        select.append(option);
      });
    };
    refreshVersions();
    document.querySelector('#geolab-version-save').addEventListener('click', () => {
      state.geolabVersions.unshift({
        id: crypto.randomUUID(),
        label: `v${state.geolabVersions.length + 1}`,
        createdAt: new Date().toLocaleString(),
        document: serialize(),
      });
      state.geolabVersions = state.geolabVersions.slice(0, 50);
      refreshVersions();
      localStorage.setItem('geolab-versions', JSON.stringify(state.geolabVersions));
      collaborationStatus.textContent = 'Lokale Version wurde gespeichert.';
    });
    try {
      const savedVersions = JSON.parse(localStorage.getItem('geolab-versions'));
      if (Array.isArray(savedVersions)) {
        state.geolabVersions = savedVersions.slice(0, 50);
        refreshVersions();
      }
    } catch {
      state.geolabVersions = [];
    }
    document.querySelector('#geolab-version-restore').addEventListener('click', () => {
      const version = state.geolabVersions[Number(document.querySelector('#geolab-version-list').value)];
      if (!version?.document) {
        toast('Wähle eine gespeicherte Version.');
        return;
      }
      restore(version.document);
      collaborationStatus.textContent = `Version ${version.label} wurde geladen.`;
    });
    document.querySelector('#geolab-protocol-export').addEventListener('click', () => {
      const protocol = {
        schemaVersion: 1,
        createdAt: new Date().toISOString(),
        entries: [
          ...state.geometry3dPoints.map((point, index) => ({
            step: index + 1,
            type: 'point',
            name: `P${index + 1}`,
            coordinates: { x: point.x, y: point.y, z: point.z },
          })),
          ...state.geometry3dLines.map((line) => ({
            step: state.geometry3dProtocol.length + 1,
            type: 'line',
            from: line.from,
            to: line.to,
          })),
          ...state.geometry3dPlanes.map((plane) => ({
            step: state.geometry3dProtocol.length + 2,
            type: 'plane',
            points: plane.points,
          })),
          ...state.geometry3dSolids.map((solid) => ({
            step: state.geometry3dProtocol.length + 3,
            type: solid.kind,
            points: solid.points,
            faces: solid.faces ?? [],
          })),
        ],
      };
      downloadText('geolab-konstruktionsprotokoll.json', JSON.stringify(protocol, null, 2), 'application/json;charset=utf-8');
      collaborationStatus.textContent = 'Konstruktionsprotokoll wurde exportiert.';
    });
    document.querySelector('#geolab-room-connect').addEventListener('click', async () => {
      const roomId = roomInput.value.trim();
      if (!/^[a-zA-Z0-9_-]{1,80}$/.test(roomId)) {
        toast('Die Raum-ID darf nur Buchstaben, Zahlen, _ und - enthalten.');
        return;
      }
      try {
        const { createCollaborationClient } = await import('../engines/geolab-collaboration.js');
        collaborationClient?.close();
        collaborationClient = createCollaborationClient({
          baseUrl: getBackendBaseUrl(),
          roomId,
          onRemote: (record) => {
            if (record.document) {
              restore(record.document);
              collaborationStatus.textContent = `Live-Stand Revision ${record.revision ?? 1} geladen.`;
            }
          },
        });
        const access = await collaborationClient.access(
          document.querySelector('#geolab-user-name').value,
          document.querySelector('#geolab-user-role').value,
        );
        const record = await collaborationClient.load();
        collaborationClient.connect();
        localStorage.setItem('geolab-room-id', roomId);
        if (record?.document) restore(record.document);
        const accountLabel = collaborationClient.getAccountId()
          ? ` · Konto-ID: ${collaborationClient.getAccountId()}`
          : '';
        collaborationStatus.textContent = record
          ? `Raum „${roomId}“ verbunden · Revision ${record.revision}${accountLabel}.`
          : `Raum „${roomId}“ verbunden · Rolle: ${access.role} · Noch leer${accountLabel}.`;
      } catch (error) {
        collaborationStatus.textContent = `Verbindung fehlgeschlagen: ${error.message}`;
        toast(error.message);
      }
    });
    document.querySelector('#geolab-room-save').addEventListener('click', async () => {
      if (!collaborationClient) {
        toast('Verbinde zuerst einen ZenithMath-Raum.');
        return;
      }
      try {
        const record = await collaborationClient.save(serialize());
        collaborationStatus.textContent = `Synchronisiert · Revision ${record.revision}.`;
      } catch (error) {
        collaborationStatus.textContent = `Synchronisierung fehlgeschlagen: ${error.message}`;
        toast(error.message);
      }
    });
    document.querySelector('#geolab-lock-object').addEventListener('click', async () => {
      if (!collaborationClient) {
        toast('Verbinde zuerst einen ZenithMath-Raum.');
        return;
      }
      const selected = state.geometry3dSelected;
      if (!selected?.id) {
        toast('Wähle zuerst ein 3D-Objekt.');
        return;
      }
      try {
        const result = await collaborationClient.lock(selected.id);
        collaborationStatus.textContent = `Objekt gesperrt bis ${new Date(result.lock.expiresAt).toLocaleTimeString()}.`;
      } catch (error) {
        collaborationStatus.textContent = error.message;
        toast(error.message);
      }
    });
    document.querySelector('#geolab-unlock-object').addEventListener('click', async () => {
      if (!collaborationClient) {
        toast('Verbinde zuerst einen ZenithMath-Raum.');
        return;
      }
      const selected = state.geometry3dSelected;
      if (!selected?.id) {
        toast('Wähle zuerst ein 3D-Objekt.');
        return;
      }
      try {
        await collaborationClient.unlock(selected.id);
        collaborationStatus.textContent = 'Objekt-Sperre wurde gelöst.';
      } catch (error) {
        collaborationStatus.textContent = error.message;
        toast(error.message);
      }
    });
    document.querySelector('#geolab-set-role').addEventListener('click', async () => {
      if (!collaborationClient) {
        toast('Verbinde zuerst einen ZenithMath-Raum.');
        return;
      }
      const name = document.querySelector('#geolab-target-user').value.trim();
      if (!name) {
        toast('OIDC-Konto-ID oder Nutzername für Rechteänderung fehlt.');
        return;
      }
      try {
        const role = document.querySelector('#geolab-user-role').value;
        const result = await collaborationClient.setPermission(name, role);
        collaborationStatus.textContent = `Rechte für ${result.accountId ?? result.name}: ${result.role}.`;
      } catch (error) {
        collaborationStatus.textContent = error.message;
        toast(error.message);
      }
    });
    updateGeometry3DHistoryButtons();
    setupVector3D();
    setupAdvanced3D();
    setupCas();
    setupSpreadsheet();
    setupScript();
    setupClassroom();
    surfaceObserver = new ResizeObserver(scheduleSurfaceDraw);
    surfaceObserver.observe(surfaceCanvas.parentElement);
    sectionObserver = new ResizeObserver(() => renderGeometry3D());
    sectionObserver.observe(document.querySelector('#geometry3d-section-canvas').parentElement);
    document.querySelectorAll('.geometry3d-view-grid canvas').forEach((canvas) =>
      sectionObserver.observe(canvas.parentElement));
    renderSheet();
    renderTasks();
  }

  function updateSurfaceExpression() {
    try {
      const expression = document.querySelector('#surface-expression').value.trim().replace(/\by\b/g, 'a');
      surfaceFunction = compileExpression(expression);
      state.surfaceExpression = document.querySelector('#surface-expression').value.trim();
      document.querySelector('#surface-status').textContent =
        `z = ${state.surfaceExpression}${threeDRenderer ? ' · Three.js / WebGL' : ''}`;
      document.querySelector('#surface-expression').setAttribute('aria-invalid', 'false');
      updateThreeDRendererScene();
      scheduleSurfaceDraw();
    } catch (error) {
      document.querySelector('#surface-expression').setAttribute('aria-invalid', 'true');
      document.querySelector('#surface-status').textContent = error.message;
      toast(`3D-Funktion ungültig: ${error.message}`);
    }
  }

  function projectPoint(x, y, z, width, height) {
    return projectPoint3D({ x, y, z }, state.surfaceCamera, state.surfaceRange, width, height);
  }

  function inverseScreenToWorld(screenX, screenY, z, width, height) {
    if (threeDRenderer) {
      const gpuPoint = threeDRenderer.unprojectPoint(screenX, screenY, z);
      if (gpuPoint) return gpuPoint;
    }
    const camera = state.surfaceCamera;
    const scale = Math.min(width, height) / (state.surfaceRange * 2.5) * camera.zoom;
    const rotatedX = (screenX - width / 2) / scale;
    const vertical = (height / 2 - screenY) / scale;
    const sine = Math.sin(camera.elevation);
    const rotatedY = Math.abs(sine) > 1e-6
      ? (vertical - z * Math.cos(camera.elevation)) / sine
      : 0;
    return {
      x: rotatedX * Math.cos(camera.azimuth) + rotatedY * Math.sin(camera.azimuth),
      y: -rotatedX * Math.sin(camera.azimuth) + rotatedY * Math.cos(camera.azimuth),
      z,
    };
  }

  function projectedPointAt(screenX, screenY, width, height) {
    let nearest = null;
    let distance = 10;
    state.geometry3dPoints.forEach((point) => {
      const projected = threeDRenderer
        ? threeDRenderer.project(point)
        : projectPoint(point.x, point.y, point.z, width, height);
      const currentDistance = Math.hypot(projected.x - screenX, projected.y - screenY);
      if (currentDistance < distance) {
        nearest = point;
        distance = currentDistance;
      }
    });
    return nearest;
  }

  function refreshTransformTargets(sourcePoint) {
    state.geometry3dTransformResults.forEach((result) => {
      if (result.sourceKind === 'point' && result.source === sourcePoint.id) {
        const transformed = transformSourcePoint(sourcePoint, result.kind, result.params);
        const target = state.geometry3dPoints.find((point) => point.id === result.targetPointIds[0]);
        if (target) Object.assign(target, transformed);
      } else if (result.sourceKind === 'solid') {
        const solid = state.geometry3dSolids.find((entry) => entry.id === result.source);
        if (!solid?.points.includes(sourcePoint.id)) return;
        const sourcePoints = solid.points.map((id) =>
          state.geometry3dPoints.find((point) => point.id === id));
        if (sourcePoints.some((point) => !point)) return;
        sourcePoints.forEach((source, index) => {
          const transformed = transformSourcePoint(source, result.kind, result.params);
          const target = state.geometry3dPoints.find((point) =>
            point.id === result.targetPointIds[index]);
          if (target) Object.assign(target, transformed);
        });
      }
    });
  }

  function setGeometry3DMode(mode) {
    geometry3dMode = mode;
    geometry3dPendingPoints = [];
    document.querySelectorAll('[data-geometry3d-mode]').forEach((button) => {
      button.classList.toggle('active', button.dataset.geometry3dMode === mode);
    });
    interactionCanvas.classList.toggle('geometry3d-point-mode', mode === 'point');
    interactionCanvas.classList.toggle('geometry3d-line-mode', mode === 'line');
    interactionCanvas.classList.toggle('geometry3d-plane-mode', mode === 'plane');
    interactionCanvas.classList.toggle('geometry3d-body-mode', mode === 'body');
    interactionCanvas.classList.toggle('geometry3d-circle-mode', mode === 'circle');
    interactionCanvas.classList.toggle('geometry3d-polygon-mode', mode === 'polygon');
    const hint = mode === 'select'
      ? 'Punkt ziehen · Shift + Ziehen = z · Leerfläche dreht'
      : mode === 'point'
        ? 'Klicke die Arbeitsfläche, um einen Punkt bei z = 0 zu setzen.'
        : mode === 'line'
          ? 'Wähle zwei Punkte für eine 3D-Linie.'
          : mode === 'plane'
            ? 'Wähle drei Punkte für eine 3D-Ebene.'
              : mode === 'body'
                ? 'Wähle die benötigten Punkte für den ausgewählten Körper.'
                : mode === 'circle'
                  ? 'Wähle drei Punkte für einen 3D-Kreis.'
                  : 'Wähle drei Punkte für einen 3D-Kreis.';
    document.querySelector('.surface-hint').innerHTML = `${hint} <span>·</span> Mausrad zum Zoomen`;
  }

  function cross(u, v) {
    return {
      x: u.y * v.z - u.z * v.y,
      y: u.z * v.x - u.x * v.z,
      z: u.x * v.y - u.y * v.x,
    };
  }

  function dot(u, v) {
    return u.x * v.x + u.y * v.y + u.z * v.z;
  }

  function validateSolidPoints(kind, points) {
    const [a, b, c, d, e] = points;
    const subtract = (from, to) => ({ x: to.x - from.x, y: to.y - from.y, z: to.z - from.z });
    if (kind === 'cube' || kind === 'cuboid') {
      const u = subtract(a, b);
      const v = subtract(a, c);
      const w = subtract(a, d);
      if (Math.abs(dot(u, v)) > 1e-8 || Math.abs(dot(u, w)) > 1e-8 || Math.abs(dot(v, w)) > 1e-8) {
        return 'Quader/Würfel brauchen drei paarweise senkrechte Kanten.';
      }
      if (kind === 'cube') {
        const lengths = [Math.hypot(u.x, u.y, u.z), Math.hypot(v.x, v.y, v.z), Math.hypot(w.x, w.y, w.z)];
        if (Math.abs(lengths[0] - lengths[1]) > 1e-8 || Math.abs(lengths[0] - lengths[2]) > 1e-8) {
          return 'Ein Würfel braucht drei gleich lange senkrechte Kanten.';
        }
      }
      return '';
    }
    if (kind === 'pyramid' || kind === 'prism') {
      const baseNormal = cross(subtract(a, b), subtract(a, c));
      if (Math.hypot(baseNormal.x, baseNormal.y, baseNormal.z) < 1e-10) {
        return 'Die vier Basispunkte müssen eine Ebene aufspannen.';
      }
      if (kind === 'pyramid') {
        if (Math.abs(dot(baseNormal, subtract(a, e))) < 1e-10) {
          return 'Die Spitze darf nicht in der Basisebene liegen.';
        }
      } else if (Math.hypot(...Object.values(subtract(a, e))) < 1e-10) {
        return 'Der Höhenpunkt muss vom Basispunkt verschieden sein.';
      }
      return '';
    }
    if (kind === 'cylinder' || kind === 'cone') {
      const radius = Math.hypot(...Object.values(subtract(a, b)));
      const axis = subtract(a, c);
      if (radius < 1e-10 || Math.hypot(...Object.values(axis)) < 1e-10) {
        return 'Zylinder/Kegel brauchen einen positiven Radius und eine Achse.';
      }
      return '';
    }
    if (kind === 'sphere') {
      if (Math.hypot(...Object.values(subtract(a, b))) < 1e-10) {
        return 'Die Kugel braucht einen positiven Radius.';
      }
      return '';
    }
    return 'Unbekannter Körpertyp.';
  }

  function threePointCircleData(points) {
    const [a, b, c] = points;
    const u = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
    const v = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z };
    const normal = cross(u, v);
    if (Math.hypot(normal.x, normal.y, normal.z) < 1e-10) return null;
    const uu = dot(u, u);
    const uv = dot(u, v);
    const vv = dot(v, v);
    const determinant = uu * vv - uv * uv;
    if (Math.abs(determinant) < 1e-10) return null;
    const alpha = (uu * vv / 2 - uv * vv / 2) / determinant;
    const beta = (vv * uu / 2 - uv * uu / 2) / determinant;
    const center = {
      x: a.x + alpha * u.x + beta * v.x,
      y: a.y + alpha * u.y + beta * v.y,
      z: a.z + alpha * u.z + beta * v.z,
    };
    const radius = Math.hypot(center.x - a.x, center.y - a.y, center.z - a.z);
    return { center, radius, normal };
  }

  function solidPointRequirement(kind) {
    return kind === 'pyramid' || kind === 'prism' ? 5 :
      kind === 'cylinder' || kind === 'cone' ? 3 :
        kind === 'sphere' ? 2 : 4;
  }

  function solidMesh(solid) {
    const sourcePoints = solid.points.map((id) =>
      state.geometry3dPoints.find((point) => point.id === id));
    if (sourcePoints.some((point) => !point)) return null;
    if (solid.kind === 'polyhedron') {
      const vertices = sourcePoints;
      const faces = solid.faces;
      return meshFromFaces(vertices, faces);
    }
    if (solid.kind === 'cube' || solid.kind === 'cuboid') {
      const [a, b, c, d] = sourcePoints;
      const u = subtractVector3D(b, a);
      const v = subtractVector3D(c, a);
      const w = subtractVector3D(d, a);
      const vertices = [
        a,
        addVector3D(a, u),
        addVector3D(addVector3D(a, u), v),
        addVector3D(a, v),
        addVector3D(a, w),
        addVector3D(addVector3D(a, u), w),
        addVector3D(addVector3D(addVector3D(a, u), v), w),
        addVector3D(addVector3D(a, v), w),
      ];
      return {
        vertices,
        faces: [[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]],
        edges: [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]],
      };
    }
    if (solid.kind === 'pyramid') {
      return {
        vertices: sourcePoints,
        faces: [[0,1,2,3],[0,1,4],[1,2,4],[2,3,4],[3,0,4]],
        edges: [[0,1],[1,2],[2,3],[3,0],[0,4],[1,4],[2,4],[3,4]],
      };
    }
    if (solid.kind === 'prism') {
      const [a, b, c, d, heightPoint] = sourcePoints;
      const height = subtractVector3D(heightPoint, a);
      const vertices = [a, b, c, d, ...[a, b, c, d].map((point) =>
        addVector3D(point, height))];
      return {
        vertices,
        faces: [[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]],
        edges: [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]],
      };
    }
    if (solid.kind === 'cylinder' || solid.kind === 'cone') {
      const [base, radiusPoint, top] = sourcePoints;
      const axis = subtractVector3D(top, base);
      const axisLength = Math.hypot(axis.x, axis.y, axis.z);
      const radius = distance3D(base, radiusPoint);
      if (axisLength < 1e-10 || radius < 1e-10) return null;
      const normal = { x: axis.x / axisLength, y: axis.y / axisLength, z: axis.z / axisLength };
      const reference = Math.abs(normal.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
      const first = cross(normal, reference);
      const firstLength = Math.hypot(first.x, first.y, first.z);
      const u = { x: first.x / firstLength, y: first.y / firstLength, z: first.z / firstLength };
      const v = cross(normal, u);
      const segments = 32;
      const bottom = Array.from({ length: segments }, (_, index) => {
        const angle = index * Math.PI * 2 / segments;
        return {
          x: base.x + radius * (u.x * Math.cos(angle) + v.x * Math.sin(angle)),
          y: base.y + radius * (u.y * Math.cos(angle) + v.y * Math.sin(angle)),
          z: base.z + radius * (u.z * Math.cos(angle) + v.z * Math.sin(angle)),
        };
      });
      if (solid.kind === 'cylinder') {
        const topRing = bottom.map((point) => addVector3D(point, axis));
        const vertices = [...bottom, ...topRing];
        const faces = [
          Array.from({ length: segments }, (_, index) => segments - index - 1),
          Array.from({ length: segments }, (_, index) => segments + index),
          ...Array.from({ length: segments }, (_, index) => [
            index, (index + 1) % segments,
            segments + (index + 1) % segments, segments + index,
          ]),
        ];
        return meshFromFaces(vertices, faces);
      }
      const vertices = [...bottom, top];
      const faces = [
        Array.from({ length: segments }, (_, index) => segments - index - 1),
        ...Array.from({ length: segments }, (_, index) =>
          [index, (index + 1) % segments, segments]),
      ];
      return meshFromFaces(vertices, faces);
    }
    if (solid.kind === 'sphere') {
      const [center, radiusPoint] = sourcePoints;
      const radius = distance3D(center, radiusPoint);
      if (radius < 1e-10) return null;
      const longitudes = 24;
      const latitudes = 12;
      const vertices = [{ x: center.x, y: center.y, z: center.z + radius }];
      for (let ring = 1; ring < latitudes; ring++) {
        const phi = ring * Math.PI / latitudes;
        for (let index = 0; index < longitudes; index++) {
          const theta = index * Math.PI * 2 / longitudes;
          vertices.push({
            x: center.x + radius * Math.sin(phi) * Math.cos(theta),
            y: center.y + radius * Math.sin(phi) * Math.sin(theta),
            z: center.z + radius * Math.cos(phi),
          });
        }
      }
      const south = vertices.length;
      vertices.push({ x: center.x, y: center.y, z: center.z - radius });
      const faces = [];
      for (let index = 0; index < longitudes; index++) {
        faces.push([0, 1 + index, 1 + (index + 1) % longitudes]);
      }
      for (let ring = 0; ring < latitudes - 2; ring++) {
        const current = 1 + ring * longitudes;
        const next = current + longitudes;
        for (let index = 0; index < longitudes; index++) {
          const following = (index + 1) % longitudes;
          faces.push([current + index, next + index, next + following, current + following]);
        }
      }
      const lastRing = 1 + (latitudes - 2) * longitudes;
      for (let index = 0; index < longitudes; index++) {
        faces.push([lastRing + index, south, lastRing + (index + 1) % longitudes]);
      }
      return meshFromFaces(vertices, faces);
    }
    return null;
  }

  function meshFromFaces(vertices, faces) {
    const edgeKeys = new Set();
    faces.forEach((face) => face.forEach((vertex, index) => {
      const next = face[(index + 1) % face.length];
      edgeKeys.add(vertex < next ? `${vertex}:${next}` : `${next}:${vertex}`);
    }));
    const edges = [...edgeKeys].map((edge) => edge.split(':').map(Number));
    return { vertices, faces, edges };
  }

  function sphereData(solid) {
    if (solid?.kind !== 'sphere') return null;
    const center = state.geometry3dPoints.find((point) => point.id === solid.points[0]);
    const edge = state.geometry3dPoints.find((point) => point.id === solid.points[1]);
    if (!center || !edge) return null;
    return { center, radius: distance3D(center, edge) };
  }

  function circleData(circle) {
    if (circle.points) {
      const points = circle.points.map((id) =>
        state.geometry3dPoints.find((point) => point.id === id));
      return points.every(Boolean) ? threePointCircleData(points) : null;
    }
    const section = intersectionGeometry('sphere-plane', circle.sphere, circle.plane);
    return section && {
      center: section.point,
      radius: section.radius,
      normal: section.normal,
    };
  }

  function lineData(id) {
    const line = state.geometry3dLines.find((item) => item.id === id);
    if (!line) return null;
    const from = state.geometry3dPoints.find((point) => point.id === line.from);
    const to = state.geometry3dPoints.find((point) => point.id === line.to);
    return from && to ? { from, to, direction: { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z } } : null;
  }

  function planeData(id) {
    const plane = state.geometry3dPlanes.find((item) => item.id === id);
    if (!plane) return null;
    const points = plane.points.map((pointId) =>
      state.geometry3dPoints.find((point) => point.id === pointId));
    if (points.some((point) => !point)) return null;
    const [a, b, c] = points;
    const normal = cross(
      { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z },
      { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z },
    );
    const length = Math.hypot(normal.x, normal.y, normal.z);
    if (length < 1e-10) return null;
    return { a, normal, constant: dot(normal, a), normalLengthSquared: length * length };
  }

  function constructionGeometry(construction) {
    const through = state.geometry3dPoints.find((point) => point.id === construction.through);
    if (!through) return null;
    if (construction.kind === 'tangent-line-circle') {
      const circle = state.geometry3dCircles.find((item) => item.id === construction.reference);
      const directionPoint = state.geometry3dPoints.find((point) => point.id === construction.direction);
      if (!circle || !directionPoint) return null;
      const geometry = intersectionGeometry('sphere-plane', circle.sphere, circle.plane);
      if (!geometry) return null;
      const radial = {
        x: through.x - geometry.point.x,
        y: through.y - geometry.point.y,
        z: through.z - geometry.point.z,
      };
      const radialLength = Math.hypot(radial.x, radial.y, radial.z);
      if (Math.abs(radialLength - geometry.radius) > 1e-6) return null;
      const candidate = {
        x: directionPoint.x - through.x,
        y: directionPoint.y - through.y,
        z: directionPoint.z - through.z,
      };
      const normalProjection = dot(candidate, geometry.normal);
      const radialProjection = dot(candidate, radial) / (radialLength * radialLength);
      const tangentDirection = {
        x: candidate.x - geometry.normal.x * normalProjection - radial.x * radialProjection,
        y: candidate.y - geometry.normal.y * normalProjection - radial.y * radialProjection,
        z: candidate.z - geometry.normal.z * normalProjection - radial.z * radialProjection,
      };
      const tangentLength = Math.hypot(tangentDirection.x, tangentDirection.y, tangentDirection.z);
      if (tangentLength < 1e-10) return null;
      return {
        kind: 'line',
        from: through,
        to: {
          x: through.x + tangentDirection.x / tangentLength,
          y: through.y + tangentDirection.y / tangentLength,
          z: through.z + tangentDirection.z / tangentLength,
        },
      };
    }
    if (construction.kind === 'tangent-line-sphere') {
      const sphere = state.geometry3dSolids.find((solid) =>
        solid.id === construction.reference && solid.kind === 'sphere');
      const directionPoint = state.geometry3dPoints.find((point) => point.id === construction.direction);
      if (!sphere || !directionPoint) return null;
      const center = state.geometry3dPoints.find((point) => point.id === sphere.points[0]);
      const radiusPoint = state.geometry3dPoints.find((point) => point.id === sphere.points[1]);
      if (!center || !radiusPoint) return null;
      const radius = Math.hypot(
        radiusPoint.x - center.x,
        radiusPoint.y - center.y,
        radiusPoint.z - center.z,
      );
      const radial = {
        x: through.x - center.x,
        y: through.y - center.y,
        z: through.z - center.z,
      };
      const radialLength = Math.hypot(radial.x, radial.y, radial.z);
      if (radius < 1e-10 || Math.abs(radialLength - radius) > 1e-6) return null;
      const candidate = {
        x: directionPoint.x - through.x,
        y: directionPoint.y - through.y,
        z: directionPoint.z - through.z,
      };
      const projection = dot(candidate, radial) / (radialLength * radialLength);
      const tangentDirection = {
        x: candidate.x - radial.x * projection,
        y: candidate.y - radial.y * projection,
        z: candidate.z - radial.z * projection,
      };
      const tangentLength = Math.hypot(tangentDirection.x, tangentDirection.y, tangentDirection.z);
      if (tangentLength < 1e-10) return null;
      return {
        kind: 'line',
        from: through,
        to: {
          x: through.x + tangentDirection.x / tangentLength,
          y: through.y + tangentDirection.y / tangentLength,
          z: through.z + tangentDirection.z / tangentLength,
        },
      };
    }
    if (construction.kind === 'tangent-plane') {
      const sphere = state.geometry3dSolids.find((solid) =>
        solid.id === construction.reference && solid.kind === 'sphere');
      if (!sphere) return null;
      const center = state.geometry3dPoints.find((point) => point.id === sphere.points[0]);
      const radiusPoint = state.geometry3dPoints.find((point) => point.id === sphere.points[1]);
      if (!center || !radiusPoint) return null;
      const radius = Math.hypot(
        radiusPoint.x - center.x,
        radiusPoint.y - center.y,
        radiusPoint.z - center.z,
      );
      const radial = {
        x: through.x - center.x,
        y: through.y - center.y,
        z: through.z - center.z,
      };
      const distance = Math.hypot(radial.x, radial.y, radial.z);
      if (radius < 1e-10 || Math.abs(distance - radius) > 1e-6) return null;
      return { kind: 'plane', through, normal: radial };
    }
    if (construction.kind === 'normal-line') {
      const plane = planeData(construction.reference);
      if (!plane) return null;
      const direction = plane.normal;
      const length = Math.hypot(direction.x, direction.y, direction.z);
      if (length < 1e-10) return null;
      return {
        kind: 'line',
        from: through,
        to: {
          x: through.x + direction.x / length,
          y: through.y + direction.y / length,
          z: through.z + direction.z / length,
        },
      };
    }
    if (construction.kind === 'parallel-line' || construction.kind === 'perpendicular-line') {
      const line = lineData(construction.reference);
      if (!line) return null;
      let direction = { ...line.direction };
      const length = Math.hypot(direction.x, direction.y, direction.z);
      if (length < 1e-10) return null;
      direction = { x: direction.x / length, y: direction.y / length, z: direction.z / length };
      if (construction.kind === 'perpendicular-line') {
        const reference = Math.abs(direction.z) < .9
          ? { x: 0, y: 0, z: 1 }
          : { x: 1, y: 0, z: 0 };
        direction = cross(direction, reference);
        const perpendicularLength = Math.hypot(direction.x, direction.y, direction.z);
        if (perpendicularLength < 1e-10) return null;
        direction = {
          x: direction.x / perpendicularLength,
          y: direction.y / perpendicularLength,
          z: direction.z / perpendicularLength,
        };
      }
      return {
        kind: 'line',
        from: through,
        to: {
          x: through.x + direction.x,
          y: through.y + direction.y,
          z: through.z + direction.z,
        },
      };
    }
    const plane = planeData(construction.reference);
    if (!plane) return null;
    let normal = { ...plane.normal };
    const normalLength = Math.hypot(normal.x, normal.y, normal.z);
    if (normalLength < 1e-10) return null;
    normal = { x: normal.x / normalLength, y: normal.y / normalLength, z: normal.z / normalLength };
    if (construction.kind === 'perpendicular-plane') {
      const reference = Math.abs(normal.z) < .9
        ? { x: 0, y: 0, z: 1 }
        : { x: 1, y: 0, z: 0 };
      normal = cross(normal, reference);
      const perpendicularLength = Math.hypot(normal.x, normal.y, normal.z);
      if (perpendicularLength < 1e-10) return null;
      normal = {
        x: normal.x / perpendicularLength,
        y: normal.y / perpendicularLength,
        z: normal.z / perpendicularLength,
      };
    }
    return {
      kind: 'plane',
      through,
      normal,
    };
  }

  function intersectionGeometry(kind, first, second) {
    if (kind === 'sphere-plane') {
      const sphere = state.geometry3dSolids.find((solid) =>
        solid.id === first && solid.kind === 'sphere');
      const plane = planeData(second);
      if (!sphere || !plane) return null;
      const center = state.geometry3dPoints.find((point) => point.id === sphere.points[0]);
      const radiusPoint = state.geometry3dPoints.find((point) => point.id === sphere.points[1]);
      if (!center || !radiusPoint) return null;
      const radius = Math.hypot(
        radiusPoint.x - center.x,
        radiusPoint.y - center.y,
        radiusPoint.z - center.z,
      );
      const normalLength = Math.hypot(plane.normal.x, plane.normal.y, plane.normal.z);
      const distance = Math.abs(dot(plane.normal, center) - plane.constant) / normalLength;
      if (distance > radius + 1e-8) return null;
      const circleRadius = Math.sqrt(Math.max(0, radius * radius - distance * distance));
      const normalUnit = {
        x: plane.normal.x / normalLength,
        y: plane.normal.y / normalLength,
        z: plane.normal.z / normalLength,
      };
      const signedDistance = (dot(plane.normal, center) - plane.constant) / normalLength;
      const circleCenter = {
        x: center.x - normalUnit.x * signedDistance,
        y: center.y - normalUnit.y * signedDistance,
        z: center.z - normalUnit.z * signedDistance,
      };
      return { kind, point: circleCenter, radius: circleRadius, normal: normalUnit };
    }
    if (kind === 'sphere-sphere') {
      const firstSphere = sphereData(state.geometry3dSolids.find((solid) => solid.id === first));
      const secondSphere = sphereData(state.geometry3dSolids.find((solid) => solid.id === second));
      const intersection = firstSphere && secondSphere
        ? sphereSphereIntersection(firstSphere, secondSphere)
        : null;
      return intersection?.kind === 'circle'
        ? { kind, point: intersection.center, radius: intersection.radius, normal: intersection.normal }
        : null;
    }
    if (kind === 'plane-solid') {
      const plane = planeData(first);
      const solid = state.geometry3dSolids.find((item) => item.id === second);
      const mesh = solid && solidMesh(solid);
      if (!plane || !mesh) return null;
      const points = planePolyhedronIntersection(mesh.vertices, mesh.edges, {
        normal: plane.normal, d: -plane.constant,
      });
      return points.length >= 3 ? { kind, points } : null;
    }
    if (kind === 'line-plane') {
      const line = lineData(first);
      const plane = planeData(second);
      if (!line || !plane) return null;
      const denominator = dot(line.direction, plane.normal);
      if (Math.abs(denominator) < 1e-10) return null;
      const t = (plane.constant - dot(plane.normal, line.from)) / denominator;
      return {
        kind,
        point: {
          x: line.from.x + t * line.direction.x,
          y: line.from.y + t * line.direction.y,
          z: line.from.z + t * line.direction.z,
        },
      };
    }
    if (kind === 'plane-plane') {
      const firstPlane = planeData(first);
      const secondPlane = planeData(second);
      if (!firstPlane || !secondPlane) return null;
      const direction = cross(firstPlane.normal, secondPlane.normal);
      const directionLengthSquared = dot(direction, direction);
      if (directionLengthSquared < 1e-10) return null;
      const numeratorA = cross(secondPlane.normal, direction);
      const numeratorB = cross(direction, firstPlane.normal);
      const point = {
        x: (firstPlane.constant * numeratorA.x + secondPlane.constant * numeratorB.x) / directionLengthSquared,
        y: (firstPlane.constant * numeratorA.y + secondPlane.constant * numeratorB.y) / directionLengthSquared,
        z: (firstPlane.constant * numeratorA.z + secondPlane.constant * numeratorB.z) / directionLengthSquared,
      };
      return { kind, point, direction };
    }
    if (kind === 'line-line') {
      const firstLine = lineData(first);
      const secondLine = lineData(second);
      if (!firstLine || !secondLine) return null;
      const directionCross = cross(firstLine.direction, secondLine.direction);
      const directionLengthSquared = dot(directionCross, directionCross);
      if (directionLengthSquared < 1e-10) return null;
      const offset = {
        x: secondLine.from.x - firstLine.from.x,
        y: secondLine.from.y - firstLine.from.y,
        z: secondLine.from.z - firstLine.from.z,
      };
      const t = dot(cross(offset, secondLine.direction), directionCross) / directionLengthSquared;
      const point = {
        x: firstLine.from.x + t * firstLine.direction.x,
        y: firstLine.from.y + t * firstLine.direction.y,
        z: firstLine.from.z + t * firstLine.direction.z,
      };
      const secondT = dot(cross(offset, firstLine.direction), directionCross) / directionLengthSquared;
      const secondPoint = {
        x: secondLine.from.x + secondT * secondLine.direction.x,
        y: secondLine.from.y + secondT * secondLine.direction.y,
        z: secondLine.from.z + secondT * secondLine.direction.z,
      };
      if (Math.hypot(point.x - secondPoint.x, point.y - secondPoint.y, point.z - secondPoint.z) > 1e-7) return null;
      return { kind, point };
    }
    return null;
  }

  function scheduleSurfaceDraw() {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(drawSurface);
  }

  function updateThreeDRendererScene() {
    if (!threeDRenderer) return;
    cancelAnimationFrame(sceneUpdateFrame);
    sceneUpdateFrame = requestAnimationFrame(() => {
      threeDRenderer.updateScene({
        range: state.surfaceRange,
        surfaceFunction,
        points: state.geometry3dPoints,
        vectors: state.geometry3dVectors,
        lines: state.geometry3dLines
          .filter((line) => line.visible)
          .map((line) => lineData(line.id))
          .filter(Boolean),
        planes: state.geometry3dPlanes
          .filter((plane) => plane.visible)
          .map((plane) => {
            const data = planeData(plane.id);
            return data && { point: data.a, normal: data.normal };
          })
          .filter(Boolean),
        solids: state.geometry3dSolids
          .filter((solid) => solid.visible)
          .map((solid) => {
            const mesh = solidMesh(solid);
            return mesh ? { ...mesh, objectId: solid.id } : null;
          })
          .filter(Boolean),
        polygons: state.geometry3dPolygons
          .filter((polygon) => polygon.visible)
          .map((polygon) => polygon.points.map((id) =>
            state.geometry3dPoints.find((point) => point.id === id)))
          .filter((points) => points.length >= 3 && points.every(Boolean)),
        bezierSurfaces: state.geometry3dBezierSurfaces
          .filter((surface) => surface.visible)
          .map((surface) => {
            const controlPoints = surface.pointIds.map((id) =>
              state.geometry3dPoints.find((point) => point.id === id));
            if (controlPoints.length !== 16 || controlPoints.some((point) => !point)) return null;
            const grid = Array.from({ length: 4 }, (_, row) =>
              controlPoints.slice(row * 4, row * 4 + 4));
            const mesh = threeDCurves.tensorBezierSurface(grid, 12, 12);
            return { id: surface.id, ...mesh };
          })
          .filter(Boolean),
        nurbsSurfaces: state.geometry3dNurbsSurfaces
          .filter((surface) => surface.visible)
          .map((surface) => {
            const controlPoints = surface.pointIds.map((id) =>
              state.geometry3dPoints.find((point) => point.id === id));
            if (controlPoints.length !== 16 || controlPoints.some((point) => !point)) return null;
            const grid = Array.from({ length: 4 }, (_, row) =>
              controlPoints.slice(row * 4, row * 4 + 4));
            const definition = threeDCurves.createNurbsSurface(grid, surface.degree1, surface.degree2);
            const mesh = threeDCurves.sampleNurbsSurface(definition, 12, 12);
            return { id: surface.id, ...mesh };
          })
          .filter(Boolean),
        intersections: state.geometry3dIntersections
          .filter((intersection) => intersection.visible)
          .map((intersection) =>
            intersectionGeometry(intersection.kind, intersection.first, intersection.second))
          .filter(Boolean),
        circles: state.geometry3dCircles
          .filter((circle) => circle.visible)
          .map(circleData)
          .filter(Boolean),
        constructions: state.geometry3dConstructions
          .filter((construction) => construction.visible)
          .map(constructionGeometry)
          .filter(Boolean),
      });
    });
  }

  function drawSurface() {
    if (threeDRenderer) {
      threeDRenderer.render(state.surfaceCamera, state.surfaceRange);
      return;
    }
    const bounds = surfaceCanvas.getBoundingClientRect();
    if (bounds.width < 1 || bounds.height < 1) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    surfaceCanvas.width = Math.round(bounds.width * ratio);
    surfaceCanvas.height = Math.round(bounds.height * ratio);
    surfaceContext.setTransform(ratio, 0, 0, ratio, 0, 0);
    const ctx = surfaceContext;
    const width = bounds.width;
    const height = bounds.height;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#fbfcff';
    ctx.fillRect(0, 0, width, height);
    const range = state.surfaceRange;
    const divisions = Math.max(4, Math.floor(range * 2));
    ctx.strokeStyle = '#e9edf4';
    ctx.lineWidth = 1;
    for (let index = 0; index <= divisions; index++) {
      const coordinate = -range + 2 * range * index / divisions;
      const firstX = projectPoint(-range, coordinate, 0, width, height);
      const lastX = projectPoint(range, coordinate, 0, width, height);
      const firstY = projectPoint(coordinate, -range, 0, width, height);
      const lastY = projectPoint(coordinate, range, 0, width, height);
      ctx.beginPath(); ctx.moveTo(firstX.x, firstX.y); ctx.lineTo(lastX.x, lastX.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(firstY.x, firstY.y); ctx.lineTo(lastY.x, lastY.y); ctx.stroke();
    }
    const sampleCount = 34;
    const samples = Array.from({ length: sampleCount + 1 }, (_, row) =>
      Array.from({ length: sampleCount + 1 }, (_, column) => {
        const x = -range + 2 * range * column / sampleCount;
        const y = range - 2 * range * row / sampleCount;
        const z = surfaceFunction(x, y);
        return Number.isFinite(z) && Math.abs(z) <= range * 5
          ? { ...projectPoint(x, y, z, width, height), z }
          : null;
      })
    );
    const faces = [];
    for (let row = 0; row < sampleCount; row++) {
      for (let column = 0; column < sampleCount; column++) {
        const vertices = [
          samples[row][column], samples[row][column + 1],
          samples[row + 1][column + 1], samples[row + 1][column],
        ];
        if (vertices.every(Boolean)) {
          faces.push({ vertices, depth: vertices.reduce((sum, point) => sum + point.depth, 0) / 4,
            z: vertices.reduce((sum, point) => sum + point.z, 0) / 4 });
        }
      }
    }
    faces.sort((left, right) => left.depth - right.depth);
    faces.forEach(({ vertices, z }) => {
      const intensity = Math.max(0, Math.min(1, (z / (range * 2) + 1) / 2));
      const hue = 229 - intensity * 37;
      ctx.beginPath();
      ctx.moveTo(vertices[0].x, vertices[0].y);
      vertices.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
      ctx.closePath();
      ctx.fillStyle = `hsla(${hue}, 73%, ${91 - intensity * 18}%, .86)`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(80, 107, 190, .22)';
      ctx.lineWidth = 0.55;
      ctx.stroke();
    });

    ctx.lineWidth = 2;
    const origin = projectPoint(0, 0, 0, width, height);
    [
      { axis: 'x', end: projectPoint(range, 0, 0, width, height), color: '#e26a70' },
      { axis: 'y', end: projectPoint(0, range, 0, width, height), color: '#49a781' },
      { axis: 'z', end: projectPoint(0, 0, range, width, height), color: '#4d73d8' },
    ].forEach(({ axis, end, color }) => {
      ctx.beginPath(); ctx.moveTo(origin.x, origin.y); ctx.lineTo(end.x, end.y); ctx.strokeStyle = color; ctx.stroke();
      ctx.fillStyle = color; ctx.font = '600 11px "DM Sans", sans-serif'; ctx.fillText(axis, end.x + 5, end.y - 5);
    });
    state.geometry3dVectors.filter((vector) => vector.visible).forEach((vector) => {
      const origin = projectPoint(0, 0, 0, width, height);
      const end = projectPoint(vector.x, vector.y, vector.z, width, height);
      ctx.strokeStyle = '#9a6be8';
      ctx.fillStyle = '#9a6be8';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(origin.x, origin.y); ctx.lineTo(end.x, end.y); ctx.stroke();
      const angle = Math.atan2(end.y - origin.y, end.x - origin.x);
      ctx.beginPath(); ctx.moveTo(end.x, end.y);
      ctx.lineTo(end.x - 9 * Math.cos(angle - .45), end.y - 9 * Math.sin(angle - .45));
      ctx.lineTo(end.x - 9 * Math.cos(angle + .45), end.y - 9 * Math.sin(angle + .45));
      ctx.closePath(); ctx.fill();
    });
    state.geometry3dLines.filter((line) => line.visible).forEach((line) => {
      const from = state.geometry3dPoints.find((point) => point.id === line.from);
      const to = state.geometry3dPoints.find((point) => point.id === line.to);
      if (!from || !to) return;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dz = to.z - from.z;
      const length = Math.hypot(dx, dy, dz);
      if (length < 1e-10) return;
      const extension = state.surfaceRange * 2;
      const start = {
        x: from.x - dx / length * extension,
        y: from.y - dy / length * extension,
        z: from.z - dz / length * extension,
      };
      const end = {
        x: from.x + dx / length * extension,
        y: from.y + dy / length * extension,
        z: from.z + dz / length * extension,
      };
      const first = projectPoint(start.x, start.y, start.z, width, height);
      const last = projectPoint(end.x, end.y, end.z, width, height);
      ctx.strokeStyle = '#10a783';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(first.x, first.y); ctx.lineTo(last.x, last.y); ctx.stroke();
    });
    state.geometry3dPlanes.filter((plane) => plane.visible).forEach((plane) => {
      const [a, b, c] = plane.points.map((id) =>
        state.geometry3dPoints.find((point) => point.id === id));
      if (!a || !b || !c) return;
      const u = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
      const v = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z };
      const pointOnPlane = (s, t) => ({
        x: a.x + u.x * s + v.x * t,
        y: a.y + u.y * s + v.y * t,
        z: a.z + u.z * s + v.z * t,
      });
      const range = state.surfaceRange;
      const corners = [
        pointOnPlane(-range, -range),
        pointOnPlane(range, -range),
        pointOnPlane(range, range),
        pointOnPlane(-range, range),
      ].map((point) => projectPoint(point.x, point.y, point.z, width, height));
      ctx.fillStyle = 'rgba(65, 105, 225, .08)';
      ctx.beginPath(); ctx.moveTo(corners[0].x, corners[0].y);
      corners.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(65, 105, 225, .42)';
      ctx.lineWidth = 1;
      for (let index = -4; index <= 4; index++) {
        const fixed = index / 4 * range;
        const first = projectPoint(
          ...Object.values(pointOnPlane(fixed, -range)), width, height
        );
        const last = projectPoint(
          ...Object.values(pointOnPlane(fixed, range)), width, height
        );
        ctx.beginPath(); ctx.moveTo(first.x, first.y); ctx.lineTo(last.x, last.y); ctx.stroke();
        const otherFirst = projectPoint(
          ...Object.values(pointOnPlane(-range, fixed)), width, height
        );
        const otherLast = projectPoint(
          ...Object.values(pointOnPlane(range, fixed)), width, height
        );
        ctx.beginPath(); ctx.moveTo(otherFirst.x, otherFirst.y); ctx.lineTo(otherLast.x, otherLast.y); ctx.stroke();
      }
    });
    state.geometry3dSolids.filter((solid) => solid.visible).forEach((solid) => {
      const points = solid.points.map((id) =>
        state.geometry3dPoints.find((point) => point.id === id));
      if (points.some((point) => !point)) return;
      const projected = (point) => projectPoint(point.x, point.y, point.z, width, height);
      const faces = [];
      const edges = [];
      if (solid.kind === 'polyhedron') {
        const mesh = solidMesh(solid);
        if (!mesh) return;
        const projectedVertices = mesh.vertices.map(projected);
        mesh.faces.forEach((face) => faces.push(face.map((index) => projectedVertices[index])));
        mesh.edges.forEach(([from, to]) => edges.push([projectedVertices[from], projectedVertices[to]]));
      } else if (solid.kind === 'cube' || solid.kind === 'cuboid') {
        const [a, b, c, d] = points;
        const u = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
        const v = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z };
        const w = { x: d.x - a.x, y: d.y - a.y, z: d.z - a.z };
        const vertices = [
          a,
          { x: a.x + u.x, y: a.y + u.y, z: a.z + u.z },
          { x: a.x + u.x + v.x, y: a.y + u.y + v.y, z: a.z + u.z + v.z },
          { x: a.x + v.x, y: a.y + v.y, z: a.z + v.z },
          { x: a.x + w.x, y: a.y + w.y, z: a.z + w.z },
          { x: a.x + u.x + w.x, y: a.y + u.y + w.y, z: a.z + u.z + w.z },
          { x: a.x + u.x + v.x + w.x, y: a.y + u.y + v.y + w.y, z: a.z + u.z + v.z + w.z },
          { x: a.x + v.x + w.x, y: a.y + v.y + w.y, z: a.z + v.z + w.z },
        ];
        const projectedVertices = vertices.map(projected);
        const faceIndices = [[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
        faceIndices.forEach((indices) => faces.push(indices.map((index) => projectedVertices[index])));
        [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]]
          .forEach(([from, to]) => edges.push([projectedVertices[from], projectedVertices[to]]));
      } else if (solid.kind === 'pyramid') {
        const [a, b, c, d, apex] = points;
        const base = [a, b, c, d].map(projected);
        const top = projected(apex);
        faces.push(base);
        [[0,1],[1,2],[2,3],[3,0]].forEach(([from, to]) => {
          faces.push([base[from], base[to], top]);
          edges.push([base[from], base[to]]);
          edges.push([base[from], top]);
        });
      } else if (solid.kind === 'prism') {
        const [a, b, c, d, heightPoint] = points;
        const base = [a, b, c, d];
        const height = { x: heightPoint.x - a.x, y: heightPoint.y - a.y, z: heightPoint.z - a.z };
        const top = base.map((point) => ({
          x: point.x + height.x, y: point.y + height.y, z: point.z + height.z,
        }));
        const baseProjected = base.map(projected);
        const topProjected = top.map(projected);
        faces.push(baseProjected, topProjected);
        [[0,1],[1,2],[2,3],[3,0]].forEach(([from, to]) => {
          faces.push([baseProjected[from], baseProjected[to], topProjected[to], topProjected[from]]);
          edges.push([baseProjected[from], baseProjected[to]]);
          edges.push([topProjected[from], topProjected[to]]);
          edges.push([baseProjected[from], topProjected[from]]);
        });
      } else if (solid.kind === 'cylinder' || solid.kind === 'cone') {
        const [baseCenter, radiusPoint, topCenter] = points;
        const axis = {
          x: topCenter.x - baseCenter.x,
          y: topCenter.y - baseCenter.y,
          z: topCenter.z - baseCenter.z,
        };
        const axisLength = Math.hypot(axis.x, axis.y, axis.z);
        if (axisLength < 1e-10) return;
        const radius = Math.hypot(
          radiusPoint.x - baseCenter.x,
          radiusPoint.y - baseCenter.y,
          radiusPoint.z - baseCenter.z,
        );
        const axisUnit = { x: axis.x / axisLength, y: axis.y / axisLength, z: axis.z / axisLength };
        const reference = Math.abs(axisUnit.z) < .9
          ? { x: 0, y: 0, z: 1 }
          : { x: 1, y: 0, z: 0 };
        const cross = (u, v) => ({
          x: u.y * v.z - u.z * v.y,
          y: u.z * v.x - u.x * v.z,
          z: u.x * v.y - u.y * v.x,
        });
        const normal = cross(axisUnit, reference);
        const normalLength = Math.hypot(normal.x, normal.y, normal.z);
        const basis1 = {
          x: normal.x / normalLength,
          y: normal.y / normalLength,
          z: normal.z / normalLength,
        };
        const basis2 = cross(axisUnit, basis1);
        const ring = (center, t) => ({
          x: center.x + radius * (basis1.x * Math.cos(t) + basis2.x * Math.sin(t)),
          y: center.y + radius * (basis1.y * Math.cos(t) + basis2.y * Math.sin(t)),
          z: center.z + radius * (basis1.z * Math.cos(t) + basis2.z * Math.sin(t)),
        });
        const segments = 32;
        const baseRing = Array.from({ length: segments + 1 }, (_, index) =>
          projected(ring(baseCenter, index / segments * Math.PI * 2)));
        const topRing = Array.from({ length: segments + 1 }, (_, index) =>
          projected(ring(topCenter, index / segments * Math.PI * 2)));
        const topPoint = projected(topCenter);
        baseRing.forEach((point, index) => {
          if (index > 0) edges.push([baseRing[index - 1], point]);
          if (solid.kind === 'cylinder' && index > 0) {
            edges.push([topRing[index - 1], topRing[index]]);
            edges.push([baseRing[index - 1], topRing[index - 1]]);
          }
        });
        if (solid.kind === 'cone') {
          baseRing.forEach((point, index) => {
            if (index > 0) edges.push([point, topPoint]);
          });
        }
        faces.push(baseRing, topRing);
      } else if (solid.kind === 'sphere') {
        const [center, radiusPoint] = points;
        const radius = Math.hypot(
          radiusPoint.x - center.x,
          radiusPoint.y - center.y,
          radiusPoint.z - center.z,
        );
        const segments = 24;
        const rings = 12;
        const spherePoint = (phi, theta) => ({
          x: center.x + radius * Math.sin(phi) * Math.cos(theta),
          y: center.y + radius * Math.sin(phi) * Math.sin(theta),
          z: center.z + radius * Math.cos(phi),
        });
        for (let ring = 1; ring < rings; ring++) {
          const phi = ring / rings * Math.PI;
          const ringPoints = Array.from({ length: segments + 1 }, (_, index) =>
            projected(spherePoint(phi, index / segments * Math.PI * 2)));
          ringPoints.forEach((point, index) => {
            if (index > 0) edges.push([ringPoints[index - 1], point]);
          });
        }
        for (let index = 0; index < segments; index++) {
          const theta = index / segments * Math.PI * 2;
          const meridian = Array.from({ length: rings + 1 }, (_, ring) =>
            projected(spherePoint(ring / rings * Math.PI, theta)));
          meridian.forEach((point, ring) => {
            if (ring > 0) edges.push([meridian[ring - 1], point]);
          });
        }
      }
      faces.forEach((face) => {
        ctx.fillStyle = 'rgba(65, 105, 225, .10)';
        ctx.beginPath(); ctx.moveTo(face[0].x, face[0].y);
        face.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
        ctx.closePath(); ctx.fill();
      });
      ctx.strokeStyle = '#4169e1';
      ctx.lineWidth = 1.6;
      edges.forEach(([from, to]) => {
        ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
      });
    });
    state.geometry3dPolygons.filter((polygon) => polygon.visible).forEach((polygon) => {
      const points = polygon.points.map((id) =>
        state.geometry3dPoints.find((point) => point.id === id));
      if (points.length < 3 || points.some((point) => !point)) return;
      const projected = points.map((point) => projectPoint(point.x, point.y, point.z, width, height));
      ctx.beginPath();
      ctx.moveTo(projected[0].x, projected[0].y);
      projected.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
      ctx.closePath();
      ctx.fillStyle = 'rgba(154, 107, 232, .14)';
      ctx.strokeStyle = '#9a6be8';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
    });
    state.geometry3dIntersections.filter((intersection) => intersection.visible).forEach((intersection) => {
      const geometry = intersectionGeometry(intersection.kind, intersection.first, intersection.second);
      if (!geometry) return;
      if (intersection.kind === 'plane-plane') {
        const length = Math.hypot(geometry.direction.x, geometry.direction.y, geometry.direction.z);
        if (length < 1e-10) return;
        const extension = state.surfaceRange * 2;
        const start = {
          x: geometry.point.x - geometry.direction.x / length * extension,
          y: geometry.point.y - geometry.direction.y / length * extension,
          z: geometry.point.z - geometry.direction.z / length * extension,
        };
        const end = {
          x: geometry.point.x + geometry.direction.x / length * extension,
          y: geometry.point.y + geometry.direction.y / length * extension,
          z: geometry.point.z + geometry.direction.z / length * extension,
        };
        const first = projectPoint(start.x, start.y, start.z, width, height);
        const second = projectPoint(end.x, end.y, end.z, width, height);
        ctx.strokeStyle = '#ed9b42';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(first.x, first.y); ctx.lineTo(second.x, second.y); ctx.stroke();
      } else if (intersection.kind === 'plane-solid') {
        const points = geometry.points.map((point) =>
          projectPoint(point.x, point.y, point.z, width, height));
        ctx.strokeStyle = '#ed9b42';
        ctx.fillStyle = 'rgba(237, 155, 66, .16)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        points.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (intersection.kind !== 'sphere-plane' && intersection.kind !== 'sphere-sphere') {
        const point = projectPoint(geometry.point.x, geometry.point.y, geometry.point.z, width, height);
        ctx.fillStyle = '#ed9b42';
        ctx.beginPath(); ctx.arc(point.x, point.y, 5.5, 0, Math.PI * 2); ctx.fill();
      }
      if (intersection.kind === 'sphere-plane' || intersection.kind === 'sphere-sphere') {
        const normal = geometry.normal;
        const reference = Math.abs(normal.z) < .9
          ? { x: 0, y: 0, z: 1 }
          : { x: 1, y: 0, z: 0 };
        const u = cross(normal, reference);
        const uLength = Math.hypot(u.x, u.y, u.z);
        const basis1 = { x: u.x / uLength, y: u.y / uLength, z: u.z / uLength };
        const basis2 = cross(normal, basis1);
        ctx.strokeStyle = '#ed9b42';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let index = 0; index <= 96; index++) {
          const angle = index / 96 * Math.PI * 2;
          const point = {
            x: geometry.point.x + geometry.radius * (basis1.x * Math.cos(angle) + basis2.x * Math.sin(angle)),
            y: geometry.point.y + geometry.radius * (basis1.y * Math.cos(angle) + basis2.y * Math.sin(angle)),
            z: geometry.point.z + geometry.radius * (basis1.z * Math.cos(angle) + basis2.z * Math.sin(angle)),
          };
          const projected = projectPoint(point.x, point.y, point.z, width, height);
          if (index === 0) ctx.moveTo(projected.x, projected.y);
          else ctx.lineTo(projected.x, projected.y);
        }
        ctx.stroke();
      }
    });
    state.geometry3dCircles.filter((circle) => circle.visible).forEach((circle) => {
      if (circle.points) {
        const points = circle.points.map((id) =>
          state.geometry3dPoints.find((point) => point.id === id));
        if (points.some((point) => !point)) return;
        const geometry = threePointCircleData(points);
        if (!geometry) return;
        const normal = geometry.normal;
        const normalLength = Math.hypot(normal.x, normal.y, normal.z);
        const normalUnit = { x: normal.x / normalLength, y: normal.y / normalLength, z: normal.z / normalLength };
        const reference = Math.abs(normalUnit.z) < .9
          ? { x: 0, y: 0, z: 1 }
          : { x: 1, y: 0, z: 0 };
        const u = cross(normalUnit, reference);
        const uLength = Math.hypot(u.x, u.y, u.z);
        const basis1 = { x: u.x / uLength, y: u.y / uLength, z: u.z / uLength };
        const basis2 = cross(normalUnit, basis1);
        ctx.strokeStyle = '#9a6be8';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let index = 0; index <= 96; index++) {
          const angle = index / 96 * Math.PI * 2;
          const point = {
            x: geometry.center.x + geometry.radius * (basis1.x * Math.cos(angle) + basis2.x * Math.sin(angle)),
            y: geometry.center.y + geometry.radius * (basis1.y * Math.cos(angle) + basis2.y * Math.sin(angle)),
            z: geometry.center.z + geometry.radius * (basis1.z * Math.cos(angle) + basis2.z * Math.sin(angle)),
          };
          const projected = projectPoint(point.x, point.y, point.z, width, height);
          if (index === 0) ctx.moveTo(projected.x, projected.y);
          else ctx.lineTo(projected.x, projected.y);
        }
        ctx.stroke();
        return;
      }
      const geometry = intersectionGeometry('sphere-plane', circle.sphere, circle.plane);
      if (!geometry) return;
      const normal = geometry.normal;
      const reference = Math.abs(normal.z) < .9
        ? { x: 0, y: 0, z: 1 }
        : { x: 1, y: 0, z: 0 };
      const u = cross(normal, reference);
      const uLength = Math.hypot(u.x, u.y, u.z);
      const basis1 = { x: u.x / uLength, y: u.y / uLength, z: u.z / uLength };
      const basis2 = cross(normal, basis1);
      ctx.strokeStyle = '#9a6be8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let index = 0; index <= 96; index++) {
        const angle = index / 96 * Math.PI * 2;
        const point = {
          x: geometry.point.x + geometry.radius * (basis1.x * Math.cos(angle) + basis2.x * Math.sin(angle)),
          y: geometry.point.y + geometry.radius * (basis1.y * Math.cos(angle) + basis2.y * Math.sin(angle)),
          z: geometry.point.z + geometry.radius * (basis1.z * Math.cos(angle) + basis2.z * Math.sin(angle)),
        };
        const projected = projectPoint(point.x, point.y, point.z, width, height);
        if (index === 0) ctx.moveTo(projected.x, projected.y);
        else ctx.lineTo(projected.x, projected.y);
      }
      ctx.stroke();
    });
    state.geometry3dConstructions.filter((construction) => construction.visible).forEach((construction) => {
      const geometry = constructionGeometry(construction);
      if (!geometry) return;
      if (geometry.kind === 'line') {
        const first = projectPoint(geometry.from.x, geometry.from.y, geometry.from.z, width, height);
        const second = projectPoint(geometry.to.x, geometry.to.y, geometry.to.z, width, height);
        ctx.strokeStyle = '#d86476';
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(first.x, first.y); ctx.lineTo(second.x, second.y); ctx.stroke();
      } else {
        const a = geometry.through;
        const normal = geometry.normal;
        const reference = Math.abs(normal.z) < .9
          ? { x: 0, y: 0, z: 1 }
          : { x: 1, y: 0, z: 0 };
        const u = cross(normal, reference);
        const uLength = Math.hypot(u.x, u.y, u.z);
        const basis1 = {
          x: u.x / uLength,
          y: u.y / uLength,
          z: u.z / uLength,
        };
        const basis2 = cross(normal, basis1);
        const pointOnPlane = (s, t) => ({
          x: a.x + basis1.x * s + basis2.x * t,
          y: a.y + basis1.y * s + basis2.y * t,
          z: a.z + basis1.z * s + basis2.z * t,
        });
        const range = state.surfaceRange;
        const corners = [
          pointOnPlane(-range, -range),
          pointOnPlane(range, -range),
          pointOnPlane(range, range),
          pointOnPlane(-range, range),
        ].map((point) => projectPoint(point.x, point.y, point.z, width, height));
        ctx.fillStyle = 'rgba(216, 100, 118, .08)';
        ctx.beginPath(); ctx.moveTo(corners[0].x, corners[0].y);
        corners.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(216, 100, 118, .55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(corners[0].x, corners[0].y);
        corners.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
        ctx.closePath(); ctx.stroke();
      }
    });
    state.geometry3dPoints.filter((point) => point.visible).forEach((point) => {
      const projected = projectPoint(point.x, point.y, point.z, width, height);
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#4169e1';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(projected.x, projected.y, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#345bd0';
      ctx.font = '600 10px "DM Mono", monospace';
      ctx.fillText(`(${point.x}; ${point.y}; ${point.z})`, projected.x + 7, projected.y - 8);
    });
  }

  function setupGeometry3D() {
    const pointInputs = ['x', 'y', 'z'].map((axis) => document.querySelector(`#geometry3d-point-${axis}`));
    const vectorInputs = ['x', 'y', 'z'].map((axis) => document.querySelector(`#geometry3d-vector-${axis}`));
    const pointLabel = (id) => {
      const index = state.geometry3dPoints.findIndex((point) => point.id === id);
      return index >= 0 ? `P${index + 1}` : '?';
    };
    const labels = {
      point: 'Punkte',
      vector: 'Vektoren',
      line: 'Linien',
      plane: 'Ebenen',
      solid: 'Körper',
      polygon: 'Polygone',
      intersection: 'Schnitte',
      transform: 'Transformationen',
      measurement: 'Messungen',
      construction: 'Konstruktionen',
      circle: 'Kreise',
    };
    const renderList = (container, items, kind) => {
      renderPaginatedList(container, items, (item) => {
        const row = document.createElement('div');
        row.className = `geometry3d-row${item.visible ? '' : ' is-hidden'}`;
        const label = document.createElement('strong');
        label.textContent = kind === 'point'
          ? `P(${item.x}; ${item.y}; ${item.z})`
          : kind === 'vector'
            ? `v(${item.x}; ${item.y}; ${item.z})`
            : kind === 'line'
              ? `l(${pointLabel(item.from)}, ${pointLabel(item.to)})`
              : kind === 'plane'
                ? `E(${item.points.map(pointLabel).join(', ')})`
                : kind === 'intersection'
                  ? `${item.kind === 'line-plane' ? 'Linie–Ebene' :
                    item.kind === 'plane-plane' ? 'Ebene–Ebene' :
                      item.kind === 'sphere-plane' ? 'Kugel–Ebene' :
                        item.kind === 'sphere-sphere' ? 'Kugel–Kugel' :
                          item.kind === 'plane-solid' ? 'Ebene–Körper' : 'Linie–Linie'}`
                  : kind === 'circle'
                    ? item.points
                      ? `Kreis(${item.points.map(pointLabel).join(', ')})`
                      : `Kreis(${item.sphere}, ${item.plane})`
                  : kind === 'transform'
                    ? `T(${item.kind === 'translate' ? 'Translation' :
                      item.kind === 'rotate' ? 'Rotation' :
                        item.kind === 'reflect' ? 'Spiegelung' : 'Skalierung'})`
                    : kind === 'measurement'
                      ? `${item.kind === 'distance' ? 'Länge' :
                        item.kind === 'angle' ? 'Winkel' :
                          item.kind === 'area' ? 'Fläche' : 'Volumen'} = ${formatValue(item.value, 4)}${item.kind === 'angle' ? '°' : item.kind === 'area' ? '²' : item.kind === 'volume' ? '³' : ''}`
                    : kind === 'construction'
                      ? `${item.kind === 'parallel-line' ? 'Parallele Gerade' :
                        item.kind === 'perpendicular-line' ? 'Senkrechte Gerade' :
                          item.kind === 'normal-line' ? 'Lot auf Ebene' :
                            item.kind === 'parallel-plane' ? 'Parallele Ebene' :
                              item.kind === 'perpendicular-plane' ? 'Senkrechte Ebene' :
                                item.kind === 'tangent-plane' ? 'Tangentialebene' :
                                  item.kind === 'tangent-line-sphere' ? 'Kugeltangente' : 'Kreistangente'}`
                  : kind === 'polygon'
                    ? `Polygon(${item.points.map(pointLabel).join(', ')})`
                  : `${item.kind === 'polyhedron' ? 'Polyeder' :
                    item.kind === 'cube' ? 'Würfel' : item.kind === 'cuboid' ? 'Quader' :
                  item.kind === 'pyramid' ? 'Pyramide' : item.kind === 'prism' ? 'Prisma' :
                    item.kind === 'cylinder' ? 'Zylinder' : item.kind === 'cone' ? 'Kegel' :
                      'Kugel'}(${item.points.map(pointLabel).join(', ')})`;
        if (kind === 'point') {
          row.classList.add('is-editable');
          label.textContent = `P${state.geometry3dPoints.indexOf(item) + 1}`;
          const coordinates = document.createElement('div');
          coordinates.className = 'geometry3d-coordinate-editor';
          ['x', 'y', 'z'].forEach((axis) => {
            const input = document.createElement('input');
            input.type = 'number';
            input.step = 'any';
            input.value = item[axis];
            input.dataset.axis = axis;
            input.setAttribute('aria-label', `${axis}-Koordinate`);
            coordinates.append(input);
          });
          const apply = document.createElement('button');
          apply.textContent = '✓';
          apply.dataset.action = 'edit';
          apply.dataset.id = item.id;
          apply.dataset.kind = kind;
          apply.setAttribute('aria-label', 'Koordinaten übernehmen');
          row.append(label, coordinates, apply);
        }
        const visibility = document.createElement('button');
        visibility.textContent = item.visible ? '◉' : '○';
        visibility.dataset.action = 'visibility';
        visibility.dataset.id = item.id;
        visibility.dataset.kind = kind;
        const remove = document.createElement('button');
        remove.textContent = '×';
        remove.dataset.action = 'remove';
        remove.dataset.id = item.id;
        remove.dataset.kind = kind;
        if (kind !== 'point') row.append(label, visibility, remove);
        else {
          visibility.dataset.action = 'visibility';
          remove.dataset.action = 'remove';
          row.append(visibility, remove);
        }
        return row;
      }, { label: labels[kind] });
      const countKind = kind === 'measurement' ? 'measure' : kind;
      const countLabel = labels[kind].toLocaleUpperCase('de-DE');
      document.querySelectorAll(`#geometry3d-${countKind}-count`).forEach((countElement) => {
        countElement.textContent = `${items.length} ${countLabel}`;
      });
    };
    const populatePointSelects = () => {
      const selects = ['geometry3d-line-from', 'geometry3d-line-to', 'geometry3d-plane-a', 'geometry3d-plane-b', 'geometry3d-plane-c',
        'geometry3d-solid-a', 'geometry3d-solid-b', 'geometry3d-solid-c', 'geometry3d-solid-d', 'geometry3d-solid-e']
        .map((id) => document.querySelector(`#${id}`));
      const selected = selects.map((select) => select.value);
      selects.forEach((select) => {
        select.replaceChildren();
        state.geometry3dPoints.forEach((point, index) => {
          const option = document.createElement('option');
          option.value = point.id;
          option.textContent = `P${index + 1} (${point.x}; ${point.y}; ${point.z})`;
          select.append(option);
        });
      });
      selects.forEach((select, index) => {
        if (selected[index] && [...select.options].some((option) => option.value === selected[index])) {
          select.value = selected[index];
        }
      });
      const polygonSelect = document.querySelector('#geometry3d-extrude-polygon');
      const selectedPolygon = polygonSelect.value;
      polygonSelect.replaceChildren();
      state.geometry3dPolygons.forEach((polygon, index) => {
        const option = document.createElement('option');
        option.value = polygon.id;
        option.textContent = `Polygon ${index + 1}`;
        polygonSelect.append(option);
      });
      if ([...polygonSelect.options].some((option) => option.value === selectedPolygon)) {
        polygonSelect.value = selectedPolygon;
      }
    };
    const populateIntersectionSelects = () => {
      const kind = document.querySelector('#geometry3d-intersection-kind').value;
      const first = document.querySelector('#geometry3d-intersection-first');
      const second = document.querySelector('#geometry3d-intersection-second');
      const firstValue = first.value;
      const secondValue = second.value;
      const firstItems = kind === 'line-line' || kind === 'line-plane'
        ? state.geometry3dLines
        : kind === 'sphere-plane' || kind === 'sphere-sphere'
          ? state.geometry3dSolids.filter((solid) => solid.kind === 'sphere')
          : state.geometry3dPlanes;
      const secondItems = kind === 'line-line'
        ? state.geometry3dLines
        : kind === 'sphere-sphere'
          ? state.geometry3dSolids.filter((solid) => solid.kind === 'sphere')
          : kind === 'plane-solid'
            ? state.geometry3dSolids.filter((solid) => solidMesh(solid))
            : state.geometry3dPlanes;
      const fill = (select, items) => {
        select.replaceChildren();
        items.forEach((item, index) => {
          const option = document.createElement('option');
          option.value = item.id;
          option.textContent = (kind === 'sphere-plane' || kind === 'sphere-sphere') && select === first
            ? `Kugel ${index + 1}`
            : kind === 'sphere-sphere'
              ? `Kugel ${index + 1}`
              : kind === 'plane-solid' && select === second
                ? `Körper ${index + 1}`
                : kind === 'line-line' || kind === 'line-plane' && select === first
                  ? `Linie ${index + 1}` : `Ebene ${index + 1}`;
          select.append(option);
        });
      };
      fill(first, firstItems);
      fill(second, secondItems);
      if ([...first.options].some((option) => option.value === firstValue)) first.value = firstValue;
      if ([...second.options].some((option) => option.value === secondValue)) second.value = secondValue;
    };
    const populateConstructionSelects = () => {
      const kind = document.querySelector('#geometry3d-construction-kind').value;
      const reference = document.querySelector('#geometry3d-construction-reference');
      const through = document.querySelector('#geometry3d-construction-through');
      const direction = document.querySelector('#geometry3d-construction-direction');
      const referenceValue = reference.value;
      const throughValue = through.value;
      const directionValue = direction.value;
      const referenceItems = kind === 'parallel-line' || kind === 'perpendicular-line'
        ? state.geometry3dLines
        : kind === 'normal-line'
          ? state.geometry3dPlanes
          : kind === 'tangent-plane' || kind === 'tangent-line-sphere'
            ? state.geometry3dSolids.filter((solid) => solid.kind === 'sphere')
          : kind === 'tangent-line-circle'
            ? state.geometry3dCircles
          : kind === 'parallel-plane' || kind === 'perpendicular-plane'
            ? state.geometry3dPlanes
            : state.geometry3dLines;
      reference.replaceChildren();
      referenceItems.forEach((item, index) => {
        const option = document.createElement('option');
        option.value = item.id;
        option.textContent = kind === 'tangent-plane' || kind === 'tangent-line-sphere'
          ? `Kugel ${index + 1}`
          : kind === 'tangent-line-circle'
            ? `Kreis ${index + 1}`
          : kind === 'normal-line' || kind === 'parallel-plane' || kind === 'perpendicular-plane'
            ? `Ebene ${index + 1}` : `Linie ${index + 1}`;
        reference.append(option);
      });
      through.replaceChildren();
      state.geometry3dPoints.forEach((point, index) => {
        const option = document.createElement('option');
        option.value = point.id;
        option.textContent = `P${index + 1} (${point.x}; ${point.y}; ${point.z})`;
        through.append(option);
      });
      direction.replaceChildren();
      state.geometry3dPoints.forEach((point, index) => {
        const option = document.createElement('option');
        option.value = point.id;
        option.textContent = `P${index + 1} (${point.x}; ${point.y}; ${point.z})`;
        direction.append(option);
      });
      if ([...reference.options].some((option) => option.value === referenceValue)) reference.value = referenceValue;
      if ([...through.options].some((option) => option.value === throughValue)) through.value = throughValue;
      if ([...direction.options].some((option) => option.value === directionValue)) direction.value = directionValue;
    };
    const populateTransformSelects = () => {
      const sourceKind = document.querySelector('#geometry3d-transform-source-kind').value;
      const source = document.querySelector('#geometry3d-transform-source');
      const sourceValue = source.value;
      const items = sourceKind === 'point' ? state.geometry3dPoints : state.geometry3dSolids;
      source.replaceChildren();
      items.forEach((item, index) => {
        const option = document.createElement('option');
        option.value = item.id;
        option.textContent = sourceKind === 'point'
          ? `P${index + 1} (${item.x}; ${item.y}; ${item.z})`
          : `${item.kind} ${index + 1}`;
        source.append(option);
      });
      if ([...source.options].some((option) => option.value === sourceValue)) source.value = sourceValue;
      const vector = document.querySelector('#geometry3d-transform-vector');
      const line = document.querySelector('#geometry3d-transform-line');
      const plane = document.querySelector('#geometry3d-transform-plane');
      [vector, line, plane].forEach((select) => select.replaceChildren());
      state.geometry3dVectors.forEach((item, index) => {
        const option = document.createElement('option');
        option.value = item.id;
        option.textContent = `v${index + 1} (${item.x}; ${item.y}; ${item.z})`;
        vector.append(option);
      });
      state.geometry3dLines.forEach((item, index) => {
        const option = document.createElement('option');
        option.value = item.id;
        option.textContent = `Linie ${index + 1}`;
        line.append(option);
      });
      state.geometry3dPlanes.forEach((item, index) => {
        const option = document.createElement('option');
        option.value = item.id;
        option.textContent = `Ebene ${index + 1}`;
        plane.append(option);
      });
    };
    const populateMeasureSelects = () => {
      const points = ['geometry3d-measure-a', 'geometry3d-measure-b', 'geometry3d-measure-c']
        .map((id) => document.querySelector(`#${id}`));
      points.forEach((select) => {
        select.replaceChildren();
        state.geometry3dPoints.forEach((point, index) => {
          const option = document.createElement('option');
          option.value = point.id;
          option.textContent = `P${index + 1} (${point.x}; ${point.y}; ${point.z})`;
          select.append(option);
        });
      });
      const solid = document.querySelector('#geometry3d-measure-solid');
      solid.replaceChildren();
      state.geometry3dSolids.forEach((item, index) => {
        const option = document.createElement('option');
        option.value = item.id;
        option.textContent = `${item.kind} ${index + 1}`;
        solid.append(option);
      });
    };
    const populateSectionSelects = () => {
      const planeSelect = document.querySelector('#geometry3d-section-plane');
      const solidSelect = document.querySelector('#geometry3d-section-solid');
      const previousPlane = planeSelect.value;
      const previousSolid = solidSelect.value;
      const fill = (select, items, label) => {
        select.replaceChildren();
        items.forEach((item, index) => {
          const option = document.createElement('option');
          option.value = item.id;
          option.textContent = `${label} ${index + 1}`;
          select.append(option);
        });
      };
      fill(planeSelect, state.geometry3dPlanes, 'Ebene');
      fill(solidSelect, state.geometry3dSolids.filter((solid) => solidMesh(solid)), 'Polyeder');
      if ([...planeSelect.options].some((option) => option.value === previousPlane)) planeSelect.value = previousPlane;
      if ([...solidSelect.options].some((option) => option.value === previousSolid)) solidSelect.value = previousSolid;
    };
    const renderSectionSlice = () => {
      const canvas = document.querySelector('#geometry3d-section-canvas');
      const context = canvas.getContext('2d');
      const bounds = canvas.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(bounds.width * ratio);
      canvas.height = Math.round(bounds.height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, bounds.width, bounds.height);
      context.fillStyle = '#fbfcff';
      context.fillRect(0, 0, bounds.width, bounds.height);
      const plane = planeData(document.querySelector('#geometry3d-section-plane').value);
      const solid = state.geometry3dSolids.find((item) =>
        item.id === document.querySelector('#geometry3d-section-solid').value);
      const mesh = solid && solidMesh(solid);
      if (!plane || !mesh) {
        document.querySelector('#geometry3d-section-result').textContent = 'Wähle eine Ebene und ein Polyeder.';
        return;
      }
      const points = planePolyhedronIntersection(mesh.vertices, mesh.edges, {
        normal: plane.normal, d: -plane.constant,
      });
      if (points.length < 3) {
        document.querySelector('#geometry3d-section-result').textContent = 'Kein flächiges Schnittpolygon gefunden.';
        return;
      }
      const center = points.reduce((sum, point) => ({
        x: sum.x + point.x / points.length,
        y: sum.y + point.y / points.length,
        z: sum.z + point.z / points.length,
      }), { x: 0, y: 0, z: 0 });
      const normalLength = Math.hypot(plane.normal.x, plane.normal.y, plane.normal.z);
      const normal = {
        x: plane.normal.x / normalLength,
        y: plane.normal.y / normalLength,
        z: plane.normal.z / normalLength,
      };
      const reference = Math.abs(normal.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
      const basis = cross(normal, reference);
      const basisLength = Math.hypot(basis.x, basis.y, basis.z);
      const u = { x: basis.x / basisLength, y: basis.y / basisLength, z: basis.z / basisLength };
      const v = cross(normal, u);
      const planar = points.map((point) => ({
        x: (point.x - center.x) * u.x + (point.y - center.y) * u.y + (point.z - center.z) * u.z,
        y: (point.x - center.x) * v.x + (point.y - center.y) * v.y + (point.z - center.z) * v.z,
      }));
      const maxExtent = Math.max(1, ...planar.map((point) => Math.max(Math.abs(point.x), Math.abs(point.y))));
      const scale = Math.min(bounds.width, bounds.height) * 0.38 / maxExtent;
      const screen = planar.map((point) => ({
        x: bounds.width / 2 + point.x * scale,
        y: bounds.height / 2 - point.y * scale,
      }));
      context.beginPath();
      context.moveTo(screen[0].x, screen[0].y);
      screen.slice(1).forEach((point) => context.lineTo(point.x, point.y));
      context.closePath();
      context.fillStyle = 'rgba(65, 105, 225, .18)';
      context.strokeStyle = '#4169e1';
      context.lineWidth = 2;
      context.fill();
      context.stroke();
      screen.forEach((point, index) => {
        context.fillStyle = '#345bd0';
        context.beginPath();
        context.arc(point.x, point.y, 3.5, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#65738b';
        context.font = '10px "DM Mono", monospace';
        context.fillText(`P${index + 1}`, point.x + 5, point.y - 5);
      });
      document.querySelector('#geometry3d-section-result').textContent =
        `${points.length} Schnittpunkte · Mittelpunkt ${formatVector3D(center)}`;
    };
    const renderOrthographicViews = () => {
      [
        { id: 'geometry3d-view-xy', horizontal: 'x', vertical: 'y' },
        { id: 'geometry3d-view-xz', horizontal: 'x', vertical: 'z' },
        { id: 'geometry3d-view-yz', horizontal: 'y', vertical: 'z' },
      ].forEach(({ id, horizontal, vertical }) => {
        const canvas = document.querySelector(`#${id}`);
        const context = canvas.getContext('2d');
        const bounds = canvas.getBoundingClientRect();
        if (!bounds.width || !bounds.height) return;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(bounds.width * ratio);
        canvas.height = Math.round(bounds.height * ratio);
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.clearRect(0, 0, bounds.width, bounds.height);
        context.fillStyle = '#fbfcff';
        context.fillRect(0, 0, bounds.width, bounds.height);
        const scale = Math.min(bounds.width, bounds.height) / (state.surfaceRange * 2.3);
        const project = (point) => ({
          x: bounds.width / 2 + point[horizontal] * scale,
          y: bounds.height / 2 - point[vertical] * scale,
        });
        context.strokeStyle = '#e9edf4';
        context.lineWidth = 1;
        for (let value = -state.surfaceRange; value <= state.surfaceRange; value++) {
          const first = project({ [horizontal]: value, [vertical]: -state.surfaceRange });
          const last = project({ [horizontal]: value, [vertical]: state.surfaceRange });
          context.beginPath(); context.moveTo(first.x, first.y); context.lineTo(last.x, last.y); context.stroke();
          const lower = project({ [horizontal]: -state.surfaceRange, [vertical]: value });
          const upper = project({ [horizontal]: state.surfaceRange, [vertical]: value });
          context.beginPath(); context.moveTo(lower.x, lower.y); context.lineTo(upper.x, upper.y); context.stroke();
        }
        const origin = project({ [horizontal]: 0, [vertical]: 0 });
        context.strokeStyle = '#aeb9c9';
        context.beginPath(); context.moveTo(0, origin.y); context.lineTo(bounds.width, origin.y); context.stroke();
        context.beginPath(); context.moveTo(origin.x, 0); context.lineTo(origin.x, bounds.height); context.stroke();
        const drawPath = (points, close, color, fill) => {
          if (points.length < 2) return;
          const projected = points.map(project);
          context.beginPath();
          context.moveTo(projected[0].x, projected[0].y);
          projected.slice(1).forEach((point) => context.lineTo(point.x, point.y));
          if (close) context.closePath();
          if (fill) {
            context.fillStyle = fill;
            context.fill();
          }
          context.strokeStyle = color;
          context.lineWidth = 1.5;
          context.stroke();
        };
        state.geometry3dSolids.filter((solid) => solid.visible).forEach((solid) => {
          const mesh = solidMesh(solid);
          if (!mesh) return;
          mesh.faces.forEach((face) =>
            drawPath(face.map((index) => mesh.vertices[index]), true, '#4169e1', 'rgba(65, 105, 225, .06)'));
        });
        state.geometry3dPlanes.filter((plane) => plane.visible).forEach((item) => {
          const plane = planeData(item.id);
          if (!plane) return;
          const reference = Math.abs(plane.normal.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
          const first = cross(plane.normal, reference);
          const firstLength = Math.hypot(first.x, first.y, first.z);
          const u = { x: first.x / firstLength, y: first.y / firstLength, z: first.z / firstLength };
          const v = cross(plane.normal, u);
          const extent = state.surfaceRange;
          drawPath([
            { x: plane.a.x - extent * u.x - extent * v.x, y: plane.a.y - extent * u.y - extent * v.y, z: plane.a.z - extent * u.z - extent * v.z },
            { x: plane.a.x + extent * u.x - extent * v.x, y: plane.a.y + extent * u.y - extent * v.y, z: plane.a.z + extent * u.z - extent * v.z },
            { x: plane.a.x + extent * u.x + extent * v.x, y: plane.a.y + extent * u.y + extent * v.y, z: plane.a.z + extent * u.z + extent * v.z },
            { x: plane.a.x - extent * u.x + extent * v.x, y: plane.a.y - extent * u.y + extent * v.y, z: plane.a.z - extent * u.z + extent * v.z },
          ], true, 'rgba(65, 105, 225, .55)', 'rgba(65, 105, 225, .07)');
        });
        state.geometry3dLines.filter((line) => line.visible).forEach((item) => {
          const line = lineData(item.id);
          if (!line) return;
          const length = Math.hypot(line.direction.x, line.direction.y, line.direction.z);
          if (length < 1e-10) return;
          const extension = state.surfaceRange * 2;
          const offset = {
            x: line.direction.x / length * extension,
            y: line.direction.y / length * extension,
            z: line.direction.z / length * extension,
          };
          drawPath([
            { x: line.from.x - offset.x, y: line.from.y - offset.y, z: line.from.z - offset.z },
            { x: line.from.x + offset.x, y: line.from.y + offset.y, z: line.from.z + offset.z },
          ], false, '#10a783');
        });
        state.geometry3dVectors.filter((vector) => vector.visible).forEach((vector) => {
          drawPath([{ x: 0, y: 0, z: 0 }, vector], false, '#9a6be8');
        });
        state.geometry3dPolygons.filter((polygon) => polygon.visible).forEach((polygon) => {
          const points = polygon.points.map((pointId) =>
            state.geometry3dPoints.find((point) => point.id === pointId));
          if (points.every(Boolean)) drawPath(points, true, '#9a6be8', 'rgba(154, 107, 232, .12)');
        });
        state.geometry3dPoints.filter((point) => point.visible).forEach((point, index) => {
          const projected = project(point);
          context.fillStyle = '#345bd0';
          context.beginPath(); context.arc(projected.x, projected.y, 3.2, 0, Math.PI * 2); context.fill();
          context.fillStyle = '#65738b';
          context.font = '9px "DM Mono", monospace';
          context.fillText(`P${state.geometry3dPoints.indexOf(point) + 1}`, projected.x + 5, projected.y - 4);
        });
      });
    };
    const transformSourcePoint = (point, kind, params) => {
      if (kind === 'translate') {
        const vector = state.geometry3dVectors.find((item) => item.id === params.vectorId);
        if (!vector) throw new RangeError('Wähle einen Translationsvektor.');
        return translatePoint(point, vector);
      }
      if (kind === 'rotate') {
        const line = lineData(params.lineId);
        if (!line) throw new RangeError('Wähle eine gültige Rotationsachse.');
        return rotatePoint(point, line.from, line.to, params.angle * Math.PI / 180);
      }
      if (kind === 'reflect') {
        const plane = planeData(params.planeId);
        if (!plane) throw new RangeError('Wähle eine gültige Spiegelebene.');
        return reflectPoint(point, plane.a, plane.normal);
      }
      return scalePoint(point, params.factor);
    };
    renderGeometry3D = () => {
      state.geometry3dMeasurements.forEach((measurement) => {
        const points = measurement.points.map((id) =>
          state.geometry3dPoints.find((point) => point.id === id));
        if (measurement.kind === 'distance' && points[0] && points[1]) {
          measurement.value = distance3D(points[0], points[1]);
        } else if (measurement.kind === 'angle' && points.every(Boolean)) {
          measurement.value = angle3D(points[0], points[1], points[2]);
        } else if (measurement.kind === 'area' && points.every(Boolean)) {
          measurement.value = triangleArea3D(points[0], points[1], points[2]);
        } else if (measurement.kind === 'volume') {
          const solid = state.geometry3dSolids.find((item) => item.id === measurement.solid);
          const solidPoints = solid?.points.map((id) =>
            state.geometry3dPoints.find((point) => point.id === id));
          if (solid && solidPoints?.every(Boolean)) {
            measurement.value = solidVolume3D(solid, solidPoints);
          }
        }
      });
      renderList(document.querySelector('#geometry3d-point-list'), state.geometry3dPoints, 'point');
      renderList(document.querySelector('#geometry3d-vector-list'), state.geometry3dVectors, 'vector');
      renderList(document.querySelector('#geometry3d-line-list'), state.geometry3dLines, 'line');
      renderList(document.querySelector('#geometry3d-plane-list'), state.geometry3dPlanes, 'plane');
      renderList(document.querySelector('#geometry3d-solid-list'), state.geometry3dSolids, 'solid');
      renderList(document.querySelector('#geometry3d-polygon-list'), state.geometry3dPolygons, 'polygon');
      renderList(document.querySelector('#geometry3d-intersection-list'), state.geometry3dIntersections, 'intersection');
      renderList(document.querySelector('#geometry3d-transform-list'), state.geometry3dTransformResults, 'transform');
      renderList(document.querySelector('#geometry3d-measure-list'), state.geometry3dMeasurements, 'measurement');
      renderList(document.querySelector('#geometry3d-construction-list'), state.geometry3dConstructions, 'construction');
      renderList(document.querySelector('#geometry3d-circle-list'), state.geometry3dCircles, 'circle');
      populatePointSelects();
      populateIntersectionSelects();
      populateTransformSelects();
      populateMeasureSelects();
      populateConstructionSelects();
      populateSectionSelects();
      renderSectionSlice();
      renderOrthographicViews();
      refreshAdvanced3DOptions();
      updateThreeDRendererScene();
      scheduleSurfaceDraw();
    };
    document.querySelector('#geometry3d-add-point').addEventListener('click', () => {
      try {
        const point = normalizePoint3D(Object.fromEntries(pointInputs.map((input, index) =>
          [['x', 'y', 'z'][index], Number(input.value)])));
        state.geometry3dPoints.push({ id: `point3d-${crypto.randomUUID()}`, ...point, visible: true });
        renderGeometry3D();
      } catch (error) {
        toast(error.message);
      }
    });
    document.querySelector('#geometry3d-add-vector').addEventListener('click', () => {
      try {
        const vector = normalizePoint3D(Object.fromEntries(vectorInputs.map((input, index) =>
          [['x', 'y', 'z'][index], Number(input.value)])));
        state.geometry3dVectors.push({ id: `vector3d-${crypto.randomUUID()}`, ...vector, visible: true });
        renderGeometry3D();
      } catch (error) {
        toast(error.message);
      }
    });
    document.querySelector('#geometry3d-add-line').addEventListener('click', () => {
      const from = document.querySelector('#geometry3d-line-from').value;
      const to = document.querySelector('#geometry3d-line-to').value;
      if (!from || !to || from === to) {
        toast('Eine Linie braucht zwei verschiedene Punkte.');
        return;
      }
      state.geometry3dLines.push({ id: `line3d-${crypto.randomUUID()}`, from, to, visible: true });
      renderGeometry3D();
    });
    document.querySelector('#geometry3d-add-plane').addEventListener('click', () => {
      const points = ['geometry3d-plane-a', 'geometry3d-plane-b', 'geometry3d-plane-c']
        .map((id) => document.querySelector(`#${id}`).value);
      if (points.some((id) => !id) || new Set(points).size !== 3) {
        toast('Eine Ebene braucht drei verschiedene Punkte.');
        return;
      }
      const [a, b, c] = points.map((id) => state.geometry3dPoints.find((point) => point.id === id));
      const u = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
      const v = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z };
      const cross = {
        x: u.y * v.z - u.z * v.y,
        y: u.z * v.x - u.x * v.z,
        z: u.x * v.y - u.y * v.x,
      };
      if (Math.hypot(cross.x, cross.y, cross.z) < 1e-10) {
        toast('Die drei Punkte dürfen nicht auf einer Geraden liegen.');
        return;
      }
      state.geometry3dPlanes.push({ id: `plane3d-${crypto.randomUUID()}`, points, visible: true });
      renderGeometry3D();
    });
    document.querySelector('#geometry3d-add-solid').addEventListener('click', () => {
      const kind = document.querySelector('#geometry3d-solid-kind').value;
      const ids = ['geometry3d-solid-a', 'geometry3d-solid-b', 'geometry3d-solid-c', 'geometry3d-solid-d', 'geometry3d-solid-e']
        .map((id) => document.querySelector(`#${id}`).value);
      const required = solidPointRequirement(kind);
      const points = ids.slice(0, required).map((id) => state.geometry3dPoints.find((point) => point.id === id));
      if (points.some((point) => !point) || new Set(ids.slice(0, required)).size !== required) {
        toast('Der Körper braucht die erforderliche Anzahl verschiedener Punkte.');
        return;
      }
      const error = validateSolidPoints(kind, points);
      if (error) {
        toast(error);
        return;
      }
      state.geometry3dSolids.push({
        id: `solid3d-${crypto.randomUUID()}`, kind, points: ids.slice(0, required), visible: true,
      });
      renderGeometry3D();
    });
    document.querySelector('#geometry3d-finish-polygon').addEventListener('click', () => {
      const ids = geometry3dPendingPoints;
      if (ids.length < 3) {
        toast('Ein Polygon braucht mindestens drei verschiedene Punkte.');
        return;
      }
      const points = ids.map((id) => state.geometry3dPoints.find((point) => point.id === id));
      let plane;
      try {
        plane = planeFromThreePoints(points[0], points[1], points[2]);
      } catch (error) {
        toast(error.message);
        return;
      }
      if (points.some((point) =>
        Math.abs(dot(plane.normal, point) + plane.d) > 1e-7)) {
        toast('Alle Polygonpunkte müssen in derselben Ebene liegen.');
        return;
      }
      state.geometry3dPolygons.push({
        id: `polygon3d-${crypto.randomUUID()}`,
        points: [...ids],
        visible: true,
      });
      geometry3dPendingPoints = [];
      setGeometry3DMode('select');
      renderGeometry3D();
    });
    document.querySelector('#geometry3d-add-extrusion').addEventListener('click', () => {
      const polygon = state.geometry3dPolygons.find((item) =>
        item.id === document.querySelector('#geometry3d-extrude-polygon').value);
      const height = Number(document.querySelector('#geometry3d-extrude-height').value);
      if (!polygon || !Number.isFinite(height) || Math.abs(height) < 1e-10) {
        toast('Wähle ein Polygon und eine endliche Extrusionshöhe ungleich null.');
        return;
      }
      try {
        const base = polygon.points.map((id) =>
          state.geometry3dPoints.find((point) => point.id === id));
        const topIds = base.map((point) => {
          const top = normalizePoint3D({ x: point.x, y: point.y, z: point.z + height });
          const id = `point3d-${crypto.randomUUID()}`;
          state.geometry3dPoints.push({ id, ...top, visible: true });
          return id;
        });
        const count = base.length;
        const faces = [
          Array.from({ length: count }, (_, index) => count - index - 1),
          Array.from({ length: count }, (_, index) => count + index),
          ...Array.from({ length: count }, (_, index) => [
            index, (index + 1) % count, count + (index + 1) % count, count + index,
          ]),
        ];
        state.geometry3dSolids.push({
          id: `solid3d-${crypto.randomUUID()}`,
          kind: 'polyhedron',
          points: [...polygon.points, ...topIds],
          faces,
          sourcePolygon: polygon.id,
          visible: true,
        });
        renderGeometry3D();
      } catch (error) {
        toast(error.message);
      }
    });
    document.querySelector('#line3d-equation-add').addEventListener('click', () => {
      try {
        const readVector = (prefix) => normalizePoint3D(Object.fromEntries(['x', 'y', 'z'].map((axis) => [
          axis,
          Number(document.querySelector(`#${prefix}-${axis}`).value),
        ])));
        const point = readVector('line3d-point');
        const direction = readVector('line3d-direction');
        if (Math.hypot(direction.x, direction.y, direction.z) < 1e-10) {
          throw new RangeError('Die Geradenrichtung darf nicht der Nullvektor sein.');
        }
        const endpoint = normalizePoint3D(addVector3D(point, direction));
        const from = `point3d-${crypto.randomUUID()}`;
        const to = `point3d-${crypto.randomUUID()}`;
        state.geometry3dPoints.push({ id: from, ...point, visible: true }, { id: to, ...endpoint, visible: true });
        state.geometry3dLines.push({ id: `line3d-${crypto.randomUUID()}`, from, to, visible: true });
        renderGeometry3D();
      } catch (error) {
        toast(error.message);
      }
    });
    document.querySelector('#plane3d-equation-add').addEventListener('click', () => {
      try {
        const parsed = parsePlaneEquation(document.querySelector('#plane3d-equation-input').value);
        const normalLength = Math.hypot(parsed.normal.x, parsed.normal.y, parsed.normal.z);
        const reference = Math.abs(parsed.normal.z / normalLength) < 0.9
          ? { x: 0, y: 0, z: 1 }
          : { x: 1, y: 0, z: 0 };
        const first = cross(parsed.normal, reference);
        const firstLength = Math.hypot(first.x, first.y, first.z);
        const u = { x: first.x / firstLength, y: first.y / firstLength, z: first.z / firstLength };
        const n = { x: parsed.normal.x / normalLength, y: parsed.normal.y / normalLength, z: parsed.normal.z / normalLength };
        const v = cross(n, u);
        const coordinates = [
          parsed.point,
          addVector3D(parsed.point, u),
          addVector3D(parsed.point, v),
        ].map(normalizePoint3D);
        const ids = coordinates.map((point) => {
          const id = `point3d-${crypto.randomUUID()}`;
          state.geometry3dPoints.push({ id, ...point, visible: true });
          return id;
        });
        state.geometry3dPlanes.push({ id: `plane3d-${crypto.randomUUID()}`, points: ids, visible: true });
        renderGeometry3D();
      } catch (error) {
        toast(error.message);
      }
    });
    document.querySelector('#geometry3d-intersection-kind').addEventListener('change', populateIntersectionSelects);
    document.querySelector('#geometry3d-add-intersection').addEventListener('click', () => {
      const kind = document.querySelector('#geometry3d-intersection-kind').value;
      const first = document.querySelector('#geometry3d-intersection-first').value;
      const second = document.querySelector('#geometry3d-intersection-second').value;
      if (!first || !second || !intersectionGeometry(kind, first, second)) {
        toast('Die beiden Objekte schneiden sich nicht oder sind parallel.');
        return;
      }
      state.geometry3dIntersections.push({
        id: `intersection3d-${crypto.randomUUID()}`, kind, first, second, visible: true,
      });
      if (kind === 'sphere-plane') {
        state.geometry3dCircles.push({
          id: `circle3d-${crypto.randomUUID()}`,
          sphere: first,
          plane: second,
          visible: true,
        });
      }
      renderGeometry3D();
    });
    document.querySelector('#geometry3d-construction-kind').addEventListener('change', populateConstructionSelects);
    document.querySelector('#geometry3d-add-construction').addEventListener('click', () => {
      const kind = document.querySelector('#geometry3d-construction-kind').value;
      const reference = document.querySelector('#geometry3d-construction-reference').value;
      const through = document.querySelector('#geometry3d-construction-through').value;
      const direction = document.querySelector('#geometry3d-construction-direction').value;
      const construction = {
        id: `construction3d-${crypto.randomUUID()}`,
        kind,
        reference,
        through,
        direction,
        visible: true,
      };
      const geometry = constructionGeometry(construction);
      if (!reference || !through ||
        (kind === 'tangent-line-sphere' || kind === 'tangent-line-circle') && !direction ||
        !geometry) {
        toast('Wähle eine gültige Referenz und einen Durchgangspunkt.');
        return;
      }
      let targetLine = '';
      let targetPlane = '';
      if (geometry.kind === 'line') {
        targetLine = `line3d-${crypto.randomUUID()}`;
        state.geometry3dLines.push({
          id: targetLine,
          from: through,
          to: `point3d-${crypto.randomUUID()}`,
          visible: true,
        });
        const targetPoint = state.geometry3dPoints.find((point) => point.id === through);
        state.geometry3dPoints.push({
          id: state.geometry3dLines.at(-1).to,
          x: geometry.to.x,
          y: geometry.to.y,
          z: geometry.to.z,
          visible: true,
        });
        if (!targetPoint) return;
      } else {
        targetPlane = `plane3d-${crypto.randomUUID()}`;
        const basis = { x: 1, y: 0, z: 0 };
        const u = cross(geometry.normal, basis);
        const uLength = Math.hypot(u.x, u.y, u.z);
        const basis1 = uLength > 1e-10
          ? { x: u.x / uLength, y: u.y / uLength, z: u.z / uLength }
          : { x: 0, y: 1, z: 0 };
        const basis2 = cross(geometry.normal, basis1);
        const ids = Array.from({ length: 3 }, () => `point3d-${crypto.randomUUID()}`);
        const throughPoint = state.geometry3dPoints.find((point) => point.id === through);
        if (!throughPoint) return;
        const candidates = [
          throughPoint,
          { x: throughPoint.x + basis1.x, y: throughPoint.y + basis1.y, z: throughPoint.z + basis1.z },
          { x: throughPoint.x + basis2.x, y: throughPoint.y + basis2.y, z: throughPoint.z + basis2.z },
        ];
        candidates.slice(1).forEach((point, index) => {
          state.geometry3dPoints.push({ id: ids[index + 1], ...point, visible: true });
        });
        state.geometry3dPlanes.push({ id: targetPlane, points: [through, ids[1], ids[2]], visible: true });
      }
      state.geometry3dConstructions.push({ ...construction, targetLine, targetPlane });
      renderGeometry3D();
    });
    document.querySelector('#geometry3d-transform-source-kind').addEventListener('change', populateTransformSelects);
    document.querySelector('#geometry3d-add-transform').addEventListener('click', () => {
      try {
        const kind = document.querySelector('#geometry3d-transform-kind').value;
        const sourceKind = document.querySelector('#geometry3d-transform-source-kind').value;
        const source = document.querySelector('#geometry3d-transform-source').value;
        const params = {
          vectorId: document.querySelector('#geometry3d-transform-vector').value,
          lineId: document.querySelector('#geometry3d-transform-line').value,
          planeId: document.querySelector('#geometry3d-transform-plane').value,
          angle: Number(document.querySelector('#geometry3d-transform-angle').value),
          factor: Number(document.querySelector('#geometry3d-transform-factor').value),
        };
        if (!source || !Number.isFinite(params.angle) || !Number.isFinite(params.factor)) {
          toast('Wähle Quelle und gültige Transformationsparameter.');
          return;
        }
        const result = {
          id: `transform3d-${crypto.randomUUID()}`,
          kind,
          sourceKind,
          source,
          targetPointIds: [],
          targetSolidId: '',
          params,
          visible: true,
        };
        if (sourceKind === 'point') {
          const point = state.geometry3dPoints.find((item) => item.id === source);
          if (!point) return;
          const transformed = transformSourcePoint(point, kind, params);
          const id = `point3d-${crypto.randomUUID()}`;
          state.geometry3dPoints.push({ id, ...transformed, visible: true });
          result.targetPointIds = [id];
        } else {
          const solid = state.geometry3dSolids.find((item) => item.id === source);
          if (!solid) return;
          const sourcePoints = solid.points.map((id) =>
            state.geometry3dPoints.find((point) => point.id === id));
          if (sourcePoints.some((point) => !point)) return;
          const targetPointIds = sourcePoints.map((point) => {
            const transformed = transformSourcePoint(point, kind, params);
            const id = `point3d-${crypto.randomUUID()}`;
            state.geometry3dPoints.push({ id, ...transformed, visible: true });
            return id;
          });
          const targetSolidId = `solid3d-${crypto.randomUUID()}`;
          state.geometry3dSolids.push({
            id: targetSolidId, kind: solid.kind, points: targetPointIds, visible: true,
          });
          result.targetPointIds = targetPointIds;
          result.targetSolidId = targetSolidId;
        }
        state.geometry3dTransformResults.push(result);
        renderGeometry3D();
      } catch (error) {
        toast(error.message);
      }
    });
    document.querySelector('#geometry3d-add-measure').addEventListener('click', () => {
      const kind = document.querySelector('#geometry3d-measure-kind').value;
      const ids = ['geometry3d-measure-a', 'geometry3d-measure-b', 'geometry3d-measure-c']
        .map((id) => document.querySelector(`#${id}`).value);
      const solidId = document.querySelector('#geometry3d-measure-solid').value;
      const points = ids.map((id) => state.geometry3dPoints.find((point) => point.id === id));
      let value = NaN;
      if (kind === 'distance') value = points[0] && points[1] ? distance3D(points[0], points[1]) : NaN;
      if (kind === 'angle') value = points[0] && points[1] && points[2] ? angle3D(points[0], points[1], points[2]) : NaN;
      if (kind === 'area') value = points[0] && points[1] && points[2] ? triangleArea3D(points[0], points[1], points[2]) : NaN;
      if (kind === 'volume') {
        const solid = state.geometry3dSolids.find((item) => item.id === solidId);
        const solidPoints = solid?.points.map((id) =>
          state.geometry3dPoints.find((point) => point.id === id));
        value = solid && solidPoints?.every(Boolean) ? solidVolume3D(solid, solidPoints) : NaN;
      }
      if (!Number.isFinite(value)) {
        toast('Wähle gültige Punkte oder einen gültigen Körper für die Messung.');
        return;
      }
      state.geometry3dMeasurements.push({
        id: `measure3d-${crypto.randomUUID()}`,
        kind,
        points: kind === 'volume' ? [] : ids.slice(0, kind === 'distance' ? 2 : 3),
        solid: kind === 'volume' ? solidId : '',
        value,
        visible: true,
      });
      renderGeometry3D();
    });
    ['#geometry3d-point-list', '#geometry3d-vector-list', '#geometry3d-line-list', '#geometry3d-plane-list', '#geometry3d-solid-list', '#geometry3d-polygon-list', '#geometry3d-intersection-list', '#geometry3d-transform-list', '#geometry3d-measure-list', '#geometry3d-construction-list', '#geometry3d-circle-list'].forEach((selector) => {
      document.querySelector(selector).addEventListener('click', (event) => {
        const button = event.target.closest('[data-action]');
        if (!button) return;
        const collections = {
          point: state.geometry3dPoints,
          vector: state.geometry3dVectors,
          line: state.geometry3dLines,
          plane: state.geometry3dPlanes,
          solid: state.geometry3dSolids,
          polygon: state.geometry3dPolygons,
          intersection: state.geometry3dIntersections,
          transform: state.geometry3dTransformResults,
          measurement: state.geometry3dMeasurements,
          construction: state.geometry3dConstructions,
          circle: state.geometry3dCircles,
        };
        const collection = collections[button.dataset.kind];
        const item = collection.find((entry) => entry.id === button.dataset.id);
        if (!item) return;
        if (button.dataset.action === 'edit') {
          const row = button.closest('.geometry3d-row');
          const inputs = [...row.querySelectorAll('input[data-axis]')];
          const coordinates = Object.fromEntries(inputs.map((input) => [input.dataset.axis, Number(input.value)]));
          try {
            const point = normalizePoint3D(coordinates);
            item.x = point.x;
            item.y = point.y;
            item.z = point.z;
            state.geometry3dTransformResults.forEach((result) => {
              if (result.sourceKind === 'point' && result.source === item.id) {
                const transformed = transformSourcePoint(item, result.kind, result.params);
                const target = state.geometry3dPoints.find((point) => point.id === result.targetPointIds[0]);
                if (target) Object.assign(target, transformed);
              } else if (result.sourceKind === 'solid') {
                const solid = state.geometry3dSolids.find((entry) => entry.id === result.source);
                if (!solid?.points.includes(item.id)) return;
                const sourcePoints = solid.points.map((id) =>
                  state.geometry3dPoints.find((point) => point.id === id));
                if (sourcePoints.some((point) => !point)) return;
                sourcePoints.forEach((sourcePoint, index) => {
                  const transformed = transformSourcePoint(sourcePoint, result.kind, result.params);
                  const target = state.geometry3dPoints.find((point) =>
                    point.id === result.targetPointIds[index]);
                  if (target) Object.assign(target, transformed);
                });
              }
            });
            renderGeometry3D();
          } catch (error) {
            toast(error.message);
          }
          return;
        }
        if (button.dataset.action === 'visibility') {
        item.visible = !item.visible;
        if (button.dataset.kind === 'transform') {
          item.targetPointIds.forEach((id) => {
            const point = state.geometry3dPoints.find((entry) => entry.id === id);
            if (point) point.visible = item.visible;
          });
          const solid = state.geometry3dSolids.find((entry) => entry.id === item.targetSolidId);
          if (solid) solid.visible = item.visible;
        }
        }
        else {
          collection.splice(collection.indexOf(item), 1);
        if (button.dataset.kind === 'polygon') {
          const extrusions = state.geometry3dSolids.filter((solid) => solid.sourcePolygon === item.id);
          const generatedPoints = new Set(extrusions.flatMap((solid) =>
            solid.points.filter((id) => !item.points.includes(id))));
          state.geometry3dSolids = state.geometry3dSolids.filter((solid) =>
            solid.sourcePolygon !== item.id);
          state.geometry3dPoints = state.geometry3dPoints.filter((point) =>
            !generatedPoints.has(point.id));
        }
        if (button.dataset.kind === 'transform') {
          state.geometry3dPoints = state.geometry3dPoints.filter((point) =>
            !item.targetPointIds.includes(point.id));
          state.geometry3dSolids = state.geometry3dSolids.filter((solid) =>
            solid.id !== item.targetSolidId);
        }
          if (button.dataset.kind === 'point') {
            state.geometry3dLines = state.geometry3dLines.filter((line) =>
              line.from !== item.id && line.to !== item.id);
            state.geometry3dPlanes = state.geometry3dPlanes.filter((plane) =>
              !plane.points.includes(item.id));
            state.geometry3dSolids = state.geometry3dSolids.filter((solid) =>
              !solid.points.includes(item.id));
            state.geometry3dCircles = state.geometry3dCircles.filter((circle) =>
              !circle.points || !circle.points.includes(item.id));
            state.geometry3dPolygons = state.geometry3dPolygons.filter((polygon) =>
              !polygon.points.includes(item.id));
          }
        }
        if (button.dataset.kind === 'solid') {
          const affected = state.geometry3dTransformResults.filter((result) =>
            result.sourceKind === 'solid' && result.source === item.id);
          const targetPointIds = new Set(affected.flatMap((result) => result.targetPointIds));
          const targetSolidIds = new Set(affected.map((result) => result.targetSolidId).filter(Boolean));
          state.geometry3dPoints = state.geometry3dPoints.filter((point) =>
            !targetPointIds.has(point.id));
          state.geometry3dSolids = state.geometry3dSolids.filter((solid) =>
            !targetSolidIds.has(solid.id));
          state.geometry3dTransformResults = state.geometry3dTransformResults.filter((result) =>
            !affected.includes(result));
          state.geometry3dMeasurements = state.geometry3dMeasurements.filter((measurement) =>
            measurement.kind !== 'volume' || measurement.solid !== item.id);
          state.geometry3dCircles = state.geometry3dCircles.filter((circle) =>
            circle.sphere !== item.id);
        }
        if (button.dataset.kind === 'construction') {
          const targetLine = state.geometry3dLines.find((line) => line.id === item.targetLine);
          const targetPlane = state.geometry3dPlanes.find((plane) => plane.id === item.targetPlane);
          const targetPointIds = targetLine
            ? [targetLine.to]
            : targetPlane
              ? targetPlane.points.filter((id) => id !== item.through)
              : [];
          state.geometry3dLines = state.geometry3dLines.filter((line) =>
            line.id !== item.targetLine);
          state.geometry3dPlanes = state.geometry3dPlanes.filter((plane) =>
            plane.id !== item.targetPlane);
          state.geometry3dPoints = state.geometry3dPoints.filter((point) =>
            !targetPointIds.includes(point.id));
        }
        if (button.dataset.kind === 'intersection' && item.kind === 'sphere-plane') {
          state.geometry3dCircles = state.geometry3dCircles.filter((circle) =>
            circle.sphere !== item.first || circle.plane !== item.second);
        }
        if (button.dataset.kind === 'plane') {
          state.geometry3dCircles = state.geometry3dCircles.filter((circle) =>
            circle.plane !== item.id);
        }
        state.geometry3dCircles = state.geometry3dCircles.filter((circle) =>
          state.geometry3dSolids.some((solid) => solid.id === circle.sphere && solid.kind === 'sphere') &&
          state.geometry3dPlanes.some((plane) => plane.id === circle.plane));
        if (button.dataset.kind === 'point') {
          const affected = state.geometry3dTransformResults.filter((result) =>
            result.sourceKind === 'point' && result.source === item.id ||
            result.sourceKind === 'solid' && !state.geometry3dSolids.some((solid) => solid.id === result.source) ||
            result.targetPointIds.includes(item.id));
          const targetPointIds = new Set(affected.flatMap((result) => result.targetPointIds));
          const targetSolidIds = new Set(affected.map((result) => result.targetSolidId).filter(Boolean));
          state.geometry3dPoints = state.geometry3dPoints.filter((point) =>
            !targetPointIds.has(point.id));
          state.geometry3dSolids = state.geometry3dSolids.filter((solid) =>
            !targetSolidIds.has(solid.id));
          state.geometry3dTransformResults = state.geometry3dTransformResults.filter((result) =>
            !affected.includes(result));
          state.geometry3dMeasurements = state.geometry3dMeasurements.filter((measurement) =>
            !measurement.points.includes(item.id));
        }
        state.geometry3dIntersections = state.geometry3dIntersections.filter((intersection) => {
          const firstLine = state.geometry3dLines.some((line) => line.id === intersection.first);
          const secondLine = state.geometry3dLines.some((line) => line.id === intersection.second);
          const firstPlane = state.geometry3dPlanes.some((plane) => plane.id === intersection.first);
          const secondPlane = state.geometry3dPlanes.some((plane) => plane.id === intersection.second);
          const sphere = state.geometry3dSolids.some((solid) => solid.id === intersection.first && solid.kind === 'sphere');
          return intersection.kind === 'line-plane' ? firstLine && secondPlane
            : intersection.kind === 'plane-plane' ? firstPlane && secondPlane
              : intersection.kind === 'sphere-plane' ? sphere && secondPlane
                : intersection.kind === 'sphere-sphere'
                  ? sphere && state.geometry3dSolids.some((solid) =>
                    solid.id === intersection.second && solid.kind === 'sphere')
                  : intersection.kind === 'plane-solid'
                    ? firstPlane && state.geometry3dSolids.some((solid) =>
                      solid.id === intersection.second && solidMesh(solid))
                : firstLine && secondLine;
        });
        renderGeometry3D();
      });
    });
    document.querySelector('#geometry3d-section-plane').addEventListener('change', renderSectionSlice);
    document.querySelector('#geometry3d-section-solid').addEventListener('change', renderSectionSlice);
    document.querySelector('#geometry3d-section-calculate').addEventListener('click', renderSectionSlice);
    renderGeometry3D();
  }

  function setupVector3D() {
    const vectorOperation = document.querySelector('#vector3d-operation');
    const firstSelect = document.querySelector('#vector3d-first');
    const secondSelect = document.querySelector('#vector3d-second');
    const result = document.querySelector('#vector3d-result');
    const refreshVectorSelects = () => {
      [firstSelect, secondSelect].forEach((select) => {
        select.replaceChildren();
        state.geometry3dVectors.forEach((vector, index) => {
          const option = document.createElement('option');
          option.value = vector.id;
          option.textContent = `v${index + 1} (${vector.x}; ${vector.y}; ${vector.z})`;
          select.append(option);
        });
      });
    };
    const formatVector = (vector) => `(${formatValue(vector.x, 4)}; ${formatValue(vector.y, 4)}; ${formatValue(vector.z, 4)})`;
    document.querySelector('#vector3d-calculate').addEventListener('click', () => {
      const first = state.geometry3dVectors.find((vector) => vector.id === firstSelect.value);
      const second = state.geometry3dVectors.find((vector) => vector.id === secondSelect.value);
      if (!first) {
        result.textContent = 'Lege mindestens einen 3D-Vektor an.';
        return;
      }
      if (['add', 'subtract', 'dot', 'cross'].includes(vectorOperation.value) && !second) {
        result.textContent = 'Wähle einen zweiten 3D-Vektor.';
        return;
      }
      try {
        if (vectorOperation.value === 'add') result.textContent = `u + v = ${formatVector(addVector3D(first, second))}`;
        if (vectorOperation.value === 'subtract') result.textContent = `u − v = ${formatVector(subtractVector3D(first, second))}`;
        if (vectorOperation.value === 'dot') result.textContent = `u · v = ${formatValue(dotVector3D(first, second), 6)}`;
        if (vectorOperation.value === 'cross') result.textContent = `u × v = ${formatVector(crossVector3D(first, second))}`;
        if (vectorOperation.value === 'length') result.textContent = `|u| = ${formatValue(lengthVector3D(first), 6)}`;
        if (vectorOperation.value === 'unit') result.textContent = `û = ${formatVector(unitVector3D(first))}`;
      } catch (error) {
        result.textContent = error.message;
      }
    });

    const planeSelects = ['plane3d-a', 'plane3d-b', 'plane3d-c'].map((id) =>
      document.querySelector(`#${id}`));
    const refreshPlaneSelects = () => {
      planeSelects.forEach((select) => {
        const value = select.value;
        select.replaceChildren();
        state.geometry3dPoints.forEach((point, index) => {
          const option = document.createElement('option');
          option.value = point.id;
          option.textContent = `P${index + 1} (${point.x}; ${point.y}; ${point.z})`;
          select.append(option);
        });
        if ([...select.options].some((option) => option.value === value)) select.value = value;
      });
    };
    document.querySelector('#plane3d-calculate').addEventListener('click', () => {
      const ids = planeSelects.map((select) => select.value);
      const points = ids.map((id) => state.geometry3dPoints.find((point) => point.id === id));
      if (points.some((point) => !point) || new Set(ids).size !== 3) {
        document.querySelector('#plane3d-result').textContent = 'Wähle drei verschiedene Punkte.';
        return;
      }
      try {
        const plane = planeFromThreePoints(points[0], points[1], points[2]);
        const normal = plane.normal;
        const d = plane.d;
        document.querySelector('#plane3d-result').textContent =
          `Koordinatenform:\n${formatValue(normal.x, 4)}x + ${formatValue(normal.y, 4)}y + ` +
          `${formatValue(normal.z, 4)}z ${d >= 0 ? '+' : '−'} ${formatValue(Math.abs(d), 4)} = 0\n` +
          `Normalenvektor: ${formatVector(normal)}\nParameterpunkt: ${formatVector(points[0])}`;
      } catch (error) {
        document.querySelector('#plane3d-result').textContent = error.message;
      }
    });
    refreshVectorSelects();
    refreshPlaneSelects();
    const refresh = () => {
      refreshVectorSelects();
      refreshPlaneSelects();
    };
    const originalRender = renderGeometry3D;
    renderGeometry3D = () => {
      refresh();
      originalRender();
    };
  }

  function setupAdvanced3D() {
    const operation = document.querySelector('#advanced3d-operation');
    const first = document.querySelector('#advanced3d-a');
    const second = document.querySelector('#advanced3d-b');
    const output = document.querySelector('#advanced3d-result');
    const equationLine = document.querySelector('#advanced3d-line-equation');
    const equationPlane = document.querySelector('#advanced3d-plane-equation');
    const equationOutput = document.querySelector('#advanced3d-equation-result');

    const fillPoints = (select) => {
      select.replaceChildren();
      state.geometry3dPoints.forEach((point, index) => {
        const option = document.createElement('option');
        option.value = point.id;
        option.textContent = `P${index + 1} (${point.x}; ${point.y}; ${point.z})`;
        select.append(option);
      });
    };
    const fillLines = (select) => {
      select.replaceChildren();
      state.geometry3dLines.forEach((line, index) => {
        const option = document.createElement('option');
        option.value = line.id;
        option.textContent = `Linie ${index + 1}`;
        select.append(option);
      });
    };
    const fillPlanes = (select) => {
      select.replaceChildren();
      state.geometry3dPlanes.forEach((plane, index) => {
        const option = document.createElement('option');
        option.value = plane.id;
        option.textContent = `Ebene ${index + 1}`;
        select.append(option);
      });
    };
    const fillSolids = (select) => {
      select.replaceChildren();
      state.geometry3dSolids.forEach((solid, index) => {
        const option = document.createElement('option');
        option.value = solid.id;
        option.textContent = `${solid.kind} ${index + 1}`;
        select.append(option);
      });
    };
    const fillCircles = (select) => {
      select.replaceChildren();
      state.geometry3dCircles.forEach((circle, index) => {
        const option = document.createElement('option');
        option.value = circle.id;
        option.textContent = `Kreis ${index + 1}`;
        select.append(option);
      });
    };
    const fillSpheres = (select) => {
      fillSolids(select);
      [...select.options].forEach((option) => {
        if (!state.geometry3dSolids.some((solid) =>
          solid.id === option.value && solid.kind === 'sphere')) option.remove();
      });
    };
    const refreshOptions = () => {
      const type = operation.value;
      if (type === 'point-line') {
        fillPoints(first); fillLines(second);
      } else if (type === 'point-plane') {
        fillPoints(first); fillPlanes(second);
      } else if (type === 'line-angle' || type === 'line-line-distance') {
        fillLines(first); fillLines(second);
      } else if (type === 'plane-normal-angle') {
        fillLines(first); fillPlanes(second);
      } else if (type === 'plane-plane') {
        fillPlanes(first); fillPlanes(second);
      } else if (type === 'sphere-plane') {
        fillSpheres(first); fillPlanes(second);
      } else if (type === 'sphere-line') {
        fillSpheres(first); fillLines(second);
      } else if (type === 'sphere-sphere') {
        fillSpheres(first); fillSpheres(second);
      } else if (type === 'circle-circle') {
        fillCircles(first); fillCircles(second);
      } else if (type === 'plane-solid') {
        fillPlanes(first); fillSolids(second);
        [...second.options].forEach((option) => {
          const solid = state.geometry3dSolids.find((item) => item.id === option.value);
          if (!solidMesh(solid)) option.remove();
        });
      }
      fillLines(equationLine);
      fillPlanes(equationPlane);
    };
    operation.addEventListener('change', refreshOptions);
    refreshAdvanced3DOptions = refreshOptions;
    document.querySelector('#advanced3d-calculate').addEventListener('click', () => {
      const type = operation.value;
      try {
        if (type === 'point-line') {
          const point = state.geometry3dPoints.find((item) => item.id === first.value);
          const line = lineData(second.value);
          if (!point || !line) throw new RangeError('Wähle einen Punkt und eine Linie.');
          output.textContent = `Punkt–Gerade-Abstand = ${formatValue(pointLineDistance(point, line.from, line.to), 6)}`;
        } else if (type === 'point-plane') {
          const point = state.geometry3dPoints.find((item) => item.id === first.value);
          const plane = planeData(second.value);
          if (!point || !plane) throw new RangeError('Wähle einen Punkt und eine Ebene.');
          output.textContent = `Punkt–Ebenen-Abstand = ${formatValue(pointPlaneDistance(point, {
            normal: plane.normal, d: -plane.constant,
          }), 6)}`;
        } else if (type === 'line-angle') {
          const firstLine = lineData(first.value);
          const secondLine = lineData(second.value);
          if (!firstLine || !secondLine) throw new RangeError('Wähle zwei Geraden.');
          output.textContent = `Geradenwinkel = ${formatValue(angleLines3D(firstLine.direction, secondLine.direction), 4)}°`;
        } else if (type === 'plane-normal-angle') {
          const line = lineData(first.value);
          const plane = planeData(second.value);
          if (!line || !plane) throw new RangeError('Wähle eine Gerade und eine Ebene.');
          output.textContent = `Gerade–Ebenen-Winkel = ${formatValue(anglePlaneNormal3D(line.direction, plane.normal), 4)}°`;
        } else if (type === 'plane-plane') {
          const firstPlane = planeData(first.value);
          const secondPlane = planeData(second.value);
          if (!firstPlane || !secondPlane) throw new RangeError('Wähle zwei Ebenen.');
          const intersection = planeIntersectionLine(
            { normal: firstPlane.normal, d: -firstPlane.constant },
            { normal: secondPlane.normal, d: -secondPlane.constant },
          );
          output.textContent = intersection
            ? `Schnittgerade\nPunkt ${formatVector3D(intersection.point)}\nRichtung ${formatVector3D(intersection.direction)}`
            : 'Die Ebenen sind parallel oder identisch.';
        } else if (type === 'line-line-distance') {
          const firstLine = lineData(first.value);
          const secondLine = lineData(second.value);
          if (!firstLine || !secondLine) throw new RangeError('Wähle zwei Geraden.');
          output.textContent = `Geradenabstand = ${formatValue(lineLineDistance(firstLine.from, firstLine.to, secondLine.from, secondLine.to), 6)}`;
        } else if (type === 'sphere-plane') {
          const solid = state.geometry3dSolids.find((item) => item.id === first.value && item.kind === 'sphere');
          const plane = planeData(second.value);
          if (!solid || !plane) throw new RangeError('Wähle eine Kugel und eine Ebene.');
          const center = state.geometry3dPoints.find((point) => point.id === solid.points[0]);
          const radiusPoint = state.geometry3dPoints.find((point) => point.id === solid.points[1]);
          if (!center || !radiusPoint) throw new RangeError('Die Kugel ist unvollständig.');
          const radius = distance3D(center, radiusPoint);
          const circle = spherePlaneCircle(
            { center, radius },
            { normal: plane.normal, d: -plane.constant },
          );
          output.textContent = circle
            ? `Kugel–Ebenen-Kreis\nRadius ${formatValue(circle.radius, 6)}\nMittelpunkt ${formatVector3D(circle.center)}`
            : 'Ebene schneidet die Kugel nicht.';
        } else if (type === 'sphere-line') {
          const solid = state.geometry3dSolids.find((item) => item.id === first.value && item.kind === 'sphere');
          const line = lineData(second.value);
          if (!solid || !line) throw new RangeError('Wähle eine Kugel und eine Linie.');
          const center = state.geometry3dPoints.find((point) => point.id === solid.points[0]);
          const radiusPoint = state.geometry3dPoints.find((point) => point.id === solid.points[1]);
          if (!center || !radiusPoint) throw new RangeError('Die Kugel ist unvollständig.');
          const radius = distance3D(center, radiusPoint);
          const intersections = sphereLineIntersections({ center, radius }, line.from, line.to);
          output.textContent = intersections.length
            ? `Schnittpunkte:\n${intersections.map(formatVector3D).join('\n')}`
            : 'Die Linie schneidet die Kugel nicht.';
        } else if (type === 'sphere-sphere') {
          const firstSphere = sphereData(state.geometry3dSolids.find((item) => item.id === first.value));
          const secondSphere = sphereData(state.geometry3dSolids.find((item) => item.id === second.value));
          if (!firstSphere || !secondSphere) throw new RangeError('Wähle zwei Kugeln.');
          const intersection = sphereSphereIntersection(firstSphere, secondSphere);
          output.textContent = !intersection
            ? 'Die Kugeln schneiden sich nicht.'
            : intersection.kind === 'coincident'
              ? 'Die Kugeln sind identisch; ihre Schnittmenge ist die gesamte Kugel.'
              : `Schnittkreis\nMittelpunkt ${formatVector3D(intersection.center)}\nRadius ${formatValue(intersection.radius, 6)}`;
        } else if (type === 'circle-circle') {
          const firstCircle = circleData(state.geometry3dCircles.find((item) => item.id === first.value));
          const secondCircle = circleData(state.geometry3dCircles.find((item) => item.id === second.value));
          if (!firstCircle || !secondCircle) throw new RangeError('Wähle zwei gültige 3D-Kreise.');
          const intersections = circleCircleIntersections3D(firstCircle, secondCircle);
          output.textContent = intersections === null
            ? 'Die Kreise sind identisch; es gibt unendlich viele Schnittpunkte.'
            : intersections.length
              ? `Schnittpunkte:\n${intersections.map(formatVector3D).join('\n')}`
              : 'Die Kreise schneiden sich nicht in derselben Ebene.';
        } else if (type === 'plane-solid') {
          const intersection = intersectionGeometry('plane-solid', first.value, second.value);
          output.textContent = intersection
            ? `Schnittpolygon mit ${intersection.points.length} Eckpunkten:\n${intersection.points.map(formatVector3D).join('\n')}`
            : 'Die Ebene schneidet das Polyeder nicht in einem Polygon.';
        }
      } catch (error) {
        output.textContent = error.message;
      }
    });
    document.querySelector('#advanced3d-equation-calculate').addEventListener('click', () => {
      try {
        fillLines(equationLine);
        fillPlanes(equationPlane);
        const line = lineData(equationLine.value);
        const plane = planeData(equationPlane.value);
        const parts = [];
        if (line) {
          parts.push(`Gerade: g(t) = ${formatVector3D(line.from)} + t · ${formatVector3D(line.direction)}`);
        }
        if (plane) {
          parts.push(`Ebene: ${formatCoefficient(plane.normal.x)}x + ${formatCoefficient(plane.normal.y)}y + ${formatCoefficient(plane.normal.z)}z = ${formatValue(plane.constant, 6)}`);
          parts.push(`Normalenform: ${formatVector3D(plane.normal)} · (x;y;z) = ${formatValue(plane.constant, 6)}`);
        }
        if (!line && !plane) throw new RangeError('Wähle mindestens eine Linie oder Ebene.');
        equationOutput.textContent = parts.join('\n');
      } catch (error) {
        equationOutput.textContent = error.message;
      }
    });
    document.querySelector('#plane3d-equation-cas').addEventListener('click', () => {
      const plane = planeData(equationPlane.value);
      if (!plane) {
        toast('Wähle zuerst eine gültige Ebene.');
        return;
      }
      if (Math.abs(plane.normal.x) < 1e-10) {
        toast('Diese Ebene hat keinen eindeutigen Schnittpunkt mit der x-Achse.');
        return;
      }
      document.querySelector('#cas-expression').value = `${plane.normal.x}*x = ${plane.constant}`;
      switchModule('cas');
    });
    refreshOptions();
  }

  function formatVector3D(vector) {
    return `(${formatValue(vector.x, 4)}; ${formatValue(vector.y, 4)}; ${formatValue(vector.z, 4)})`;
  }

  function formatCoefficient(value) {
    const formatted = formatValue(value, 6);
    return Number(formatted) >= 0 ? formatted : `- ${Math.abs(Number(formatted))}`;
  }

  function setupSurfaceInput() {
    document.addEventListener('keydown', (event) => {
      if (!state.geometry3dSelected || event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) return;
      if (event.key !== 'Delete' && event.key !== 'Backspace') return;
      event.preventDefault();
      const selected = state.geometry3dSelected;
      if (selected.type === 'solid') {
        state.geometry3dSolids = state.geometry3dSolids.filter((solid) => solid.id !== selected.id);
      } else if (selected.type === 'bezier') {
        state.geometry3dBezierSurfaces = state.geometry3dBezierSurfaces.filter((surface) => surface.id !== selected.id);
      } else if (selected.type === 'nurbs') {
        state.geometry3dNurbsSurfaces = state.geometry3dNurbsSurfaces.filter((surface) => surface.id !== selected.id);
      }
      state.geometry3dSelected = null;
      renderGeometry3D();
      toast('Ausgewähltes 3D-Objekt entfernt.');
    });
    document.querySelector('#geometry3d-snap').addEventListener('change', (event) => {
      state.geometry3dSnap = event.target.checked;
    });
    document.querySelector('#geometry3d-snap-spacing').addEventListener('change', (event) => {
      const spacing = Number(event.target.value);
      state.geometry3dSnapSpacing = Number.isFinite(spacing) && spacing > 0
        ? Math.min(100, spacing)
        : 1;
    });
    interactionCanvas.addEventListener('pointerdown', (event) => {
      if (geometry3dMode === 'select') return;
      const snapshot = captureGeometry3D();
      requestAnimationFrame(() => {
        if (geometry3DStateChanged(snapshot)) pushGeometry3DUndo(snapshot);
      });
    }, true);
    interactionCanvas.addEventListener('pointerdown', (event) => {
      const bounds = interactionCanvas.getBoundingClientRect();
      const screenX = event.clientX - bounds.left;
      const screenY = event.clientY - bounds.top;
      const point = projectedPointAt(screenX, screenY, bounds.width, bounds.height);
      if (geometry3dMode === 'select' && threeDRenderer) {
        const hit = threeDRenderer.raycast(screenX, screenY);
        if (hit) {
          state.geometry3dSelected = { type: hit.objectType, id: hit.objectId };
          threeDRenderer.setSelected(hit.objectType, hit.objectId);
        } else {
          state.geometry3dSelected = null;
          threeDRenderer.setSelected(null, null);
        }
      }
      if (geometry3dMode === 'point') {
        const world = inverseScreenToWorld(screenX, screenY, 0, bounds.width, bounds.height);
        const snapped = threeDRenderer
          ? threeDRenderer.snapPoint(world, state.geometry3dSnap, state.geometry3dSnapSpacing)
          : world;
        state.geometry3dPoints.push({
          id: `point3d-${crypto.randomUUID()}`,
          x: Math.round(snapped.x * 10000) / 10000,
          y: Math.round(snapped.y * 10000) / 10000,
          z: Math.round(snapped.z * 10000) / 10000,
          visible: true,
        });
        renderGeometry3D();
        return;
      }
      if (geometry3dMode === 'circle') {
        if (!point || geometry3dPendingPoints.includes(point.id)) return;
        geometry3dPendingPoints.push(point.id);
        if (geometry3dPendingPoints.length < 3) {
          document.querySelector('.surface-hint').textContent =
            `Noch ${3 - geometry3dPendingPoints.length} Punkt für den 3D-Kreis.`;
          return;
        }
        if (geometry3dMode === 'polygon') {
          if (!point || geometry3dPendingPoints.includes(point.id)) return;
          geometry3dPendingPoints.push(point.id);
          document.querySelector('.surface-hint').textContent =
            `${geometry3dPendingPoints.length} Polygonpunkte ausgewählt · Polygon abschließen`;
          return;
        }
        const points = geometry3dPendingPoints.map((id) =>
          state.geometry3dPoints.find((item) => item.id === id));
        if (points.some((item) => !item) || !threePointCircleData(points)) {
          toast('Die drei Punkte dürfen nicht auf einer Geraden liegen.');
          geometry3dPendingPoints = [];
          setGeometry3DMode('circle');
          return;
        }
        state.geometry3dCircles.push({
          id: `circle3d-${crypto.randomUUID()}`,
          points: [...geometry3dPendingPoints],
          visible: true,
        });
        geometry3dPendingPoints = [];
        renderGeometry3D();
        setGeometry3DMode('circle');
        return;
      }
      if (geometry3dMode === 'body') {
        if (!point || geometry3dPendingPoints.includes(point.id)) return;
        geometry3dPendingPoints.push(point.id);
        const kind = document.querySelector('#geometry3d-body-kind').value;
        const required = solidPointRequirement(kind);
        if (geometry3dPendingPoints.length < required) {
          document.querySelector('.surface-hint').textContent =
            `Noch ${required - geometry3dPendingPoints.length} Punkt${required - geometry3dPendingPoints.length === 1 ? '' : 'e'} für den Körper.`;
          return;
        }
        const points = geometry3dPendingPoints.map((id) =>
          state.geometry3dPoints.find((item) => item.id === id));
        const error = validateSolidPoints(kind, points);
        if (error) {
          toast(error);
          geometry3dPendingPoints = [];
          setGeometry3DMode('body');
          return;
        }
        state.geometry3dSolids.push({
          id: `solid3d-${crypto.randomUUID()}`,
          kind,
          points: [...geometry3dPendingPoints],
          visible: true,
        });
        geometry3dPendingPoints = [];
        renderGeometry3D();
        setGeometry3DMode('body');
        return;
      }
      if (geometry3dMode === 'line' || geometry3dMode === 'plane') {
        if (!point || geometry3dPendingPoints.includes(point.id)) return;
        geometry3dPendingPoints.push(point.id);
        const required = geometry3dMode === 'line' ? 2 : 3;
        if (geometry3dPendingPoints.length < required) {
          document.querySelector('.surface-hint').textContent =
            geometry3dMode === 'line'
              ? `Noch ${required - geometry3dPendingPoints.length} Punkt für die Linie.`
              : `Noch ${required - geometry3dPendingPoints.length} Punkt für die Ebene.`;
          return;
        }
        if (geometry3dMode === 'line') {
          state.geometry3dLines.push({
            id: `line3d-${crypto.randomUUID()}`,
            from: geometry3dPendingPoints[0],
            to: geometry3dPendingPoints[1],
            visible: true,
          });
        } else {
          const [a, b, c] = geometry3dPendingPoints.map((id) =>
            state.geometry3dPoints.find((item) => item.id === id));
          const u = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
          const v = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z };
          const normal = cross(u, v);
          if (Math.hypot(normal.x, normal.y, normal.z) < 1e-10) {
            toast('Die drei Punkte dürfen nicht auf einer Geraden liegen.');
            geometry3dPendingPoints = [];
            setGeometry3DMode('plane');
            return;
          }
          state.geometry3dPlanes.push({
            id: `plane3d-${crypto.randomUUID()}`,
            points: [...geometry3dPendingPoints],
            visible: true,
          });
        }
        geometry3dPendingPoints = [];
        renderGeometry3D();
        setGeometry3DMode(geometry3dMode);
        return;
      }
      if (geometry3dMode === 'select' && point) {
        surfacePointDrag = {
          id: point.id,
          origin: { x: point.x, y: point.y, z: point.z },
          startX: event.clientX,
          startY: event.clientY,
          moved: false,
          historyCaptured: false,
        };
        interactionCanvas.setPointerCapture(event.pointerId);
        return;
      }
      surfacePointer = { x: event.clientX, y: event.clientY, camera: { ...state.surfaceCamera } };
      interactionCanvas.setPointerCapture(event.pointerId);
      interactionCanvas.classList.add('is-orbiting');
    });
    interactionCanvas.addEventListener('pointermove', (event) => {
      const bounds = interactionCanvas.getBoundingClientRect();
      if (surfacePointDrag && event.buttons === 1) {
        const point = state.geometry3dPoints.find((item) => item.id === surfacePointDrag.id);
        if (!point) return;
        const dx = event.clientX - surfacePointDrag.startX;
        const dy = event.clientY - surfacePointDrag.startY;
        if (Math.hypot(dx, dy) < 2) return;
        if (!surfacePointDrag.historyCaptured) {
          pushGeometry3DUndo(captureGeometry3D());
          surfacePointDrag.historyCaptured = true;
        }
        surfacePointDrag.moved = true;
        if (event.shiftKey) {
          const scale = Math.min(bounds.width, bounds.height) /
            (state.surfaceRange * 2.5) * state.surfaceCamera.zoom;
          const cosine = Math.cos(state.surfaceCamera.elevation);
          point.z = surfacePointDrag.origin.z +
            (Math.abs(cosine) > 1e-6 ? -dy / (scale * cosine) : -dy / scale);
        } else {
          const screenX = event.clientX - bounds.left;
          const screenY = event.clientY - bounds.top;
          const world = threeDRenderer
            ? threeDRenderer.unprojectOnPlane(
              screenX, screenY,
              surfacePointDrag.origin,
              { x: 0, y: 0, z: 1 },
            )
            : inverseScreenToWorld(screenX, screenY, surfacePointDrag.origin.z, bounds.width, bounds.height);
          if (!world) return;
          const snapped = threeDRenderer
            ? threeDRenderer.snapPoint(world, state.geometry3dSnap, state.geometry3dSnapSpacing)
            : world;
          point.x = snapped.x;
          point.y = snapped.y;
        }
        refreshTransformTargets(point);
        renderGeometry3D();
        scheduleSurfaceDraw();
        return;
      }
      if (!surfacePointer || event.buttons !== 1) return;
      state.surfaceCamera = {
        ...surfacePointer.camera,
        azimuth: surfacePointer.camera.azimuth + (event.clientX - surfacePointer.x) / bounds.width * Math.PI * 2,
        elevation: Math.max(-1.3, Math.min(1.3, surfacePointer.camera.elevation + (event.clientY - surfacePointer.y) / bounds.height * Math.PI)),
      };
      scheduleSurfaceDraw();
    });
    interactionCanvas.addEventListener('pointerup', () => {
      surfacePointDrag = null;
      surfacePointer = null;
      interactionCanvas.classList.remove('is-orbiting');
    });
    interactionCanvas.addEventListener('pointercancel', () => {
      surfacePointDrag = null;
      surfacePointer = null;
      interactionCanvas.classList.remove('is-orbiting');
    });
    interactionCanvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      state.surfaceCamera.zoom = Math.max(0.35, Math.min(3, state.surfaceCamera.zoom * (event.deltaY < 0 ? 1.1 : 0.9)));
      scheduleSurfaceDraw();
    }, { passive: false });
    document.querySelectorAll('[data-geometry3d-mode]').forEach((button) => {
      button.addEventListener('click', () => setGeometry3DMode(button.dataset.geometry3dMode));
    });
    document.querySelector('#geometry3d-body-kind').addEventListener('change', () => {
      geometry3dPendingPoints = [];
      setGeometry3DMode('body');
    });
    document.querySelectorAll('[data-geometry3d-view]').forEach((button) => {
      button.addEventListener('click', () => {
        const views = {
          xy: { azimuth: 0, elevation: 1.25, zoom: 1 },
          xz: { azimuth: 0, elevation: 0, zoom: 1 },
          yz: { azimuth: Math.PI / 2, elevation: 0, zoom: 1 },
        };
        state.surfaceCamera = { ...views[button.dataset.geometry3dView] };
        scheduleSurfaceDraw();
      });
    });
    setGeometry3DMode('select');
  }

  function setupCas() {
    document.querySelectorAll('[data-cas-action]').forEach((button) => {
      button.addEventListener('click', () => runCas(button.dataset.casAction));
    });
    document.querySelectorAll('[data-multivariable-action]').forEach((button) => {
      button.addEventListener('click', () => runMultivariableCas(button.dataset.multivariableAction));
    });
    document.querySelectorAll('[data-cas-example]').forEach((button) => {
      button.addEventListener('click', () => {
        document.querySelector('#cas-expression').value = button.dataset.casExample;
        if (button.dataset.casAt !== undefined) {
          document.querySelector('#cas-at-value').value = button.dataset.casAt;
        }
        if (button.dataset.casLower !== undefined) {
          document.querySelector('#cas-integral-lower').value = button.dataset.casLower;
        }
        if (button.dataset.casUpper !== undefined) {
          document.querySelector('#cas-integral-upper').value = button.dataset.casUpper;
        }
        if (button.dataset.casAction === 'taylor') {
          document.querySelector('#cas-taylor-order').value = '5';
        }
        runCas(button.dataset.casExampleAction);
      });
    });
    document.querySelector('#cas-expression').addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) runCas('evaluate');
    });
    document.querySelector('#cas-clear').addEventListener('click', () => {
      document.querySelector('#cas-output').replaceChildren();
    });
  }

  function runCas(action) {
    const source = document.querySelector('#cas-expression').value;
    const at = document.querySelector('#cas-at-value').valueAsNumber;
    const variableName = document.querySelector('#cas-symbol-variable').value;
    const needsAt = ['differentiate', 'numeric-derivative', 'evaluate', 'taylor', 'limit'].includes(action);
    if (needsAt && !Number.isFinite(at)) {
      toast('Setze für die Auswertung einen endlichen x-Wert.');
      return;
    }
    try {
      const expression = action === 'solve' ? null : parseAlgebra(source);
      let label;
      let result;
      if (action === 'simplify') {
        label = 'Vereinfachter Ausdruck';
        result = formatAlgebra(simplifyAlgebra(expression));
      } else if (action === 'factor') {
        label = 'Polynomfaktorisierung';
        result = factorPolynomialAlgebra(source);
      } else if (action === 'limit') {
        const direction = document.querySelector('#cas-limit-direction').value;
        const directionLabel = direction === 'left' ? 'linksseitiger'
          : direction === 'right' ? 'rechtsseitiger' : 'beidseitiger';
        label = `${directionLabel} Grenzwert bei x = ${formatValue(at)}`;
        const limit = numericLimit(source, at, direction);
        result = limit === Infinity ? '∞' : limit === -Infinity ? '−∞' : formatValue(limit, 10);
      } else if (action === 'differentiate') {
        const derivative = simplifyAlgebra(differentiateAlgebra(expression, variableName));
        const derivativeVariables = collectAlgebraVariables(derivative);
        label = `Symbolische Ableitung nach ${variableName}`;
        result = derivativeVariables.every((name) => name === variableName)
          ? `${formatAlgebra(derivative)}   ·   d/d${variableName} bei ${formatValue(at)} = ${formatValue(evaluateAlgebra(derivative, { [variableName]: at }))}`
          : formatAlgebra(derivative);
      } else if (action === 'integrate') {
        label = `Stammfunktion nach ${variableName}`;
        result = `${formatAlgebra(simplifyAlgebra(integrateAlgebra(expression, variableName)))} + C`;
      } else if (action === 'numeric-derivative') {
        label = `Numerische Ableitung bei x = ${formatValue(at)}`;
        result = `f′(${formatValue(at)}) ≈ ${formatValue(differentiateNumericallyAlgebra(expression, at), 8)}`;
      } else if (action === 'definite-integral') {
        const lower = document.querySelector('#cas-integral-lower').valueAsNumber;
        const upper = document.querySelector('#cas-integral-upper').valueAsNumber;
        const integral = integrateNumericallyAlgebra(expression, lower, upper);
        label = `Bestimmtes Integral von ${formatValue(lower)} bis ${formatValue(upper)}`;
        result = `∫ f(x) dx ≈ ${formatValue(integral, 8)} · Simpson-Verfahren`;
      } else if (action === 'taylor') {
        const order = document.querySelector('#cas-taylor-order').valueAsNumber;
        const polynomial = taylorPolynomialAlgebra(expression, at, order, variableName);
        label = `Taylorpolynom ${order}. Ordnung um ${variableName} = ${formatValue(at)}`;
        result = formatAlgebra(polynomial);
      } else if (action === 'solve') {
        const minimum = document.querySelector('#cas-root-min').valueAsNumber;
        const maximum = document.querySelector('#cas-root-max').valueAsNumber;
        const solution = solveAlgebraEquation(source, { minimum, maximum });
        const roots = solution.roots;
        label = solution.kind === 'polynomial' ? `Lösungen des Polynoms (Grad ${solution.degree})`
          : solution.kind === 'numeric' ? `Numerische reelle Lösungen im Intervall [${formatValue(minimum)}, ${formatValue(maximum)}]`
            : 'Gleichungsergebnis';
        result = solution.kind === 'all' ? 'Jede reelle Zahl ist eine Lösung.'
          : solution.kind === 'none' ? 'Die Gleichung hat keine Lösung.'
            : solution.kind === 'complex' ? 'Keine reellen Lösungen (negative Diskriminante).'
              : roots.length
                ? roots.map((root, index) => `x${roots.length > 1 ? `₍${index + 1}₎` : ''} ≈ ${formatValue(root, 7)}`).join('   ·   ')
                : 'Keine reellen Lösungen gefunden.';
      } else {
        label = `Funktionswert bei ${variableName} = ${formatValue(at)}`;
        result = formatValue(evaluateAlgebra(expression, { [variableName]: at }), 8);
      }
      appendCasResult(label, result);
    } catch (error) {
      appendCasResult('Rechenfehler', error.message, true);
    }
  }

  function runMultivariableCas(action) {
    try {
      const variables = document.querySelector('#cas-multivariable-variables').value
        .split(/[;,\s]+/).filter(Boolean);
      const coordinatesList = document.querySelector('#cas-multivariable-coordinates').value
        .split(/[;\s]+/).filter(Boolean)
        .map((value) => Number(value.replace(',', '.')));
      if (coordinatesList.length !== variables.length ||
          coordinatesList.some((value) => !Number.isFinite(value))) {
        throw new RangeError('Gib für jede Variable genau einen endlichen Auswertungswert ein.');
      }
      const coordinates = Object.fromEntries(
        variables.map((name, index) => [name, coordinatesList[index]])
      );
      let label;
      let result;
      if (action === 'jacobian') {
        const expressions = document.querySelector('#cas-vector-field').value
          .split(/[;\n]+/).map((source) => source.trim()).filter(Boolean)
          .map((source) => parseAlgebra(source));
        const jacobian = jacobianAlgebra(expressions, variables, coordinates);
        label = `Jacobi-Matrix im Punkt ${variables.map((name, index) =>
          `${name} = ${formatValue(coordinates[name])}`).join(', ')}`;
        result = jacobian.map((row) =>
          `[${row.map((value) => formatValue(value, 8)).join(', ')}]`
        ).join(' · ');
      } else {
        const expression = parseAlgebra(
          document.querySelector('#cas-multivariable-expression').value
        );
        if (action === 'minimize') {
          const bounds = Object.fromEntries(['x', 'y', 'z'].map((name) => {
            const lower = document.querySelector(`#cas-multivariable-${name}-lower`).valueAsNumber;
            const upper = document.querySelector(`#cas-multivariable-${name}-upper`).valueAsNumber;
            return [name, [lower, upper]];
          }));
          const optimization = minimizeBoxConstrainedAlgebra(
            expression,
            variables,
            coordinates,
            bounds,
          );
          label = 'Box-beschränkte lokale Minimierung, nicht global zertifiziert';
          result = `${optimization.converged ? 'Konvergiert' : 'Nicht konvergiert'} nach ` +
            `${optimization.iterations} Iterationen: ` +
            `${variables.map((name) => `${name} = ${formatValue(optimization.point[name], 8)}`).join(', ')}; ` +
            `f ≈ ${formatValue(optimization.value, 10)}; ` +
            `‖g_proj‖∞ ≈ ${formatValue(optimization.projectedGradientNorm, 8)}`;
        } else if (action === 'gradient') {
          const gradient = gradientAlgebra(expression, variables, coordinates);
          label = `Gradient im Punkt ${variables.map((name) =>
            `${name} = ${formatValue(coordinates[name])}`).join(', ')}`;
          result = `[${gradient.map((value) => formatValue(value, 8)).join(', ')}]`;
        } else if (action === 'hessian') {
          const hessian = hessianAlgebra(expression, variables, coordinates);
          label = `Hesse-Matrix im Punkt ${variables.map((name) =>
            `${name} = ${formatValue(coordinates[name])}`).join(', ')}`;
          result = hessian.map((row) =>
            `[${row.map((value) => formatValue(value, 8)).join(', ')}]`
          ).join(' · ');
        } else if (action === 'integrate') {
          const bounds = Object.fromEntries(['x', 'y', 'z'].map((name) => {
            const lower = document.querySelector(`#cas-multivariable-${name}-lower`).valueAsNumber;
            const upper = document.querySelector(`#cas-multivariable-${name}-upper`).valueAsNumber;
            return [name, [lower, upper]];
          }));
          const intervals = document.querySelector('#cas-multivariable-intervals').valueAsNumber;
          const integral = integrateMultipleAlgebra(expression, variables, bounds, intervals);
          label = `${variables.length}-faches bestimmtes Integral`;
          result = `≈ ${formatValue(integral, 10)} · tensorproduktierte Simpson-Näherung`;
        } else {
          throw new RangeError('Unbekannte mehrdimensionale CAS-Aktion.');
        }
      }
      appendCasResult(label, result);
    } catch (error) {
      appendCasResult('Rechenfehler', error.message, true);
    }
  }

  function appendCasResult(label, result, failed = false) {
    const entry = document.createElement('article');
    entry.className = `cas-result${failed ? ' is-error' : ''}`;
    const heading = document.createElement('span');
    heading.textContent = `${new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} · ${label}`;
    const output = document.createElement('strong');
    output.textContent = result;
    entry.append(heading, output);
    document.querySelector('#cas-output').prepend(entry);
  }

  function setupSpreadsheet() {
    sheetGrid.addEventListener('click', (event) => {
      const input = event.target.closest('[data-sheet-cell]');
      if (!input) return;
      state.selectedCell = { row: Number(input.dataset.row), column: Number(input.dataset.column) };
      syncFormulaBar();
      sheetGrid.querySelectorAll('.sheet-cell-selected').forEach((cell) => cell.classList.remove('sheet-cell-selected'));
      input.classList.add('sheet-cell-selected');
    });
    sheetGrid.addEventListener('focusin', (event) => {
      const input = event.target.closest('[data-sheet-cell]');
      if (input) input.value = String(state.sheet[Number(input.dataset.row)][Number(input.dataset.column)]);
    });
    sheetGrid.addEventListener('focusout', (event) => {
      const input = event.target.closest('[data-sheet-cell]');
      if (!input) return;
      const result = evaluateCell(state.sheet, Number(input.dataset.row), Number(input.dataset.column));
      input.value = result.value === '' ? '' : String(result.value);
    });
    sheetGrid.addEventListener('change', (event) => {
      const input = event.target.closest('[data-sheet-cell]');
      if (!input) return;
      state.sheet[Number(input.dataset.row)][Number(input.dataset.column)] = input.value.slice(0, 250);
      state.selectedCell = { row: Number(input.dataset.row), column: Number(input.dataset.column) };
      renderSheet();
    });
    document.querySelector('#sheet-formula').addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        applyFormulaBar();
      }
    });
    document.querySelector('#sheet-apply').addEventListener('click', applyFormulaBar);
    document.querySelector('#sheet-add-row').addEventListener('click', () => {
      if (state.sheet.length >= 100) {
        toast('Die Tabelle ist auf 100 Zeilen begrenzt.');
        return;
      }
      state.sheet.push(Array(SHEET_COLUMNS).fill(''));
      state.sheetRows = state.sheet.length;
      renderSheet();
    });
    document.querySelector('#sheet-clear').addEventListener('click', () => {
      state.sheet = createInitialSheet();
      state.sheetRows = state.sheet.length;
      state.selectedCell = { row: 0, column: 0 };
      renderSheet();
      toast('Tabelle auf das Beispielblatt zurückgesetzt.');
    });
    document.querySelector('#sheet-export').addEventListener('click', exportSheet);
    document.querySelectorAll('[data-sidebar-sheet-preset]').forEach((button) => {
      button.addEventListener('click', () => loadSheetPreset(button.dataset.sidebarSheetPreset));
    });
  }

  function loadSheetPreset(preset) {
    if (preset === 'quadratic') {
      state.sheet = createInitialSheet();
    } else {
      state.sheet = Array.from({ length: SHEET_ROWS }, () => Array(SHEET_COLUMNS).fill(''));
      if (preset === 'linear') {
        state.sheet[0][0] = 'x';
        state.sheet[0][1] = 'y = 2x + 1';
        for (let value = -3; value <= 3; value++) {
          const row = value + 5;
          state.sheet[row - 1][0] = String(value);
          state.sheet[row - 1][1] = `=2*A${row}+1`;
        }
      } else if (preset === 'summary') {
        state.sheet[0][0] = 'Messwert';
        [12, 15, 16, 18, 18, 20, 21].forEach((value, index) => {
          state.sheet[index + 1][0] = String(value);
        });
        [['Mittelwert', '=AVERAGE(A2:A8)'], ['Summe', '=SUM(A2:A8)'],
          ['Minimum', '=MIN(A2:A8)'], ['Maximum', '=MAX(A2:A8)']]
          .forEach(([label, formula], index) => {
            state.sheet[index + 8][0] = label;
            state.sheet[index + 8][1] = formula;
          });
      } else {
        throw new RangeError(`Unbekannte Tabellenvorlage: ${preset}`);
      }
    }
    state.sheetRows = state.sheet.length;
    state.selectedCell = { row: 0, column: 0 };
    renderSheet();
    toast('Tabellenvorlage geladen.');
  }

  function applyFormulaBar() {
    const { row, column } = state.selectedCell;
    state.sheet[row][column] = document.querySelector('#sheet-formula').value.slice(0, 250);
    renderSheet();
    sheetGrid.querySelector(`[data-row="${row}"][data-column="${column}"]`)?.focus();
    toast(`Zelle ${columnName(column)}${row + 1} aktualisiert.`);
  }

  function syncFormulaBar() {
    const { row, column } = state.selectedCell;
    document.querySelector('#sheet-selection').textContent = `${columnName(column)}${row + 1}`;
    document.querySelector('#sheet-formula').value = state.sheet[row]?.[column] ?? '';
  }

  function renderSheet() {
    const head = document.createElement('thead');
    const headerRow = document.createElement('tr');
    const corner = document.createElement('th');
    corner.scope = 'col';
    headerRow.append(corner);
    for (let column = 0; column < SHEET_COLUMNS; column++) {
      const header = document.createElement('th');
      header.scope = 'col';
      header.textContent = columnName(column);
      headerRow.append(header);
    }
    head.append(headerRow);
    const body = document.createElement('tbody');
    for (let row = 0; row < state.sheet.length; row++) {
      const tableRow = document.createElement('tr');
      const rowHeader = document.createElement('th');
      rowHeader.scope = 'row';
      rowHeader.textContent = String(row + 1);
      tableRow.append(rowHeader);
      for (let column = 0; column < SHEET_COLUMNS; column++) {
        const cell = document.createElement('td');
        const input = document.createElement('input');
        const calculated = evaluateCell(state.sheet, row, column);
        input.className = `sheet-cell${calculated.error ? ' sheet-cell-error' : ''}`;
        input.dataset.sheetCell = 'true';
        input.dataset.row = String(row);
        input.dataset.column = String(column);
        input.value = calculated.value === '' ? '' : String(calculated.value);
        input.title = calculated.error ?? `Doppelklicken oder Zelle auswählen und oben bearbeiten`;
        input.setAttribute('aria-label', `${columnName(column)}${row + 1}: ${calculated.value || 'leer'}`);
        if (row === state.selectedCell.row && column === state.selectedCell.column) input.classList.add('sheet-cell-selected');
        cell.append(input);
        tableRow.append(cell);
      }
      body.append(tableRow);
    }
    sheetGrid.replaceChildren(head, body);
    syncFormulaBar();
    const errors = sheetGrid.querySelectorAll('.sheet-cell-error').length;
    document.querySelector('#sheet-status').textContent = errors
      ? `${errors} Formel(n) mit Fehler – Zelle überfahren, um Details zu sehen.`
      : 'Formeln: =A1+B1 · =SUM(A1:A5) · =AVERAGE(B1:B5)';
  }

  function exportSheet() {
    const rows = state.sheet.map((row, rowIndex) => row.map((_value, columnIndex) => {
      const result = evaluateCell(state.sheet, rowIndex, columnIndex);
      return result.error ? '#FEHLER' : result.value;
    }));
    const csv = `\uFEFF${rows.map((row) => row.map((value) =>
      `"${String(value).replaceAll('"', '""')}"`).join(';')).join('\r\n')}`;
    downloadText('geolab-tabelle.csv', csv, 'text/csv;charset=utf-8');
    toast('Berechnete Tabellenwerte als CSV exportiert.');
  }

  function setupScript() {
    const editor = document.querySelector('#script-editor');
    const output = document.querySelector('#script-output');
    const historyList = document.querySelector('#script-history-list');
    const historyEmpty = document.querySelector('#script-history-empty');
    const benchmarkExportButton = document.querySelector('#script-benchmark-export');
    let latestBenchmarkReport = null;
    editor.value = state.scriptSource;

    const variableText = (value) => Array.isArray(value)
      ? JSON.stringify(value).replaceAll(',', '; ')
      : String(value);

    const boundedTextList = (values) => {
      const bounded = [];
      let remaining = MAX_SCRIPT_HISTORY_TEXT;
      for (const value of values.slice(0, 100)) {
        const text = String(value);
        const clipped = text.slice(0, remaining);
        bounded.push(clipped);
        remaining -= clipped.length;
        if (clipped.length !== text.length || remaining === 0) {
          bounded.push('… Verlaufsausgabe gekürzt.');
          break;
        }
      }
      if (values.length > bounded.length) bounded.push('… Weitere Zeilen ausgelassen.');
      return bounded;
    };

    const boundedVariables = (values) => {
      const bounded = [];
      let remaining = MAX_SCRIPT_HISTORY_TEXT;
      for (const [name, value] of Object.entries(values).slice(0, 100)) {
        if (remaining === 0) break;
        const boundedName = name.slice(0, Math.min(100, remaining));
        remaining -= boundedName.length;
        const boundedValue = variableText(value).slice(0, remaining);
        remaining -= boundedValue.length;
        bounded.push({ name: boundedName, value: boundedValue });
      }
      return bounded;
    };

    const renderExecutionResult = (outputLines, variables, errorMessage = '') => {
      if (errorMessage) {
        output.innerHTML = `<div class="module-error">${escapeHtml(errorMessage)}</div>`;
        return;
      }
      const variableMarkup = variables.map(({ name, value }) =>
        `<div class="script-variable"><strong>${escapeHtml(name)}</strong><span>${escapeHtml(value)}</span></div>`,
      ).join('');
      output.innerHTML = `<div class="script-output-log">${outputLines.map((line) =>
        `<div><span>›</span>${escapeHtml(line)}</div>`).join('') || '<div class="script-empty">Keine Ausgaben.</div>'}</div>` +
        `<div class="script-variables">${variableMarkup}</div>`;
    };

    const validHistoryRecord = (record) => record && typeof record === 'object' &&
      typeof record.id === 'string' && record.id.length <= 100 &&
      typeof record.source === 'string' && record.source.length <= 100000 &&
      Number.isFinite(record.executedAt) && typeof record.success === 'boolean' &&
      Array.isArray(record.output) && record.output.length <= 102 &&
      record.output.every((line) => typeof line === 'string' && line.length <= MAX_SCRIPT_HISTORY_TEXT) &&
      Array.isArray(record.variables) && record.variables.length <= 100 &&
      record.variables.every((item) => item && typeof item.name === 'string' &&
        item.name.length <= 100 && typeof item.value === 'string' && item.value.length <= MAX_SCRIPT_HISTORY_TEXT) &&
      (record.error === null || typeof record.error === 'string' && record.error.length <= MAX_SCRIPT_HISTORY_TEXT);

    const persistHistory = () => {
      try {
        localStorage.setItem('geolab-script-history', JSON.stringify(state.scriptHistory));
        return null;
      } catch (error) {
        return error;
      }
    };

    const renderHistory = () => {
      historyEmpty.hidden = state.scriptHistory.length > 0;
      historyList.hidden = state.scriptHistory.length === 0;
      return renderPaginatedList(historyList, state.scriptHistory, (entry, index) => {
        const title = entry.source.split('\n')
          .map((line) => line.trim())
          .find((line) => line && !line.startsWith('//'))?.slice(0, 64) || 'Skript ohne Befehle';
        const item = document.createElement('li');
        item.className = 'script-history-item';

        const loadButton = document.createElement('button');
        loadButton.className = 'script-history-load';
        loadButton.type = 'button';
        loadButton.dataset.historyAction = 'load';
        loadButton.dataset.historyId = entry.id;
        loadButton.setAttribute('aria-label', `Skript aus Verlauf laden: ${title}`);
        const titleText = document.createElement('strong');
        titleText.textContent = title;
        const detail = document.createElement('small');
        const timestamp = new Date(entry.executedAt).toLocaleString('de-DE', {
          dateStyle: 'short',
          timeStyle: 'short',
        });
        detail.textContent = `${timestamp} · ${entry.success ? 'Erfolgreich' : 'Fehler'}`;
        loadButton.append(titleText, detail);

        const actions = document.createElement('div');
        actions.className = 'script-history-actions';
        const moveUp = document.createElement('button');
        moveUp.type = 'button';
        moveUp.textContent = '↑';
        moveUp.dataset.historyAction = 'up';
        moveUp.dataset.historyId = entry.id;
        moveUp.disabled = index === 0;
        moveUp.setAttribute('aria-label', `Skript nach oben verschieben: ${title}`);
        const moveDown = document.createElement('button');
        moveDown.type = 'button';
        moveDown.textContent = '↓';
        moveDown.dataset.historyAction = 'down';
        moveDown.dataset.historyId = entry.id;
        moveDown.disabled = index === state.scriptHistory.length - 1;
        moveDown.setAttribute('aria-label', `Skript nach unten verschieben: ${title}`);
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = '×';
        remove.dataset.historyAction = 'delete';
        remove.dataset.historyId = entry.id;
        remove.setAttribute('aria-label', `Skript aus Verlauf löschen: ${title}`);
        actions.append(moveUp, moveDown, remove);
        item.append(loadButton, actions);
        return item;
      }, { pageSize: 10, label: 'Skriptverlauf' });
    };

    try {
      const savedHistory = localStorage.getItem('geolab-script-history');
      if (savedHistory) {
        const parsed = JSON.parse(savedHistory);
        if (!Array.isArray(parsed)) throw new TypeError('Der gespeicherte Skriptverlauf hat ein ungültiges Format.');
        state.scriptHistory = parsed.filter(validHistoryRecord).slice(0, MAX_SCRIPT_HISTORY);
        if (state.scriptHistory.length !== Math.min(parsed.length, MAX_SCRIPT_HISTORY)) {
          toast('Ungültige oder überzählige Skripteinträge wurden aus dem Verlauf ausgelassen.');
        }
      }
    } catch (error) {
      state.scriptHistory = [];
      toast(`Skriptverlauf konnte nicht geladen werden: ${error.message}`);
    }
    renderHistory();

    historyList.addEventListener('click', (event) => {
      const actionButton = event.target.closest('button[data-history-action]');
      if (!actionButton) return;
      const { historyAction, historyId } = actionButton.dataset;
      const index = state.scriptHistory.findIndex((entry) => entry.id === historyId);
      if (index < 0) return;
      if (historyAction === 'load') {
        const entry = state.scriptHistory[index];
        editor.value = entry.source;
        state.scriptSource = entry.source;
        state.scriptOutput = entry.output;
        renderExecutionResult(entry.output, entry.variables, entry.error || '');
        editor.focus();
        toast('Skript aus dem Verlauf geladen.');
        return;
      }
      if (historyAction === 'delete') {
        state.scriptHistory.splice(index, 1);
      } else if (historyAction === 'up' && index > 0) {
        [state.scriptHistory[index - 1], state.scriptHistory[index]] =
          [state.scriptHistory[index], state.scriptHistory[index - 1]];
      } else if (historyAction === 'down' && index < state.scriptHistory.length - 1) {
        [state.scriptHistory[index + 1], state.scriptHistory[index]] =
          [state.scriptHistory[index], state.scriptHistory[index + 1]];
      } else {
        return;
      }
      const nextIndex = historyAction === 'delete'
        ? Math.min(index, state.scriptHistory.length - 1)
        : state.scriptHistory.findIndex((entry) => entry.id === historyId);
      setPaginatedListPage(historyList, Math.max(0, Math.floor(nextIndex / 10)));
      const pagination = renderHistory();
      const saveError = persistHistory();
      if (historyAction === 'delete') {
        const localIndex = index - pagination.startIndex;
        const nextItem = historyList.children[Math.min(localIndex, historyList.children.length - 1)];
        (nextItem?.querySelector('.script-history-load') || document.querySelector('#script-history-clear')).focus();
      } else {
        const localIndex = nextIndex - pagination.startIndex;
        historyList.children[localIndex]?.querySelector(`[data-history-action="${historyAction}"]`)?.focus();
      }
      toast(saveError
        ? `Skriptverlauf geändert, aber nicht gespeichert: ${saveError.message}`
        : historyAction === 'delete' ? 'Skript aus dem Verlauf gelöscht.' : 'Skriptverlauf neu sortiert.');
    });

    document.querySelector('#script-history-clear').addEventListener('click', () => {
      if (state.scriptHistory.length === 0) return;
      state.scriptHistory = [];
      setPaginatedListPage(historyList, 0);
      renderHistory();
      const saveError = persistHistory();
      toast(saveError
        ? `Skriptverlauf geleert, aber nicht gespeichert: ${saveError.message}`
        : 'Skriptverlauf geleert.');
    });

    document.querySelector('#script-run').addEventListener('click', () => {
      state.scriptSource = editor.value;
      try {
        const result = executeGeoLabScript(state.scriptSource);
        state.scriptOutput = result.output;
        const variables = boundedVariables(result.variables);
        const record = {
          id: crypto.randomUUID(),
          source: state.scriptSource,
          executedAt: Date.now(),
          success: true,
          output: boundedTextList(result.output),
          variables,
          error: null,
        };
        state.scriptHistory = [record, ...state.scriptHistory].slice(0, MAX_SCRIPT_HISTORY);
        setPaginatedListPage(historyList, 0);
        renderHistory();
        renderExecutionResult(result.output, Object.entries(result.variables).map(([name, value]) => ({
          name,
          value: variableText(value),
        })));
        const saveError = persistHistory();
        toast(saveError
          ? `Skript ausgeführt, aber der Verlauf konnte nicht gespeichert werden: ${saveError.message}`
          : 'Skript erfolgreich ausgeführt.');
      } catch (error) {
        state.scriptOutput = [];
        const record = {
          id: crypto.randomUUID(),
          source: state.scriptSource,
          executedAt: Date.now(),
          success: false,
          output: [],
          variables: [],
          error: String(error.message || error).slice(0, MAX_SCRIPT_HISTORY_TEXT),
        };
        state.scriptHistory = [record, ...state.scriptHistory].slice(0, MAX_SCRIPT_HISTORY);
        setPaginatedListPage(historyList, 0);
        renderHistory();
        renderExecutionResult([], [], record.error);
        const saveError = persistHistory();
        toast(saveError
          ? `Skript fehlgeschlagen und Verlauf nicht gespeichert: ${saveError.message}`
          : record.error);
      }
    });
    document.querySelector('#script-parallel-benchmark').addEventListener('click', async (event) => {
      const button = event.currentTarget;
      const size = Number(document.querySelector('#script-benchmark-size').value);
      const workerChoice = document.querySelector('#script-benchmark-workers').value;
      const availableWorkers = navigator.hardwareConcurrency || 2;
      const workerCount = workerChoice === 'auto'
        ? Math.min(8, Math.max(2, availableWorkers), size)
        : Number(workerChoice);
      button.disabled = true;
      benchmarkExportButton.disabled = true;
      latestBenchmarkReport = null;
      try {
        const result = await benchmarkMatrixMultiplication(size, workerCount);
        let gpuResult = null;
        let gpuError = null;
        try {
          gpuResult = await benchmarkGpuMatrixMultiplication(size);
        } catch (error) {
          gpuError = error.message;
        }
        latestBenchmarkReport = {
          schemaVersion: 1,
          generatedAt: new Date().toISOString(),
          benchmark: {
            algorithm: 'deterministic-dense-matrix-multiplication',
            matrix: {
              rows: size,
              innerDimension: size,
              columns: size,
              inputPattern: 'A[r,c]=((17r+13c+3) mod 101)/101; B[r,c]=((11r+19c+7) mod 103)/103',
            },
            cpu: {
              ...result,
              repetitions: 3,
              correctnessTolerance: 1e-10,
            },
            webgpu: gpuResult
              ? { ...gpuResult, repetitions: 3, correctnessTolerance: 1e-3 }
              : { available: false, error: gpuError },
          },
          environment: {
            userAgent: navigator.userAgent,
            platform: navigator.platform || null,
            logicalProcessorCount: navigator.hardwareConcurrency || null,
            webgpuAvailable: Boolean(navigator.gpu),
          },
          limitations: [
            'Messung gilt nur für diese Browser- und Gerätekonfiguration.',
            'Die WebGPU-Implementierung rechnet mit Float32, die CPU- und Worker-Implementierungen mit Float64.',
            'Ein exportierter Bericht ist keine unabhängige oder geräteübergreifende Leistungsvalidierung.',
          ],
        };
        benchmarkExportButton.disabled = false;
        const number = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
        const precision = new Intl.NumberFormat('de-DE', { maximumSignificantDigits: 6 });
        output.innerHTML = `<div class="script-output-log">
          <div><span>✓</span>Numerisches Ergebnis geprüft, maximale Abweichung ${precision.format(result.maximumAbsoluteError)}</div>
          <div><span>·</span>Workerstart und Aufwärmen: ${number.format(result.workerWarmupMilliseconds)} ms</div>
          <div><span>·</span>Seriell, Median aus 3 Läufen: ${number.format(result.serialMilliseconds)} ms</div>
          <div><span>·</span>${result.workerCount} Worker, Median aus 3 warmen Läufen: ${number.format(result.parallelMilliseconds)} ms</div>
          <div><span>·</span>Gemessener Beschleunigungsfaktor: ${number.format(result.speedup)}× auf diesem Gerät</div>
          ${gpuResult
    ? `<div><span>✓</span>GPU-Ergebnis geprüft, maximale Abweichung ${precision.format(gpuResult.maximumAbsoluteError)}</div>
          <div><span>·</span>GPU-Initialisierung und Aufwärmen: ${number.format(gpuResult.gpuWarmupMilliseconds)} ms</div>
          <div><span>·</span>WebGPU, Median aus 3 Läufen: ${number.format(gpuResult.gpuMilliseconds)} ms</div>
          <div><span>·</span>GPU-Beschleunigungsfaktor: ${number.format(gpuResult.speedup)}× auf diesem Gerät</div>`
    : `<div><span>!</span>GPU-Benchmark nicht verfügbar: ${escapeHtml(gpuError)}</div>`}
        </div>`;
        toast(gpuResult
          ? 'CPU-/GPU-Benchmark numerisch geprüft; Laufzeiten gelten nur für dieses Gerät.'
          : 'CPU-Benchmark geprüft; WebGPU ist in dieser Umgebung nicht verfügbar.');
      } catch (error) {
        output.innerHTML = `<div class="module-error">${escapeHtml(error.message)}</div>`;
        toast(error.message);
      } finally {
        button.disabled = false;
      }
    });
    benchmarkExportButton.addEventListener('click', () => {
      if (!latestBenchmarkReport) {
        throw new Error('Es liegt noch kein Benchmarkbericht zum Export vor.');
      }
      downloadText(
        'geolab-matrix-benchmark.json',
        JSON.stringify(latestBenchmarkReport, null, 2),
        'application/json;charset=utf-8',
      );
      toast('Benchmarkbericht lokal exportiert.');
    });
    document.querySelector('#script-clear').addEventListener('click', () => {
      output.replaceChildren();
      state.scriptOutput = [];
    });
    document.querySelector('#script-example').addEventListener('click', () => {
      editor.value = '// Reproduzierbare Analyse\nlet data = [1, 2, 3, 4, 5]\nlet a = mean(data)\nlet b = sum(data)\nprint(a)\nprint(b)\nfor i in 1:5\nprint(i * i)\nend';
      state.scriptSource = editor.value;
      editor.focus();
    });
    document.querySelector('#script-export').addEventListener('click', () => {
      downloadText('geolab-skript.gljs', state.scriptSource, 'text/plain;charset=utf-8');
      toast('Skript als GLJS-Datei exportiert.');
    });
    document.querySelector('#matlab-mat-export').addEventListener('click', () => {
      try {
        const { variables } = executeGeoLabScript(editor.value);
        const numericVariables = Object.fromEntries(Object.entries(variables).filter(([, value]) =>
          typeof value === 'number' || Array.isArray(value) &&
          (value.every((item) => Number.isFinite(item)) ||
            value.every((row) => Array.isArray(row) && row.every((item) => Number.isFinite(item)))),
        ));
        if (!Object.keys(numericVariables).length) {
          throw new RangeError('Das Skript enthält keine exportierbaren numerischen Variablen.');
        }
        const file = exportMatFile(numericVariables);
        downloadBlob('geolab-variablen.mat', new Blob([file], { type: 'application/octet-stream' }));
        toast(`${Object.keys(numericVariables).length} numerische Variablen als MATLAB-v5-Datei exportiert.`);
      } catch (error) {
        toast(`MATLAB-Export fehlgeschlagen: ${error.message}`);
      }
    });
    document.querySelector('#matlab-mat-import').addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      try {
        if (file.size > 8 * 1024 * 1024) throw new RangeError('MATLAB-Dateien dürfen höchstens 8 MB groß sein.');
        const variables = importMatFile(new Uint8Array(await file.arrayBuffer()));
        const declarations = Object.entries(variables).map(([name, value]) => {
          if (new RegExp(`^\\s*(?:let|const)\\s+${name}\\b`, 'm').test(editor.value)) {
            throw new RangeError(`Die Variable „${name}“ ist im aktuellen Skript bereits deklariert.`);
          }
          return `let ${name} = ${JSON.stringify(value)}`;
        });
        editor.value = `${declarations.join('\n')}\n\n${editor.value}`;
        state.scriptSource = editor.value;
        toast(`${Object.keys(variables).length} MATLAB-v5-Variablen am Skriptanfang importiert.`);
      } catch (error) {
        toast(`MATLAB-Import fehlgeschlagen: ${error.message}`);
      } finally {
        event.target.value = '';
      }
    });
    document.querySelector('#geogebra-ggb-export').addEventListener('click', () => {
      try {
        const documentData = getGeoGebraDocument();
        const file = exportGeoGebraFile(documentData);
        downloadBlob('geolab-konstruktion.ggb', new Blob([file], { type: 'application/zip' }));
        const flattenedRegularPolygon = documentData.objects.some((object) =>
          object.type === 'polygon' && object.regularSides);
        toast(`GeoGebra-Datei exportiert: ${documentData.objects.length} Objekte, ${documentData.functions.length} Funktionen.` +
          (flattenedRegularPolygon ? ' Regelpolygone werden als Polygone mit festen Punkten exportiert.' : ''));
      } catch (error) {
        toast(`GeoGebra-Export fehlgeschlagen: ${error.message}`);
      }
    });
    document.querySelector('#geogebra-ggb-import').addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      try {
        if (file.size > 8 * 1024 * 1024) throw new RangeError('GeoGebra-Dateien dürfen höchstens 8 MB groß sein.');
        const imported = importGeoGebraFile(new Uint8Array(await file.arrayBuffer()));
        onImportGeoGebra(imported);
        const points = imported.objects.filter((object) => object.type === 'point').length;
        const constructions = imported.objects.length - points;
        const pointsLabel = points === 1 ? 'Punkt' : 'Punkte';
        const constructionsLabel = constructions === 1 ? 'Konstruktion' : 'Konstruktionen';
        const functionsLabel = imported.functions.length === 1 ? 'Funktion' : 'Funktionen';
        toast(`GeoGebra-Datei importiert: ${points} ${pointsLabel}, ${constructions} ${constructionsLabel}, ${imported.functions.length} ${functionsLabel}.` +
          (imported.omittedObjects ? ` ${imported.omittedObjects} nicht unterstützte Objekte wurden ausgelassen.` : '') +
          (imported.warnings?.length ? ` ${imported.warnings.join(' ')}` : ''));
      } catch (error) {
        toast(`GeoGebra-Import fehlgeschlagen: ${error.message}`);
      } finally {
        event.target.value = '';
      }
    });
    document.querySelector('#compat-matlab-export').addEventListener('click', () => {
      downloadText('geolab-matrix.mat.json', JSON.stringify(
        exportMatlabJson('A', [[1, 2], [3, 4]]),
        null,
        2,
      ), 'application/json;charset=utf-8');
      toast('MATLAB-kompatible Matrix exportiert.');
    });
    document.querySelector('#compat-geogebra-export').addEventListener('click', () => {
      downloadText('geolab-geogebra.ggb.json', JSON.stringify(
        exportGeoGebraJson(getGeoGebraDocument()),
        null,
        2,
      ), 'application/json;charset=utf-8');
      toast('GeoGebra-kompatibles JSON exportiert.');
    });
    document.querySelector('#compat-notebook-export').addEventListener('click', () => {
      downloadText('geolab-analyse.geolab.ipynb.json', JSON.stringify(
        exportNotebook([{ type: 'markdown', source: '# ZenithMath-Auswertung' }, {
          type: 'code',
          source: state.scriptSource,
          output: state.scriptOutput.join('\n'),
        }]),
        null,
        2,
      ), 'application/json;charset=utf-8');
      toast('Reproduzierbares Notebook exportiert.');
    });
    document.querySelector('#script-import').addEventListener('click', () =>
      document.querySelector('#script-import-file').click());
    document.querySelector('#script-import-file').addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      if (file.size > 100000) {
        toast('Skriptdateien dürfen höchstens 100.000 Zeichen groß sein.');
        event.target.value = '';
        return;
      }
      try {
        state.scriptSource = await file.text();
        editor.value = state.scriptSource;
        toast('Skript importiert.');
      } catch (error) {
        toast(error.message);
      } finally {
        event.target.value = '';
      }
    });
  }

  function setupClassroom() {
    const backendBaseUrl = getBackendBaseUrl();
    const authStatus = document.querySelector('#classroom-auth-status');
    const loginButton = document.querySelector('#classroom-login');
    const logoutButton = document.querySelector('#classroom-logout');
    const createForm = document.querySelector('#classroom-create-form');
    const roomCodeInput = document.querySelector('#classroom-room-code');
    const roomContent = document.querySelector('#classroom-room-content');
    const teacherControls = document.querySelector('#classroom-teacher-controls');
    const resultsContainer = document.querySelector('#classroom-results');
    let classroomUser = null;
    let csrfToken = '';
    let currentRoom = null;
    let roomRefreshTimer = 0;
    let roomRequestPending = false;
    const answerDrafts = new Map();

    async function classroomRequest(endpoint, { method = 'GET', body } = {}) {
      const headers = { Accept: 'application/json' };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (method !== 'GET' && csrfToken) headers['X-CSRF-Token'] = csrfToken;
      const response = await fetch(`${backendBaseUrl}${endpoint}`, {
        method,
        credentials: 'include',
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      if (response.status === 204) return null;
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || `Anfrage fehlgeschlagen (${response.status}).`);
      return payload;
    }

    function renderAuthState() {
      const signedIn = Boolean(classroomUser);
      loginButton.hidden = signedIn || !classroomAuthEnabled;
      logoutButton.hidden = !signedIn;
      createForm.hidden = !signedIn || classroomUser.role !== 'teacher';
      document.querySelector('#classroom-room-load').disabled = !signedIn;
      document.querySelector('#classroom-room-refresh').hidden = !currentRoom;
      authStatus.textContent = signedIn
        ? `Angemeldet als ${classroomUser.name} · Rolle: ${classroomUser.role === 'teacher' ? 'Lehrkraft' : 'Lernende'}`
        : classroomAuthEnabled
          ? 'Für geteilte Kursräume bitte mit dem Schulkonto anmelden.'
          : 'OIDC-Anmeldung ist auf diesem Server nicht konfiguriert. Lokale Übungen funktionieren weiterhin.';
    }

    function renderRoom() {
      let focusedTaskId = '';
      let focusedSelection = null;
      if (roomContent.contains(document.activeElement)) {
        focusedTaskId = document.activeElement.dataset.classroomAnswer ?? '';
        if (focusedTaskId && Number.isInteger(document.activeElement.selectionStart)) {
          focusedSelection = {
            start: document.activeElement.selectionStart,
            end: document.activeElement.selectionEnd,
          };
        }
      }
      roomContent.querySelectorAll('input[data-classroom-answer]').forEach((input) => {
        answerDrafts.set(input.dataset.classroomAnswer, input.value);
      });
      roomContent.replaceChildren();
      teacherControls.hidden = !currentRoom || classroomUser?.role !== 'teacher';
      document.querySelector('#classroom-room-refresh').hidden = !currentRoom;
      if (!currentRoom) return;

      const heading = document.createElement('h4');
      heading.textContent = currentRoom.title;
      const summary = document.createElement('p');
      summary.textContent = classroomUser.role === 'teacher'
        ? `Raumcode: ${currentRoom.id} · Teile diesen Code nur mit deiner Klasse. ${currentRoom.tasks.length} Aufgaben bereit.`
        : `Kursraum geöffnet · ${currentRoom.tasks.length} Prüfungsaufgaben verfügbar.`;
      roomContent.append(heading, summary);

      const activeExam = currentRoom.activeExam &&
        !currentRoom.activeExam.endedAt &&
        currentRoom.activeExam.endsAt > Date.now()
        ? currentRoom.activeExam
        : null;
      document.querySelector('#classroom-exam-start').disabled =
        classroomUser.role !== 'teacher' || Boolean(activeExam);
      document.querySelector('#classroom-exam-end').hidden =
        classroomUser.role !== 'teacher' || !activeExam;
      document.querySelector('#classroom-exam-end').dataset.examId = activeExam?.id ?? '';
      if (classroomUser.role === 'student') {
        const status = document.createElement('p');
        status.id = 'classroom-exam-clock';
        status.textContent = activeExam
          ? `Prüfungsfrist: ${formatRemoteExamTime(activeExam.endsAt)}`
          : 'Aktuell läuft keine Prüfung. Die Aufgaben werden erst zum serverseitigen Prüfungsstart freigegeben.';
        roomContent.append(status);
        currentRoom.tasks.forEach((task) => {
          const card = document.createElement('article');
          card.className = 'classroom-remote-task';
          const title = document.createElement('h4');
          title.textContent = `${task.title} · ${task.points} Pkt.`;
          const prompt = document.createElement('p');
          prompt.textContent = task.prompt;
          const row = document.createElement('div');
          row.className = 'task-answer-row';
          const input = document.createElement('input');
          input.maxLength = 200;
          input.placeholder = 'Deine Antwort';
          input.setAttribute('aria-label', `Antwort auf ${task.title}`);
          input.dataset.classroomAnswer = task.id;
          const priorSubmission = currentRoom.submissions.find((item) => item.taskId === task.id);
          const submit = document.createElement('button');
          submit.className = 'button button-primary';
          submit.type = 'button';
          submit.dataset.classroomSubmit = task.id;
          if (priorSubmission) {
            input.value = priorSubmission.answer;
            answerDrafts.delete(task.id);
            input.disabled = true;
            submit.disabled = true;
            submit.textContent = `Eingereicht · ${new Date(priorSubmission.submittedAt).toLocaleTimeString('de-DE')}`;
          } else {
            input.value = answerDrafts.get(task.id) ?? '';
            submit.textContent = 'Antwort einreichen';
          }
          row.append(input, submit);
          card.append(title, prompt, row);
          roomContent.append(card);
        });
      }
      if (focusedTaskId) {
        const restoredInput = roomContent.querySelector(
          `input[data-classroom-answer="${CSS.escape(focusedTaskId)}"]`,
        );
        if (restoredInput && !restoredInput.disabled) {
          restoredInput.focus();
          if (focusedSelection) {
            restoredInput.setSelectionRange(focusedSelection.start, focusedSelection.end);
          }
        }
      }
    }

    function formatRemoteExamTime(endsAt) {
      const seconds = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
    }

    async function loadRoom() {
      if (!classroomUser) throw new Error('Melde dich zuerst mit dem Schulkonto an.');
      const id = roomCodeInput.value.trim();
      if (!id) throw new Error('Gib einen Raumcode ein.');
      currentRoom = await classroomRequest(`/api/classrooms/${encodeURIComponent(id)}`);
      roomCodeInput.value = currentRoom.id;
      resultsContainer.replaceChildren();
      renderRoom();
      clearInterval(roomRefreshTimer);
      roomRefreshTimer = window.setInterval(async () => {
        if (roomRequestPending || !currentRoom || !classroomUser) return;
        roomRequestPending = true;
        try {
          const refreshedRoom = await classroomRequest(`/api/classrooms/${encodeURIComponent(currentRoom.id)}`);
          const changed = refreshedRoom.revision !== currentRoom.revision ||
            refreshedRoom.tasks.length !== currentRoom.tasks.length ||
            refreshedRoom.activeExam?.endsAt !== currentRoom.activeExam?.endsAt ||
            refreshedRoom.activeExam?.endedAt !== currentRoom.activeExam?.endedAt;
          currentRoom = refreshedRoom;
          if (changed) renderRoom();
        } catch (error) {
          authStatus.textContent = `Kursraum konnte nicht aktualisiert werden: ${error.message}`;
        } finally {
          roomRequestPending = false;
        }
      }, 5000);
    }

    function appendResults(results) {
      resultsContainer.replaceChildren();
      const summary = document.createElement('p');
      summary.textContent = `${results.submissions.length} Einreichungen · ${results.audit.length} protokollierte Serverereignisse`;
      const table = document.createElement('table');
      const head = document.createElement('thead');
      const headerRow = document.createElement('tr');
      ['Lernende', 'Aufgabe', 'Antwort', 'Musterlösung', 'Serverzeit'].forEach((label) => {
        const cell = document.createElement('th');
        cell.textContent = label;
        headerRow.append(cell);
      });
      head.append(headerRow);
      const body = document.createElement('tbody');
      results.submissions.forEach((submission) => {
        const row = document.createElement('tr');
        const task = results.tasks.find((item) => item.id === submission.taskId);
        [
          submission.userName,
          task?.title ?? submission.taskId,
          submission.answer,
          task?.answer ?? '—',
          new Date(submission.submittedAt).toLocaleString('de-DE'),
        ].forEach((value) => {
          const cell = document.createElement('td');
          cell.textContent = value;
          row.append(cell);
        });
        body.append(row);
      });
      table.append(head, body);
      resultsContainer.append(summary, table);
    }

    try {
      const saved = localStorage.getItem('geolab-tasks');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          state.tasks = parsed.filter((task) => task && typeof task.id === 'string' &&
            typeof task.title === 'string' && typeof task.prompt === 'string' && typeof task.answer === 'string')
            .slice(0, 100);
        }
      }
    } catch (error) {
      toast(`Lokale Aufgaben konnten nicht geladen werden: ${error.message}`);
    }
    document.querySelector('#task-form').addEventListener('submit', (event) => {
      event.preventDefault();
      if (state.tasks.length >= 100) {
        toast('Der lokale Aufgabenpool ist auf 100 Aufgaben begrenzt.');
        return;
      }
      const task = {
        id: crypto.randomUUID(),
        title: document.querySelector('#task-title').value.trim(),
        prompt: document.querySelector('#task-prompt').value.trim(),
        answer: document.querySelector('#task-answer').value.trim(),
        points: Math.max(1, Math.min(100, Number(document.querySelector('#task-points').value) || 1)),
      };
      if (!task.title || !task.prompt || !task.answer) {
        toast('Titel, Aufgabenstellung und Musterlösung dürfen nicht leer sein.');
        return;
      }
      state.tasks.unshift(task);
      persistTasks();
      event.currentTarget.reset();
      document.querySelector('#task-points').value = '5';
      renderTasks();
      toast('Aufgabe wurde lokal gespeichert.');
    });
    taskList.addEventListener('click', (event) => {
      const button = event.target.closest('[data-task-action]');
      if (!button) return;
      const task = state.tasks.find((item) => item.id === button.dataset.taskId);
      if (!task) return;
      if (button.dataset.taskAction === 'delete') {
        state.tasks = state.tasks.filter((item) => item.id !== task.id);
        taskAnswers.delete(task.id);
        taskResults.delete(task.id);
        persistTasks();
        renderTasks();
      } else {
        const answer = taskAnswers.get(task.id) ?? '';
        const result = taskList.querySelector(`[data-result-for="${CSS.escape(task.id)}"]`);
        const correct = isCorrectAnswer(answer.trim(), task.answer);
        const feedback = {
          text: correct ? `Richtig · ${task.points} Punkte` : 'Noch nicht richtig – prüfe deine Antwort.',
          correct,
        };
        taskResults.set(task.id, feedback);
        result.textContent = feedback.text;
        result.classList.toggle('is-correct', feedback.correct);
      }
    });
    taskList.addEventListener('input', (event) => {
      const input = event.target.closest('[data-answer-for]');
      if (input) taskAnswers.set(input.dataset.answerFor, input.value);
    });
    document.querySelector('#task-export').addEventListener('click', () => {
      downloadText('geolab-aufgaben.json', JSON.stringify(state.tasks, null, 2), 'application/json;charset=utf-8');
      toast('Aufgabenpool als JSON exportiert.');
    });
    const taskImportFile = document.querySelector('#task-import-file');
    document.querySelector('#task-import').addEventListener('click', () => taskImportFile.click());
    taskImportFile.addEventListener('change', async (event) => {
      const input = event.currentTarget;
      const file = input.files?.[0];
      if (!file) return;
      try {
        if (file.size > 256 * 1024) throw new Error('Die Aufgaben-Datei darf höchstens 256 KB groß sein.');
        const importedTasks = JSON.parse(await file.text());
        const previousTasks = state.tasks;
        const currentCount = state.tasks.length;
        state.tasks = mergeImportedTasks(state.tasks, importedTasks);
        if (!persistTasks()) {
          state.tasks = previousTasks;
          renderTasks();
          return;
        }
        renderTasks();
        const importedCount = state.tasks.length - currentCount;
        toast(importedCount === 1 ? '1 Aufgabe importiert.' : `${importedCount} Aufgaben importiert.`);
      } catch (error) {
        toast(`Aufgabenimport fehlgeschlagen: ${error.message}`);
      } finally {
        input.value = '';
      }
    });
    document.querySelector('#exam-duration').addEventListener('change', (event) => {
      state.examDuration = Number(event.target.value);
    });
    document.querySelector('#exam-start').addEventListener('click', () => {
      state.examDuration = Number(document.querySelector('#exam-duration').value);
      state.examEndsAt = Date.now() + state.examDuration * 60_000;
      startExamClock();
      toast('Lokale Trainingssitzung gestartet.');
    });
    document.querySelector('#exam-stop').addEventListener('click', () => {
      state.examEndsAt = 0;
      clearInterval(state.examInterval);
      state.examInterval = 0;
      updateExamClock();
    });
    document.querySelectorAll('[data-sidebar-focus]').forEach((button) => {
      button.addEventListener('click', () => {
        const target = document.querySelector(button.dataset.sidebarFocus);
        target?.focus();
        target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });
    document.querySelectorAll('[data-sidebar-click]').forEach((button) => {
      button.addEventListener('click', () => {
        document.querySelector(button.dataset.sidebarClick)?.click();
      });
    });

    let classroomAuthEnabled = false;
    loginButton.addEventListener('click', () => {
      window.location.assign(`${backendBaseUrl}/api/classroom/auth/login`);
    });
    logoutButton.addEventListener('click', async () => {
      try {
        await classroomRequest('/api/classroom/auth/logout', { method: 'POST' });
        classroomUser = null;
        csrfToken = '';
        currentRoom = null;
        clearInterval(roomRefreshTimer);
        roomContent.replaceChildren();
        resultsContainer.replaceChildren();
        renderAuthState();
        renderRoom();
      } catch (error) {
        authStatus.textContent = `Abmeldung fehlgeschlagen: ${error.message}`;
      }
    });
    createForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      try {
        const room = await classroomRequest('/api/classrooms', {
          method: 'POST',
          body: { title: document.querySelector('#classroom-title').value.trim() },
        });
        roomCodeInput.value = room.id;
        await loadRoom();
        toast('Kursraum erstellt. Teile den angezeigten Raumcode mit deiner Klasse.');
      } catch (error) {
        toast(`Kursraum konnte nicht erstellt werden: ${error.message}`);
      }
    });
    document.querySelector('#classroom-room-load').addEventListener('click', () => {
      loadRoom().catch((error) => {
        currentRoom = null;
        renderRoom();
        toast(`Kursraum konnte nicht geöffnet werden: ${error.message}`);
      });
    });
    document.querySelector('#classroom-room-refresh').addEventListener('click', () => {
      loadRoom().catch((error) => toast(`Aktualisierung fehlgeschlagen: ${error.message}`));
    });
    document.querySelector('#classroom-publish-tasks').addEventListener('click', async () => {
      if (!currentRoom) return;
      try {
        await classroomRequest(`/api/classrooms/${encodeURIComponent(currentRoom.id)}/tasks`, {
          method: 'POST',
          body: { tasks: state.tasks },
        });
        await loadRoom();
        toast(`${state.tasks.length} lokale Aufgaben wurden im Kursraum veröffentlicht.`);
      } catch (error) {
        toast(`Aufgaben konnten nicht veröffentlicht werden: ${error.message}`);
      }
    });
    document.querySelector('#classroom-exam-start').addEventListener('click', async () => {
      if (!currentRoom) return;
      try {
        await classroomRequest(`/api/classrooms/${encodeURIComponent(currentRoom.id)}/exams`, {
          method: 'POST',
          body: {
            durationMinutes: Number(document.querySelector('#classroom-exam-duration').value),
            taskIds: currentRoom.tasks.map((task) => task.id),
          },
        });
        await loadRoom();
        toast('Serverseitig zeitbegrenzte Prüfung gestartet.');
      } catch (error) {
        toast(`Prüfung konnte nicht gestartet werden: ${error.message}`);
      }
    });
    document.querySelector('#classroom-exam-end').addEventListener('click', async (event) => {
      if (!currentRoom || !event.currentTarget.dataset.examId) return;
      try {
        await classroomRequest(
          `/api/classrooms/${encodeURIComponent(currentRoom.id)}/exams/${encodeURIComponent(event.currentTarget.dataset.examId)}/end`,
          { method: 'POST', body: {} },
        );
        await loadRoom();
      } catch (error) {
        toast(`Prüfung konnte nicht beendet werden: ${error.message}`);
      }
    });
    document.querySelector('#classroom-results-load').addEventListener('click', async () => {
      if (!currentRoom) return;
      try {
        appendResults(await classroomRequest(
          `/api/classrooms/${encodeURIComponent(currentRoom.id)}/results`,
        ));
      } catch (error) {
        toast(`Ergebnisse konnten nicht geladen werden: ${error.message}`);
      }
    });
    roomContent.addEventListener('click', async (event) => {
      const button = event.target.closest('[data-classroom-submit]');
      if (!button || !currentRoom) return;
      const taskId = button.dataset.classroomSubmit;
      const input = button.parentElement.querySelector('input');
      try {
        await classroomRequest(`/api/classrooms/${encodeURIComponent(currentRoom.id)}/submissions`, {
          method: 'POST',
          body: {
            examId: currentRoom.activeExam?.id,
            taskId,
            answer: input.value.trim(),
          },
        });
        answerDrafts.delete(taskId);
        await loadRoom();
        toast('Antwort serverseitig eingereicht.');
      } catch (error) {
        toast(`Einreichung fehlgeschlagen: ${error.message}`);
      }
    });
    const authCallback = new URLSearchParams(location.search).get('classroom-auth');
    if (authCallback) {
      history.replaceState(null, '', `${location.pathname}${location.hash}`);
    }
    async function refreshClassroomAuthentication() {
      const config = await classroomRequest('/api/classroom/auth/config');
      classroomAuthEnabled = config.enabled;
      if (classroomAuthEnabled) {
        try {
          const session = await classroomRequest('/api/classroom/auth/me');
          classroomUser = session.user;
          csrfToken = session.csrfToken;
        } catch (error) {
          if (!/Anmeldung erforderlich/.test(error.message)) throw error;
          classroomUser = null;
          csrfToken = '';
        }
      }
      renderAuthState();
      if (classroomUser && roomCodeInput.value.trim()) {
        await loadRoom();
      }
    }
    refreshClassroomAuthentication().catch((error) => {
      authStatus.textContent = `Unterrichtsdienst nicht erreichbar: ${error.message}`;
    });
    window.setInterval(() => {
      const clock = document.querySelector('#classroom-exam-clock');
      if (clock && currentRoom?.activeExam && !currentRoom.activeExam.endedAt) {
        clock.textContent = `Prüfungsfrist: ${formatRemoteExamTime(currentRoom.activeExam.endsAt)}`;
      }
    }, 1000);
  }

  function renderTasks() {
    document.querySelector('#task-count').textContent = `${state.tasks.length} ${state.tasks.length === 1 ? 'Aufgabe' : 'Aufgaben'}`;
    const taskIds = new Set(state.tasks.map((task) => task.id));
    for (const taskId of taskAnswers.keys()) {
      if (!taskIds.has(taskId)) taskAnswers.delete(taskId);
    }
    for (const taskId of taskResults.keys()) {
      if (!taskIds.has(taskId)) taskResults.delete(taskId);
    }
    renderPaginatedList(taskList, state.tasks, (task) => {
      const card = document.createElement('article');
      card.className = 'task-card';
      const heading = document.createElement('div');
      heading.className = 'task-card-heading';
      const title = document.createElement('h4');
      title.textContent = task.title;
      const points = document.createElement('span');
      points.textContent = `${task.points} Pkt.`;
      heading.append(title, points);
      const prompt = document.createElement('p');
      prompt.textContent = task.prompt;
      const answerRow = document.createElement('div');
      answerRow.className = 'task-answer-row';
      const answer = document.createElement('input');
      answer.placeholder = 'Deine Antwort';
      answer.value = taskAnswers.get(task.id) ?? '';
      answer.setAttribute('aria-label', `Antwort auf ${task.title}`);
      answer.dataset.answerFor = task.id;
      const check = document.createElement('button');
      check.className = 'button button-primary';
      check.type = 'button';
      check.dataset.taskAction = 'check';
      check.dataset.taskId = task.id;
      check.textContent = 'Prüfen';
      const remove = document.createElement('button');
      remove.className = 'text-button task-remove';
      remove.type = 'button';
      remove.dataset.taskAction = 'delete';
      remove.dataset.taskId = task.id;
      remove.textContent = 'Löschen';
      answerRow.append(answer, check, remove);
      const result = document.createElement('p');
      result.className = 'task-result';
      result.dataset.resultFor = task.id;
      const feedback = taskResults.get(task.id);
      if (feedback) {
        result.textContent = feedback.text;
        result.classList.toggle('is-correct', feedback.correct);
      }
      card.append(heading, prompt, answerRow, result);
      return card;
    }, {
      label: 'Aufgabenpool',
      emptyMessage: 'Noch keine Aufgaben. Erstelle oben deine erste Aufgabe.',
      emptyClassName: 'task-empty',
    });
  }

  function persistTasks() {
    try {
      localStorage.setItem('geolab-tasks', JSON.stringify(state.tasks));
      return true;
    } catch (error) {
      toast(`Aufgaben konnten nicht lokal gespeichert werden: ${error.message}`);
      return false;
    }
  }

  function isCorrectAnswer(input, expected) {
    const actualNumber = Number(input.replace(',', '.'));
    const expectedNumber = Number(expected.replace(',', '.'));
    if (input !== '' && expected.trim() !== '' && Number.isFinite(actualNumber) && Number.isFinite(expectedNumber)) {
      return Math.abs(actualNumber - expectedNumber) <= 1e-8 * Math.max(1, Math.abs(expectedNumber));
    }
    return input.localeCompare(expected.trim(), undefined, { sensitivity: 'accent' }) === 0;
  }

  function startExamClock() {
    clearInterval(state.examInterval);
    document.querySelector('#exam-start').disabled = true;
    document.querySelector('#exam-stop').disabled = false;
    updateExamClock();
    state.examInterval = setInterval(updateExamClock, 1000);
  }

  function updateExamClock() {
    const active = state.examEndsAt > 0;
    const remaining = Math.max(0, state.examEndsAt - Date.now());
    const seconds = Math.ceil(remaining / 1000);
    document.querySelector('#exam-clock').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    if (remaining === 0) {
      clearInterval(state.examInterval);
      state.examInterval = 0;
      state.examEndsAt = 0;
      document.querySelector('#exam-start').disabled = false;
      document.querySelector('#exam-stop').disabled = true;
      if (active && seconds === 0) toast('Trainingszeit abgelaufen.');
    }
  }

  return { initialize, restore, serialize, switchModule };
}

