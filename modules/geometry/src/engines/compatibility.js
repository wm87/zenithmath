import { strToU8, Unzlib, unzipSync, zipSync } from 'fflate';

const MAT_TYPES = {
  int8: 1,
  uint8: 2,
  int16: 3,
  uint16: 4,
  int32: 5,
  uint32: 6,
  single: 7,
  double: 9,
  int64: 12,
  uint64: 13,
  matrix: 14,
  compressed: 15,
};
const MAT_NUMERIC_CLASSES = new Map([
  [6, { type: MAT_TYPES.double, width: 8, read: (view, offset, endian) => view.getFloat64(offset, endian) }],
  [7, { type: MAT_TYPES.single, width: 4, read: (view, offset, endian) => view.getFloat32(offset, endian) }],
  [8, { type: MAT_TYPES.int8, width: 1, read: (view, offset) => view.getInt8(offset) }],
  [9, { type: MAT_TYPES.uint8, width: 1, read: (view, offset) => view.getUint8(offset) }],
  [10, { type: MAT_TYPES.int16, width: 2, read: (view, offset, endian) => view.getInt16(offset, endian) }],
  [11, { type: MAT_TYPES.uint16, width: 2, read: (view, offset, endian) => view.getUint16(offset, endian) }],
  [12, { type: MAT_TYPES.int32, width: 4, read: (view, offset, endian) => view.getInt32(offset, endian) }],
  [13, { type: MAT_TYPES.uint32, width: 4, read: (view, offset, endian) => view.getUint32(offset, endian) }],
  [14, { type: MAT_TYPES.int64, width: 8, read: (view, offset, endian) => Number(view.getBigInt64(offset, endian)) }],
  [15, { type: MAT_TYPES.uint64, width: 8, read: (view, offset, endian) => Number(view.getBigUint64(offset, endian)) }],
]);
const MAX_COMPATIBILITY_FILE_SIZE = 8 * 1024 * 1024;
const MAX_GGB_XML_SIZE = 4 * 1024 * 1024;
const MAX_MAT_VALUES = 1000000;

function concatBytes(...arrays) {
  const result = new Uint8Array(arrays.reduce((size, array) => size + array.length, 0));
  let offset = 0;
  arrays.forEach((array) => {
    result.set(array, offset);
    offset += array.length;
  });
  return result;
}

function matElement(type, payload) {
  const padding = (8 - (payload.length % 8)) % 8;
  const result = new Uint8Array(8 + payload.length + padding);
  const view = new DataView(result.buffer);
  view.setUint32(0, type, true);
  view.setUint32(4, payload.length, true);
  result.set(payload, 8);
  return result;
}

function matUint32(values) {
  const bytes = new Uint8Array(values.length * 4);
  const view = new DataView(bytes.buffer);
  values.forEach((value, index) => view.setUint32(index * 4, value, true));
  return bytes;
}

function validateMatVariable(name, value) {
  if (!/^[A-Za-z]\w{0,62}$/.test(name)) {
    throw new RangeError(`MATLAB-Variablenname „${name}“ ist ungültig.`);
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new RangeError(`MATLAB-Variable „${name}“ muss endlich sein.`);
    return [[value]];
  }
  if (!Array.isArray(value) || !value.length) {
    throw new RangeError(`MATLAB-Variable „${name}“ muss eine nichtleere Zahlenmatrix sein.`);
  }
  const matrix = value.every((item) => Array.isArray(item)) ? value : [value];
  const columns = matrix[0]?.length;
  if (!Number.isInteger(columns) || columns < 1 || matrix.length > 100000 || columns > 100000 ||
    matrix.length * columns > 1000000 ||
    matrix.some((row) => !Array.isArray(row) || row.length !== columns ||
      row.some((item) => !Number.isFinite(item)))) {
    throw new RangeError(`MATLAB-Variable „${name}“ muss eine rechteckige, endliche Zahlenmatrix sein.`);
  }
  return matrix;
}

function encodeMatVariable(name, matrix) {
  const rows = matrix.length;
  const columns = matrix[0].length;
  const nameBytes = strToU8(name);
  const columnMajor = [];
  for (let column = 0; column < columns; column++) {
    for (let row = 0; row < rows; row++) columnMajor.push(matrix[row][column]);
  }
  const realData = new Uint8Array(columnMajor.length * 8);
  const realView = new DataView(realData.buffer);
  columnMajor.forEach((value, index) => realView.setFloat64(index * 8, value, true));
  const flags = matElement(MAT_TYPES.uint32, matUint32([6, 0]));
  const dimensions = matElement(MAT_TYPES.int32, matUint32([rows, columns]));
  const variableName = matElement(MAT_TYPES.int8, nameBytes);
  const real = matElement(MAT_TYPES.double, realData);
  return matElement(MAT_TYPES.matrix, concatBytes(flags, dimensions, variableName, real));
}

