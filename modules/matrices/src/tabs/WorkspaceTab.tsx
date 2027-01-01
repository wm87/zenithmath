import { useState, type ChangeEvent } from 'react';
import { MatrixGrid } from '../components/MatrixGrid';
import { MatrixOperationsPanel } from '../components/MatrixOperationsPanel';
import type { CalculationRecord, MatrixOperation } from '../math/calculator';
import { matrixDimensions, type Matrix } from '../math/linalg';
import {
  MAX_MATRIX_DIMENSION,
  MIN_MATRIX_DIMENSION,
  type WorkspaceState,
} from '../state/workspacePersistence';
import {
  MAX_WORKSPACE_FILE_SIZE,
  parseWorkspaceFile,
  serializeWorkspaceFile,
} from '../state/workspaceFile';

interface WorkspaceTabProps {
  matrixA: Matrix;
  matrixB: Matrix;
  rhs: number[];
  setMatrixA: (m: Matrix) => void;
  setMatrixB: (m: Matrix) => void;
  onResizeMatrix: (target: 'A' | 'B', rows: number, cols: number) => void;
  onImportWorkspace: (workspace: WorkspaceState) => void;
  result: CalculationRecord | null;
  history: CalculationRecord[];
  onCalculate: (operation: MatrixOperation) => void;
  onClearHistory: () => void;
}

