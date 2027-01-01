import { useState, type ReactNode, type SyntheticEvent } from 'react';
import { appPath } from '../appPaths';

function PageIntro({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return (
    <header className="zm-page-intro">
      <p className="zm-eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p>{children}</p>
    </header>
  );
}

function DemoNotice() {
  return (
    <aside className="zm-demo-notice" role="note">
      <strong>Demoentwurf, nicht rechtsverbindlich.</strong>
      <span>Die Angaben sind Beispieldaten. Vor einer öffentlichen Bereitstellung müssen sie durch echte Anbieter- und Verarbeitungsangaben ersetzt und rechtlich geprüft werden.</span>
    </aside>
  );
}

export function HelpPage() {
  return (
    <div className="zm-support-page zm-help-page">
      <PageIntro eyebrow="HILFE & EINSTIEG" title="Schnell loslegen">
        Wähle einen Arbeitsraum und starte mit einer Beispielaufgabe. Die Rechenmodule laufen direkt in dieser App.
      </PageIntro>
      <section className="zm-page-section" aria-labelledby="help-start-title">
        <h2 id="help-start-title">In drei Schritten</h2>
        <ol className="zm-onboarding-list">
          <li><strong>Modul wählen.</strong> Öffne Lineare Algebra, Geometrie & Analysis, Stochastik, Zahlentheorie oder Vektorgeometrie.</li>
          <li><strong>Werte eingeben.</strong> Die Eingabefelder nennen das erwartete Format. In den neuen Modulen trennst du Vektorkoordinaten mit Semikolon.</li>
          <li><strong>Berechnung starten.</strong> Ergebnisse erscheinen direkt im jeweiligen Arbeitsbereich. Prüfe bei wichtigen Aufgaben auch die Eingaben und Randbedingungen.</li>
        </ol>
      </section>
      <section className="zm-page-section" aria-labelledby="help-modules-title">
        <h2 id="help-modules-title">Arbeitsräume</h2>
        <div className="zm-help-links">
          <a href={appPath('/modules/matrices')}><strong>Lineare Algebra</strong><span>Matrizen, lineare Gleichungssysteme und Verifikation</span></a>
          <a href={appPath('/modules/geometry')}><strong>Geometrie & Analysis</strong><span>Konstruktionen, Graphen, CAS und Tabellen</span></a>
          <a href={appPath('/modules/statistics')}><strong>Stochastik & Datenanalyse</strong><span>Deskription, Verteilungen, Inferenz und Regression</span></a>
          <a href={appPath('/modules/number-theory')}><strong>Zahlentheorie</strong><span>ggT/kgV, Primzahlen, Faktorisierung, Modulo und Sieb</span></a>
          <a href={appPath('/modules/vector-geometry')}><strong>Vektorgeometrie</strong><span>Vektorrechnung, Geraden und Ebenen im 3D-Raum</span></a>
        </div>
      </section>
      <section className="zm-page-section" aria-labelledby="help-data-title">
        <h2 id="help-data-title">Daten und Genauigkeit</h2>
        <p>Die neuen Zahlentheorie- und Vektorgeometrie-Berechnungen laufen lokal im Browser. Andere Arbeitsräume können lokale Speicherung oder gleich-origin Backend-Funktionen nutzen. Gleitkommarechnungen haben endliche Genauigkeit, und Resultate ersetzen keine unabhängige Prüfung für sicherheitskritische Aufgaben.</p>
        <p>Ein Fehler oder eine Idee? Nutze den <a href={appPath('/feedback')}>Feedbackbereich</a>. Öffentliche Issue-Berichte dürfen keine Zugangsdaten, personenbezogenen oder vertraulichen Inhalte enthalten.</p>
      </section>
    </div>
  );
}

export function ImprintPage() {
  return (
    <>
      <PageIntro eyebrow="RECHTLICHE INFORMATION" title="Impressum">
        Beispieldaten für die lokale Demooberfläche.
      </PageIntro>
      <DemoNotice />
      <section className="zm-page-section">
        <h2>Anbieter</h2>
        <address className="zm-legal-address">
          ZenithMath Demo<br />
          Musterstraße 1<br />
          12345 Musterstadt<br />
          Deutschland
        </address>
      </section>
      <section className="zm-page-section">
        <h2>Kontakt</h2>
        <p>E-Mail: <a href="mailto:kontakt@example.invalid">kontakt@example.invalid</a></p>
        <p>Verantwortliche Person: Max Mustermann (Demobeispiel)</p>
      </section>
      <section className="zm-page-section">
        <h2>Hinweis</h2>
        <p>Dieser Mustertext ist kein vollständiges Impressum und keine Rechtsberatung. Die Demoangaben sind fiktiv und dürfen nicht als echte Anbieterkennzeichnung verwendet werden.</p>
      </section>
    </>
  );
}

export function PrivacyPage() {
  return (
    <>
      <PageIntro eyebrow="RECHTLICHE INFORMATION" title="Datenschutzhinweise">
        Transparenter Demoentwurf mit den im Projekt sichtbaren Datenflüssen.
      </PageIntro>
      <DemoNotice />
      <section className="zm-page-section">
        <h2>Verantwortliche Stelle</h2>
        <p>ZenithMath Demo, Musterstraße 1, 12345 Musterstadt, Deutschland. Kontakt: <a href="mailto:datenschutz@example.invalid">datenschutz@example.invalid</a>.</p>
      </section>
      <section className="zm-page-section">
        <h2>Lokale Speicherung</h2>
        <p>Einige Arbeitsräume speichern Einstellungen und Arbeitsstände im lokalen Browserspeicher auf dem verwendeten Gerät. Dazu können eingegebene Matrizen- oder Statistikdaten gehören. Die neuen Zahlentheorie- und Vektorgeometrie-Rechner speichern keine Eingaben.</p>
      </section>
      <section className="zm-page-section">
        <h2>Serverfunktionen</h2>
        <p>Die Anwendung kann gleich-origin Backend-Endpunkte für numerische Verifikation und optionale Kursraumfunktionen aufrufen. Bei aktivierten Anmelde- oder Freigabefunktionen können zusätzliche Konto- und Kursdaten verarbeitet werden. Welche Funktionen aktiv sind, hängt von der jeweiligen Bereitstellung ab.</p>
      </section>
      <section className="zm-page-section">
        <h2>Feedback und externe Dienste</h2>
        <p>Der Feedbackbericht wird zunächst im Browser vorbereitet und kann lokal heruntergeladen werden. Wenn ein GitHub-Issues-Ziel konfiguriert ist, wird der Bericht erst nach dem Öffnen des Issue-Links an GitHub übergeben. Issues in einem öffentlichen Repository sind öffentlich sichtbar.</p>
      </section>
      <section className="zm-page-section">
        <h2>Vor einer Veröffentlichung zu ergänzen</h2>
        <p>Dieser Demoentwurf enthält keine verbindlichen Angaben zu Hosting-Anbietern, Serverprotokollen, Aufbewahrungsfristen, Empfängern, Rechtsgrundlagen oder Betroffenenrechten. Diese Angaben müssen für die konkrete Bereitstellung ergänzt und geprüft werden. Der Text ist keine Rechtsberatung.</p>
      </section>
    </>
  );
}

function configuredIssuesUrl(): URL | null {
  const configured = import.meta.env.VITE_GITHUB_ISSUES_URL?.trim();
  if (!configured) return null;
  try {
    const url = new URL(configured);
    if (
      url.protocol !== 'https:'
      || url.hostname !== 'github.com'
      || !/^\/[^/]+\/[^/]+\/issues(?:\/new)?\/?$/.test(url.pathname)
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

function buildIssueLink(baseUrl: URL, title: string, description: string, steps: string): string {
  const url = new URL(baseUrl);
  const body = [
    '## Beschreibung',
    description.trim(),
    '',
    '## Schritte zur Reproduktion',
    steps.trim() || 'Nicht angegeben',
    '',
    `## Bereich\n${window.location.pathname}`,
  ].join('\n');
  url.searchParams.set('title', title.trim());
  url.searchParams.set('body', body);
  return url.toString();
}

function buildLocalReport(title: string, description: string, steps: string): string {
  return [
    `# ${title.trim() || 'Feedback zu ZenithMath'}`,
    '',
    '## Beschreibung',
    description.trim() || 'Noch nicht angegeben.',
    '',
    '## Schritte zur Reproduktion',
    steps.trim() || 'Nicht angegeben.',
    '',
    `## Bereich\n${window.location.pathname}`,
    '',
  ].join('\n');
}

export function FeedbackPage() {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [steps, setSteps] = useState('');
  const [preparedLink, setPreparedLink] = useState('');
  const issueBaseUrl = configuredIssuesUrl();
  const localReport = buildLocalReport(title, description, steps);

  function prepareIssue(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!issueBaseUrl) return;
    setPreparedLink(buildIssueLink(issueBaseUrl, title, description, steps));
  }

  return (
    <div className="zm-support-page zm-feedback-page">
      <PageIntro eyebrow="FEEDBACK" title="Fehler melden oder Idee teilen">
        Beschreibe, was passiert ist und was du erwartet hast. Dein Bericht wird nicht automatisch übertragen.
      </PageIntro>
      <section className="zm-feedback-warning" role="note">
        <strong>Keine vertraulichen Daten eintragen.</strong>
        <span>GitHub-Issues sind öffentlich, wenn das Repository öffentlich ist. Teile dort keine personenbezogenen Daten, Zugangsdaten oder privaten Arbeitsinhalte.</span>
      </section>
      <div className="zm-feedback-layout">
        <form className="zm-feedback-form" aria-labelledby="feedback-form-title" onSubmit={prepareIssue}>
          <h2 id="feedback-form-title">Berichtdetails</h2>
          <label>
            Titel
            <input required maxLength={120} value={title} onChange={(event) => {
              setTitle(event.target.value);
              setPreparedLink('');
            }} placeholder="Kurze Zusammenfassung" />
          </label>
          <label>
            Beschreibung
            <textarea required rows={6} value={description} onChange={(event) => {
              setDescription(event.target.value);
              setPreparedLink('');
            }} placeholder="Was ist passiert, und was hast du erwartet?" />
          </label>
          <label>
            Reproduktionsschritte (optional)
            <textarea rows={4} value={steps} onChange={(event) => {
              setSteps(event.target.value);
              setPreparedLink('');
            }} placeholder={'1. Modul öffnen\n2. Werte eingeben\n3. Berechnung starten'} />
          </label>
          <div className="zm-feedback-actions">
            <button className="zm-action-button" type="submit" disabled={!issueBaseUrl}>
              GitHub-Issue vorbereiten
            </button>
            <a
              className="zm-secondary-button"
              href={`data:text/plain;charset=utf-8,${encodeURIComponent(localReport)}`}
              download="zenithmath-feedback.txt"
            >
              Bericht lokal herunterladen
            </a>
          </div>
          {!issueBaseUrl && (
            <p className="zm-feedback-status" role="status">
              Das Issues-Repository ist noch nicht konfiguriert. Bis dahin kannst du den Bericht lokal herunterladen.
            </p>
          )}
          {preparedLink && (
            <p className="zm-feedback-status" role="status">
              <a href={preparedLink} target="_blank" rel="noopener noreferrer">Vorgefülltes GitHub-Issue öffnen</a>
              <span> Erst beim Öffnen wird der Text an GitHub übergeben.</span>
            </p>
          )}
        </form>
        <aside className="zm-feedback-guidance" aria-labelledby="feedback-guidance-title">
          <h2 id="feedback-guidance-title">Was passiert mit deinem Bericht?</h2>
          <ol>
            <li><strong>Bleibt zunächst hier.</strong> Deine Eingaben werden im Browser zu einem Bericht zusammengestellt.</li>
            <li><strong>Du entscheidest.</strong> Lade den Bericht herunter oder öffne den vorbereiteten GitHub-Entwurf selbst.</li>
            <li><strong>Öffentliche Issues.</strong> Ein GitHub-Bericht wird erst nach deiner Bestätigung auf GitHub sichtbar.</li>
          </ol>
        </aside>
      </div>
    </div>
  );
}

export function PlatformPage({ path }: { path: string }) {
  switch (path) {
    case '/hilfe':
      return <HelpPage />;
    case '/feedback':
      return <FeedbackPage />;
    case '/impressum':
      return <ImprintPage />;
    case '/datenschutz':
      return <PrivacyPage />;
    default:
      return null;
  }
}