export function exportMatFile(variables) {
  if (!variables || typeof variables !== 'object' || Array.isArray(variables)) {
    throw new RangeError('MATLAB-Export erwartet Variablen als Objekt.');
  }
  const entries = Object.entries(variables);
  if (!entries.length || entries.length > 100) {
    throw new RangeError('MATLAB-Export benötigt 1 bis 100 numerische Variablen.');
  }
  let totalValues = 0;
  const matrices = entries.map(([name, value]) => {
    const matrix = validateMatVariable(name, value);
    totalValues += matrix.length * matrix[0].length;
    if (totalValues > MAX_MAT_VALUES) {
      throw new RangeError('MATLAB-Export ist auf 1.000.000 Werte pro Datei begrenzt.');
    }
    return [name, matrix];
  });
  const header = new Uint8Array(128);
  const description = strToU8('MATLAB 5.0 MAT-file, Platform: GeoLab, Created by GeoLab');
  header.set(description.subarray(0, 116));
  const headerView = new DataView(header.buffer);
  headerView.setUint16(124, 0x0100, true);
  header[126] = 0x49;
  header[127] = 0x4d;
  const file = concatBytes(header, ...matrices.map(([name, matrix]) => encodeMatVariable(name, matrix)));
  if (file.length > MAX_COMPATIBILITY_FILE_SIZE) {
    throw new RangeError('MATLAB-Exportdateien dürfen höchstens 8 MB groß sein.');
  }
  return file;
}

