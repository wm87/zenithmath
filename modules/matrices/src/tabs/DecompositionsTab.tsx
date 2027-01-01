import { MatrixGrid } from '../components/MatrixGrid';
import {
  cholesky,
  frobeniusNorm,
  luDecomposition,
  matrixDimensions,
  multiply,
  qrHouseholder,
  subtract,
  transpose,
  type Matrix,
} from '../math/linalg';

export function DecompositionsTab({ matrixA }: { matrixA: Matrix }) {
  const { rows, cols } = matrixDimensions(matrixA);
  const isSquare = rows === cols;
  const lu = isSquare ? luDecomposition(matrixA) : null;
  const qr = qrHouseholder(matrixA);
  const chol = isSquare ? cholesky(matrixA) : null;
  const luError = lu
    ? frobeniusNorm(subtract(multiply(lu.P, matrixA), multiply(lu.L, lu.U)))
    : null;
  const qrError = frobeniusNorm(subtract(multiply(qr.Q, qr.R), matrixA));
  const choleskyError = chol
    ? frobeniusNorm(
        subtract(matrixA, multiply(chol, transpose(chol)))
      )
    : null;

  return (
    <div className="space-y-5">
      <section className="mp-card space-y-4">
        <div className="mp-panel-heading">
          <h2 className="mp-section-title">PA = LU-Zerlegung</h2>
          {luError !== null ? (
            <span className="mp-badge mp-badge--success mp-metric-result">
              ‖PA − LU‖F = {luError.toExponential(2)}
            </span>
          ) : null}
        </div>
        {lu ? (
          <div className="flex flex-wrap gap-6">
            <MatrixGrid label="P (Permutation)" labelStyle="meta" matrix={lu.P} readOnly />
            <MatrixGrid label="L (Untere Dreiecksmatrix)" labelStyle="meta" matrix={lu.L} readOnly />
            <MatrixGrid label="U (Obere Dreiecksmatrix)" labelStyle="meta" matrix={lu.U} readOnly />
          </div>
        ) : (
          <div className="mp-alert mp-alert--warning">
            LU-Zerlegung erfordert eine quadratische Matrix (A ist {rows}×{cols}).
          </div>
        )}
      </section>

      <section className="mp-card space-y-4">
        <div className="mp-panel-heading">
          <h2 className="mp-section-title">Householder QR-Zerlegung</h2>
          <span className="mp-badge mp-badge--success mp-metric-result">
            ‖QR − A‖F = {qrError.toExponential(2)}
          </span>
        </div>
        <div className="flex flex-wrap gap-6">
          <MatrixGrid label="Q (Orthogonal)" labelStyle="meta" matrix={qr.Q} readOnly />
          <MatrixGrid label="R (Obere Dreiecksmatrix)" labelStyle="meta" matrix={qr.R} readOnly />
        </div>
      </section>

      <section className="mp-card space-y-4">
        <div className="mp-panel-heading">
          <h2 className="mp-section-title">Cholesky-Zerlegung (A = LLᵀ)</h2>
          {choleskyError !== null ? (
            <span className="mp-badge mp-badge--success mp-metric-result">
              ‖A − LLᵀ‖F = {choleskyError.toExponential(2)}
            </span>
          ) : null}
        </div>
        {chol ? (
          <MatrixGrid
            label="L (Untere Dreiecksmatrix)"
            labelStyle="meta"
            matrix={chol}
            readOnly
          />
        ) : !isSquare ? (
          <div className="mp-alert mp-alert--warning">
            Cholesky-Zerlegung erfordert eine quadratische Matrix (A ist {rows}×{cols}).
          </div>
        ) : (
          <div className="mp-alert mp-alert--warning">
            Nicht symmetrisch positiv definit (SPD) – Cholesky nicht anwendbar.
          </div>
        )}
      </section>
    </div>
  );
}
