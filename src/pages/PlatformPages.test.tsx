// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FeedbackPage, PlatformPage } from './PlatformPages';

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe('platform pages', () => {
  it('prepares a public GitHub issue only after explicit user action', () => {
    vi.stubEnv('VITE_GITHUB_ISSUES_URL', 'https://github.com/zenith-math/zenithmath/issues/new');
    render(<FeedbackPage />);

    fireEvent.change(screen.getByRole('textbox', { name: 'Titel' }), {
      target: { value: 'Berechnung liefert ein falsches Ergebnis' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Beschreibung' }), {
      target: { value: 'Bei den Beispielwerten ist das Resultat falsch.' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Reproduktionsschritte (optional)' }), {
      target: { value: '1. Modul öffnen\n2. Beispiel eingeben' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'GitHub-Issue vorbereiten' }));

    const issueLink = screen.getByRole('link', { name: 'Vorgefülltes GitHub-Issue öffnen' });
    const href = issueLink.getAttribute('href');
    if (!href) throw new Error('Das vorbereitete Issue braucht eine Zieladresse.');
    const issueUrl = new URL(href);
    expect(issueUrl.origin).toBe('https://github.com');
    expect(issueUrl.pathname).toBe('/zenith-math/zenithmath/issues/new');
    expect(issueUrl.searchParams.get('title')).toBe('Berechnung liefert ein falsches Ergebnis');
    expect(issueUrl.searchParams.get('body')).toContain('Bei den Beispielwerten ist das Resultat falsch.');
    expect(issueUrl.searchParams.get('body')).toContain('1. Modul öffnen');
    expect(issueLink.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.getByText(/GitHub-Issues sind öffentlich/)).toBeTruthy();

    fireEvent.change(screen.getByRole('textbox', { name: 'Titel' }), {
      target: { value: 'Geänderter Titel' },
    });
    expect(screen.queryByRole('link', { name: 'Vorgefülltes GitHub-Issue öffnen' })).toBeNull();
  });

  it.each([
    ['https://example.com/owner/repo/issues/new', 'nicht konfiguriert'],
    ['not a URL', 'nicht konfiguriert'],
  ])('keeps malformed or non-GitHub issue URLs disabled: %s', (url) => {
    vi.stubEnv('VITE_GITHUB_ISSUES_URL', url);
    render(<FeedbackPage />);
    const prepareButton = screen.getByRole('button', { name: 'GitHub-Issue vorbereiten' });
    expect(prepareButton.hasAttribute('disabled')).toBe(true);
    const form = prepareButton.closest('form');
    if (!form) throw new Error('Das Feedbackformular wurde nicht gerendert.');
    fireEvent.submit(form);
    expect(screen.queryByRole('link', { name: 'Vorgefülltes GitHub-Issue öffnen' })).toBeNull();
    expect(screen.getByText(/Issues-Repository ist noch nicht konfiguriert/)).toBeTruthy();
  });

  it('returns no page for an unknown platform route', () => {
    const { container } = render(<PlatformPage path="/unknown" />);
    expect(container.firstChild).toBeNull();
  });
});
