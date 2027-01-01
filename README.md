<div align="center">

<img src="./public/zenithmath.svg" width="72" height="72" alt="ZenithMath">

# ZenithMath

**Ein gemeinsamer Mathematik-Workspace für lineare Algebra, Geometrie, Analysis und Datenanalyse.**

[![React 19](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript 7](https://img.shields.io/badge/TypeScript-7.1-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Node.js 26](https://img.shields.io/badge/Node.js-26-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![CI](https://github.com/wm87/zenithmath/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/wm87/zenithmath/actions/workflows/ci.yml)

</div>

ZenithMath bündelt fünf mathematische Arbeitsräume in einer responsiven Webanwendung. Die Module teilen sich Navigation, Designsystem und Ursprung. Im Entwicklungsbetrieb werden Oberfläche und Backend über einen Port bereitgestellt.

> [!IMPORTANT]
> ZenithMath ist ein unabhängiges Entwicklungsprojekt. Es ist weder eine zertifizierte wissenschaftliche Rechenumgebung noch eine geprüfte Industrie-, Medizin- oder Behördensoftware. Die Rechtstexte sind Demoentwürfe mit fiktiven Angaben.

**Projekt:** [wm87/zenithmath](https://github.com/wm87/zenithmath) · **Live-Demo:** [GitHub Pages](https://wm87.github.io/zenithmath/) · **Lizenz:** derzeit keine Lizenzdatei · **Sprache der Oberfläche:** Deutsch

## Inhalt

- [Arbeitsräume](#arbeitsräume)
- [Schnellstart](#schnellstart)
- [Docker-Betrieb](#docker-betrieb)
- [Architektur](#architektur)
- [Backend und Konfiguration](#backend-und-konfiguration)
- [Entwicklung und Qualität](#entwicklung-und-qualität)
- [Sicherheit und Grenzen](#sicherheit-und-grenzen)
- [Projektstruktur](#projektstruktur)
- [Lizenz](#lizenz)

## Arbeitsräume

| Arbeitsraum | Funktionen |
|---|---|
| **Lineare Algebra** | Matrizen, Determinanten, Inverse, Zerlegungen, lineare Gleichungssysteme, Least Squares, SVD, Pseudoinverse und numerische Diagnostik |
| **Geometrie und Analysis** | 2D- und 3D-Konstruktionen, Graphing, CAS, Tabellen, Skripte und GeoLab-Kursräume |
| **Stochastik und Datenanalyse** | Deskriptive Statistik, Verteilungen, Konfidenzintervalle, Regression, ANOVA, Tests und Diagramme |
| **Zahlentheorie** | ggT, kgV, Modulo, Primzahltest, Primfaktorzerlegung und Primzahlsieb |
| **Vektorgeometrie** | Vektorrechnung, Skalar- und Kreuzprodukt, Winkel, Lagebeziehungen von Geraden sowie Schnitt von Gerade und Ebene |

Die Module sind über dieselbe Hauptnavigation erreichbar. Hilfe, Feedback, Impressum und Datenschutz sind ebenfalls Teil der Plattform. GitHub-Feedback kann optional mit `VITE_GITHUB_ISSUES_URL` aktiviert werden; ohne diese Einstellung bleibt der lokale Feedback-Export verfügbar.

### Numerische Aussagen

Die Anwendung unterscheidet berechnete Näherungen, Residuen, Konditionsdiagnostik und begrenzte Verifikationsverfahren. Eine erfolgreiche Berechnung ist keine allgemeine Genauigkeits- oder Korrektheitsgarantie. Matrixoperationen verwenden IEEE-754-Gleitkommaarithmetik; Zahlentheorie arbeitet für Ganzzahlen exakt innerhalb der jeweiligen Eingabegrenzen.

Die Zahlentheorie begrenzt Primzahltest und Faktorisierung auf `|n| ≤ 10¹²`; das Sieb akzeptiert Grenzen bis 100.000. Vektorkoordinaten müssen endlich sein und dürfen betragsmäßig `10⁵⁰` nicht überschreiten. Weitere Einordnungen und Referenztests stehen in [VALIDATION.md](./VALIDATION.md).

## Schnellstart

### Verifizierte Umgebung

- Node.js 26.x und npm 12.x
- Für Browser-E2E-Tests zusätzlich Chromium aus Playwright
- Optional Docker Desktop mit Docker Compose v2

Andere Node.js- und npm-Versionen sind in diesem Projektstand nicht systematisch geprüft.

### Lokal starten

```bash
git clone https://github.com/wm87/zenithmath.git
cd zenithmath
npm ci
npm run dev
```

Die Anwendung ist unter <http://127.0.0.1:5191/> erreichbar. Der integrierte Entwicklungsserver bedient Plattform, Geometrie, Statistik und Backend-API über denselben Origin und Port. `MATRIXPRO_HOST` und `MATRIXPRO_PORT` können den lokalen Bindepunkt anpassen.

Die Feedbackseite kann GitHub-Issues verwenden, wenn eine lokale `.env.local` mit einer gültigen GitHub-Issue-URL eingerichtet ist:

```powershell
Copy-Item .env.example .env.local
```

Vite liest `.env.local` beim Start des Entwicklungsservers. Die Datei wird nicht eingecheckt.

## Docker-Betrieb

```bash
docker compose up --build
```

Danach ist die Webanwendung über <http://127.0.0.1:5187/> erreichbar. Nur der Frontend-Port wird am Host veröffentlicht. Das Backend bleibt im Compose-Netzwerk erreichbar und wird über denselben öffentlichen Origin angesprochen.

Der Frontend-Container liefert Brotli-komprimierte Assets mit Gzip-Fallback aus. Der Standard-Bindepunkt ist Loopback. Für eine öffentliche Bereitstellung gehört ein TLS-Reverse-Proxy vor den Dienst; das Frontend-Image terminiert selbst kein TLS.

```bash
docker compose down
```

Persistente Volumes enthalten unter anderem Audit-Schlüssel, Audit-Log und gespeicherte Kursräume. `docker compose down -v` löscht diese Daten unwiderruflich. Vor dem Löschen müssen benötigte Daten gesichert und die Wiederherstellung geprüft werden.

## GitHub Pages

Die [öffentliche Demo](https://wm87.github.io/zenithmath/) wird als statische Webanwendung aus `main` veröffentlicht. GitHub Pages führt das Node.js-Backend nicht aus. Daher sind serverseitige Verifikation, Audit-Endpunkte sowie geteilte GeoLab-Kursräume und OIDC-Anmeldung in der Pages-Demo nicht verfügbar. Für diese Funktionen lokal oder mit Docker starten.

## Architektur

```mermaid
flowchart LR
    U[Browser] --> W[ZenithMath-Weboberfläche]
    W --> M[Mathematikmodule]
    W -->|same-origin /api| B[Node.js-Backend]
    B --> V[Numerische Verifikation]
    B --> A[Audit und persistente Kursräume]
    D[Docker-Reverse-Proxy] --> W
```

- **Frontend:** React 19, TypeScript und Vite. Der Hauptclient und eingebettete Module werden in der Entwicklung durch einen integrierten HTTP-Server bereitgestellt.
- **Styling:** gemeinsames Designsystem mit Tailwind CSS 4 im Hauptclient.
- **Backend:** Node.js-HTTP-Server für Verifikationsendpunkte, Audit-Funktionen und GeoLab-Kursräume. Es wird keine SQL-Datenbank vorausgesetzt.
- **Persistenz:** Docker-Volumes für Backend-Schlüssel, Audit-Log und Kursraumdaten. Der dateibasierte Kursraumspeicher ist für einen einzelnen Backend-Prozess ausgelegt.
- **Betrieb:** Docker Compose mit internem Backend-Port und einem veröffentlichten Frontend-Port. Assets werden für den Produktionsbetrieb komprimiert.

## Backend und Konfiguration

Das Backend stellt unter anderem folgende same-origin-Endpunkte bereit:

| Methode | Endpunkt | Zweck |
|---|---|---|
| `GET` | `/health` | Healthcheck |
| `GET` | `/api/audit/public-key` | Öffentlichen Audit-Schlüssel abrufen |
| `POST` | `/api/verify/input-forward` | Eingabeunsicherheit in einer Vorwärtsschranke berücksichtigen |
| `POST` | `/api/verify/exact-forward` | Rationale Referenzschranke berechnen |
| `POST` | `/api/audit/sign` | Audit-Record hashen und signieren |
| `POST` | `/api/audit/verify` | Audit-Record und Signatur prüfen |
| `/api/classrooms/...` | `GET` / `POST` | Rollenbasierte GeoLab-Kursräume |

### OIDC für Kursräume

OIDC ist für geteilte Kursräume optional konfigurierbar. In Produktion müssen Issuer, Callback und Frontend HTTPS verwenden. Ein Client-Secret gehört in eine externe Secret-Verwaltung oder in eine zugriffsgeschützte Datei, niemals in Git.

Wichtige Umgebungsvariablen sind:

```text
MATRIXPRO_OIDC_ISSUER
MATRIXPRO_OIDC_CLIENT_ID
MATRIXPRO_OIDC_CLIENT_SECRET_FILE
MATRIXPRO_OIDC_REDIRECT_URI
MATRIXPRO_OIDC_TEACHER_ROLE
MATRIXPRO_BACKEND_ALLOWED_ORIGINS
MATRIXPRO_OIDC_REQUIRED
```

Für Docker Compose ist [docker-compose.oidc-secrets.yml](./docker-compose.oidc-secrets.yml) als optionale Secret-Datei-Erweiterung vorhanden. Eine Anleitung für Anmeldung, Rollen, Speicherorte und Betriebsgrenzen steht in diesem Abschnitt und in den Compose-Dateien. Die Anwendung bietet keine Fernaufsicht und kann externe Hilfsmittel oder Manipulationen auf einem Lernendengerät nicht zuverlässig verhindern.

### Numerische Verifikation und Audit

Das Backend kann bestimmte Matrixergebnisse mit Intervall- und rationalen Verfahren prüfen. Audit-Records verwenden SHA-256 für Integrität und Ed25519 für Signaturen. Der private Schlüssel wird lokal beziehungsweise im Docker-Volume verwaltet und darf nicht veröffentlicht werden. Die signierten Records sind keine unabhängige Zertifizierung der gesamten Anwendung.

## Entwicklung und Qualität

```bash
npm ci
npm run dev
```

Alle zentralen Prüfungen:

```bash
npm run ci
```

Der CI-Befehl umfasst TypeScript-Prüfung, ESLint, Vitest mit Coverage-Grenzen, Backend- und Modultests, Produktionsbuild sowie Playwright-E2E-Tests.

Einzelne Prüfungen:

```bash
npm run typecheck
npm run lint
npm run test:coverage
npm run backend:test
npm run test:e2e
npm run build
```

Für Playwright kann Chromium einmalig installiert werden:

```bash
npx playwright install chromium
```

Der optionale SciPy-/LAPACK-Quervergleich benötigt Python 3, NumPy und SciPy:

```bash
npm run validate:scipy
```

Der Vergleich deckt dokumentierte Referenzfälle ab. Er ersetzt keine vollständige Prüfung aller Algorithmen, Zielplattformen oder Randbedingungen.

## Sicherheit und Grenzen

- Geheimnisse, private Audit-Schlüssel und lokale Audit-Logs gehören nicht in das öffentliche Repository. `.gitignore` schließt diese Dateien und generierte Build-Ausgaben aus.
- Importierte Geometrieskripte laufen in einer begrenzten Anwendungssprache, nicht über JavaScript-`eval` und ohne Dateisystemzugriff.
- Backend-Endpunkte verwenden Origin-Prüfungen und Größenbegrenzungen. OIDC, TLS, Secret-Verwaltung, Backups, Monitoring und Zugriffskontrolle müssen für den tatsächlichen Betrieb passend konfiguriert werden.
- Impressum und Datenschutz in der Webanwendung sind fiktive Demoentwürfe. Vor einem realen Einsatz müssen sie ersetzt und rechtlich geprüft werden.
- Native Desktop- und Mobile-Projekte sind vorhanden, aber Builds und Gerätetests für alle Zielplattformen sind noch nicht vollständig verifiziert.
- Es gibt keine behauptete ISO-, SOC-, WCAG-, Datenschutz- oder numerische Produktzertifizierung und keine unabhängige Penetrationsprüfung.

Sicherheitsprobleme bitte nicht als öffentliches Issue mit vertraulichen Daten oder aktiv ausnutzbaren Details melden. Hinweise zum privaten Berichtsweg stehen in [SECURITY.md](./SECURITY.md).

## Projektstruktur

```text
src/                         Plattform-Shell, Navigation und Plattformseiten
modules/matrices/             Lineare Algebra und Matrixberechnungen
modules/geometry/             Geometrie, Analysis und GeoLab
modules/statistics/            Statistik-Engine und Oberfläche
src/modules/number-theory/     Zahlentheorie
src/modules/vector-geometry/   Vektorgeometrie
backend/                      Verifikation, Audit und Kursraum-API
e2e/                           Playwright-Browserprüfungen
scripts/                       Entwicklungs- und Validierungsskripte
```

## Lizenz

Dieses Repository enthält derzeit keine `LICENSE`-Datei. Die öffentliche Sichtbarkeit auf GitHub gewährt keine zusätzliche Erlaubnis, den Quelltext weiterzuverwenden, zu verbreiten oder kommerziell einzusetzen. Vor einer Weiterverwendung ist eine Lizenzentscheidung des Rechteinhabers erforderlich.