function parseMatElement(bytes, offset, littleEndian) {
  if (offset + 8 > bytes.length) throw new RangeError('Die MATLAB-Datei endet mitten in einem Datenelement.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const firstWord = view.getUint32(offset, littleEndian);
  const smallType = firstWord & 0xffff;
  const smallSize = firstWord >>> 16;
  if (smallSize > 0) {
    if (smallSize > 4 || offset + 8 > bytes.length) {
      throw new RangeError(`Ein MATLAB-Datenelement bei Byte ${offset} ist ungültig.`);
    }
    return { type: smallType, data: bytes.subarray(offset + 4, offset + 4 + smallSize), next: offset + 8 };
  }
  const type = firstWord;
  const size = view.getUint32(offset + 4, littleEndian);
  if (size > MAX_COMPATIBILITY_FILE_SIZE || offset + 8 + size > bytes.length) {
    throw new RangeError('Ein MATLAB-Datenelement überschreitet die Dateigrenze.');
  }
  const data = bytes.subarray(offset + 8, offset + 8 + size);
  const padding = type === MAT_TYPES.compressed ? 0 : (8 - (size % 8)) % 8;
  return { type, data, next: offset + 8 + size + padding };
}

function decodeMatMatrix(payload, littleEndian) {
  let offset = 0;
  const flags = parseMatElement(payload, offset, littleEndian);
  offset = flags.next;
  if (flags.type !== MAT_TYPES.uint32 || flags.data.length < 8) {
    throw new RangeError('Die MATLAB-Matrixflags sind ungültig.');
  }
  const flagsView = new DataView(flags.data.buffer, flags.data.byteOffset, flags.data.byteLength);
  const arrayClass = flagsView.getUint32(0, littleEndian) & 0xff;
  const arrayAttributes = flagsView.getUint32(4, littleEndian);
  const numericClass = MAT_NUMERIC_CLASSES.get(arrayClass);
  if (!numericClass || arrayAttributes & 0x0800) {
    throw new RangeError('MATLAB-Dateien unterstützen hier nur reelle, dichte numerische Matrizen.');
  }

  const dimensions = parseMatElement(payload, offset, littleEndian);
  offset = dimensions.next;
  if (dimensions.type !== MAT_TYPES.int32 || dimensions.data.length < 8 || dimensions.data.length % 4) {
    throw new RangeError('Die MATLAB-Matrixdimensionen sind ungültig.');
  }
  const dimensionsView = new DataView(
    dimensions.data.buffer, dimensions.data.byteOffset, dimensions.data.byteLength,
  );
  const dims = Array.from({ length: dimensions.data.length / 4 }, (_, index) =>
    dimensionsView.getInt32(index * 4, littleEndian));
  if (dims.length !== 2 || dims.some((dimension) => dimension < 1) ||
    dims[0] * dims[1] > MAX_MAT_VALUES) {
    throw new RangeError('Es werden nur zweidimensionale MATLAB-Matrizen bis 1.000.000 Werte unterstützt.');
  }

  const nameElement = parseMatElement(payload, offset, littleEndian);
  offset = nameElement.next;
  if (nameElement.type !== MAT_TYPES.int8 || !nameElement.data.length || nameElement.data.length > 63) {
    throw new RangeError('Der MATLAB-Variablenname ist ungültig.');
  }
  const name = new TextDecoder().decode(nameElement.data);
  if (!/^[A-Za-z]\w{0,62}$/.test(name)) throw new RangeError('Der MATLAB-Variablenname ist ungültig.');

  const real = parseMatElement(payload, offset, littleEndian);
  const valueCount = dims[0] * dims[1];
  if (real.type !== numericClass.type || real.data.length !== valueCount * numericClass.width) {
    throw new RangeError(`MATLAB-Variable „${name}“ verwendet einen nicht unterstützten numerischen Datentyp.`);
  }
  const values = new DataView(real.data.buffer, real.data.byteOffset, real.data.byteLength);
  const result = Array.from({ length: dims[0] }, () => Array(dims[1]));
  const logical = Boolean(arrayAttributes & 0x0200);
  for (let column = 0; column < dims[1]; column++) {
    for (let row = 0; row < dims[0]; row++) {
      const value = numericClass.read(values, (column * dims[0] + row) * numericClass.width, littleEndian);
      if (!Number.isFinite(value)) throw new RangeError(`MATLAB-Variable „${name}“ enthält nichtendliche Werte.`);
      if ((arrayClass === 14 || arrayClass === 15) && !Number.isSafeInteger(value)) {
        throw new RangeError(`MATLAB-Variable „${name}“ enthält 64-Bit-Ganzzahlen außerhalb des sicheren JavaScript-Bereichs.`);
      }
      result[row][column] = logical ? Number(value !== 0) : value;
    }
  }
  return [name, result, valueCount];
}

function inflateMatData(data) {
  const chunks = [];
  let totalSize = 0;
  let overflow = false;
  const stream = new Unzlib((chunk) => {
    totalSize += chunk.length;
    if (totalSize > MAX_COMPATIBILITY_FILE_SIZE) {
      overflow = true;
      chunks.length = 0;
      throw new RangeError('Die entpackten MATLAB-Daten überschreiten 8 MB.');
    } else if (!overflow) {
      chunks.push(chunk);
    }
  });
  for (let offset = 0; offset < data.length; offset += 16384) {
    stream.push(data.subarray(offset, Math.min(data.length, offset + 16384)), offset + 16384 >= data.length);
    if (overflow) throw new RangeError('Die entpackten MATLAB-Daten überschreiten 8 MB.');
  }
  if (overflow) throw new RangeError('Die entpackten MATLAB-Daten überschreiten 8 MB.');
  return concatBytes(...chunks);
}

function decodeMatElements(bytes, littleEndian, variables, budget) {
  let offset = 0;
  while (offset < bytes.length) {
    const element = parseMatElement(bytes, offset, littleEndian);
    offset = element.next;
    if (element.type === MAT_TYPES.matrix) {
      const [name, matrix, valueCount] = decodeMatMatrix(element.data, littleEndian);
      budget.values += valueCount;
      if (budget.values > MAX_MAT_VALUES) {
        throw new RangeError('Die MATLAB-Datei überschreitet insgesamt 1.000.000 Werte.');
      }
      if (Object.hasOwn(variables, name)) throw new RangeError(`MATLAB-Variable „${name}“ ist doppelt vorhanden.`);
      variables[name] = matrix;
      if (Object.keys(variables).length > 100) throw new RangeError('Die MATLAB-Datei enthält zu viele Variablen.');
    } else if (element.type === MAT_TYPES.compressed) {
      decodeMatElements(inflateMatData(element.data), littleEndian, variables, budget);
    } else {
      throw new RangeError(`MATLAB-Datentyp ${element.type} wird nicht unterstützt.`);
    }
  }
}

export function importMatFile(source) {
  const bytes = source instanceof Uint8Array ? source : new Uint8Array(source);
  if (bytes.length < 128 || bytes.length > MAX_COMPATIBILITY_FILE_SIZE) {
    throw new RangeError('Die MATLAB-Datei muss zwischen 128 Bytes und 8 MB groß sein.');
  }
  const header = new TextDecoder().decode(bytes.subarray(0, 116));
  if (!header.startsWith('MATLAB 5.0 MAT-file')) throw new RangeError('Die Datei ist keine MATLAB-v5-MAT-Datei.');
  const endian = String.fromCharCode(bytes[126], bytes[127]);
  if (endian !== 'IM' && endian !== 'MI') throw new RangeError('Die MATLAB-Datei hat eine ungültige Byte-Reihenfolge.');
  const variables = {};
  decodeMatElements(bytes.subarray(128), endian === 'IM', variables, { values: 0 });
  if (!Object.keys(variables).length) throw new RangeError('Die MATLAB-Datei enthält keine unterstützten Matrizen.');
  return variables;
}

function xmlEscape(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

function xmlUnescape(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (entity, code) => {
    if (code === 'amp') return '&';
    if (code === 'lt') return '<';
    if (code === 'gt') return '>';
    if (code === 'quot') return '"';
    if (code === 'apos') return "'";
    const numeric = code[1].toLowerCase() === 'x'
      ? Number.parseInt(code.slice(2), 16)
      : Number.parseInt(code.slice(1), 10);
    if (!Number.isInteger(numeric) || numeric < 0 || numeric > 0x10ffff ||
      (numeric >= 0xd800 && numeric <= 0xdfff)) throw new RangeError('Die GeoGebra-Datei enthält eine ungültige XML-Entität.');
    return String.fromCodePoint(numeric);
  });
}

function xmlAttributes(source) {
  const attrs = Object.create(null);
  for (const match of source.matchAll(/([A-Za-z_:][\w:.-]*)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
    attrs[match[1]] = xmlUnescape(match[3] ?? match[4] ?? '');
  }
  return attrs;
}

function geoGebraXml(document) {
  if (!Array.isArray(document?.objects) || !Array.isArray(document?.functions) ||
    document.objects.length > 200 || document.functions.length > 5) {
    throw new RangeError('GeoGebra-Export unterstützt bis zu 200 Objekte und 5 Funktionen.');
  }
  const labels = new Set();
  const elements = [];
  const labelsById = new Map();
  const typesById = new Map();
  const ids = new Set();
  const makeLabel = (name, fallback) => {
    const label = typeof name === 'string' && /^[A-Za-z][A-Za-z0-9_]{0,19}$/.test(name)
      ? name
      : fallback;
    if (labels.has(label)) throw new RangeError(`GeoGebra-Bezeichnung „${label}“ ist doppelt vorhanden.`);
    labels.add(label);
    return label;
  };
  for (const object of document.objects) {
    if (typeof object.id !== 'string' || !object.id || ids.has(object.id)) {
      throw new RangeError('Jedes GeoGebra-Objekt benötigt eine eindeutige ID.');
    }
    ids.add(object.id);
  }

  const pointObjects = document.objects.filter((object) => object.type === 'point' &&
    !object.midpointOf && !object.intersectionOf);
  for (const point of pointObjects) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y) ||
      Math.abs(point.x) > 1e6 || Math.abs(point.y) > 1e6) {
      throw new RangeError('Ein Punkt enthält ungültige GeoGebra-Koordinaten.');
    }
    const label = makeLabel(point.name, `P${labelsById.size + 1}`);
    labelsById.set(point.id, label);
    typesById.set(point.id, 'point');
    elements.push(`<element type="point" label="${xmlEscape(label)}"><show object="${point.visible === false ? 'false' : 'true'}" label="true"/><coords x="${point.x}" y="${point.y}" z="1"/></element>`);
  }

  const pending = document.objects.filter((object) => !pointObjects.includes(object));
  const elementType = { point: 'point', segment: 'segment', line: 'line', circle: 'conic', polygon: 'polygon', angle: 'angle' };
  while (pending.length) {
    let resolved = false;
    for (let index = 0; index < pending.length; index++) {
      const object = pending[index];
      let commandName;
      let inputIds;
      if (object.type === 'point' && object.midpointOf && object.midpointOf.length === 2) {
        commandName = 'Midpoint';
        inputIds = object.midpointOf;
      } else if (object.type === 'point' && object.intersectionOf?.length === 3) {
        commandName = 'Intersect';
        inputIds = object.intersectionOf.slice(0, 2);
      } else if (object.type === 'segment') {
        commandName = 'Segment';
        inputIds = [object.from, object.to];
      } else if (object.type === 'line' && object.parallelTo) {
        commandName = 'ParallelLine';
        inputIds = [object.through, object.parallelTo];
      } else if (object.type === 'line' && object.perpendicularTo) {
        commandName = 'PerpendicularLine';
        inputIds = [object.through, object.perpendicularTo];
      } else if (object.type === 'line') {
        commandName = 'Line';
        inputIds = [object.from, object.to];
      } else if (object.type === 'circle') {
        commandName = 'Circle';
        inputIds = [object.center, object.radiusPoint];
      } else if (object.type === 'polygon' && Array.isArray(object.points) && object.points.length >= 3) {
        commandName = 'Polygon';
        inputIds = object.points;
      } else if (object.type === 'angle' && Array.isArray(object.points) && object.points.length === 3) {
        commandName = 'Angle';
        inputIds = object.points;
      } else {
        throw new RangeError(`Die GeoGebra-Konstruktion „${String(object.name)}“ wird nicht unterstützt.`);
      }
      if (inputIds.some((id) => !labelsById.has(id))) continue;
      const expectedType = object.type === 'line' && (object.parallelTo || object.perpendicularTo)
        ? ['point', 'line']
        : inputIds.map(() => 'point');
      if (commandName === 'Intersect') {
        if (inputIds.some((id) => !['line', 'circle'].includes(typesById.get(id)))) {
          throw new RangeError(`Der Schnittpunkt „${String(object.name)}“ benötigt zwei Geraden oder Kreise.`);
        }
        if (!Number.isInteger(object.intersectionOf[2]) || object.intersectionOf[2] < 0 ||
          object.intersectionOf[2] > 1) {
          throw new RangeError(`Der Schnittpunkt „${String(object.name)}“ hat einen ungültigen Lösungsindex.`);
        }
      } else if (inputIds.some((id, inputIndex) => typesById.get(id) !== expectedType[inputIndex])) {
        throw new RangeError(`Die GeoGebra-Konstruktion „${String(object.name)}“ verweist auf inkompatible Objekte.`);
      }
      const label = makeLabel(object.name, `o${labelsById.size + 1}`);
      const inputEntries = inputIds.map((id, inputIndex) =>
        `a${inputIndex}="${xmlEscape(labelsById.get(id))}"`).join(' ');
      const input = commandName === 'Intersect'
        ? `${inputEntries} a2="${object.intersectionOf[2]}"`
        : inputEntries;
      elements.push(`<command name="${commandName}"><input ${input}/><output a0="${xmlEscape(label)}"/></command>`);
      const outputType = object.type === 'point' && commandName === 'Intersect'
        ? 'point'
        : elementType[object.type];
      const coordinates = object.type === 'point'
        ? `<coords x="${object.x}" y="${object.y}" z="1"/>`
        : '';
      if (object.type === 'point' && (!Number.isFinite(object.x) || !Number.isFinite(object.y) ||
        Math.abs(object.x) > 1e6 || Math.abs(object.y) > 1e6)) {
        throw new RangeError(`Der abhängige GeoGebra-Punkt „${String(object.name)}“ hat ungültige Koordinaten.`);
      }
      elements.push(`<element type="${outputType}" label="${xmlEscape(label)}"><show object="${object.visible === false ? 'false' : 'true'}" label="true"/>${coordinates}</element>`);
      labelsById.set(object.id, label);
      typesById.set(object.id, object.type);
      pending.splice(index, 1);
      resolved = true;
      break;
    }
    if (!resolved) {
      throw new RangeError('Die GeoGebra-Konstruktion enthält fehlende oder nicht unterstützte Abhängigkeiten.');
    }
  }

  for (const [index, fn] of document.functions.entries()) {
    if (typeof fn.expression !== 'string' || !fn.expression.length || fn.expression.length > 160) {
      throw new RangeError('Ein GeoGebra-Funktionsterm ist ungültig oder zu lang.');
    }
    const label = makeLabel(fn.name, `f${index + 1}`);
    elements.push(`<element type="function" label="${xmlEscape(label)}"><show object="${fn.visible === false ? 'false' : 'true'}" label="true"/><expression label="${xmlEscape(label)}" exp="${xmlEscape(fn.expression)}"/></element>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<geogebra format="5.0" version="5.0"><gui/><euclidianView><coordSystem xZero="0" yZero="0" scale="50" yscale="50"/></euclidianView><construction>${elements.join('')}</construction></geogebra>`;
}

export function exportGeoGebraFile(document) {
  return zipSync({ 'geogebra.xml': strToU8(geoGebraXml(document)) }, { level: 6 });
}

export function importGeoGebraFile(source) {
  const bytes = source instanceof Uint8Array ? source : new Uint8Array(source);
  if (!bytes.length || bytes.length > MAX_COMPATIBILITY_FILE_SIZE) {
    throw new RangeError('Die GeoGebra-Datei muss kleiner als 8 MB sein.');
  }
  let entryCount = 0;
  let oversized = false;
  const entries = unzipSync(bytes, {
    filter: (entry) => {
      entryCount++;
      if (entryCount > 1000) throw new RangeError('Die GeoGebra-Datei enthält zu viele Archiveinträge.');
      if (entry.name !== 'geogebra.xml') return false;
      if (entry.originalSize > MAX_GGB_XML_SIZE) {
        oversized = true;
        return false;
      }
      return true;
    },
  });
  if (oversized) throw new RangeError('Die GeoGebra-Konstruktionsdatei überschreitet 4 MB.');
  const xmlBytes = entries['geogebra.xml'];
  if (!xmlBytes) throw new RangeError('Das GeoGebra-Archiv enthält keine geogebra.xml.');
  const xml = new TextDecoder().decode(xmlBytes);
  if (xml.length > MAX_GGB_XML_SIZE || /<!DOCTYPE|<!ENTITY/i.test(xml) ||
    !/<geogebra\b/i.test(xml) || !/<construction\b/i.test(xml)) {
    throw new RangeError('Die GeoGebra-Konstruktionsdatei ist ungültig oder nicht unterstützt.');
  }
  const objects = [];
  const functions = [];
  const commandsByOutput = new Map();
  for (const command of xml.matchAll(/<command\b[^>]*>([\s\S]*?)<\/command\s*>/gi)) {
    const commandName = xmlAttributes(command[0]).name;
    const inputTag = /<input\b([^>]*)\/?>/i.exec(command[1]);
    const inputAttributes = inputTag ? xmlAttributes(inputTag[1]) : {};
    const inputEntries = Object.entries(inputAttributes)
      .sort(([left], [right]) => Number(left.slice(1)) - Number(right.slice(1)))
      .map(([key, value]) => ({ key, value }));
    const inputs = inputEntries.map(({ value }) => value);
    for (const output of command[1].matchAll(/<output\b([^>]*)\/?>/gi)) {
      const outputLabels = Object.entries(xmlAttributes(output[1]))
        .sort(([left], [right]) => Number(left.slice(1)) - Number(right.slice(1)))
        .map(([, label]) => label);
      outputLabels.forEach((label, outputIndex) => {
        if (commandsByOutput.has(label)) throw new RangeError(`GeoGebra-Bezeichnung „${label}“ ist mehrfach definiert.`);
        commandsByOutput.set(label, { name: commandName, inputs, inputEntries, outputIndex });
      });
    }
  }
  const elements = Array.from(xml.matchAll(/<element\b([^>]*)>([\s\S]*?)<\/element\s*>/gi), (match, index) => ({
    attributes: xmlAttributes(match[1]),
    contents: match[2],
    id: `ggb-${index + 1}`,
  }));
  const idsByLabel = new Map();
  for (const element of elements) {
    if (element.attributes.label) {
      if (idsByLabel.has(element.attributes.label)) {
        throw new RangeError(`GeoGebra-Bezeichnung „${element.attributes.label}“ ist mehrfach definiert.`);
      }
      idsByLabel.set(element.attributes.label, element.id);
    }
  }
  const typesByLabel = new Map(elements.map((element) => [element.attributes.label, element.attributes.type]));
  const accepted = new Set();
  const objectTypes = new Map();
  const objectsByLabel = new Map();
  const warnings = [];
  for (const element of elements) {
    const { type, label } = element.attributes;
    const { contents, id } = element;
    const show = /<show\b([^>]*)\/?>/i.exec(contents);
    const visible = show ? xmlAttributes(show[1]).object !== 'false' : true;
    const commandName = commandsByOutput.get(label)?.name?.toLowerCase();
    if (type === 'point' && (!commandName || commandName === 'regularpolygon')) {
      const point = /<(?:coords|point)\b([^>]*)\/?>/i.exec(contents);
      const attrs = point && xmlAttributes(point[1]);
      const z = Number(attrs?.z ?? 1);
      const x = Number(attrs?.x) / z;
      const y = Number(attrs?.y) / z;
      if (label && Number.isFinite(x) && Number.isFinite(y) &&
        Math.abs(x) <= 1e6 && Math.abs(y) <= 1e6) {
        objects.push({ id, type: 'point', name: label.slice(0, 20), x, y, visible });
        objectTypes.set(label, 'point');
        objectsByLabel.set(label, objects.at(-1));
        accepted.add(element);
      }
    } else if (type === 'function' && label) {
      const expression = /<expression\b([^>]*)\/?>/i.exec(contents);
      const exp = expression && xmlAttributes(expression[1]).exp;
      if (typeof exp === 'string' && exp.length > 0 && exp.length <= 160 && functions.length < 5) {
        functions.push({ name: label, expression: exp, visible });
        accepted.add(element);
      }
    }
  }

  const resolveInputs = (command, expectedTypes) => {
    if (command.inputs.length !== expectedTypes.length) return null;
    const resolved = command.inputs.map((label) => ({ id: idsByLabel.get(label), type: objectTypes.get(label) }));
    if (resolved.some((item, index) => !item.id || item.type !== expectedTypes[index])) return null;
    return resolved.map((item) => item.id);
  };
  let changed = true;
  while (changed) {
    changed = false;
    for (const element of elements) {
      if (accepted.has(element)) continue;
      const { type, label } = element.attributes;
      const command = commandsByOutput.get(label);
      if (!command) continue;
      const name = command.name?.toLowerCase();
      const visible = !/<show\b([^>]*)\/?>/i.test(element.contents) ||
        xmlAttributes(/<show\b([^>]*)\/?>/i.exec(element.contents)[1]).object !== 'false';
      let object;
      let expectedTypes;
      if (type === 'point' && name === 'midpoint') {
        expectedTypes = ['point', 'point'];
        const refs = resolveInputs(command, expectedTypes);
        if (refs) {
          const first = objectsByLabel.get(command.inputs[0]);
          const second = objectsByLabel.get(command.inputs[1]);
          object = {
            id: element.id, type: 'point', name: label.slice(0, 20),
            x: (first.x + second.x) / 2, y: (first.y + second.y) / 2, visible, midpointOf: refs,
          };
        }
      } else if (type === 'point' && name === 'intersect') {
        const inputEntries = command.inputEntries.filter(({ key }) => key === 'a0' || key === 'a1');
        const inputLabels = inputEntries.map(({ value }) => value);
        const inputIds = inputLabels.map((inputLabel) => idsByLabel.get(inputLabel));
        const inputTypes = inputLabels.map((inputLabel) => objectTypes.get(inputLabel));
        const explicitIndex = command.inputEntries.find(({ key }) => key === 'a2')?.value;
        const index = explicitIndex === undefined ? command.outputIndex : Number(explicitIndex);
        const coordinates = /<(?:coords|point)\b([^>]*)\/?>/i.exec(element.contents);
        const attrs = coordinates && xmlAttributes(coordinates[1]);
        const z = Number(attrs?.z ?? 1);
        const x = Number(attrs?.x) / z;
        const y = Number(attrs?.y) / z;
        if (inputIds.length === 2 && inputIds.every(Boolean) &&
          inputTypes.every((inputType) => ['line', 'circle'].includes(inputType)) &&
          Number.isInteger(index) && index >= 0 && index <= 1 &&
          Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) <= 1e6 && Math.abs(y) <= 1e6) {
          object = {
            id: element.id, type: 'point', name: label.slice(0, 20), x, y, visible,
            intersectionOf: [inputIds[0], inputIds[1], index],
          };
        }
      } else if (type === 'segment' && name === 'segment') {
        expectedTypes = ['point', 'point'];
        const refs = resolveInputs(command, expectedTypes);
        if (refs) object = { id: element.id, type: 'segment', name: label.slice(0, 40), from: refs[0], to: refs[1], visible };
      } else if (type === 'line' && ['line', 'parallelline', 'perpendicularline'].includes(name)) {
        expectedTypes = name === 'line' ? ['point', 'point']
          : ['point', 'line'];
        const refs = resolveInputs(command, expectedTypes);
        if (refs) {
          object = name === 'line'
            ? { id: element.id, type: 'line', name: label.slice(0, 40), from: refs[0], to: refs[1], visible }
            : {
              id: element.id, type: 'line', name: label.slice(0, 40), through: refs[0],
              [name === 'parallelline' ? 'parallelTo' : 'perpendicularTo']: refs[1], visible,
            };
        }
      } else if (['conic', 'circle'].includes(type) && name === 'circle') {
        expectedTypes = ['point', 'point'];
        const refs = resolveInputs(command, expectedTypes);
        if (refs) object = { id: element.id, type: 'circle', name: label.slice(0, 40), center: refs[0], radiusPoint: refs[1], visible };
      } else if (type === 'polygon' && name === 'polygon' && command.inputs.length >= 3) {
        expectedTypes = Array(command.inputs.length).fill('point');
        const refs = resolveInputs(command, expectedTypes);
        if (refs) object = { id: element.id, type: 'polygon', name: label.slice(0, 40), points: refs, visible };
      } else if (type === 'polygon' && name === 'regularpolygon') {
        const vertices = /<vertices\b[^>]*>([\s\S]*?)<\/vertices\s*>/i.exec(element.contents);
        const vertexLabels = vertices
          ? Array.from(vertices[1].matchAll(/<vertex\b([^>]*)\/?>/gi), (match) => xmlAttributes(match[1]).val)
          : [];
        const refs = vertexLabels.map((vertexLabel) => idsByLabel.get(vertexLabel));
        if (refs.length >= 3 && refs.length <= 32 && refs.every(Boolean) &&
          new Set(refs).size === refs.length && vertexLabels.every((vertexLabel) => typesByLabel.get(vertexLabel) === 'point')) {
          object = {
            id: element.id, type: 'polygon', name: label.slice(0, 40), points: refs,
            regularSides: refs.length, visible,
          };
        }
      } else if (type === 'angle' && name === 'angle') {
        expectedTypes = ['point', 'point', 'point'];
        const refs = resolveInputs(command, expectedTypes);
        if (refs) object = { id: element.id, type: 'angle', name: label.slice(0, 40), points: refs, visible };
      }
      if (object) {
        objects.push(object);
        objectTypes.set(label, object.type);
        if (object.type === 'point') objectsByLabel.set(label, object);
        accepted.add(element);
        changed = true;
        if (type === 'polygon' && name === 'regularpolygon' &&
          !warnings.includes('Regelpolygone wurden als Polygone mit festen Punkten importiert; ihre Erzeugungsabhängigkeit bleibt nicht erhalten.')) {
          warnings.push('Regelpolygone wurden als Polygone mit festen Punkten importiert; ihre Erzeugungsabhängigkeit bleibt nicht erhalten.');
        }
      }
    }
  }
  if (objects.length > 200) throw new RangeError('GeoGebra-Dateien mit mehr als 200 Objekten werden nicht unterstützt.');
  return { objects, functions, view: null, omittedObjects: elements.length - accepted.size, warnings };
}

