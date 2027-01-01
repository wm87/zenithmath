import { useState } from 'react';
import { NumericInput } from './NumericInput';
import { formatNum, type Matrix } from '../math/linalg';

interface MatrixGridProps {
  matrix: Matrix;
  onChange?: (r: number, c: number, val: number) => void;
  readOnly?: boolean;
  label?: string;
  accessibleLabel?: string;
  labelStyle?: 'title' | 'meta';
  highlightedCells?: readonly { row: number; column: number }[];
}

export function MatrixGrid({
  matrix,
  onChange,
  readOnly = false,
  label,
  accessibleLabel,
  labelStyle = 'title',
  highlightedCells,
}: MatrixGridProps) {
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const matrixLabel = accessibleLabel ?? label ?? 'Matrix';
  const hasNonFiniteValue = matrix.some((row) =>
    row.some((value) => !Number.isFinite(value))
  );

  return (
    <div className="mp-matrix">
      {label ? (
        <div className={`mp-matrix-label mp-matrix-label--${labelStyle}`}>{label}</div>
      ) : null}
      <div className="mp-matrix-wrapper">
        <div className={readOnly ? 'mp-matrix-readonly' : undefined}>
          <table
            aria-label={matrixLabel}
            className={`mp-matrix-table ${
              readOnly ? 'mp-matrix-table--readonly' : 'mp-matrix-table--editable'
            }`}
          >
            <tbody>
              {matrix.map((row, r) => (
                <tr key={r}>
                  {row.map((val, c) => (
                    <td key={c}>
                      {readOnly ? (
                        <div
                          className={`mp-matrix-cell-readonly ${
                            highlightedCells?.some(
                              (cell) => cell.row === r && cell.column === c
                            )
                              ? 'mp-matrix-cell-readonly--highlighted'
                              : ''
                          }`}
                        >
                          {Number.isFinite(val) ? formatNum(val) : String(val)}
                        </div>
                      ) : (
                        <NumericInput
                          label={`${matrixLabel}, Zeile ${String(r + 1)}, Spalte ${String(c + 1)}`}
                          value={val}
                          onChange={(nextValue) => {
                            onChange?.(r, c, nextValue);
                          }}
                          onRejected={() => {
                            setValidationMessage(
                              'Ungültige Eingabe verworfen; der letzte gültige Matrixwert bleibt aktiv.'
                            );
                          }}
                          onValidInput={() => {
                            setValidationMessage(null);
                          }}
                          disabled={!onChange}
                          className="mp-matrix-input"
                        />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {validationMessage ? (
        <p className="mp-input-validation" role="status">
          {validationMessage}
        </p>
      ) : null}
      {readOnly && hasNonFiniteValue ? (
        <p className="mp-input-validation" role="alert">
          Dieses Ergebnis enthält Werte außerhalb des darstellbaren IEEE-754-Bereichs.
        </p>
      ) : null}
    </div>
  );
}
