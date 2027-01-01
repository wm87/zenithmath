function parseLinearSide(source) {
  const normalized = source.replace(/\s+/g, '').replace(/−/g, '-');
  if (!normalized) throw new RangeError('Eine Gleichungsseite darf nicht leer sein.');
  const terms = normalized.match(/[+-]?[^+-]+/g);
  if (!terms || terms.join('') !== normalized) {
    throw new RangeError('Erlaubt sind lineare Terme mit x, y, z und Zahlen.');
  }
  const result = { x: 0, y: 0, z: 0, constant: 0 };
  terms.forEach((term) => {
    const variableTerm = term.match(/^([+-]?)(?:(\d+(?:\.\d*)?|\.\d+)(?:\*)?)?([xyz])$/i);
    if (variableTerm) {
      const sign = variableTerm[1] === '-' ? -1 : 1;
      const coefficient = variableTerm[2] === undefined ? 1 : Number(variableTerm[2]);
      result[variableTerm[3].toLowerCase()] += sign * coefficient;
      return;
    }
    if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(term)) {
      result.constant += Number(term);
      return;
    }
    throw new RangeError(`Ungültiger linearer Term: ${term}`);
  });
  return result;
}

export function parsePlaneEquation(source) {
  if (typeof source !== 'string' || source.length > 200) {
    throw new RangeError('Die Ebenengleichung muss ein Text mit maximal 200 Zeichen sein.');
  }
  const sides = source.split('=');
  if (sides.length !== 2) throw new RangeError('Gib eine Gleichung mit genau einem Gleichheitszeichen ein.');
  const left = parseLinearSide(sides[0]);
  const right = parseLinearSide(sides[1]);
  const normal = {
    x: left.x - right.x,
    y: left.y - right.y,
    z: left.z - right.z,
  };
  const lengthSquared = normal.x ** 2 + normal.y ** 2 + normal.z ** 2;
  if (lengthSquared < 1e-20) throw new RangeError('Die Gleichung beschreibt keine eindeutige Ebene.');
  return {
    normal,
    constant: right.constant - left.constant,
    point: {
      x: normal.x * (right.constant - left.constant) / lengthSquared,
      y: normal.y * (right.constant - left.constant) / lengthSquared,
      z: normal.z * (right.constant - left.constant) / lengthSquared,
    },
  };
}
