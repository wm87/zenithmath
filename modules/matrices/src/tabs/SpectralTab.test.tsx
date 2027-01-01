// @vitest-environment jsdom

import { useState } from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { SpectralTab } from './SpectralTab';

afterEach(cleanup);

function SpectralTabHarness({ matrixA }: { matrixA: number[][] }) {
  const [realSource, setRealSource] = useState(matrixA.map((row) => row.join('; ')).join('\n'));
  const [imaginarySource, setImaginarySource] = useState(
    matrixA.map((row) => row.map(() => 0).join('; ')).join('\n')
  );
  return (
    <SpectralTab
      matrixA={matrixA}
      complexRealSource={realSource}
      complexImaginarySource={imaginarySource}
      onComplexRealSourceChange={setRealSource}
      onComplexImaginarySourceChange={setImaginarySource}
    />
  );
}

function renderSpectralTab(matrixA: number[][] = [[0, -1], [1, 0]]) {
  return render(<SpectralTabHarness matrixA={matrixA} />);
}

async function openComplexMatrix(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByText('Komplexe Eingabematrix'));
}

describe('SpectralTab complex eigenanalysis', () => {
  it('renders complex eigenvalues and their real and imaginary eigenvectors', async () => {
    const user = userEvent.setup();
    renderSpectralTab();
    await openComplexMatrix(user);
    await user.clear(screen.getByLabelText('Realteil'));
    await user.type(screen.getByLabelText('Realteil'), '1; 2\n0; 3');
    await user.clear(screen.getByLabelText('Imaginärteil'));
    await user.type(screen.getByLabelText('Imaginärteil'), '1; 0\n0; -2');
    await user.click(screen.getByRole('button', { name: 'Komplexe Eigenzerlegung berechnen' }));

    const results = document.querySelector('#complex-eigen-results');
    if (!(results instanceof HTMLElement)) throw new Error('Komplexe Eigenpaare werden erwartet.');
    expect(within(results).getByText('λ1 = 1.0000 + 1.0000i')).toBeTruthy();
    expect(within(results).getByText('λ2 = 3.0000 − 2.0000i')).toBeTruthy();
    expect(within(results).getByRole('table', { name: 'Re(v1)' })).toBeTruthy();
    expect(within(results).getByRole('table', { name: 'Im(v1)' })).toBeTruthy();
  });

  it('reports malformed, ragged, and differently shaped complex input', async () => {
    const user = userEvent.setup();
    renderSpectralTab();
    await openComplexMatrix(user);
    const realInput = screen.getByLabelText('Realteil');
    const imaginaryInput = screen.getByLabelText('Imaginärteil');
    const calculate = screen.getByRole('button', { name: 'Komplexe Eigenzerlegung berechnen' });

    await user.clear(realInput);
    await user.type(realInput, '1; nicht-zahl');
    await user.clear(imaginaryInput);
    await user.type(imaginaryInput, '0; 0');
    await user.click(calculate);
    expect(screen.getByRole('alert').textContent).toContain('ungültige oder leere Werte');

    await user.clear(realInput);
    await user.type(realInput, '1; 0\n0');
    await user.clear(imaginaryInput);
    await user.type(imaginaryInput, '0; 0\n0; 0');
    await user.click(calculate);
    expect(screen.getByRole('alert').textContent).toContain('muss rechteckig sein');

    await user.clear(realInput);
    await user.type(realInput, '1; 0\n0; 1');
    await user.clear(imaginaryInput);
    await user.type(imaginaryInput, '0');
    await user.click(calculate);
    expect(screen.getByRole('alert').textContent).toContain('gleich große');
  });

  it('surfaces unsupported defective matrices and preserves real-eigenvalue vector results', async () => {
    const user = userEvent.setup();
    renderSpectralTab([[1, 0], [0, 2]]);
    await openComplexMatrix(user);
    const realInput = screen.getByLabelText('Realteil');
    const imaginaryInput = screen.getByLabelText('Imaginärteil');
    await user.clear(realInput);
    await user.type(realInput, '1; 1\n0; 1');
    await user.clear(imaginaryInput);
    await user.type(imaginaryInput, '0; 0\n0; 0');
    await user.click(screen.getByRole('button', { name: 'Komplexe Eigenzerlegung berechnen' }));
    expect(screen.getByRole('alert').textContent).toContain('Matrix kann defekt');

    await user.clear(realInput);
    await user.type(realInput, '1; 0\n0; 2');
    await user.clear(imaginaryInput);
    await user.type(imaginaryInput, '0; 1\n0; 0');
    await user.click(screen.getByRole('button', { name: 'Komplexe Eigenzerlegung berechnen' }));
    const results = document.querySelector('#complex-eigen-results');
    if (!(results instanceof HTMLElement)) throw new Error('Komplexe Eigenpaare werden erwartet.');
    expect(within(results).getByText('λ1 = 1.0000')).toBeTruthy();
    expect(within(results).getByText('λ2 = 2.0000')).toBeTruthy();
    expect(within(results).getByRole('table', { name: 'Im(v2)' })).toBeTruthy();
  });

  it('shows a real-matrix decomposition error without exposing invalid result controls', () => {
    renderSpectralTab([[1, 2]]);
    expect(screen.getByRole('alert').textContent).toContain('quadratische Matrix');
    expect(screen.queryByRole('button', { name: 'Komplexe Eigenzerlegung berechnen' })).toBeNull();
  });
});