export function exportMatlabJson(name, values) {
  if (!/^[A-Za-z]\w*$/.test(name)) throw new RangeError('Der MATLAB-Variablenname ist ungültig.');
  if (!Array.isArray(values)) throw new RangeError('MATLAB-Export unterstützt numerische Arrays und Matrizen.');
  const matrix = values.every(Array.isArray) ? values : [values];
  if (matrix.some((row) => !Array.isArray(row) || row.some((value) => !Number.isFinite(value)))) {
    throw new RangeError('MATLAB-Daten dürfen nur endliche Zahlen enthalten.');
  }
  return {
    format: 'geolab-matlab-json',
    version: 1,
    variables: { [name]: { type: 'double', rows: matrix.length, columns: matrix[0].length, data: matrix } },
  };
}

export function importMatlabJson(source) {
  const parsed = typeof source === 'string' ? JSON.parse(source) : source;
  if (parsed.format !== 'geolab-matlab-json' || parsed.version !== 1) {
    throw new RangeError('Die MATLAB-JSON-Datei hat ein unbekanntes Format.');
  }
  const entries = Object.entries(parsed.variables ?? {});
  if (!entries.length || entries.length > 100) throw new RangeError('Die Datei enthält keine oder zu viele Variablen.');
  return Object.fromEntries(entries.map(([name, variable]) => {
    if (!/^[A-Za-z]\w*$/.test(name) || variable.type !== 'double' || !Array.isArray(variable.data)) {
      throw new RangeError('Eine MATLAB-Variable ist ungültig.');
    }
    if (variable.rows !== variable.data.length || variable.data.some((row) => row.length !== variable.columns)) {
      throw new RangeError('Die MATLAB-Matrixdimensionen stimmen nicht.');
    }
    if (variable.data.flat().some((value) => !Number.isFinite(value))) {
      throw new RangeError('MATLAB-Werte müssen endlich sein.');
    }
    return [name, variable.data];
  }));
}

