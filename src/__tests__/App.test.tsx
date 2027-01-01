// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { WORKSPACE_STORAGE_KEY } from '../../modules/matrices/src/state/workspacePersistence';
import { serializeWorkspaceFile } from '../../modules/matrices/src/state/workspaceFile';

let originalClipboardDescriptor: PropertyDescriptor | undefined;

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, '', '/modules/matrices');
  originalClipboardDescriptor = Object.getOwnPropertyDescriptor(
    window.navigator,
    'clipboard'
  );
});

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('data-app-loading');
  window.history.replaceState({}, '', '/');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (originalClipboardDescriptor) {
    Object.defineProperty(window.navigator, 'clipboard', originalClipboardDescriptor);
  } else {
    Reflect.deleteProperty(window.navigator, 'clipboard');
  }
});

function getInput(name: string): HTMLInputElement {
  const element = screen.getByRole('textbox', { name });
  if (!(element instanceof HTMLInputElement)) {
    throw new Error(`Expected "${name}" to resolve to an input.`);
  }
  return element;
}

describe('ZenithMath user workflows', () => {
  it('removes the startup loading state after the app mounts', () => {
    document.documentElement.setAttribute('data-app-loading', '');
    window.history.replaceState({}, '', '/');
    render(<App />);

    expect(document.documentElement.hasAttribute('data-app-loading')).toBe(false);
  });

  it('presents the available modules from the ZenithMath landing page and dropdown', async () => {
    const user = userEvent.setup();
    window.history.replaceState({}, '', '/');
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Mathematik, klar verbunden.' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Alle Module' })).toBeNull();
    expect(
      screen.getByRole('heading', { name: 'Lineare Algebra' }).closest('a')?.getAttribute('href')
    ).toBe('/modules/matrices');
    expect(
      screen.getByRole('heading', { name: 'Geometrie & Analysis' }).closest('a')?.getAttribute('href')
    ).toBe('/modules/geometry');
    expect(
      screen.getByRole('heading', { name: 'Stochastik & Datenanalyse' }).closest('a')?.getAttribute('href')
    ).toBe('/modules/statistics');
    expect(
      screen.getByRole('heading', { name: 'Zahlentheorie' }).closest('a')?.getAttribute('href')
    ).toBe('/modules/number-theory');
    expect(
      screen.getByRole('heading', { name: 'Vektorgeometrie' }).closest('a')?.getAttribute('href')
    ).toBe('/modules/vector-geometry');
    expect(screen.getAllByRole('link', { name: 'Hilfe' }).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Impressum' })).toBeTruthy();

    const moduleTrigger = screen.getByRole('button', { name: 'Module' });
    expect(moduleTrigger.getAttribute('aria-expanded')).toBe('false');
    await user.click(moduleTrigger);
    expect(screen.getByRole('link', { name: 'Lineare Algebra' }).getAttribute('href')).toBe(
      '/modules/matrices'
    );
    expect(
      screen.getByRole('link', { name: 'Geometrie & Analysis' }).getAttribute('href')
    ).toBe('/modules/geometry');
    expect(
      screen.getByRole('link', { name: 'Stochastik & Datenanalyse' }).getAttribute('href')
    ).toBe('/modules/statistics');
    expect(screen.getAllByRole('link', { name: /Zahlentheorie/ })
      .some((link) => link.getAttribute('href') === '/modules/number-theory')).toBe(true);
    expect(screen.getByRole('link', { name: 'Vektorgeometrie' }).getAttribute('href'))
      .toBe('/modules/vector-geometry');
    await user.click(moduleTrigger);
    await user.click(document.body);
    expect(moduleTrigger.getAttribute('aria-expanded')).toBe('false');
    await user.click(moduleTrigger);
    await user.keyboard('{Escape}');
    expect(moduleTrigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('opens the geometry workspace through the unified module shell', async () => {
    const user = userEvent.setup();
    window.history.replaceState({}, '', '/modules/geometry');
    render(<App />);

    expect(screen.getByRole('link', { name: 'ZenithMath, Modulauswahl' }).getAttribute('href')).toBe('/');
    expect(screen.queryByRole('link', { name: 'Alle Module' })).toBeNull();
    expect(screen.getByTitle('ZenithMath: Geometrie & Analysis').getAttribute('src')).toContain(
      '/geometry/?embedded=1'
    );
    await user.click(screen.getByRole('button', { name: 'Module' }));
    expect(
      screen.getByRole('link', { name: 'Geometrie & Analysis' }).getAttribute('aria-current')
    ).toBe('page');
  });

  it('opens statistics through its independent workspace package', async () => {
    const user = userEvent.setup();
    window.history.replaceState({}, '', '/modules/statistics');
    render(<App />);

    expect(screen.getByTitle('ZenithMath: Stochastik & Datenanalyse').getAttribute('src')).toBe(
      '/statistics-app/?embedded=1'
    );
    await user.click(screen.getByRole('button', { name: 'Module' }));
    expect(
      screen.getByRole('link', { name: 'Stochastik & Datenanalyse' }).getAttribute('aria-current')
    ).toBe('page');
  });

  it('calculates number theory results in the unified module shell', () => {
    window.history.replaceState({}, '', '/modules/number-theory');
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Berechnen' }));
    expect(screen.getByText('ggT(84, 30) = 6, kgV = 420')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Prüfen' }));
    expect(screen.getByText('360 ist keine Primzahl. 360 = 2^3 · 3^2 · 5')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Rest berechnen' }));
    expect(screen.getByText('-17 mod 5 = 3')).toBeTruthy();
  });

  it('calculates vectors and line-plane geometry in its workspace', () => {
    window.history.replaceState({}, '', '/modules/vector-geometry');
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Vektoren berechnen' }));
    expect(screen.getByText('a × b = (2; 5; -4)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Geraden vergleichen' }));
    expect(screen.getByText(/Geraden sind windschief/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Schnitt berechnen' }));
    expect(screen.getByText('Schnittpunkt: (3; 3; 3) (t = 3).')).toBeTruthy();
  });

  it('shows help and demo legal pages with an honest feedback fallback', () => {
    window.history.replaceState({}, '', '/hilfe');
    const { rerender } = render(<App />);
    expect(screen.getByRole('heading', { name: 'Schnell loslegen' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Zahlentheorie/ }).getAttribute('href'))
      .toBe('/modules/number-theory');

    window.history.replaceState({}, '', '/impressum');
    rerender(<App />);
    expect(screen.getByText('Demoentwurf, nicht rechtsverbindlich.')).toBeTruthy();
    expect(screen.getByText('kontakt@example.invalid')).toBeTruthy();

    window.history.replaceState({}, '', '/datenschutz');
    rerender(<App />);
    expect(screen.getByText(/Hosting-Anbietern/)).toBeTruthy();

    window.history.replaceState({}, '', '/feedback');
    rerender(<App />);
    expect(screen.getByRole('button', { name: 'GitHub-Issue vorbereiten' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('link', { name: 'Bericht lokal herunterladen' })).toBeTruthy();
    expect(screen.getByText(/Issues-Repository ist noch nicht konfiguriert/)).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Titel' }), { target: { value: 'Demo-Fehler' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Beschreibung' }), { target: { value: 'Erwartetes Ergebnis fehlt.' } });
    const reportLink = screen.getByRole('link', { name: 'Bericht lokal herunterladen' }).getAttribute('href') ?? '';
    expect(decodeURIComponent(reportLink)).toContain('Demo-Fehler');
    expect(decodeURIComponent(reportLink)).toContain('Erwartetes Ergebnis fehlt.');
  });

  it('uses accessible matrix sidebar tabs with vertical arrow-key navigation', async () => {
    const user = userEvent.setup();
    render(<App />);

    const workspaceTab = screen.getByRole('tab', { name: 'Arbeitsfläche' });
    workspaceTab.focus();
    await user.keyboard('{ArrowDown}');

    const determinantsTab = screen.getByRole('tab', { name: 'Determinanten & Inverse' });
    expect(determinantsTab.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(determinantsTab);
    expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(determinantsTab.id);
  });

  it('shows the thin SVD and updates the best rank-k approximation', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('tab', { name: 'SVD & Niedrigrang' }));

    expect(screen.getByRole('heading', { name: 'Singulärwertzerlegung' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'U (linke Singulärvektoren)' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Σ (Singularwerte auf der Diagonale)' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Vᵀ (rechte Singulärvektoren)' })).toBeTruthy();
    expect(screen.getByText(/‖A − UΣVᵀ‖F =/)).toBeTruthy();

    const rankSlider = screen.getByRole('slider', { name: 'Näherungsrang k' });
    fireEvent.change(rankSlider, { target: { value: '2' } });

    expect((rankSlider as HTMLInputElement).value).toBe('2');
    expect(screen.getByRole('table', { name: 'Rang-k-Näherung Aₖ' })).toBeTruthy();
    expect(screen.getByText(/‖A − Aₖ‖F =/)).toBeTruthy();
  });

  it('identifies small-scale invertible matrices using their relative rank', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.selectOptions(screen.getByRole('combobox', { name: 'Zeilen Matrix A' }), '2');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Spalten Matrix A' }), '2');
    await user.click(screen.getByRole('tab', { name: 'Arbeitsfläche' }));
    await user.click(screen.getByRole('button', { name: 'Einheitsmatrix I' }));

    for (const cellName of [
      'Matrix A, Zeile 1, Spalte 1',
      'Matrix A, Zeile 2, Spalte 2',
    ]) {
      const input = getInput(cellName);
      await user.clear(input);
      await user.type(input, '0.000001');
      await user.tab();
    }

    expect(screen.getByText('Invertierbar')).toBeTruthy();
    expect(screen.getByText('1.000e-12')).toBeTruthy();
  });

  it('calculates matrices on demand and records a clearable result history', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /^A \+ B$/ }));
    const firstResult = screen.getAllByRole('table', { name: 'Ergebnis A + B' })[0];
    if (!firstResult) throw new Error('Expected to render the calculated matrix.');
    expect(firstResult.textContent).toContain('6');
    expect(screen.getByText('A + B — 3 × 3 Matrix')).toBeTruthy();

    const a11 = getInput('Matrix A, Zeile 1, Spalte 1');
    await user.clear(a11);
    await user.type(a11, '5');
    await user.tab();
    await user.click(screen.getByRole('button', { name: /^A \+ B$/ }));
    expect(screen.getAllByText(/A \+ B — 3 × 3 Matrix/)).toHaveLength(2);
    expect(
      screen.getAllByRole('table', { name: 'Ergebnis A + B' })[0]?.textContent
    ).toContain('7');

    await user.click(screen.getByRole('button', { name: 'Verlauf löschen' }));
    expect(screen.getByText('Noch keine Berechnung ausgeführt.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Verlauf löschen' })).toBeNull();
  });

  it('shows eigenvalues, complex components, and residual diagnostics in the spectral tab', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('tab', { name: 'Eigenwerte & Eigenvektoren' }));

    expect(screen.getByRole('heading', { name: 'Eigenwerte und Eigenvektoren' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Re(v1)' })).toBeTruthy();
    expect(screen.getAllByText(/Relatives Residuum:/)).toHaveLength(3);
  });

  it('renders complex eigenvectors as separate real and imaginary components', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Zeilen Matrix A' }), '2');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Spalten Matrix A' }), '2');

    for (const [cellName, value] of [
      ['Matrix A, Zeile 1, Spalte 1', '0'],
      ['Matrix A, Zeile 1, Spalte 2', '-1'],
      ['Matrix A, Zeile 2, Spalte 1', '1'],
      ['Matrix A, Zeile 2, Spalte 2', '0'],
    ] as const) {
      const input = getInput(cellName);
      await user.clear(input);
      await user.type(input, value);
      await user.tab();
    }
    await user.click(screen.getByRole('tab', { name: 'Eigenwerte & Eigenvektoren' }));

    expect(screen.getByRole('table', { name: 'Im(v1)' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Im(v2)' })).toBeTruthy();
  });

  it('reports the square-matrix requirement in the spectral tab', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Zeilen Matrix A' }), '2');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Spalten Matrix A' }), '3');
    await user.click(screen.getByRole('tab', { name: 'Eigenwerte & Eigenvektoren' }));

    expect(screen.getByRole('alert').textContent).toContain('quadratische Matrix');
  });

  it('calculates determinants and reports inverse failures in the result panel', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /^det\(B\)$/ }));
    expect(screen.getAllByLabelText('Berechnungsergebnis')[0]?.textContent).toBe('4.0000');

    await user.click(screen.getByRole('button', { name: 'Einheitsmatrix I' }));
    const a22 = getInput('Matrix A, Zeile 2, Spalte 2');
    await user.clear(a22);
    await user.type(a22, '0');
    await user.tab();
    await user.click(screen.getByRole('button', { name: /^A⁻¹$/ }));

    expect(screen.getAllByRole('alert')[0]?.textContent).toContain(
      'Matrix A ist singulär und besitzt keine Inverse.'
    );
    expect(screen.getByText(/det\(B\) — 4\.0000/)).toBeTruthy();
  });

  it('rejects invalid edits without changing the last valid matrix value', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = getInput('Matrix A, Zeile 1, Spalte 1');
    await user.clear(input);
    await user.type(input, 'Infinity');

    expect(input.getAttribute('aria-invalid')).toBe('true');
    await user.tab();

    expect(input.value).toBe('4');
    expect(
      screen.getByText(
        'Ungültige Eingabe verworfen; der letzte gültige Matrixwert bleibt aktiv.'
      )
    ).toBeTruthy();
  });

  it('restores edited matrices and the solver vector after remount', async () => {
    const user = userEvent.setup();
    const initialRender = render(<App />);
    const a11 = getInput('Matrix A, Zeile 1, Spalte 1');
    await user.clear(a11);
    await user.type(a11, '8');
    await user.tab();

    await user.click(screen.getByRole('tab', { name: 'Solver, RREF & eᴬ' }));
    const b1 = getInput('b1');
    await user.clear(b1);
    await user.type(b1, '9');
    await user.tab();
    initialRender.unmount();

    render(<App />);
    expect(getInput('Matrix A, Zeile 1, Spalte 1').value).toBe('8');
    await user.click(screen.getByRole('tab', { name: 'Solver, RREF & eᴬ' }));
    expect(getInput('b1').value).toBe('9');
  });

  it('recovers from invalid saved workspace data with a visible warning', () => {
    window.localStorage.setItem(
      WORKSPACE_STORAGE_KEY,
      JSON.stringify({
        version: 2,
        matrixA: [[1, 2], [3]],
        matrixB: [[1, 0], [0, 1]],
        rhs: [1, 2],
      })
    );

    render(<App />);

    expect(screen.getByRole('alert').textContent).toContain('ungültig oder inkompatibel');
    expect(getInput('Matrix A, Zeile 1, Spalte 1').value).toBe('4');
  });

  it('exports the full Hilbert-matrix precision and reports verification results', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Hilbert-Matrix' }));
    await user.click(screen.getByRole('tab', { name: 'Verifikation & Export' }));

    const numpySection = screen
      .getByRole('heading', { name: 'NumPy (Python)' })
      .closest('section');

    expect(numpySection?.querySelector('pre')?.textContent).toContain(
      '0.3333333333333333'
    );
    expect(screen.getAllByText('PASS', { exact: true })).toHaveLength(8);
    expect(screen.getByText('A · A† · A = A')).toBeTruthy();
    expect(screen.getByText('A† · A · A† = A†')).toBeTruthy();
    expect(screen.getByText('(A · A†)ᵀ = A · A†')).toBeTruthy();
    expect(screen.getByText('(A† · A)ᵀ = A† · A')).toBeTruthy();
    expect(screen.getAllByText(/relativ/)).toHaveLength(8);
  });

  it('renders the decomposition and solver results across their tabs', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('tab', { name: 'Zerlegungen (LU/QR/Chol)' }));
    expect(screen.getByRole('heading', { name: 'PA = LU-Zerlegung' })).toBeTruthy();
    expect(screen.getByText(/‖A − LLᵀ‖F =/)).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: 'Solver, RREF & eᴬ' }));
    expect(screen.getByRole('heading', { name: 'RREF (Reduzierte Zeilenstufenform)' })).toBeTruthy();
    expect(screen.getByText(/Residuum ‖Ax − b‖₂ =/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Mehrere rechte Seiten AX = B' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Lösungsmatrix X' })).toBeTruthy();
    expect(screen.getByText(/Residuum ‖AX − B‖F =/)).toBeTruthy();
  });

  it('uses the pseudoinverse for multiple right-hand sides of rectangular systems', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.selectOptions(screen.getByRole('combobox', { name: 'Zeilen Matrix A' }), '2');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Spalten Matrix A' }), '3');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Zeilen Matrix B' }), '2');
    await user.click(screen.getByRole('tab', { name: 'Solver, RREF & eᴬ' }));

    expect(screen.getByRole('table', { name: 'Least-Squares-Lösung X' })).toBeTruthy();
    expect(screen.getByText(/numerischer Rang A =/)).toBeTruthy();
    expect(screen.getByText(/Residuum ‖AX − B‖F =/)).toBeTruthy();
  });

  it('updates matrix powers from the exponent slider', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('tab', { name: 'Algebra & Normen' }));
    const slider = screen.getByRole('slider', { name: 'Exponent k' });
    expect((slider as HTMLInputElement).value).toBe('2');
    fireEvent.change(slider, { target: { value: '3' } });
    expect((slider as HTMLInputElement).value).toBe('3');
  });

  it('shows success and failure feedback for clipboard operations', async () => {
    const user = userEvent.setup();
    Object.defineProperty(window.navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
    render(<App />);

    await user.click(screen.getByRole('tab', { name: 'Verifikation & Export' }));
    const copyButton = screen.getByRole('button', { name: 'Copy NumPy (Python) code' });
    await user.click(copyButton);
    expect(await screen.findByText('Copied ✓')).toBeTruthy();

    Object.defineProperty(window.navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('Clipboard unavailable.')) },
    });
    await user.click(copyButton);
    expect(await screen.findByText('Copy failed')).toBeTruthy();
  });

  it('contains an overflowing calculation and keeps navigation available', async () => {
    const user = userEvent.setup();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Einheitsmatrix I' }));
    for (const cellName of [
      'Matrix A, Zeile 1, Spalte 1',
      'Matrix A, Zeile 2, Spalte 2',
      'Matrix A, Zeile 3, Spalte 3',
    ]) {
      const input = getInput(cellName);
      await user.clear(input);
      await user.type(input, '1e308');
      await user.tab();
    }

    await user.click(screen.getByRole('tab', { name: 'Determinanten & Inverse' }));
    expect(screen.getByRole('alert').textContent).toContain(
      'Diese Berechnung konnte nicht ausgeführt werden.'
    );

    await user.click(screen.getByRole('button', { name: 'Matrix bearbeiten' }));
    expect(
      Number(
        getInput('Matrix A, Zeile 1, Spalte 1').value
      )
    ).toBe(1e308);
    expect(screen.getByText('Außerhalb des IEEE-754-Bereichs')).toBeTruthy();
  });

  it('resizes A and B independently and keeps the compatible rectangular product usable', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.selectOptions(screen.getByRole('combobox', { name: 'Zeilen Matrix A' }), '2');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Spalten Matrix A' }), '3');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Zeilen Matrix B' }), '3');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Spalten Matrix B' }), '2');

    expect(screen.getByRole('table', { name: 'Matrix A' }).querySelectorAll('tr')).toHaveLength(2);
    expect(screen.getByRole('table', { name: 'Matrix B' }).querySelectorAll('tr')).toHaveLength(3);
    await user.click(screen.getByRole('button', { name: /^A × B$/ }));
    expect(screen.getByText('A × B — 2 × 2 Matrix')).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: 'Algebra & Normen' }));
    expect(screen.getByText(/Addition erfordert gleiche Dimensionen/)).toBeTruthy();
    expect(screen.getByText('A × B', { exact: true })).toBeTruthy();
    await user.click(screen.getByRole('tab', { name: 'Determinanten & Inverse' }));
    expect(screen.getByText(/nur für quadratische Matrizen definiert/)).toBeTruthy();
    await user.click(screen.getByRole('tab', { name: 'Zerlegungen (LU/QR/Chol)' }));
    expect(screen.getByText(/LU-Zerlegung erfordert eine quadratische Matrix/)).toBeTruthy();
    await user.click(screen.getByRole('tab', { name: 'Solver, RREF & eᴬ' }));
    expect(screen.getByText(/unterbestimmtes System/)).toBeTruthy();
    expect(screen.getByText(/Pseudoinverse-Lösung x†/)).toBeTruthy();
    await user.click(screen.getByRole('tab', { name: 'Verifikation & Export' }));
    expect(screen.queryByText('PA = LU')).toBeNull();
    expect(screen.getByText('QR = A')).toBeTruthy();
  });

  it('imports validated rectangular workspace files and exports the current workspace', async () => {
    const user = userEvent.setup();
    const workspace = {
      matrixA: [[2, 4, 6], [1, 3, 5]],
      matrixB: [[1], [2], [3]],
      rhs: [7, 8],
    };
    render(<App />);

    const importInput = screen.getByLabelText('JSON-Datei importieren');
    const validFile = new File(
      [serializeWorkspaceFile(workspace)],
      'rectangular-workspace.json',
      { type: 'application/json' }
    );
    await user.upload(importInput, validFile);

    expect(await screen.findByText('Arbeitsbereich wurde importiert.')).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Matrix A' }).querySelectorAll('tr')).toHaveLength(2);
    expect(getInput('Matrix A, Zeile 1, Spalte 3').value).toBe('6');

    const createObjectURL = vi.fn(() => 'blob:matrixpro-workspace');
    const revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const setTimeoutSpy = vi.spyOn(window, 'setTimeout');
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
    await user.click(screen.getByRole('button', { name: 'JSON exportieren' }));
    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(setTimeoutSpy.mock.calls.some(([, delay]) => delay === 1000)).toBe(true);
    expect(screen.getByText('JSON-Export wurde erstellt.')).toBeTruthy();

    const invalidFile = new File(['{"format":"wrong","version":1}'], 'invalid.json', {
      type: 'application/json',
    });
    await user.upload(importInput, invalidFile);
    expect((await screen.findByRole('alert')).textContent).toContain('Dateiformat oder Version');
    expect(getInput('Matrix A, Zeile 1, Spalte 3').value).toBe('6');
  });

  it('shows a unique least-squares solution for a full-column-rank overdetermined system', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.selectOptions(screen.getByRole('combobox', { name: 'Zeilen Matrix A' }), '3');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Spalten Matrix A' }), '2');
    await user.click(screen.getByRole('tab', { name: 'Solver, RREF & eᴬ' }));

    expect(screen.getByText(/Least-Squares-Lösung · voller Spaltenrang/)).toBeTruthy();
    expect(screen.getByText(/Residuum ‖Ax − b‖₂ =/)).toBeTruthy();
  });

  it('shows pseudoinverse solutions for rank-deficient and underdetermined systems', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.selectOptions(screen.getByRole('combobox', { name: 'Zeilen Matrix A' }), '2');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Spalten Matrix A' }), '3');
    await user.click(screen.getByRole('tab', { name: 'Solver, RREF & eᴬ' }));
    expect(screen.getByText(/Pseudoinverse-Lösung x†/)).toBeTruthy();
    expect(screen.getByText(/minimaler euklidischer Norm/)).toBeTruthy();
  });

  it('warns when a singular system has an ill-conditioned pseudoinverse solution', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.selectOptions(screen.getByRole('combobox', { name: 'Zeilen Matrix A' }), '2');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Spalten Matrix A' }), '2');
    await user.click(screen.getByRole('button', { name: 'Einheitsmatrix I' }));
    const a22 = getInput('Matrix A, Zeile 2, Spalte 2');
    await user.clear(a22);
    await user.type(a22, '0');
    await user.tab();
    await user.click(screen.getByRole('tab', { name: 'Solver, RREF & eᴬ' }));

    expect(screen.getByText(/numerisch sehr empfindlich/)).toBeTruthy();
    expect(screen.getByText(/Residuum =/)).toBeTruthy();
  });

  it('shows configurable forward-error estimates and unavailable singular bounds', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('tab', { name: 'Solver, RREF & eᴬ' }));
    const uncertaintyA = screen.getByRole('spinbutton', {
      name: 'Relative Eingabeunsicherheit A',
    });
    fireEvent.change(uncertaintyA, { target: { value: '1e-10' } });
    const forwardSection = screen
      .getByRole('heading', { name: 'Vorwärtsfehlerschätzung · nicht zertifiziert' })
      .closest('section');
    expect(forwardSection?.textContent).toContain(
      'Geschätzter relativer Vorwärtsfehler'
    );

    await user.click(screen.getByRole('tab', { name: 'Arbeitsfläche' }));
    await user.click(screen.getByRole('button', { name: 'Einheitsmatrix I' }));
    const a22 = getInput('Matrix A, Zeile 2, Spalte 2');
    await user.clear(a22);
    await user.type(a22, '0');
    await user.tab();
    await user.click(screen.getByRole('tab', { name: 'Solver, RREF & eᴬ' }));
    expect(screen.getByText(/Keine Vorwärtsfehlerschätzung/)).toBeTruthy();
  });

  it('shows rigorous residual upper bounds for direct and pseudoinverse solutions', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('tab', { name: 'Solver, RREF & eᴬ' }));
    expect(screen.getAllByText(/Rigorose Residualobergrenze/)).toHaveLength(2);
  });

  it('shows exact-rational forward-error bounds for full-rank direct systems', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('tab', { name: 'Solver, RREF & eᴬ' }));
    expect(screen.getByText(/Rigorose Vorwärtsfehlerschranke · exakt rational/)).toBeTruthy();
    expect(screen.getByText(/Max\. ‖x̃ − x\*‖∞ ≤/)).toBeTruthy();
  });

  it('shows rigorous input-interval forward bounds for full-rank systems', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('tab', { name: 'Solver, RREF & eᴬ' }));
    const uncertaintyA = screen.getByRole('spinbutton', {
      name: 'Relative Eingabeunsicherheit A',
    });
    fireEvent.change(uncertaintyA, { target: { value: '1e-12' } });
    expect(screen.getByText(/Rigorose Eingabe-Vorwärtsschranke/)).toBeTruthy();
    expect(screen.getByText(/Kontraktion ≤/)).toBeTruthy();
  });

  it('uses successful backend verification results in the solver tab', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string | URL | Request) => Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve(
            (typeof url === 'string'
              ? url
              : url instanceof URL
                ? url.toString()
                : url.url).includes('/exact-forward')
              ? { available: true, upperBound: 2.63e-17 }
              : {
                  available: true,
                  contractionUpper: 1.89e-15,
                  residualNormUpper: 2.07e-15,
                  upperBound: 2.07e-15,
                  solutionBoxes: [],
                }
          ),
      }))
    );
    render(<App />);

    await user.click(screen.getByRole('tab', { name: 'Solver, RREF & eᴬ' }));
    expect(await screen.findByText(/Backend-verifiziert =/, {}, { timeout: 5000 })).toBeTruthy();
    expect(await screen.findByText(/Backend-exakt =/, {}, { timeout: 5000 })).toBeTruthy();
  });

  it('shows backend exact-verification unavailable reasons', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string | URL | Request) => Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve(
            (typeof url === 'string'
              ? url
              : url instanceof URL
                ? url.toString()
                : url.url).includes('/exact-forward')
              ? { available: false, reason: 'Exact unavailable.' }
              : {
                  available: true,
                  contractionUpper: 1e-12,
                  residualNormUpper: 1e-12,
                  upperBound: 1e-12,
                  solutionBoxes: [],
                }
          ),
      }))
    );
    render(<App />);

    await user.click(screen.getByRole('tab', { name: 'Solver, RREF & eᴬ' }));
    expect(await screen.findByText(/Backend: Exact unavailable/)).toBeTruthy();
  });

  it('shows backend input-verification unavailable reasons', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string | URL | Request) => Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve(
            (typeof url === 'string'
              ? url
              : url instanceof URL
                ? url.toString()
                : url.url).includes('/exact-forward')
              ? { available: true, upperBound: 0 }
              : {
                  available: false,
                  reason: 'Input unavailable.',
                  contractionUpper: Number.POSITIVE_INFINITY,
                  residualNormUpper: Number.POSITIVE_INFINITY,
                  upperBound: Number.POSITIVE_INFINITY,
                  solutionBoxes: [],
                }
          ),
      }))
    );
    render(<App />);

    await user.click(screen.getByRole('tab', { name: 'Solver, RREF & eᴬ' }));
    expect(await screen.findByText(/Backend: Input unavailable/)).toBeTruthy();
  });

  it('exports a SHA-256 audit record for a verified input-interval bound', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('tab', { name: 'Solver, RREF & eᴬ' }));
    const fetchAudit = vi.fn((input: string | URL | Request) => {
      const url = typeof input === 'string'
        ? input
        : input instanceof URL ? input.href : input.url;
      if (url.endsWith('/api/audit/sign')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            record: {
              integrity: {
                algorithm: 'SHA-256',
                hash: '0'.repeat(64),
                scope: 'canonical payload',
              },
              signature: {
                algorithm: 'Ed25519',
                publicKey: 'public-key',
                signature: 'signature',
              },
            },
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ available: false, reason: 'Test backend response.' }),
      });
    });
    vi.stubGlobal('fetch', fetchAudit);
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:audit-record'),
      revokeObjectURL: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    await user.click(screen.getByRole('button', { name: 'Audit-Record exportieren' }));
    expect(await screen.findByText('Audit-Record wurde exportiert.')).toBeTruthy();
    expect(fetchAudit.mock.calls.filter(([input]) => {
      const url = typeof input === 'string'
        ? input
        : input instanceof URL ? input.href : input.url;
      return url.endsWith('/api/audit/sign');
    })).toHaveLength(1);
  });

  it('reports audit-record signing failures without claiming success', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Audit backend unavailable')));
    render(<App />);

    await user.click(screen.getByRole('tab', { name: 'Solver, RREF & eᴬ' }));
    await user.click(screen.getByRole('button', { name: 'Audit-Record exportieren' }));
    expect(await screen.findByText(/Audit-Record fehlgeschlagen/, {}, { timeout: 5000 })).toBeTruthy();
  });
});
