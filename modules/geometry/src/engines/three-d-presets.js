export const THREE_D_PRESETS = [
  { id: 'axes', name: 'Konstruktionsachsen', description: 'Koordinatenachsen mit drei Achsenvektoren' },
  { id: 'cuboid', name: 'Quader', description: 'Ausgerichteter Quader mit vier Eckpunkten' },
  { id: 'sphere', name: 'Kugel', description: 'Mittelpunkt und Radiuspunkt' },
  { id: 'cylinder', name: 'Zylinder', description: 'Basis-, Radius- und Deckelpunkt' },
  { id: 'section', name: 'Ebene & Schnitt', description: 'Quader plus Schnittebene und Schnittansicht' },
  { id: 'vectors', name: 'Vektortriade', description: 'Drei Grundvektoren im Koordinatenraum' },
  { id: 'nurbs', name: 'NURBS-Fläche', description: 'Parametrische 4×4-NURBS-Fläche' },
  { id: 'combined', name: 'Industrie-Demo', description: 'Körper, Kugel, Ebenen, Vektoren und Schnitte' },
];

export function createThreeDPreset(id) {
  if (!THREE_D_PRESETS.some((preset) => preset.id === id)) {
    throw new RangeError('Unbekannter 3D-Schnellstart.');
  }
  const points = [];
  const vectors = [];
  const planes = [];
  const solids = [];
  const nurbsSurfaces = [];
  const lines = [];
  const intersections = [];
  const addPoint = (point) => {
    const pointId = `preset-point-${points.length + 1}`;
    points.push({ id: pointId, ...point, visible: true });
    return pointId;
  };
  if (id === 'axes') {
    addPoint({ x: 0, y: 0, z: 0 });
    vectors.push(
      { id: 'preset-vector-x', x: 3, y: 0, z: 0, visible: true },
      { id: 'preset-vector-y', x: 0, y: 3, z: 0, visible: true },
      { id: 'preset-vector-z', x: 0, y: 0, z: 3, visible: true },
    );
  }
  if (id === 'cuboid') {
    const a = addPoint({ x: 0, y: 0, z: 0 });
    const b = addPoint({ x: 4, y: 0, z: 0 });
    const c = addPoint({ x: 0, y: 3, z: 0 });
    const d = addPoint({ x: 0, y: 0, z: 2 });
    solids.push({ id: 'preset-solid-cuboid', kind: 'cuboid', points: [a, b, c, d], visible: true });
  }
  if (id === 'sphere') {
    const center = addPoint({ x: 0, y: 0, z: 1 });
    const radius = addPoint({ x: 2, y: 0, z: 1 });
    solids.push({ id: 'preset-solid-sphere', kind: 'sphere', points: [center, radius], visible: true });
  }
  if (id === 'cylinder') {
    const base = addPoint({ x: 0, y: 0, z: 0 });
    const radius = addPoint({ x: 2, y: 0, z: 0 });
    const top = addPoint({ x: 0, y: 0, z: 3 });
    solids.push({ id: 'preset-solid-cylinder', kind: 'cylinder', points: [base, radius, top], visible: true });
  }
  if (id === 'section') {
    const a = addPoint({ x: 0, y: 0, z: 0 });
    const b = addPoint({ x: 4, y: 0, z: 0 });
    const c = addPoint({ x: 0, y: 3, z: 0 });
    const d = addPoint({ x: 0, y: 0, z: 3 });
    solids.push({ id: 'preset-solid-section', kind: 'cuboid', points: [a, b, c, d], visible: true });
    const p1 = addPoint({ x: 0, y: 0, z: 1 });
    const p2 = addPoint({ x: 4, y: 0, z: 1 });
    const p3 = addPoint({ x: 0, y: 3, z: 1 });
    planes.push({ id: 'preset-plane-section', points: [p1, p2, p3], visible: true });
  }
  if (id === 'vectors') {
    addPoint({ x: 0, y: 0, z: 0 });
    vectors.push(
      { id: 'preset-vector-u', x: 3, y: 1, z: 0, visible: true },
      { id: 'preset-vector-v', x: 1, y: 3, z: 0, visible: true },
      { id: 'preset-vector-w', x: 1, y: 1, z: 3, visible: true },
    );
  }
  if (id === 'nurbs') {
    const nurbsPointIds = [];
    for (let row = 0; row < 4; row++) {
      for (let column = 0; column < 4; column++) {
        nurbsPointIds.push(addPoint({
          x: column - 1.5,
          y: row - 1.5,
          z: 1.2 + 1.2 * Math.sin(row * Math.PI / 3) * Math.cos(column * Math.PI / 3),
        }));
      }
    }
    nurbsSurfaces.push({
      id: 'preset-nurbs',
      pointIds: nurbsPointIds,
      degree1: 3,
      degree2: 3,
      visible: true,
    });
  }
  if (id === 'combined') {
    const a = addPoint({ x: -2, y: -2, z: 0 });
    const b = addPoint({ x: 2, y: -2, z: 0 });
    const c = addPoint({ x: -2, y: 2, z: 0 });
    const d = addPoint({ x: -2, y: -2, z: 3 });
    solids.push({ id: 'preset-solid-combined', kind: 'cuboid', points: [a, b, c, d], visible: true });
    const center = addPoint({ x: 3, y: 1, z: 1 });
    const radius = addPoint({ x: 4.5, y: 1, z: 1 });
    solids.push({ id: 'preset-sphere-combined', kind: 'sphere', points: [center, radius], visible: true });
    const p1 = addPoint({ x: -3, y: -3, z: 1.5 });
    const p2 = addPoint({ x: 3, y: -3, z: 1.5 });
    const p3 = addPoint({ x: -3, y: 3, z: 1.5 });
    planes.push({ id: 'preset-plane-combined', points: [p1, p2, p3], visible: true });
    vectors.push({ id: 'preset-vector-combined-z', x: 0, y: 0, z: 4, visible: true });
  }

  // Every preset has at least one visible 3D element.
  return { points, vectors, planes, solids, nurbsSurfaces, lines, intersections };
}
