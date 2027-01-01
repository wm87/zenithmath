import { useMemo, useState } from 'react';
import { MatrixGrid } from '../components/MatrixGrid';
import { parseNumericInput } from '../components/parseNumericInput';
import {
  complexEigenDecomposition,
  eigenDecomposition,
  formatMetric,
  type ComplexMatrix,
  type ComplexEigenpair,
  type Matrix,
} from '../math/linalg';

function formatEigenvalue(pair: ComplexEigenpair): string {
  const { real, imaginary } = pair.value;
  if (imaginary === 0) return formatMetric(real);
  const sign = imaginary < 0 ? '−' : '+';
  return `${formatMetric(real)} ${sign} ${formatMetric(Math.abs(imaginary))}i`;
}

function parseMatrixSource(source: string, label: string): Matrix {
  const rows = source.trim().split(/\r?\n/).map((row) =>
    row.trim().split(/[;\t ]+/).filter(Boolean).map(parseNumericInput));
  if (!source.trim() || rows.some((row) => row.length === 0 || row.some((value) => value === null))) {
    throw new RangeError(`${label} enthält ungültige oder leere Werte.`);
  }
  const columnCount = rows[0]?.length ?? 0;
  if (rows.some((row) => row.length !== columnCount)) {
    throw new RangeError(`${label} muss rechteckig sein.`);
  }
  return rows.map((row) => row.map((value) => {
    if (value === null) throw new RangeError(`${label} enthält ungültige Werte.`);
    return value;
  }));
}

interface SpectralTabProps {
  matrixA: Matrix;
  complexRealSource: string;
  complexImaginarySource: string;
  onComplexRealSourceChange: (source: string) => void;
  onComplexImaginarySourceChange: (source: string) => void;
}

export function SpectralTab({
  matrixA,
  complexRealSource,
  complexImaginarySource,
  onComplexRealSourceChange,
  onComplexImaginarySourceChange,
}: SpectralTabProps) {
  const [complexEigenpairs, setComplexEigenpairs] = useState<ComplexEigenpair[] | null>(null);
  const [complexError, setComplexError] = useState<string | null>(null);
  const result = useMemo(() => {
    try {
      return { eigenpairs: eigenDecomposition(matrixA), error: null };
    } catch (error) {
      return {
        eigenpairs: null,
        error: error instanceof Error ? error.message : 'Eigenwertzerlegung fehlgeschlagen.',
      };
    }
  }, [matrixA]);
  const calculateComplexEigenpairs = () => {
    try {
      const input: ComplexMatrix = {
        real: parseMatrixSource(complexRealSource, 'Der Realteil'),
        imaginary: parseMatrixSource(complexImaginarySource, 'Der Imaginärteil'),
      };
      setComplexEigenpairs(complexEigenDecomposition(input));
      setComplexError(null);
    } catch (error) {
      setComplexEigenpairs(null);
      setComplexError(error instanceof Error ? error.message : 'Komplexe Eigenwertzerlegung fehlgeschlagen.');
    }
  };

  if (result.error || result.eigenpairs === null) {
    return (
      <section className="mp-card">
        <h2 className="mp-section-title">Eigenwerte und Eigenvektoren</h2>
        <div className="mp-alert mp-alert--warning" role="alert">
          {result.error}
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      <section className="mp-card space-y-4">
        <div className="mp-panel-heading">
          <div>
            <h2 className="mp-section-title">Eigenwerte und Eigenvektoren</h2>
            <p className="mp-subtitle">
              Reelle Eingabematrix, komplexe Eigenwerte und Eigenvektoren als Real- und Imaginärteil.
            </p>
          </div>
          <span className="mp-badge mp-badge--info">Numerische Zerlegung</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {result.eigenpairs.map((pair, index) => (
            <article className="mp-card space-y-3" key={index}>
              <h3 className="mp-section-title">
                λ{String(index + 1)} = {formatEigenvalue(pair)}
              </h3>
              <span className={`mp-badge ${
                pair.relativeResidual <= 1e-8 ? 'mp-badge--success' : 'mp-badge--warning'
              }`}>
                Relatives Residuum: {formatMetric(pair.relativeResidual)}
              </span>
              <MatrixGrid
                label={`Re(v${String(index + 1)})`}
                labelStyle="meta"
                matrix={pair.vector.real.map((value) => [value])}
                readOnly
              />
              {pair.value.imaginary !== 0 ? (
                <MatrixGrid
                  label={`Im(v${String(index + 1)})`}
                  labelStyle="meta"
                  matrix={pair.vector.imaginary.map((value) => [value])}
                  readOnly
                />
              ) : null}
            </article>
          ))}
        </div>
        <p className="mp-subtitle">
          Eigenwerte und Eigenvektoren sind Gleitkomma-Näherungen. Das angezeigte Residuum misst
          die numerische Eigenpaar-Abweichung; es ist kein formaler Genauigkeitsbeweis.
        </p>
      </section>
      <details className="mp-card space-y-4">
        <summary className="mp-section-title cursor-pointer">Komplexe Eingabematrix</summary>
        <p className="mp-subtitle">
          Real- und Imaginärteil müssen gleich große quadratische Matrizen sein. Trenne Spalten mit
          Semikolon oder Leerzeichen und Zeilen mit Zeilenumbrüchen.
        </p>
        <div className="grid gap-4 lg:grid-cols-2">
          <label className="mp-field">
            Realteil
            <textarea
              id="complex-eigen-real"
              rows={5}
              spellCheck={false}
              value={complexRealSource}
              onChange={(event) => {
                onComplexRealSourceChange(event.target.value);
              }}
              className="mp-input mt-2 w-full font-mono"
            />
          </label>
          <label className="mp-field">
            Imaginärteil
            <textarea
              id="complex-eigen-imaginary"
              rows={5}
              spellCheck={false}
              value={complexImaginarySource}
              onChange={(event) => {
                onComplexImaginarySourceChange(event.target.value);
              }}
              className="mp-input mt-2 w-full font-mono"
            />
          </label>
        </div>
        <button
          type="button"
          className="mp-button mp-button--primary"
          onClick={calculateComplexEigenpairs}
        >
          Komplexe Eigenzerlegung berechnen
        </button>
        {complexError ? (
          <div className="mp-alert mp-alert--warning" role="alert">{complexError}</div>
        ) : null}
        {complexEigenpairs ? (
          <div id="complex-eigen-results" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {complexEigenpairs.map((pair, index) => (
              <article className="mp-card space-y-3" key={index}>
                <h3 className="mp-section-title">
                  λ{String(index + 1)} = {formatEigenvalue(pair)}
                </h3>
                <span className={`mp-badge ${
                  pair.relativeResidual <= 1e-8 ? 'mp-badge--success' : 'mp-badge--warning'
                }`}>
                  Relatives Residuum: {formatMetric(pair.relativeResidual)}
                </span>
                <MatrixGrid
                  label={`Re(v${String(index + 1)})`}
                  labelStyle="meta"
                  matrix={pair.vector.real.map((value) => [value])}
                  readOnly
                />
                {pair.value.imaginary !== 0 || pair.vector.imaginary.some((value) => value !== 0) ? (
                  <MatrixGrid
                    label={`Im(v${String(index + 1)})`}
                    labelStyle="meta"
                    matrix={pair.vector.imaginary.map((value) => [value])}
                    readOnly
                  />
                ) : null}
              </article>
            ))}
          </div>
        ) : null}
      </details>
    </div>
  );
}
