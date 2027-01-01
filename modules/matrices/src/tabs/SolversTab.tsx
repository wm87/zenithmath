import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { MatrixGrid } from '../components/MatrixGrid';
import { NumericInput } from '../components/NumericInput';
import {
  frobeniusNorm,
  conditionNumber,
  matrixExp,
  matrixDimensions,
  multiply,
  rref,
  solveLeastSquares,
  solveLinearSystem,
  solveMatrixLeastSquares,
  solveMatrixSystem,
  solvePseudoInverse,
  singularValueDecomposition,
  subtract,
  type Matrix,
} from '../math/linalg';
import {
  calculateExactForwardErrorBound,
  calculateRigorousInputForwardBound,
  calculateRigorousResidualBound,
  calculateForwardErrorEstimate,
  calculateSolverDiagnostics,
} from '../math/verification';
import {
  signAuditRecord,
  verifyExactForward,
  verifyInputForward,
  type BackendExactForwardBound,
  type BackendInputForwardBound,
} from '../state/backendVerification';

interface SolversTabProps {
  matrixA: Matrix;
  matrixB: Matrix;
  rhs: number[];
  onRhsChange: (index: number, value: number) => void;
}

export function SolversTab({ matrixA, matrixB, rhs, onRhsChange }: SolversTabProps) {
  const { rows, cols } = matrixDimensions(matrixA);
  const matrixBDimensions = matrixDimensions(matrixB);
  const isSquare = rows === cols;
  const hasCompatibleRightHandSides = matrixBDimensions.rows === rows;
  const [rhsValidation, setRhsValidation] = useState<string | null>(null);
  const [inputUncertaintyA, setInputUncertaintyA] = useState(0);
  const [inputUncertaintyB, setInputUncertaintyB] = useState(0);
  const [auditNotice, setAuditNotice] = useState<string | null>(null);
  const [serverInputBound, setServerInputBound] =
    useState<BackendInputForwardBound | null>(null);
  const [serverExactBound, setServerExactBound] =
    useState<BackendExactForwardBound | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const safeRhs = useMemo(
    () => Array.from({ length: rows }, (_, i) => rhs[i] ?? 0),
    [rhs, rows]
  );
  const rrefRes = rref(matrixA);
  const leastSquaresSolution =
    !isSquare && rows >= cols && rrefRes.rank === cols
      ? solveLeastSquares(matrixA, safeRhs)
      : null;
  const solution = isSquare
    ? solveLinearSystem(matrixA, safeRhs)
    : leastSquaresSolution;
  const multiRhsSolution = isSquare && hasCompatibleRightHandSides
    ? solveMatrixSystem(matrixA, matrixB)
    : null;
  const multiRhsLeastSquares = !isSquare && hasCompatibleRightHandSides
    ? solveMatrixLeastSquares(matrixA, matrixB)
    : null;
  const multiRhsResult = multiRhsSolution ?? multiRhsLeastSquares;
  const multiRhsResidual = multiRhsResult
    ? frobeniusNorm(subtract(multiply(matrixA, multiRhsResult), matrixB))
    : null;
  const solutionMatrix = solution?.map((value) => [value]) ?? null;
  const pseudoSolution = solvePseudoInverse(matrixA, safeRhs);
  const pseudoSolutionMatrix = pseudoSolution.map((value) => [value]);
  const svd = singularValueDecomposition(matrixA);
  const residual = solutionMatrix
    ? frobeniusNorm(
        subtract(multiply(matrixA, solutionMatrix), safeRhs.map((value) => [value]))
      )
    : null;
  const directDiagnostics =
    solution !== null
      ? calculateSolverDiagnostics(matrixA, safeRhs, solution)
      : null;
  const pseudoDiagnostics = calculateSolverDiagnostics(
    matrixA,
    safeRhs,
    pseudoSolution
  );
  const directResidualBound =
    solution !== null
      ? calculateRigorousResidualBound(matrixA, safeRhs, solution)
      : null;
  const pseudoResidualBound = calculateRigorousResidualBound(
    matrixA,
    safeRhs,
    pseudoSolution
  );
  const exactForwardBound = calculateExactForwardErrorBound(
    matrixA,
    safeRhs,
    solution ?? pseudoSolution,
    !isSquare && rows >= cols && rrefRes.rank === cols
  );
  const inputForwardBound =
    solution !== null
      ? calculateRigorousInputForwardBound(
          matrixA,
          safeRhs,
          solution,
          inputUncertaintyA,
          inputUncertaintyB,
          !isSquare && rows >= cols && rrefRes.rank === cols
        )
      : null;
  const cond = conditionNumber(matrixA);
  const conditionWarning =
    !Number.isFinite(cond) || cond >= 1e12
      ? 'ill-conditioned'
      : cond >= 1e8
        ? 'sensitive'
        : 'none';
  const forwardEstimate = calculateForwardErrorEstimate(
    matrixA,
    safeRhs,
    solution ?? pseudoSolution,
    inputUncertaintyA,
    inputUncertaintyB,
    !isSquare && rows >= cols && rrefRes.rank === cols
  );
  const safeRhsKey = JSON.stringify(safeRhs);
  const matrixAKey = JSON.stringify(matrixA);
  const solutionKey = JSON.stringify(solution);
  const pseudoSolutionKey = JSON.stringify(pseudoSolution);
  const approximateSolutionKey =
    solution !== null ? solutionKey : pseudoSolutionKey;

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const matrixAForBackend = JSON.parse(matrixAKey) as number[][];
      const rhsForBackend = JSON.parse(safeRhsKey) as number[];
      const approximateSolutionForBackend =
        JSON.parse(approximateSolutionKey) as number[];
      void verifyInputForward({
        matrixA: matrixAForBackend,
        rhs: rhsForBackend,
        approximateSolution: approximateSolutionForBackend,
        inputUncertaintyA,
        inputUncertaintyB,
        leastSquares: !isSquare && rows >= cols && rrefRes.rank === cols,
      })
        .then((result) => {
          if (!controller.signal.aborted) {
            setServerInputBound(result);
            setServerError(null);
          }
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) {
            setServerInputBound(null);
            setServerError(
              error instanceof Error
                ? error.message
                : 'Backend-Verifikation fehlgeschlagen.'
            );
          }
        });
    }, 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [
    inputUncertaintyA,
    inputUncertaintyB,
    matrixAKey,
    safeRhsKey,
    approximateSolutionKey,
    isSquare,
    rows,
    cols,
    rrefRes.rank,
  ]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const matrixAForBackend = JSON.parse(matrixAKey) as number[][];
      const rhsForBackend = JSON.parse(safeRhsKey) as number[];
      const approximateSolutionForBackend =
        JSON.parse(approximateSolutionKey) as number[];
      void verifyExactForward({
        matrixA: matrixAForBackend,
        rhs: rhsForBackend,
        approximateSolution: approximateSolutionForBackend,
        leastSquares: !isSquare && rows >= cols && rrefRes.rank === cols,
      })
        .then((result) => {
          if (!controller.signal.aborted) {
            setServerExactBound(result);
            setServerError(null);
          }
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) {
            setServerExactBound(null);
            setServerError(
              error instanceof Error
                ? error.message
                : 'Backend-Exaktverifikation fehlgeschlagen.'
            );
          }
        });
    }, 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [
    matrixAKey,
    safeRhsKey,
    approximateSolutionKey,
    isSquare,
    rows,
    cols,
    rrefRes.rank,
  ]);

  const exportAuditRecord = async () => {
    if (!inputForwardBound?.available) {
      setAuditNotice('Audit-Record nur bei verfügbarer Eingabe-Vorwärtsschranke.');
      return;
    }
    try {
      const payload = {
        format: 'matrixpro-zenith-audit-record',
        version: 1,
        createdAt: new Date().toISOString(),
        software: 'ZenithMath',
        method: 'outward-rounded interval Krawczyk contraction',
        matrixA,
        rhs: safeRhs,
        approximateSolution: solution ?? pseudoSolution,
        inputUncertaintyA,
        inputUncertaintyB,
        contractionUpper: inputForwardBound.contractionUpper,
        residualNormUpper: inputForwardBound.residualNormUpper,
        upperBound: inputForwardBound.upperBound,
        solutionBoxes: inputForwardBound.solutionBoxes,
        status: 'verified-contraction',
      };
      const { record } = await signAuditRecord(payload);
      const blob = new Blob([JSON.stringify(record, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'matrixpro-zenith-audit-record.json';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);
      setAuditNotice('Audit-Record wurde exportiert.');
    } catch (error) {
      setAuditNotice(
        error instanceof Error
          ? `Audit-Record fehlgeschlagen: ${error.message}`
          : 'Audit-Record fehlgeschlagen.'
      );
    }
  };
  const expA = isSquare ? matrixExp(matrixA) : null;

  return (
    <div className="mp-solvers-tab space-y-5">
      <section className="mp-card">
        <h2 className="mp-section-title mb-2">Lineares Gleichungssystem Ax = b</h2>
        <div className="mp-solver-layout">
          <div>
            <span className="mp-field-label">Rechte Seite b</span>
            <div className="space-y-1">
              {safeRhs.map((val, i) => (
                <NumericInput
                  key={i}
                  label={`b${String(i + 1)}`}
                  value={val}
                  onChange={(nextValue) => {
                    onRhsChange(i, nextValue);
                  }}
                  onRejected={() => {
                    setRhsValidation(
                      'Ungültige Eingabe verworfen; der letzte gültige Wert bleibt aktiv.'
                    );
                  }}
                  onValidInput={() => {
                    setRhsValidation(null);
                  }}
                  className="mp-matrix-input mp-vector-input"
                />
              ))}
            </div>
            {rhsValidation ? (
              <p className="mp-input-validation" role="status">
                {rhsValidation}
              </p>
            ) : null}
          </div>
          {!isSquare && rows < cols ? (
            <div className="mp-alert mp-alert--warning">
              Für ein unterbestimmtes System (A ist {rows}×{cols}) ist die Least-Squares-Lösung nicht eindeutig.
              Die RREF-Darstellung bleibt verfügbar.
            </div>
          ) : !isSquare && rrefRes.rank < cols ? (
            <div className="mp-alert mp-alert--warning">
              Die Least-Squares-Lösung ist nicht eindeutig, weil A nicht vollen Spaltenrang hat
              (Rang {rrefRes.rank}, Spalten {cols}).
            </div>
          ) : solutionMatrix ? (
            <div className="space-y-2">
              <MatrixGrid
                label="Lösungsvektor x"
                labelStyle="meta"
                matrix={solutionMatrix}
                readOnly
              />
              <p className="mp-residual">
                Residuum ‖Ax − b‖₂ = {residual?.toExponential(2)}
              </p>
              {directDiagnostics ? (
                <p className="mp-residual">
                  Relativ = {directDiagnostics.relativeResidual.toExponential(2)}
                  {' · skaliert = '}
                  {directDiagnostics.scaledResidual.toExponential(2)}
                </p>
              ) : null}
              {directResidualBound?.available ? (
                <p className="mp-residual">
                  Rigorose Residualobergrenze ={' '}
                  {directResidualBound.upperBound.toExponential(2)}
                </p>
              ) : directResidualBound ? (
                <p className="mp-input-validation">
                  {directResidualBound.reason}
                </p>
              ) : null}
              {inputForwardBound?.available ? (
                <>
                  <p className="mp-residual">
                    Rigorose Eingabe-Vorwärtsschranke ={' '}
                    {inputForwardBound.upperBound.toExponential(2)}
                    {' · Kontraktion ≤ '}
                    {inputForwardBound.contractionUpper.toExponential(2)}
                  </p>
                  <div className="mp-solution-boxes">
                    {inputForwardBound.solutionBoxes.map((box, index) => (
                      <span key={index}>
                        x{String(index + 1)} ∈ [
                        {box.lower.toExponential(2)}, {box.upper.toExponential(2)}
                        ]
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="mp-btn"
                    onClick={() => {
                      void exportAuditRecord();
                    }}
                  >
                    <Download size={12} aria-hidden="true" />
                    Audit-Record exportieren
                  </button>
                  {auditNotice ? (
                    <p
                      className="mp-input-validation"
                      role={
                        auditNotice.startsWith('Audit-Record fehlgeschlagen')
                          ? 'alert'
                          : 'status'
                      }
                    >
                      {auditNotice}
                    </p>
                  ) : null}
                </>
              ) : inputForwardBound ? (
                <div className="mp-alert mp-alert--warning">
                  {inputForwardBound.reason}
                </div>
              ) : null}
              {serverError ? (
                <p className="mp-input-validation" role="alert">
                  Backend: {serverError}
                </p>
              ) : null}
              {serverInputBound?.available ? (
                <p className="mp-residual">
                  Backend-verifiziert ={' '}
                  {serverInputBound.upperBound.toExponential(2)}
                  {' · Kontraktion ≤ '}
                  {serverInputBound.contractionUpper.toExponential(2)}
                </p>
              ) : serverInputBound ? (
                <p className="mp-input-validation">
                  Backend: {serverInputBound.reason}
                </p>
              ) : null}
              {!isSquare ? (
                <p className="mp-residual">
                  Least-Squares-Lösung · voller Spaltenrang · Rang = {rrefRes.rank}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="mp-alert mp-alert--danger">
              Keine eindeutige Lösung (A ist singulär).
            </div>
          )}
        </div>
      </section>

      <section className="mp-card space-y-3">
        <h2 className="mp-section-title mb-2">Mehrere rechte Seiten AX = B</h2>
        <p className="text-xs text-slate-500">
          Matrix B dient als mehrere rechte Seiten. Für quadratisches A wird eine LU-Zerlegung
          geteilt verwendet, für rechteckiges A liefert die Pseudoinverse eine Mindestnorm-Least-Squares-Lösung.
        </p>
        {matrixBDimensions.rows !== rows ? (
          <div className="mp-alert mp-alert--warning">
            Matrix B muss {rows} Zeilen haben (aktuell {matrixBDimensions.rows}×{matrixBDimensions.cols}).
          </div>
        ) : multiRhsResult ? (
          <>
            <div className="mp-solver-layout">
              <MatrixGrid
                label={isSquare ? 'Lösungsmatrix X' : 'Least-Squares-Lösung X'}
                labelStyle="meta"
                matrix={multiRhsResult}
                readOnly
              />
              <MatrixGrid
                label="Rechte Seiten B"
                labelStyle="meta"
                matrix={matrixB}
                readOnly
              />
            </div>
            <p className="mp-residual">
              Residuum ‖AX − B‖F = {multiRhsResidual?.toExponential(3)}
            </p>
            {!isSquare ? (
              <p className="mp-residual">
                Mindestnorm-Least-Squares · numerischer Rang A = {rrefRes.rank}
              </p>
            ) : null}
          </>
        ) : isSquare ? (
          <div className="mp-alert mp-alert--danger">
            A ist singulär, deshalb besitzt AX = B keine eindeutige Lösung.
          </div>
        ) : (
          <div className="mp-alert mp-alert--danger">
            Die Pseudoinversen-Lösung konnte nicht berechnet werden.
          </div>
        )}
      </section>

      <section className="mp-card">
          <h2 className="mp-section-title mb-2">
            Rigorose Vorwärtsfehlerschranke · exakt rational
          </h2>
          {serverExactBound?.available ? (
            <p className="mp-residual">
              Backend-exakt ={' '}
              {serverExactBound.upperBound.toExponential(2)}
            </p>
          ) : serverExactBound ? (
            <div className="mp-alert mp-alert--warning">
              Backend: {serverExactBound.reason}
            </div>
          ) : exactForwardBound.available ? (
            <p className="mp-residual">
              Max. ‖x̃ − x*‖∞ ≤ {exactForwardBound.upperBound.toExponential(2)}
            </p>
          ) : (
            <div className="mp-alert mp-alert--warning">
              {exactForwardBound.reason}
            </div>
          )}
          <p className="mp-input-validation">
            Die Schranke vergleicht die repräsentierte Näherung x̃ mit der
            mathematisch exakten Lösung x* der exakt repräsentierten IEEE-754-Eingaben.
            Für Least Squares wird die Normalgleichung exakt rational gelöst.
            Keine Aussage über Messunsicherheit oder externe Eingabefehler.
          </p>
      </section>

      <section className="mp-card">
        <h2 className="mp-section-title mb-2">Pseudoinverse A†b · minimale Norm</h2>
        <div className="mp-solver-layout">
          <div>
            <MatrixGrid
              label="Pseudoinverse-Lösung x†"
              labelStyle="meta"
              matrix={pseudoSolutionMatrix}
              readOnly
            />
            <p className="mp-residual">
              Numerischer Rang = {rrefRes.rank} · Singularwerte:{' '}
              {svd.singularValues.map((value) => value.toExponential(2)).join(', ')}
            </p>
            <p className="mp-residual">
              Residuum = {pseudoDiagnostics.absoluteResidual.toExponential(2)}
              {' · relativ = '}
              {pseudoDiagnostics.relativeResidual.toExponential(2)}
              {' · skaliert = '}
              {pseudoDiagnostics.scaledResidual.toExponential(2)}
            </p>
            {pseudoResidualBound.available ? (
              <p className="mp-residual">
                Rigorose Residualobergrenze ={' '}
                {pseudoResidualBound.upperBound.toExponential(2)}
              </p>
            ) : (
              <p className="mp-input-validation">
                {pseudoResidualBound.reason}
              </p>
            )}
          </div>
          <div className="mp-alert mp-alert--info">
            Bei rangdefizienten oder unterbestimmten Systemen liefert A†b die Lösung
            mit minimaler euklidischer Norm; bei überbestimmten Systemen minimiert sie
            das Residuum.
          </div>
        </div>
        {conditionWarning !== 'none' ? (
          <div
            className={
              conditionWarning === 'ill-conditioned'
                ? 'mp-alert mp-alert--danger'
                : 'mp-alert mp-alert--warning'
            }
          >
            κ₂(A) = {cond.toExponential(2)} ·{' '}
            {conditionWarning === 'ill-conditioned'
              ? 'Die Lösung ist numerisch sehr empfindlich; kleine Eingabefehler können stark verstärkt werden.'
              : 'Die Lösung ist empfindlich; Eingabe- und Rundungsfehler können verstärkt werden.'}
          </div>
        ) : null}
      </section>

      <section className="mp-card">
        <h2 className="mp-section-title mb-2">
          Vorwärtsfehlerschätzung · nicht zertifiziert
        </h2>
        <div className="mp-forward-error-layout">
          <label className="mp-dimension-control">
            Relative Eingabeunsicherheit A
            <input
              type="number"
              min="0"
              step="any"
              value={inputUncertaintyA}
              aria-label="Relative Eingabeunsicherheit A"
              onChange={(event) => {
                const value = Number(event.currentTarget.value);
                if (Number.isFinite(value) && value >= 0) setInputUncertaintyA(value);
              }}
              className="mp-dimension-select"
            />
          </label>
          <label className="mp-dimension-control">
            Relative Eingabeunsicherheit b
            <input
              type="number"
              min="0"
              step="any"
              value={inputUncertaintyB}
              aria-label="Relative Eingabeunsicherheit b"
              onChange={(event) => {
                const value = Number(event.currentTarget.value);
                if (Number.isFinite(value) && value >= 0) setInputUncertaintyB(value);
              }}
              className="mp-dimension-select"
            />
          </label>
        </div>
        {forwardEstimate.available ? (
          <p className="mp-residual">
            Geschätzter relativer Vorwärtsfehler ≈{' '}
            {forwardEstimate.relativeEstimate.toExponential(2)}
            {' · '}
            {(forwardEstimate.relativeEstimate * 100).toExponential(2)} %
          </p>
        ) : (
          <div className="mp-alert mp-alert--warning">
            {forwardEstimate.reason}
          </div>
        )}
        <p className="mp-input-validation">
          Erste-Ordnungs-Schätzung aus κ₂(A), IEEE-754-Rundungsanteil und
          expliziter Eingabeunsicherheit. Keine zertifizierte Grenze und kein
          Forward-Error-Bound für rangdefiziente oder singuläre Matrizen.
        </p>
      </section>

      <div className="mp-solver-output grid gap-5 md:grid-cols-2">
        <section className="mp-card">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="mp-section-title">RREF (Reduzierte Zeilenstufenform)</h2>
            <span className="mp-badge mp-badge--info">Rang = {rrefRes.rank}</span>
          </div>
          <MatrixGrid
            matrix={rrefRes.matrix}
            readOnly
            highlightedCells={rrefRes.pivots.map((column, row) => ({ row, column }))}
          />
        </section>
        <section className="mp-card mp-solver-exp">
          <h2 className="mp-section-title mb-3">Matrix-Exponential eᴬ</h2>
          {expA ? (
            <MatrixGrid matrix={expA} readOnly />
          ) : (
            <div className="mp-alert mp-alert--warning">
              Die Matrix-Exponentialfunktion ist nur für quadratische Matrizen definiert.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
