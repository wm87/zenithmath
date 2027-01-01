import { MatrixGrid } from '../components/MatrixGrid';
import {
  adjugate,
  determinant,
  formatMetric,
  identity,
  inverseMatrix,
  matrixDimensions,
  multiply,
  scale,
  type Matrix,
} from '../math/linalg';
import { verifyMatrixEquality } from '../math/verification';

export function DeterminantsTab({ matrixA }: { matrixA: Matrix }) {
  const { rows, cols } = matrixDimensions(matrixA);
  if (rows !== cols) {
    return (
      <section className="mp-card">
        <div className="mp-alert mp-alert--warning">
          Determinante, Adjunkte und Inverse sind nur für quadratische Matrizen definiert.
          Matrix A hat aktuell die Dimension {rows}×{cols}.
        </div>
      </section>
    );
  }
  const det = determinant(matrixA);
  const adj = adjugate(matrixA);
  const inv = inverseMatrix(matrixA);
  const checkProd = multiply(matrixA, adj);
  const adjugateCheck = verifyMatrixEquality(
    checkProd,
    scale(identity(matrixA.length), det)
  );

  return (
    <div className="space-y-5">
      <section className="mp-card flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="mb-1 text-sm font-bold text-slate-900">Determinante det(A)</h2>
          <p className="text-xs text-slate-500">
            Berechnet über PA = LU-Zerlegung mit partiellem Pivoting.
          </p>
        </div>
        <div className="font-mono text-2xl font-bold tabular-nums text-blue-700">
          {formatMetric(det)}
        </div>
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="mp-card">
          <MatrixGrid label="Adjunkte adj(A) = Cᵀ" matrix={adj} readOnly />
        </section>
        <section className="mp-card">
          {inv ? (
            <MatrixGrid label="Inverse A⁻¹" matrix={inv} readOnly />
          ) : (
            <div className="mp-alert mp-alert--danger">
              Matrix ist singulär (det = 0) – keine Inverse vorhanden.
            </div>
          )}
        </section>
      </div>

      <section className="mp-card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">
            Probe: A · adj(A) = det(A) · I
          </h2>
          <span
            className={`mp-badge ${
              adjugateCheck.passes ? 'mp-badge--success' : 'mp-badge--warning'
            } mp-metric-result`}
          >
            {adjugateCheck.passes ? 'PASS' : 'PRÜFEN'} · Fehler:{' '}
            {adjugateCheck.absoluteError.toExponential(2)}
            {' · rel. '}
            {adjugateCheck.relativeError.toExponential(2)}
          </span>
        </div>
        <MatrixGrid matrix={checkProd} readOnly />
      </section>
    </div>
  );
}
