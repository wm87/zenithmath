import { MatrixGrid } from './MatrixGrid';
import { formatMetric } from '../math/linalg';
import {
  MATRIX_OPERATION_LABELS,
  type CalculationRecord,
  type MatrixOperation,
} from '../math/calculator';

interface MatrixOperationsPanelProps {
  result: CalculationRecord | null;
  history: CalculationRecord[];
  onCalculate: (operation: MatrixOperation) => void;
  onClearHistory: () => void;
}

const OPERATIONS: MatrixOperation[] = [
  'add',
  'subtract',
  'multiply',
  'transposeA',
  'transposeB',
  'inverseA',
  'inverseB',
  'determinantA',
  'determinantB',
];

function describeOutcome(record: CalculationRecord): string {
  switch (record.outcome.kind) {
    case 'matrix': {
      const rows = record.outcome.value.length;
      const columns = record.outcome.value[0]?.length ?? 0;
      return `${String(rows)} × ${String(columns)} Matrix`;
    }
    case 'scalar':
      return formatMetric(record.outcome.value);
    case 'error':
      return record.outcome.message;
  }
}

function ResultValue({
  record,
  announceError = false,
}: {
  record: CalculationRecord;
  announceError?: boolean;
}) {
  switch (record.outcome.kind) {
    case 'matrix':
      return (
        <MatrixGrid
          label={`Ergebnis ${MATRIX_OPERATION_LABELS[record.operation]}`}
          matrix={record.outcome.value}
          readOnly
        />
      );
    case 'scalar':
      return (
        <output className="mp-metric-value" aria-label="Berechnungsergebnis">
          {formatMetric(record.outcome.value)}
        </output>
      );
    case 'error':
      return (
        <p
          className="mp-alert mp-alert--warning"
          role={announceError ? 'alert' : undefined}
        >
          {record.outcome.message}
        </p>
      );
  }
}

export function MatrixOperationsPanel({
  result,
  history,
  onCalculate,
  onClearHistory,
}: MatrixOperationsPanelProps) {
  return (
    <section className="mp-card space-y-4">
      <div>
        <h2 className="mp-section-title">Matrixrechner</h2>
        <p className="text-xs text-slate-500">
          Wähle eine Operation für die aktuellen Werte von A und B.
        </p>
      </div>

      <div
        className="grid gap-2 sm:grid-cols-3"
        role="group"
        aria-label="Matrixoperationen"
      >
        {OPERATIONS.map((operation) => (
          <button
            key={operation}
            type="button"
            className="mp-btn"
            onClick={() => {
              onCalculate(operation);
            }}
          >
            {MATRIX_OPERATION_LABELS[operation]}
          </button>
        ))}
      </div>

      <section aria-labelledby="matrix-calculation-result">
        <h3 id="matrix-calculation-result" className="mp-card-title">
          Ergebnis
        </h3>
        {result ? (
          <div className="space-y-2" aria-live="polite">
            <p className="text-xs font-semibold">{MATRIX_OPERATION_LABELS[result.operation]}</p>
            <ResultValue record={result} announceError />
          </div>
        ) : (
          <p className="text-xs text-slate-500">Noch keine Berechnung ausgeführt.</p>
        )}
      </section>

      <section aria-labelledby="matrix-calculation-history">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div>
            <h3 id="matrix-calculation-history" className="mp-card-title mb-0">
              Verlauf dieser Sitzung
            </h3>
            <p className="mt-1 text-xs text-slate-500">Die letzten 10 Berechnungen.</p>
          </div>
          {history.length > 0 ? (
            <button type="button" className="mp-btn" onClick={onClearHistory}>
              Verlauf löschen
            </button>
          ) : null}
        </div>
        {history.length > 0 ? (
          <div className="space-y-2">
            {history.map((record) => (
              <details key={record.id} className="mp-test-row">
                <summary className="cursor-pointer">
                  {MATRIX_OPERATION_LABELS[record.operation]} — {describeOutcome(record)}
                </summary>
                <div className="mt-3">
                  <ResultValue record={record} />
                </div>
              </details>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">Hier erscheinen deine ausgeführten Operationen.</p>
        )}
      </section>
    </section>
  );
}
