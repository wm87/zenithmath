// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import VectorGeometryModule from './VectorGeometryModule';

afterEach(cleanup);

describe('vector geometry workspace', () => {
  it('updates vectors and explains a zero-vector angle and invalid coordinates', () => {
    render(<VectorGeometryModule />);
    const vectorA = screen.getByRole('textbox', { name: 'Vektor a' });

    fireEvent.change(vectorA, { target: { value: '0; 0; 0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Vektoren berechnen' }));
    expect(screen.getByText('∠(a,b) = nicht definiert für den Nullvektor')).toBeTruthy();

    fireEvent.change(vectorA, { target: { value: '1; 2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Vektoren berechnen' }));
    expect(screen.getByText(/Gib drei endliche Koordinaten/)).toBeTruthy();
  });

  it('classifies line intersections, parallelism, identity, and invalid directions', () => {
    render(<VectorGeometryModule />);
    const pointG = screen.getByRole('textbox', { name: 'Stützvektor g' });
    const directionG = screen.getByRole('textbox', { name: 'Richtungsvektor g' });
    const pointH = screen.getByRole('textbox', { name: 'Stützvektor h' });
    const directionH = screen.getByRole('textbox', { name: 'Richtungsvektor h' });
    const compare = screen.getByRole('button', { name: 'Geraden vergleichen' });

    fireEvent.change(directionG, { target: { value: '1; 0; 0' } });
    fireEvent.change(directionH, { target: { value: '0; 1; 0' } });
    fireEvent.change(pointH, { target: { value: '1; 0; 0' } });
    fireEvent.click(compare);
    expect(screen.getByText(/Sie schneiden sich bei \(1; 0; 0\)/)).toBeTruthy();

    fireEvent.change(directionH, { target: { value: '2; 0; 0' } });
    fireEvent.change(pointH, { target: { value: '0; 1; 0' } });
    fireEvent.click(compare);
    expect(screen.getByText(/Geraden sind echt parallel/)).toBeTruthy();

    fireEvent.change(pointH, { target: { value: '2; 0; 0' } });
    fireEvent.click(compare);
    expect(screen.getByText(/Geraden sind identisch/)).toBeTruthy();

    fireEvent.change(pointG, { target: { value: '0; 0; 0' } });
    fireEvent.change(directionG, { target: { value: '0; 0; 0' } });
    fireEvent.click(compare);
    expect(screen.getByText('Ein Richtungsvektor darf nicht der Nullvektor sein.')).toBeTruthy();
  });

  it('calculates line-plane cases and reports invalid normals', () => {
    render(<VectorGeometryModule />);
    const point = screen.getByRole('textbox', { name: 'Punkt der Ebene' });
    const normal = screen.getByRole('textbox', { name: 'Normalenvektor der Ebene' });
    const calculate = screen.getByRole('button', { name: 'Schnitt berechnen' });

    fireEvent.change(normal, { target: { value: '1; -1; 0' } });
    fireEvent.change(point, { target: { value: '1; 0; 0' } });
    fireEvent.click(calculate);
    expect(screen.getByText('Die Gerade ist echt parallel zur Ebene.')).toBeTruthy();

    fireEvent.change(point, { target: { value: '0; 0; 0' } });
    fireEvent.click(calculate);
    expect(screen.getByText('Die Gerade liegt vollständig in der Ebene.')).toBeTruthy();

    fireEvent.change(normal, { target: { value: '0; 0; 0' } });
    fireEvent.click(calculate);
    expect(screen.getByText('Ein Richtungsvektor darf nicht der Nullvektor sein.')).toBeTruthy();
  });
});
