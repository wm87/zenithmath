import { useMemo, useState } from 'react';
import { MatrixGrid } from '../components/MatrixGrid';
import {
  frobeniusNorm,
  matrixDimensions,
  multiply,
  singularValueDecomposition,
  transpose,
  EPS,
  type Matrix,
} from '../math/linalg';

export function SvdTab({ matrixA }: { matrixA: Matrix }) {
  const { rows, cols } = matrixDimensions(matrixA);
  const maximumRank = Math.min(rows, cols);
  const [rank, setRank] = useState(maximumRank);
  const decomposition = useMemo(() => singularValueDecomposition(matrixA), [matrixA]);
  const fullSigma = decomposition.singularValues.map((value, row) =>
    decomposition.singularValues.map((_, column) => row === column ? value : 0)
  );
  const fullReconstruction = multiply(
    multiply(decomposition.U, fullSigma),
    transpose(decomposition.V)
  );
  const fullResidualNorm = frobeniusNorm(
    matrixA.map((row, rowIndex) =>
      row.map((value, columnIndex) => value - (fullReconstruction[rowIndex]?.[columnIndex] ?? 0))
    )
  );
  const rankTolerance = EPS * Math.max(rows, cols) * (decomposition.singularValues[0] ?? 0);
  const numericalRank = decomposition.singularValues.filter((value) => value > rankTolerance).length;

  const selectedRank = Math.min(Math.max(rank, 1), maximumRank);
  const U = decomposition.U.map((row) => row.slice(0, selectedRank));
  const sigma = Array.from({ length: selectedRank }, (_, row) =>
    Array.from({ length: selectedRank }, (_, column) =>
      row === column ? decomposition.singularValues[row] ?? 0 : 0
    )
  );
  const Vt = transpose(decomposition.V.map((row) => row.slice(0, selectedRank)));
  const approximation = multiply(multiply(U, sigma), Vt);
  const residualNorm = frobeniusNorm(
    matrixA.map((row, rowIndex) =>
      row.map((value, columnIndex) => value - (approximation[rowIndex]?.[columnIndex] ?? 0))
    )
  );
  const singularScale = decomposition.singularValues[0] ?? 0;
  const totalScaledEnergy = decomposition.singularValues.reduce(
    (sum, value) => sum + (singularScale === 0 ? 0 : (value / singularScale) ** 2),
    0
  );
  const retainedScaledEnergy = decomposition.singularValues
    .slice(0, selectedRank)
    .reduce(
      (sum, value) => sum + (singularScale === 0 ? 0 : (value / singularScale) ** 2),
      0
    );
  const retainedEnergy = totalScaledEnergy === 0 ? 1 : retainedScaledEnergy / totalScaledEnergy;

  return (
    <div className="space-y-5">
      <section className="mp-card space-y-4">
        <div className="mp-panel-heading">
          <div>
            <h2 className="mp-section-title">Singulärwertzerlegung</h2>
            <p className="mp-text-muted">
              Dünne SVD: A = UΣVᵀ, Singularwerte absteigend geordnet.
            </p>
          </div>
          <span className="mp-badge mp-badge--info">
            {rows}×{cols} · Rang {numericalRank}
          </span>
        </div>
        <p className="mp-residual">
          Singularwerte: {decomposition.singularValues.map((value) => value.toExponential(3)).join(' · ')}
        </p>
        <div className="flex flex-wrap gap-6">
          <MatrixGrid label="U (linke Singulärvektoren)" labelStyle="meta" matrix={decomposition.U} readOnly />
          <MatrixGrid label="Σ (Singularwerte auf der Diagonale)" labelStyle="meta" matrix={fullSigma} readOnly />
          <MatrixGrid label="Vᵀ (rechte Singulärvektoren)" labelStyle="meta" matrix={transpose(decomposition.V)} readOnly />
        </div>
        <p className="mp-residual" role="status">
          ‖A − UΣVᵀ‖F = {fullResidualNorm.toExponential(2)}
        </p>
      </section>

      <section className="mp-card space-y-4">
        <div className="mp-panel-heading">
          <div>
            <h2 className="mp-section-title">Beste Rang-k-Näherung</h2>
            <p className="mp-text-muted">
              Kürzung der kleinsten Singularwerte liefert die Frobenius-optimalen Rang-k-Näherungen.
            </p>
          </div>
          <span className="mp-badge mp-badge--success mp-metric-result">
            Rang {selectedRank} · {formatPercentage(retainedEnergy)} Energie
          </span>
        </div>
        <label className="mp-control-label mp-svd-rank-control" htmlFor="mp-svd-rank">
          Näherungsrang k
          <input
            id="mp-svd-rank"
            type="range"
            min="1"
            max={maximumRank}
            step="1"
            value={selectedRank}
            aria-label="Näherungsrang k"
            onChange={(event) => {
              setRank(Number(event.currentTarget.value));
            }}
          />
          <output htmlFor="mp-svd-rank">{selectedRank} / {maximumRank}</output>
        </label>
        <div className="mp-solver-layout">
          <div className="mp-svd-factors">
            <MatrixGrid label={`Uₖ (${String(rows)}×${String(selectedRank)})`} labelStyle="meta" matrix={U} readOnly />
            <MatrixGrid label={`Σₖ (${String(selectedRank)}×${String(selectedRank)})`} labelStyle="meta" matrix={sigma} readOnly />
            <MatrixGrid label={`Vₖᵀ (${String(selectedRank)}×${String(cols)})`} labelStyle="meta" matrix={Vt} readOnly />
          </div>
          <div className="space-y-3">
            <MatrixGrid label="Rang-k-Näherung Aₖ" labelStyle="meta" matrix={approximation} readOnly />
            <p className="mp-residual">‖A − Aₖ‖F = {residualNorm.toExponential(3)}</p>
          </div>
        </div>
      </section>
    </div>
  );
}

function formatPercentage(value: number): string {
  return `${(value * 100).toFixed(2)} %`;
}
