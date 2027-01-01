import { useState, type SyntheticEvent } from 'react';
import {
  addVectors,
  angleDegrees,
  crossProduct,
  dotProduct,
  intersectLinePlane,
  lineRelation,
  parseVector3,
  planeEquation,
  subtractVectors,
  vectorLength,
  type Vector3,
} from './math';
import '../math-module.css';
import './vector-geometry.css';

function showError(error: unknown): string {
  if (error instanceof Error) return error.message;
  throw error;
}

function formatNumber(value: number): string {
  if (Math.abs(value) < 1e-10) return '0';
  return Number(value.toPrecision(8)).toString();
}

function formatVector(vector: Vector3): string {
  return `(${vector.map(formatNumber).join('; ')})`;
}

function formatLine(point: Vector3, direction: Vector3): string {
  return `x = ${formatVector(point)} + t · ${formatVector(direction)}`;
}

export default function VectorGeometryModule() {
  const [vectorA, setVectorA] = useState('1; 2; 3');
  const [vectorB, setVectorB] = useState('2; 0; 1');
  const [vectorResult, setVectorResult] = useState<string[] | null>(null);
  const [vectorError, setVectorError] = useState('');
  const [linePointA, setLinePointA] = useState('0; 0; 0');
  const [lineDirectionA, setLineDirectionA] = useState('1; 1; 1');
  const [linePointB, setLinePointB] = useState('0; 1; 0');
  const [lineDirectionB, setLineDirectionB] = useState('1; -1; 0');
  const [lineResult, setLineResult] = useState<string | null>(null);
  const [lineError, setLineError] = useState('');
  const [planePoint, setPlanePoint] = useState('0; 0; 3');
  const [planeNormal, setPlaneNormal] = useState('0; 0; 1');
  const [planeResult, setPlaneResult] = useState<string[] | null>(null);
  const [planeError, setPlaneError] = useState('');

  function calculateVectors(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const a = parseVector3(vectorA);
      const b = parseVector3(vectorB);
      const angle = angleDegrees(a, b);
      setVectorResult([
        `a + b = ${formatVector(addVectors(a, b))}`,
        `a − b = ${formatVector(subtractVectors(a, b))}`,
        `a · b = ${formatNumber(dotProduct(a, b))}`,
        `a × b = ${formatVector(crossProduct(a, b))}`,
        `|a| = ${formatNumber(vectorLength(a))}, |b| = ${formatNumber(vectorLength(b))}`,
        `∠(a,b) = ${angle === null ? 'nicht definiert für den Nullvektor' : `${formatNumber(angle)}°`}`,
      ]);
      setVectorError('');
    } catch (error) {
      setVectorResult(null);
      setVectorError(showError(error));
    }
  }

  function calculateLines(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const pointA = parseVector3(linePointA);
      const directionA = parseVector3(lineDirectionA);
      const pointB = parseVector3(linePointB);
      const directionB = parseVector3(lineDirectionB);
      const relation = lineRelation(pointA, directionA, pointB, directionB);
      const relationText = relation.kind === 'intersection'
        ? `Sie schneiden sich bei ${formatVector(relation.point)} (t = ${formatNumber(relation.firstParameter)}, s = ${formatNumber(relation.secondParameter)}).`
        : relation.kind === 'parallel'
          ? 'Die Geraden sind echt parallel.'
          : relation.kind === 'coincident'
            ? 'Die Geraden sind identisch.'
            : `Die Geraden sind windschief. Nächste Punkte: ${formatVector(relation.firstPoint)} und ${formatVector(relation.secondPoint)}.`;
      setLineResult(`${formatLine(pointA, directionA)}\n${formatLine(pointB, directionB)}\n${relationText}`);
      setLineError('');
    } catch (error) {
      setLineResult(null);
      setLineError(showError(error));
    }
  }

  function calculatePlane(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const linePoint = parseVector3(linePointA);
      const direction = parseVector3(lineDirectionA);
      const point = parseVector3(planePoint);
      const normal = parseVector3(planeNormal);
      const equation = planeEquation(point, normal);
      const intersection = intersectLinePlane(linePoint, direction, point, normal);
      const intersectionText = intersection.kind === 'point'
        ? `Schnittpunkt: ${formatVector(intersection.point)} (t = ${formatNumber(intersection.parameter)}).`
        : intersection.kind === 'parallel'
          ? 'Die Gerade ist echt parallel zur Ebene.'
          : 'Die Gerade liegt vollständig in der Ebene.';
      setPlaneResult([
        `E: ${formatNumber(equation.coefficients[0])}x + ${formatNumber(equation.coefficients[1])}y + ${formatNumber(equation.coefficients[2])}z = ${formatNumber(equation.constant)}`,
        `g: ${formatLine(linePoint, direction)}`,
        intersectionText,
      ]);
      setPlaneError('');
    } catch (error) {
      setPlaneResult(null);
      setPlaneError(showError(error));
    }
  }

  return (
    <main className="zm-math-module vector-geometry-module">
      <header className="zm-math-heading">
        <p className="zm-math-eyebrow">VEKTORGEOMETRIE</p>
        <h1>Vektoren, Geraden und Ebenen</h1>
        <p>Rechne im dreidimensionalen Raum und prüfe geometrische Beziehungen.</p>
      </header>

      <div className="zm-math-grid vector-geometry-grid">
        <section className="zm-math-card" aria-labelledby="vg-vectors-title">
          <div className="zm-math-card-heading">
            <span className="zm-math-step">01</span>
            <div>
              <h2 id="vg-vectors-title">Vektorrechnung</h2>
              <p>Summe, Differenz, Produkte, Länge und Winkel</p>
            </div>
          </div>
          <form className="zm-math-form vector-input-form" onSubmit={calculateVectors}>
            <label>
              Vektor a
              <input aria-label="Vektor a" value={vectorA} onChange={(event) => { setVectorA(event.target.value); }} />
            </label>
            <label>
              Vektor b
              <input aria-label="Vektor b" value={vectorB} onChange={(event) => { setVectorB(event.target.value); }} />
            </label>
            <button className="zm-action-button" type="submit">Vektoren berechnen</button>
          </form>
          <div className="zm-math-output vector-output" aria-live="polite">
            {vectorError ? vectorError : vectorResult
              ? <ul>{vectorResult.map((line) => <li key={line}>{line}</li>)}</ul>
              : 'Koordinaten als x; y; z eingeben.'}
          </div>
        </section>

        <section className="zm-math-card" aria-labelledby="vg-lines-title">
          <div className="zm-math-card-heading">
            <span className="zm-math-step">02</span>
            <div>
              <h2 id="vg-lines-title">Lagebeziehung zweier Geraden</h2>
              <p>Schnitt, Parallelität, Identität oder Windschiefe</p>
            </div>
          </div>
          <form className="zm-math-form vector-input-form" onSubmit={calculateLines}>
            <label>
              Stützvektor g
              <input aria-label="Stützvektor g" value={linePointA} onChange={(event) => { setLinePointA(event.target.value); }} />
            </label>
            <label>
              Richtung g
              <input aria-label="Richtungsvektor g" value={lineDirectionA} onChange={(event) => { setLineDirectionA(event.target.value); }} />
            </label>
            <label>
              Stützvektor h
              <input aria-label="Stützvektor h" value={linePointB} onChange={(event) => { setLinePointB(event.target.value); }} />
            </label>
            <label>
              Richtung h
              <input aria-label="Richtungsvektor h" value={lineDirectionB} onChange={(event) => { setLineDirectionB(event.target.value); }} />
            </label>
            <button className="zm-action-button" type="submit">Geraden vergleichen</button>
          </form>
          <div className="zm-math-output vector-output" aria-live="polite">
            {lineError ? lineError : lineResult ?? 'Gib Stütz- und Richtungsvektoren für beide Geraden ein.'}
          </div>
        </section>

        <section className="zm-math-card" aria-labelledby="vg-plane-title">
          <div className="zm-math-card-heading">
            <span className="zm-math-step">03</span>
            <div>
              <h2 id="vg-plane-title">Gerade und Ebene</h2>
              <p>Ebenengleichung und Schnittbeziehung</p>
            </div>
          </div>
          <form className="zm-math-form vector-input-form" onSubmit={calculatePlane}>
            <label>
              Stützvektor g
              <input aria-label="Stützvektor g für Ebene" value={linePointA} onChange={(event) => { setLinePointA(event.target.value); }} />
            </label>
            <label>
              Richtung g
              <input aria-label="Richtungsvektor g für Ebene" value={lineDirectionA} onChange={(event) => { setLineDirectionA(event.target.value); }} />
            </label>
            <label>
              Punkt der Ebene
              <input aria-label="Punkt der Ebene" value={planePoint} onChange={(event) => { setPlanePoint(event.target.value); }} />
            </label>
            <label>
              Normalenvektor
              <input aria-label="Normalenvektor der Ebene" value={planeNormal} onChange={(event) => { setPlaneNormal(event.target.value); }} />
            </label>
            <button className="zm-action-button" type="submit">Schnitt berechnen</button>
          </form>
          <div className="zm-math-output vector-output" aria-live="polite">
            {planeError ? planeError : planeResult
              ? <ul>{planeResult.map((line) => <li key={line}>{line}</li>)}</ul>
              : 'Ein Punkt und ein Normalenvektor legen die Ebene fest.'}
          </div>
        </section>
      </div>
      <p className="zm-math-footnote">Die Rechnungen erfolgen lokal im Browser. Sehr große Koordinaten können die Gleitkommagenauigkeit begrenzen.</p>
    </main>
  );
}
