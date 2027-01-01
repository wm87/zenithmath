import test from 'node:test';
import assert from 'node:assert/strict';
import { strToU8, unzipSync, zipSync, zlibSync } from 'fflate';
import {
  exportMatlabJson,
  importMatlabJson,
  exportGeoGebraJson,
  importGeoGebraJson,
  exportNotebook,
  exportMatFile,
  importMatFile,
  exportGeoGebraFile,
  importGeoGebraFile,
} from './compatibility.js';

function matElement(type, payload) {
  const padding = (8 - payload.length % 8) % 8;
  const result = new Uint8Array(8 + payload.length + padding);
  const view = new DataView(result.buffer);
  view.setUint32(0, type, true);
  view.setUint32(4, payload.length, true);
  result.set(payload, 8);
  return result;
}

function numericMatFile({ name, arrayClass, dataType, values, rows, columns, attributes = 0 }) {
  const header = exportMatFile({ seed: [[0]] }).subarray(0, 128);
  const flags = new Uint8Array(8);
  const flagsView = new DataView(flags.buffer);
  flagsView.setUint32(0, arrayClass, true);
  flagsView.setUint32(4, attributes, true);
  const dimensions = new Uint8Array(8);
  const dimensionsView = new DataView(dimensions.buffer);
  dimensionsView.setInt32(0, rows, true);
  dimensionsView.setInt32(4, columns, true);
  const nameBytes = new TextEncoder().encode(name);
  const width = new Map([[2, 1], [5, 4], [7, 4], [12, 8]]).get(dataType);
  const valueBytes = new Uint8Array(values.length * width);
  const valueView = new DataView(valueBytes.buffer);
  values.forEach((value, index) => {
    const offset = index * width;
    if (dataType === 2) valueView.setUint8(offset, value);
    else if (dataType === 5) valueView.setInt32(offset, value, true);
    else if (dataType === 7) valueView.setFloat32(offset, value, true);
    else if (dataType === 12) valueView.setBigInt64(offset, value, true);
  });
  const matrix = matElement(14, new Uint8Array([
    ...matElement(6, flags),
    ...matElement(5, dimensions),
    ...matElement(1, nameBytes),
    ...matElement(dataType, valueBytes),
  ]));
  const file = new Uint8Array(header.length + matrix.length);
  file.set(header);
  file.set(matrix, header.length);
  return file;
}

test('MATLAB JSON export and import preserve dimensions and values', () => {
  const exported = exportMatlabJson('A', [[1, 2], [3, 4]]);
  assert.deepEqual(importMatlabJson(JSON.stringify(exported)), { A: [[1, 2], [3, 4]] });
  assert.throws(() => exportMatlabJson('1A', [1, 2]), /Variablenname/);
});

test('GeoGebra compatible JSON and notebooks validate their schema', () => {
  const geogebra = exportGeoGebraJson({
    objects: [{ type: 'point', x: 1, y: 2 }],
    functions: [{ expression: 'x^2' }],
    view: { xMin: -10, xMax: 10 },
  });
  assert.deepEqual(importGeoGebraJson(geogebra).functions, [{ expression: 'x^2' }]);
  const notebook = exportNotebook([
    { type: 'markdown', source: '# Analyse' },
    { type: 'code', source: 'print(1+1)', output: '2' },
  ]);
  assert.equal(notebook.format, 'geolab-notebook');
  assert.equal(notebook.cells[1].output, '2');
});

