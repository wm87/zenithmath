import { useRef, useState } from 'react';
import './styles.css';
import {
  Activity,
  Boxes,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Divide,
  Layers,
  RotateCcw,
  ShieldCheck,
  Sigma,
  type LucideIcon,
} from 'lucide-react';
import {
  determinant,
  conditionNumber,
  frobeniusNorm,
  formatMetric,
  isSymmetric,
  matrixDimensions,
  numericalRank,
  rref,
  trace,
} from './math/linalg';
import { WorkspaceTab } from './tabs/WorkspaceTab';
import { DeterminantsTab } from './tabs/DeterminantsTab';
import { AlgebraTab } from './tabs/AlgebraTab';
import { DecompositionsTab } from './tabs/DecompositionsTab';
import { SolversTab } from './tabs/SolversTab';
import { ExportTab } from './tabs/ExportTab';
import { SpectralTab } from './tabs/SpectralTab';
import { SvdTab } from './tabs/SvdTab';
import { TabErrorBoundary } from './components/TabErrorBoundary';
import {
  calculateMatrixOperation,
  type CalculationRecord,
  type MatrixOperation,
} from './math/calculator';
import {
  createDefaultWorkspace,
  loadWorkspace,
  saveWorkspace,
  MAX_MATRIX_DIMENSION,
  MIN_MATRIX_DIMENSION,
  type WorkspaceState,
} from './state/workspacePersistence';

type TabId =
  | 'workspace'
  | 'determinants'
  | 'algebra'
  | 'decompositions'
  | 'spectral'
  | 'svd'
  | 'solvers'
  | 'export';

const TABS: { id: TabId; label: string; Icon: LucideIcon }[] = [
  { id: 'workspace', label: 'Arbeitsfläche', Icon: Calculator },
  { id: 'determinants', label: 'Determinanten & Inverse', Icon: Divide },
  { id: 'algebra', label: 'Algebra & Normen', Icon: Boxes },
  { id: 'decompositions', label: 'Zerlegungen (LU/QR/Chol)', Icon: Layers },
  { id: 'spectral', label: 'Eigenwerte & Eigenvektoren', Icon: Activity },
  { id: 'svd', label: 'SVD & Niedrigrang', Icon: Sigma },
  { id: 'solvers', label: 'Solver, RREF & eᴬ', Icon: Activity },
  { id: 'export', label: 'Verifikation & Export', Icon: ShieldCheck },
];

