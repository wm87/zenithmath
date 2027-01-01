// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import NumberTheoryModule from './NumberTheoryModule';

afterEach(cleanup);

describe('number theory workspace', () => {
  it('updates inputs and surfaces exact results and invalid-input errors', () => {
    render(<NumberTheoryModule />);

    fireEvent.change(screen.getByRole('textbox', { name: 'Zahl a' }), { target: { value: '-84' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Zahl b' }), { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Berechnen' }));
    expect(screen.getByText('ggT(-84, 30) = 6, kgV = 420')).toBeTruthy();

    fireEvent.change(screen.getByRole('textbox', { name: 'Zahl a' }), { target: { value: 'ungültig' } });
    fireEvent.click(screen.getByRole('button', { name: 'Berechnen' }));
    expect(screen.getByText('Bitte gib eine ganze Zahl ein.')).toBeTruthy();
  });

  it('handles prime, composite, negative, zero, and out-of-range values', () => {
    render(<NumberTheoryModule />);
    const input = screen.getByRole('textbox', { name: 'Ganze Zahl n' });
    const check = screen.getByRole('button', { name: 'Prüfen' });

    fireEvent.change(input, { target: { value: '97' } });
    fireEvent.click(check);
    expect(screen.getByText('97 ist eine Primzahl. 97 = 97')).toBeTruthy();

    fireEvent.change(input, { target: { value: '-360' } });
    fireEvent.click(check);
    expect(screen.getByText('-360 ist keine Primzahl. -360 = −1 · 2^3 · 3^2 · 5')).toBeTruthy();

    fireEvent.change(input, { target: { value: '0' } });
    fireEvent.click(check);
    expect(screen.getByText('Die Primfaktorzerlegung von 0 ist nicht definiert.')).toBeTruthy();

    fireEvent.change(input, { target: { value: '1000000000001' } });
    fireEvent.click(check);
    expect(screen.getByText(/auf \|n\| ≤ 1000000000000 begrenzt/)).toBeTruthy();
  });

  it('calculates modulo and bounded prime sieves with visible errors', () => {
    render(<NumberTheoryModule />);

    fireEvent.change(screen.getByRole('textbox', { name: 'Modulus m' }), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Rest berechnen' }));
    expect(screen.getByText('Der Modulo-Teiler darf nicht 0 sein.')).toBeTruthy();

    const sieveLimit = screen.getByRole('textbox', { name: 'Sieb Grenze n' });
    fireEvent.change(sieveLimit, { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Primzahlen finden' }));
    expect(screen.getByText('8 Primzahlen: 2, 3, 5, 7, 11, 13, 17, 19')).toBeTruthy();

    fireEvent.change(sieveLimit, { target: { value: '100001' } });
    fireEvent.click(screen.getByRole('button', { name: 'Primzahlen finden' }));
    expect(screen.getByText(/Grenzen von 0 bis 100000/)).toBeTruthy();
  });
});
