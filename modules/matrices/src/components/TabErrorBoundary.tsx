import { Component, type ErrorInfo, type ReactNode } from 'react';

interface TabErrorBoundaryProps {
  children: ReactNode;
  onReturnToWorkspace: () => void;
}

interface TabErrorBoundaryState {
  error: Error | null;
}

export class TabErrorBoundary extends Component<
  TabErrorBoundaryProps,
  TabErrorBoundaryState
> {
  state: TabErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): TabErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Matrix calculation failed while rendering a tab.', error, errorInfo);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <section className="mp-alert mp-alert--danger space-y-3" role="alert">
        <h2 className="text-sm font-bold">Diese Berechnung konnte nicht ausgeführt werden.</h2>
        <p>
          Die Eingabematrix bleibt unverändert. Prüfe, ob ihre Werte für dieses Verfahren im
          darstellbaren IEEE-754-Bereich liegen.
        </p>
        <details>
          <summary>Technische Details</summary>
          <code>{error.message || 'Unbekannter Berechnungsfehler'}</code>
        </details>
        <button
          type="button"
          className="mp-btn"
          onClick={this.props.onReturnToWorkspace}
        >
          Matrix bearbeiten
        </button>
      </section>
    );
  }
}