export default function MatrixModule() {
  const [activeTab, setActiveTab] = useState<TabId>('workspace');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => window.innerWidth <= 760);
  const [loadResult] = useState(loadWorkspace);
  const [workspace, setWorkspace] = useState(loadResult.workspace);
  const [complexSpectralRealSource, setComplexSpectralRealSource] = useState(() =>
    loadResult.workspace.matrixA.map((row) => row.join('; ')).join('\n')
  );
  const [complexSpectralImaginarySource, setComplexSpectralImaginarySource] = useState(() =>
    loadResult.workspace.matrixA.map((row) => row.map(() => 0).join('; ')).join('\n')
  );
  const [persistenceNotice, setPersistenceNotice] = useState(loadResult.notice);
  const [calculationResult, setCalculationResult] = useState<CalculationRecord | null>(null);
  const [calculationHistory, setCalculationHistory] = useState<CalculationRecord[]>([]);
  const nextCalculationId = useRef(0);
  const { matrixA, matrixB, rhs } = workspace;

  const updateWorkspace = (nextWorkspace: typeof workspace) => {
    setWorkspace(nextWorkspace);
    setPersistenceNotice(saveWorkspace(nextWorkspace));
  };

  const resizeMatrix = (target: 'A' | 'B', rows: number, cols: number) => {
    const clampedRows = Math.max(MIN_MATRIX_DIMENSION, Math.min(MAX_MATRIX_DIMENSION, rows));
    const clampedCols = Math.max(MIN_MATRIX_DIMENSION, Math.min(MAX_MATRIX_DIMENSION, cols));
    const source = target === 'A' ? matrixA : matrixB;
    const resized = Array.from({ length: clampedRows }, (_, row) =>
      Array.from({ length: clampedCols }, (_, column) => source[row]?.[column] ?? 0)
    );
    updateWorkspace({
      ...workspace,
      matrixA: target === 'A' ? resized : matrixA,
      matrixB: target === 'B' ? resized : matrixB,
      rhs:
        target === 'A'
          ? Array.from({ length: clampedRows }, (_, index) => workspace.rhs[index] ?? 0)
          : workspace.rhs,
    });
  };
  const importWorkspace = (nextWorkspace: WorkspaceState) => {
    updateWorkspace(nextWorkspace);
    setCalculationResult(null);
    setCalculationHistory([]);
  };
  const reset = () => {
    const defaultWorkspace = createDefaultWorkspace();
    setActiveTab('workspace');
    setComplexSpectralRealSource(defaultWorkspace.matrixA.map((row) => row.join('; ')).join('\n'));
    setComplexSpectralImaginarySource(
      defaultWorkspace.matrixA.map((row) => row.map(() => 0).join('; ')).join('\n')
    );
    updateWorkspace(defaultWorkspace);
    setCalculationResult(null);
    setCalculationHistory([]);
  };
  const calculate = (operation: MatrixOperation) => {
    const record = {
      id: nextCalculationId.current,
      operation,
      outcome: calculateMatrixOperation(operation, matrixA, matrixB),
    };
    nextCalculationId.current += 1;
    setCalculationResult(record);
    setCalculationHistory((current) => [record, ...current].slice(0, 10));
  };
  const clearCalculationHistory = () => {
    setCalculationResult(null);
    setCalculationHistory([]);
  };
  const { rows: rowsA, cols: colsA } = matrixDimensions(matrixA);
  const isSquareA = rowsA === colsA;
  const det = isSquareA ? determinant(matrixA) : null;
  const rank = rref(matrixA).rank;
  const svdRank = numericalRank(matrixA);
  const cond = conditionNumber(matrixA);
  const invertible = isSquareA && rank === rowsA;
  const matrixTrace = isSquareA ? trace(matrixA) : null;
  const matrixNorm = frobeniusNorm(matrixA);
  const hasNonFiniteMetrics = [det, matrixTrace, matrixNorm].some((value) =>
    value !== null && !Number.isFinite(value)
  );
  const symmetric = isSymmetric(matrixA);

  return (
    <div className="mp-app">
      <header className="mp-header">
        <div className="mp-header-inner">
          <div className="mp-brand">
            <div className="mp-brand-mark" aria-hidden="true">
              <img src={`${import.meta.env.BASE_URL}zenithmath.svg`} alt="" />
            </div>
            <div>
              <h1 className="mp-brand-title">Lineare Algebra</h1>
              <p className="mp-brand-subtitle">MATRIZEN · NUMERIK</p>
            </div>
          </div>
          <button type="button" className="mp-btn" onClick={reset} aria-label="Arbeitsfläche zurücksetzen">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Zurücksetzen
          </button>
        </div>

      </header>

      <div className={`mp-layout${isSidebarCollapsed ? ' mp-layout--sidebar-collapsed' : ''}`}>
        <aside className="mp-sidebar" id="mp-sidebar" aria-label="Algebra-Werkzeuge">
          <div className="mp-sidebar-heading">
            <span className="mp-sidebar-title" id="mp-sidebar-title">WERKZEUGE</span>
            <button
              type="button"
              className="zenith-sidebar-toggle"
              aria-label={isSidebarCollapsed ? 'Seitenleiste ausklappen' : 'Seitenleiste einklappen'}
              aria-controls="mp-sidebar"
              aria-expanded={!isSidebarCollapsed}
              title={isSidebarCollapsed ? 'Seitenleiste ausklappen' : 'Seitenleiste einklappen'}
              onClick={() => {
                setIsSidebarCollapsed((collapsed) => !collapsed);
              }}
            >
              {isSidebarCollapsed
                ? <ChevronRight aria-hidden="true" />
                : <ChevronLeft aria-hidden="true" />}
            </button>
          </div>
          <nav
            className="mp-sidebar-tabs"
            aria-labelledby="mp-sidebar-title"
            role="tablist"
            aria-orientation="vertical"
          >
            {TABS.map((tab) => (
              <button
                id={`mp-tab-${tab.id}`}
                key={tab.id}
                type="button"
                role="tab"
                aria-label={tab.label}
                title={tab.label}
                aria-selected={activeTab === tab.id}
                aria-controls="mp-active-panel"
                tabIndex={activeTab === tab.id ? 0 : -1}
                onClick={() => {
                  setActiveTab(tab.id);
                }}
                onKeyDown={(event) => {
                  if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
                  event.preventDefault();
                  const currentIndex = TABS.findIndex((currentTab) => currentTab.id === tab.id);
                  const nextIndex = event.key === 'Home' ? 0
                    : event.key === 'End' ? TABS.length - 1
                      : (currentIndex + (event.key === 'ArrowDown' ? 1 : -1) + TABS.length) % TABS.length;
                  const nextTab = TABS[nextIndex];
                  if (!nextTab) return;
                  setActiveTab(nextTab.id);
                  document.getElementById(`mp-tab-${nextTab.id}`)?.focus();
                }}
                className={`mp-sidebar-tab ${activeTab === tab.id ? 'mp-sidebar-tab--active' : ''}`}
              >
                <tab.Icon className="mp-tab-icon" aria-hidden="true" />
                <span className="mp-sidebar-tab-label">{tab.label}</span>
              </button>
            ))}
          </nav>
        </aside>

        <main className="mp-main">
        <div className="mp-diagnostics-bar">
          <div className="mp-diagnostics">
            <div className="mp-metric-list">
              <span className="mp-metric">det(A): <strong>{det === null ? '—' : formatMetric(det)}</strong></span>
              <span className="mp-metric">Spur(A): <strong>{matrixTrace === null ? '—' : formatMetric(matrixTrace)}</strong></span>
              <span className="mp-metric">Rang(A): <strong className="mp-accent-value">{rank}</strong></span>
              <span className="mp-metric">SVD-Rang(A): <strong>{svdRank}</strong></span>
              <span className="mp-metric">κ₂(A): <strong>{formatMetric(cond)}</strong></span>
              <span className="mp-metric">‖A‖<sub>F</sub>: <strong>{formatMetric(matrixNorm)}</strong></span>
            </div>
            <div className="mp-badge-list">
              <span className={`mp-badge ${invertible ? 'mp-badge--success' : 'mp-badge--warning'}`}>
                {!isSquareA ? 'Nicht quadratisch' : invertible ? 'Invertierbar' : 'Singulär'}
              </span>
              {hasNonFiniteMetrics ? (
                <span className="mp-badge mp-badge--danger" role="status">
                  Außerhalb des IEEE-754-Bereichs
                </span>
              ) : null}
              {persistenceNotice ? (
                <span className="mp-badge mp-badge--warning" role="alert">
                  {persistenceNotice}
                </span>
              ) : (
                <span
                  className="mp-badge mp-badge--info"
                  role="status"
                  title="Arbeitsdaten werden in diesem Browser gespeichert und nicht synchronisiert."
                >
                  Lokal autospeichern aktiv
                </span>
              )}
              {symmetric ? <span className="mp-badge mp-badge--info">Symmetrisch</span> : null}
            </div>
          </div>
        </div>
        <section
          id="mp-active-panel"
          className="mp-tab-panel"
          role="tabpanel"
          aria-labelledby={`mp-tab-${activeTab}`}
          tabIndex={0}
        >
          <TabErrorBoundary
            key={activeTab}
            onReturnToWorkspace={() => {
              setActiveTab('workspace');
            }}
          >
          {activeTab === 'workspace' ? (
            <WorkspaceTab
              matrixA={matrixA}
              matrixB={matrixB}
              rhs={rhs}
              setMatrixA={(nextMatrix) => {
                updateWorkspace({ ...workspace, matrixA: nextMatrix });
              }}
              setMatrixB={(nextMatrix) => {
                updateWorkspace({ ...workspace, matrixB: nextMatrix });
              }}
              onResizeMatrix={resizeMatrix}
              result={calculationResult}
              history={calculationHistory}
              onCalculate={calculate}
              onClearHistory={clearCalculationHistory}
              onImportWorkspace={importWorkspace}
            />
          ) : null}
          {activeTab === 'determinants' ? <DeterminantsTab matrixA={matrixA} /> : null}
          {activeTab === 'algebra' ? (
            <AlgebraTab matrixA={matrixA} matrixB={matrixB} />
          ) : null}
          {activeTab === 'decompositions' ? <DecompositionsTab matrixA={matrixA} /> : null}
          {activeTab === 'spectral' ? (
            <SpectralTab
              matrixA={matrixA}
              complexRealSource={complexSpectralRealSource}
              complexImaginarySource={complexSpectralImaginarySource}
              onComplexRealSourceChange={setComplexSpectralRealSource}
              onComplexImaginarySourceChange={setComplexSpectralImaginarySource}
            />
          ) : null}
          {activeTab === 'svd' ? <SvdTab matrixA={matrixA} /> : null}
          {activeTab === 'solvers' ? (
            <SolversTab
              matrixA={matrixA}
              matrixB={matrixB}
              rhs={rhs}
              onRhsChange={(index, value) => {
                updateWorkspace({
                  ...workspace,
                  rhs: workspace.rhs.map((currentValue, currentIndex) =>
                    currentIndex === index ? value : currentValue
                  ),
                });
              }}
            />
          ) : null}
          {activeTab === 'export' ? <ExportTab matrixA={matrixA} /> : null}
          </TabErrorBoundary>
        </section>
        </main>
      </div>
    </div>
  );
}