export function exportGeoGebraJson(document) {
  return {
    format: 'geolab-geogebra-compatible',
    version: 1,
    objects: Array.isArray(document?.objects) ? document.objects.slice(0, 500) : [],
    functions: Array.isArray(document?.functions) ? document.functions.slice(0, 20) : [],
    view: document?.view && typeof document.view === 'object' ? document.view : null,
  };
}

export function importGeoGebraJson(source) {
  const parsed = typeof source === 'string' ? JSON.parse(source) : source;
  if (parsed.format !== 'geolab-geogebra-compatible' || parsed.version !== 1) {
    throw new RangeError('Die GeoGebra-kompatible Datei hat ein unbekanntes Format.');
  }
  if (!Array.isArray(parsed.objects) || !Array.isArray(parsed.functions)) {
    throw new RangeError('Die Datei enthält keine gültigen Objekte oder Funktionen.');
  }
  return { objects: parsed.objects, functions: parsed.functions, view: parsed.view ?? null };
}

export function exportNotebook(cells) {
  if (!Array.isArray(cells) || cells.length > 1000) throw new RangeError('Das Notebook braucht eine begrenzte Zellliste.');
  return {
    format: 'geolab-notebook',
    version: 1,
    kernel: 'geolab-gljs',
    cells: cells.map((cell) => ({
      type: cell.type === 'markdown' ? 'markdown' : 'code',
      source: typeof cell.source === 'string' ? cell.source.slice(0, 100000) : '',
      output: typeof cell.output === 'string' ? cell.output.slice(0, 100000) : '',
    })),
  };
}
