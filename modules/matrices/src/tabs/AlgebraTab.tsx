import { useState } from 'react';
import { MatrixGrid } from '../components/MatrixGrid';
import {
  add,
  formatMetric,
  frobeniusNorm,
  hadamard,
  infNorm,
  kronecker,
  matrixDimensions,
  matrixPower,
  multiply,
  oneNorm,
  subtract,
  type Matrix,
} from '../math/linalg';

export function AlgebraTab({ matrixA, matrixB }: { matrixA: Matrix; matrixB: Matrix }) {
  const [power, setPower] = useState(2);
  const shapeA = matrixDimensions(matrixA);
  const shapeB = matrixDimensions(matrixB);
  const sameShape = shapeA.rows === shapeB.rows && shapeA.cols === shapeB.cols;
  const canMultiply = shapeA.cols === shapeB.rows;
  const isSquareA = shapeA.rows === shapeA.cols;
  const powered = isSquareA ? matrixPower(matrixA, power) : null;

  const renderOperation = (
    compatible: boolean,
    reason: string,
    calculate: () => Matrix
  ) =>
    compatible ? (
      <MatrixGrid matrix={calculate()} readOnly />
    ) : (
      <div className="mp-alert mp-alert--warning">{reason}</div>
    );

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <section className="mp-card mp-norm-card">
          <div className="text-xs text-slate-500">1-Norm (Spaltensummennorm)</div>
          <div className="mt-1 font-mono text-base font-bold tabular-nums text-blue-700">
            {formatMetric(oneNorm(matrixA))}
          </div>
        </section>
        <section className="mp-card mp-norm-card">
          <div className="text-xs text-slate-500">∞-Norm (Zeilensummennorm)</div>
          <div className="mt-1 font-mono text-base font-bold tabular-nums text-blue-700">
            {formatMetric(infNorm(matrixA))}
          </div>
        </section>
        <section className="mp-card mp-norm-card">
          <div className="text-xs text-slate-500">Frobenius-Norm ‖A‖F</div>
          <div className="mt-1 font-mono text-base font-bold tabular-nums text-blue-700">
            {formatMetric(frobeniusNorm(matrixA))}
          </div>
        </section>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <div className="mp-card">
          <div className="mp-matrix-label">A + B</div>
          {renderOperation(
            sameShape,
            `Addition erfordert gleiche Dimensionen (A: ${String(shapeA.rows)}×${String(shapeA.cols)}, B: ${String(shapeB.rows)}×${String(shapeB.cols)}).`,
            () => add(matrixA, matrixB)
          )}
        </div>
        <div className="mp-card">
          <div className="mp-matrix-label">A − B</div>
          {renderOperation(
            sameShape,
            `Subtraktion erfordert gleiche Dimensionen (A: ${String(shapeA.rows)}×${String(shapeA.cols)}, B: ${String(shapeB.rows)}×${String(shapeB.cols)}).`,
            () => subtract(matrixA, matrixB)
          )}
        </div>
        <div className="mp-card">
          <div className="mp-matrix-label">A × B</div>
          {renderOperation(
            canMultiply,
            `Multiplikation erfordert Spalten(A) = Zeilen(B) (A: ${String(shapeA.rows)}×${String(shapeA.cols)}, B: ${String(shapeB.rows)}×${String(shapeB.cols)}).`,
            () => multiply(matrixA, matrixB)
          )}
        </div>
        <div className="mp-card">
          <div className="mp-matrix-label">Hadamard-Produkt A ⊙ B</div>
          {renderOperation(
            sameShape,
            `Das Hadamard-Produkt erfordert gleiche Dimensionen (A: ${String(shapeA.rows)}×${String(shapeA.cols)}, B: ${String(shapeB.rows)}×${String(shapeB.cols)}).`,
            () => hadamard(matrixA, matrixB)
          )}
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="mp-card space-y-4">
          <div className="mp-power-header">
            <h2 className="mp-operation-title">Matrixpotenz Aᵏ</h2>
            <div className="mp-power-control">
              <label htmlFor="power-input">
                k = <strong>{power}</strong>
              </label>
              <input
                id="power-input"
                type="range"
                min={-3}
                max={6}
                step={1}
                value={power}
                aria-label="Exponent k"
                onChange={(e) => {
                  setPower(Number(e.target.value));
                }}
                className="mp-range"
              />
            </div>
          </div>
          {!isSquareA ? (
            <div className="mp-alert mp-alert--warning">
              Matrixpotenzen sind nur für quadratische Matrizen definiert (A ist {shapeA.rows}×{shapeA.cols}).
            </div>
          ) : powered ? (
            <MatrixGrid matrix={powered} readOnly />
          ) : (
            <div className="mp-alert mp-alert--warning">
              Negative Potenz nicht möglich (Matrix ist singulär).
            </div>
          )}
        </section>
        <section className="mp-card space-y-3">
          <h2 className="mp-operation-title">Kronecker-Produkt A ⊗ B</h2>
          {Math.max(shapeA.rows, shapeA.cols) <= 3 &&
          Math.max(shapeB.rows, shapeB.cols) <= 3 ? (
            <MatrixGrid matrix={kronecker(matrixA, matrixB)} readOnly />
          ) : (
            <p className="text-xs text-slate-500">
              Das Kronecker-Produkt wird aus Übersichtsgründen nur für Dimensionen bis 3 angezeigt
              (aktuell A: {shapeA.rows}×{shapeA.cols}, B: {shapeB.rows}×{shapeB.cols}).
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