export function WorkspaceTab({
  matrixA,
  matrixB,
  rhs,
  setMatrixA,
  setMatrixB,
  onResizeMatrix,
  onImportWorkspace,
  result,
  history,
  onCalculate,
  onClearHistory,
}: WorkspaceTabProps) {
  const [transferNotice, setTransferNotice] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const dimensionsA = matrixDimensions(matrixA);
  const dimensionsB = matrixDimensions(matrixB);

  const updateCell = (M: Matrix, setter: (m: Matrix) => void, r: number, c: number, val: number) => {
    setter(M.map((row, i) => (i === r ? row.map((v, j) => (j === c ? val : v)) : row)));
  };

  const exportWorkspace = () => {
    let downloadUrl: string | null = null;
    try {
      const file = new Blob([serializeWorkspaceFile({ matrixA, matrixB, rhs })], {
        type: 'application/json',
      });
      downloadUrl = URL.createObjectURL(file);
      const anchor = document.createElement('a');
      anchor.href = downloadUrl;
      anchor.download = 'matrixpro-zenith-workspace.json';
      document.body.appendChild(anchor);
      try {
        anchor.click();
      } finally {
        anchor.remove();
      }
      const urlToRevoke = downloadUrl;
      const urlApi = URL;
      window.setTimeout(() => {
        urlApi.revokeObjectURL(urlToRevoke);
      }, 1000);
      downloadUrl = null;
      setTransferNotice({ kind: 'success', message: 'JSON-Export wurde erstellt.' });
    } catch (error) {
      setTransferNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? `JSON-Export fehlgeschlagen: ${error.message}`
            : 'JSON-Export fehlgeschlagen.',
      });
    } finally {
      if (downloadUrl !== null) URL.revokeObjectURL(downloadUrl);
    }
  };

  const importWorkspaceFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (file.size > MAX_WORKSPACE_FILE_SIZE) {
        throw new Error('Die JSON-Datei ist zu groß (maximal 32 KB).');
      }
      const workspace = parseWorkspaceFile(await file.text());
      onImportWorkspace(workspace);
      setTransferNotice({ kind: 'success', message: 'Arbeitsbereich wurde importiert.' });
    } catch (error) {
      setTransferNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? `JSON-Import fehlgeschlagen: ${error.message}`
            : 'JSON-Import fehlgeschlagen.',
      });
    } finally {
      input.value = '';
    }
  };

  const renderDimensionControls = (
    matrixName: 'A' | 'B',
    rows: number,
    cols: number
  ) => (
    <fieldset className="mp-matrix-dimensions">
      <legend className="mp-control-label">
        Matrix {matrixName}: {rows} × {cols}
      </legend>
      <label className="mp-dimension-control">
        Zeilen
        <select
          className="mp-dimension-select"
          aria-label={`Zeilen Matrix ${matrixName}`}
          value={rows}
          onChange={(event) => {
            onResizeMatrix(matrixName, Number(event.currentTarget.value), cols);
          }}
        >
          {Array.from(
            { length: MAX_MATRIX_DIMENSION - MIN_MATRIX_DIMENSION + 1 },
            (_, index) => MIN_MATRIX_DIMENSION + index
          ).map((dimension) => (
            <option key={dimension} value={dimension}>
              {dimension}
            </option>
          ))}
        </select>
      </label>
      <label className="mp-dimension-control">
        Spalten
        <select
          className="mp-dimension-select"
          aria-label={`Spalten Matrix ${matrixName}`}
          value={cols}
          onChange={(event) => {
            onResizeMatrix(matrixName, rows, Number(event.currentTarget.value));
          }}
        >
          {Array.from(
            { length: MAX_MATRIX_DIMENSION - MIN_MATRIX_DIMENSION + 1 },
            (_, index) => MIN_MATRIX_DIMENSION + index
          ).map((dimension) => (
            <option key={dimension} value={dimension}>
              {dimension}
            </option>
          ))}
        </select>
      </label>
    </fieldset>
  );

  return (
    <div className="space-y-5">
      <section className="mp-card mp-workspace-controls">
        <div className="mp-matrix-dimension-controls">
          {renderDimensionControls('A', dimensionsA.rows, dimensionsA.cols)}
          {renderDimensionControls('B', dimensionsB.rows, dimensionsB.cols)}
        </div>
        <div className="mp-control-group">
          <span className="mp-control-label">Presets für A:</span>
          <button
            type="button"
            onClick={() => {
              setMatrixA(
                matrixA.map((row, i) => row.map((_, j) => (i === j ? 1 : 0)))
              );
            }}
            className="mp-btn"
          >
            Einheitsmatrix I
          </button>
          <button
            type="button"
            onClick={() => {
              setMatrixA(
                matrixA.map((row, i) => row.map((_, j) => 1 / (i + j + 1)))
              );
            }}
            className="mp-btn"
          >
            Hilbert-Matrix
          </button>
          <button
            type="button"
            onClick={() => {
              setMatrixA(
                matrixA.map((row) =>
                  row.map(() => Math.floor(Math.random() * 11) - 5)
                )
              );
            }}
            className="mp-btn"
          >
            Zufall
          </button>
        </div>
        <div className="mp-workspace-transfer">
          <button type="button" className="mp-btn" onClick={exportWorkspace}>
            JSON exportieren
          </button>
          <label className="mp-btn">
            JSON importieren
            <input
              type="file"
              accept=".json,application/json"
              aria-label="JSON-Datei importieren"
              className="sr-only"
              onChange={(event) => {
                void importWorkspaceFile(event);
              }}
            />
          </label>
          {transferNotice ? (
            <span
              className={
                transferNotice.kind === 'error'
                  ? 'mp-transfer-notice mp-transfer-notice--error'
                  : 'mp-transfer-notice'
              }
              role={transferNotice.kind === 'error' ? 'alert' : 'status'}
            >
              {transferNotice.message}
            </span>
          ) : null}
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-2">
        <div className="mp-card mp-input-matrix-card">
          <div className="mp-matrix-card-header">
            <span className="mp-matrix-card-tag mp-matrix-card-tag--a">
              Matrix A ({dimensionsA.rows}×{dimensionsA.cols})
            </span>
            <span className="mp-matrix-card-hint">Direkt bearbeitbar</span>
          </div>
          <div className="mp-input-matrix-body">
          <MatrixGrid
            matrix={matrixA}
            accessibleLabel="Matrix A"
            onChange={(r, c, v) => {
              updateCell(matrixA, setMatrixA, r, c, v);
            }}
          />
          </div>
        </div>
        <div className="mp-card mp-input-matrix-card">
          <div className="mp-matrix-card-header">
            <span className="mp-matrix-card-tag mp-matrix-card-tag--b">
              Matrix B ({dimensionsB.rows}×{dimensionsB.cols})
            </span>
            <span className="mp-matrix-card-hint">Direkt bearbeitbar</span>
          </div>
          <div className="mp-input-matrix-body">
          <MatrixGrid
            matrix={matrixB}
            accessibleLabel="Matrix B"
            onChange={(r, c, v) => {
              updateCell(matrixB, setMatrixB, r, c, v);
            }}
          />
          </div>
        </div>
      </section>

      <MatrixOperationsPanel
        result={result}
        history={history}
        onCalculate={onCalculate}
        onClearHistory={onClearHistory}
      />
    </div>
  );
}