test('MATLAB v5 files support dense numeric classes and reject unsupported values', () => {
  const file = exportMatFile({
    A: [[1, 2], [3, 4]],
    vector: [5, 6, 7],
    scalar: 8,
  });
  assert.equal(new TextDecoder().decode(file.subarray(0, 19)), 'MATLAB 5.0 MAT-file');
  assert.deepEqual(importMatFile(file), {
    A: [[1, 2], [3, 4]],
    vector: [[5, 6, 7]],
    scalar: [[8]],
  });
  assert.throws(() => exportMatFile({ 'not valid': [[1]] }), /Variablenname/);
  assert.throws(() => importMatFile(new Uint8Array(128)), /keine MATLAB-v5/);
  const compressedBody = zlibSync(file.subarray(128));
  const compressedFile = new Uint8Array(128 + 8 + compressedBody.length);
  compressedFile.set(file.subarray(0, 128));
  const compressedView = new DataView(compressedFile.buffer);
  compressedView.setUint32(128, 15, true);
  compressedView.setUint32(132, compressedBody.length, true);
  compressedFile.set(compressedBody, 136);
  assert.deepEqual(importMatFile(compressedFile), importMatFile(file));
  const complexFile = exportMatFile({ complex: [[1]] });
  new DataView(complexFile.buffer).setUint32(148, 0x0800, true);
  assert.throws(() => importMatFile(complexFile), /reelle, dichte numerische Matrizen/);
  const numericFile = numericMatFile({
    name: 'A', arrayClass: 7, dataType: 7, values: [1.5, -2], rows: 1, columns: 2,
  });
  assert.deepEqual(importMatFile(numericFile), { A: [[1.5, -2]] });
  const integerFile = numericMatFile({
    name: 'B', arrayClass: 12, dataType: 5, values: [1, -2], rows: 1, columns: 2,
  });
  assert.deepEqual(importMatFile(integerFile), { B: [[1, -2]] });
  const logicalFile = numericMatFile({
    name: 'C', arrayClass: 9, dataType: 2, values: [0, 5], rows: 1, columns: 2, attributes: 0x0200,
  });
  assert.deepEqual(importMatFile(logicalFile), { C: [[0, 1]] });
  const unsafeIntegerFile = numericMatFile({
    name: 'D', arrayClass: 14, dataType: 12, values: [BigInt(Number.MAX_SAFE_INTEGER) + 1n], rows: 1, columns: 1,
  });
  assert.throws(() => importMatFile(unsafeIntegerFile), /außerhalb des sicheren JavaScript-Bereichs/);
});

test('GeoGebra archives round-trip common constructions and report unsupported objects', () => {
  const archive = exportGeoGebraFile({
    objects: [
      { id: 'a', type: 'point', name: 'A', x: -1.5, y: 2, visible: false },
      { id: 'b', type: 'point', name: 'B', x: 2, y: 1 },
      { id: 'c', type: 'point', name: 'C', x: 0, y: 3 },
      { id: 'segment', type: 'segment', name: 's', from: 'a', to: 'b' },
      { id: 'line', type: 'line', name: 'g', from: 'a', to: 'b' },
      { id: 'circle', type: 'circle', name: 'k', center: 'a', radiusPoint: 'b' },
      { id: 'polygon', type: 'polygon', name: 'triangle', points: ['a', 'b', 'c'] },
      { id: 'angle', type: 'angle', name: 'alpha', points: ['a', 'b', 'c'] },
      { id: 'midpoint', type: 'point', name: 'M', midpointOf: ['a', 'b'], x: 0.25, y: 1.5 },
      { id: 'intersection', type: 'point', name: 'I', intersectionOf: ['line', 'circle', 1], x: 2, y: 1 },
    ],
    functions: [{ name: 'f', expression: 'x^2 + 1' }],
  });
  const entries = unzipSync(archive);
  const xml = new TextDecoder().decode(entries['geogebra.xml']);
  assert.match(xml, /<geogebra\b/);
  assert.match(xml, /<coords x="-1.5" y="2" z="1"\/>/);
  assert.match(xml, /<command name="Segment">/);
  assert.match(xml, /<command name="Circle">/);
  assert.match(xml, /<command name="Polygon">/);
  assert.match(xml, /<command name="Intersect"><input a0="g" a1="k" a2="1"\/>/);
  const imported = importGeoGebraFile(archive);
  assert.deepEqual(imported.objects.map(({ type, name }) => [type, name]), [
    ['point', 'A'], ['point', 'B'], ['point', 'C'], ['segment', 's'], ['line', 'g'],
    ['circle', 'k'], ['polygon', 'triangle'], ['angle', 'alpha'], ['point', 'M'], ['point', 'I'],
  ]);
  assert.deepEqual(imported.objects.find(({ name }) => name === 's'), {
    id: 'ggb-4', type: 'segment', name: 's', from: 'ggb-1', to: 'ggb-2', visible: true,
  });
  assert.deepEqual(imported.objects.find(({ name }) => name === 'M'), {
    id: 'ggb-9', type: 'point', name: 'M', x: 0.25, y: 1.5, visible: true, midpointOf: ['ggb-1', 'ggb-2'],
  });
  assert.deepEqual(imported.objects.find(({ name }) => name === 'I'), {
    id: 'ggb-10', type: 'point', name: 'I', x: 2, y: 1, visible: true,
    intersectionOf: ['ggb-5', 'ggb-6', 1],
  });
  assert.deepEqual(imported.functions, [{ name: 'f', expression: 'x^2 + 1', visible: true }]);
  assert.equal(imported.omittedObjects, 0);
  assert.throws(() => exportGeoGebraFile({
    objects: [
      { id: 'a', type: 'point', name: 'A', x: -1.5, y: 2 },
      { id: 'dependent', type: 'point', name: 'M', intersectionOf: ['a', 'b', 0], x: 0, y: 0 },
    ],
    functions: [],
  }), /fehlende oder nicht unterstützte Abhängigkeiten/);
  const unsupported = zipSync({
    'geogebra.xml': strToU8(
      '<geogebra><construction><command name="Midpoint"><output a0="M"/></command>' +
      '<element type="point" label="B"><coords x="2" y="4" z="2"/></element>' +
      '<element type="point" label="M"><coords x="1" y="2" z="1"/></element>' +
      '<element type="segment" label="s"></element></construction></geogebra>',
    ),
  });
  const parsedUnsupported = importGeoGebraFile(unsupported);
  assert.deepEqual(parsedUnsupported.objects, [
    { id: 'ggb-1', type: 'point', name: 'B', x: 1, y: 2, visible: true },
  ]);
  assert.equal(parsedUnsupported.omittedObjects, 2);
  assert.throws(() => importGeoGebraFile(strToU8('not a zip file')));
});

test('GeoGebra regular polygons retain their vertices and disclose flattened dependencies', () => {
  const archive = zipSync({
    'geogebra.xml': strToU8(
      '<geogebra><construction>' +
      '<command name="RegularPolygon"><input a0="A" a1="B" a2="4"/><output a0="square" a1="C" a2="D"/></command>' +
      '<element type="point" label="A"><coords x="0" y="0" z="1"/></element>' +
      '<element type="point" label="B"><coords x="2" y="0" z="1"/></element>' +
      '<element type="polygon" label="square"><vertices val="4"><vertex val="A"/><vertex val="B"/>' +
      '<vertex val="C"/><vertex val="D"/></vertices></element>' +
      '<element type="point" label="C"><coords x="2" y="2" z="1"/></element>' +
      '<element type="point" label="D"><coords x="0" y="2" z="1"/></element>' +
      '</construction></geogebra>',
    ),
  });
  const imported = importGeoGebraFile(archive);
  assert.deepEqual(imported.objects.map(({ type, name }) => [type, name]), [
    ['point', 'A'], ['point', 'B'], ['point', 'C'], ['point', 'D'], ['polygon', 'square'],
  ]);
  assert.deepEqual(imported.objects.find(({ name }) => name === 'square'), {
    id: 'ggb-3', type: 'polygon', name: 'square', points: ['ggb-1', 'ggb-2', 'ggb-4', 'ggb-5'],
    regularSides: 4, visible: true,
  });
  assert.equal(imported.omittedObjects, 0);
  assert.deepEqual(imported.warnings, [
    'Regelpolygone wurden als Polygone mit festen Punkten importiert; ihre Erzeugungsabhängigkeit bleibt nicht erhalten.',
  ]);

  const exported = exportGeoGebraFile({
    objects: [
      { id: 'center', type: 'point', name: 'O', x: 1, y: 1 },
      { id: 'a', type: 'point', name: 'A', x: 2, y: 1 },
      { id: 'b', type: 'point', name: 'B', x: 2, y: 2, regularPolygonOf: ['center', 'a', 1, 4], regularPolygonId: 'square' },
      { id: 'c', type: 'point', name: 'C', x: 1, y: 2, regularPolygonOf: ['center', 'a', 2, 4], regularPolygonId: 'square' },
      { id: 'd', type: 'point', name: 'D', x: 0, y: 1, regularPolygonOf: ['center', 'a', 3, 4], regularPolygonId: 'square' },
      { id: 'square', type: 'polygon', name: 'square', points: ['a', 'b', 'c', 'd'], regularSides: 4 },
    ],
    functions: [],
  });
  const exportedXml = new TextDecoder().decode(unzipSync(exported)['geogebra.xml']);
  assert.match(exportedXml, /<command name="Polygon">/);
  assert.equal(importGeoGebraFile(exported).objects.filter(({ type }) => type === 'point').length, 5);
});
