# Sicherheit und Offenlegung

## Berichtsweg

Sicherheitsprobleme bitte privat an den Projektbetreiber melden. Öffentliche Issues dürfen keine vertraulichen Daten oder aktiv ausnutzbare Details enthalten.

## Implementierte Schutzmaßnahmen

- Rollenbeschränkte Kursräume und serverseitige Prüfungszeiten
- PKCE- und CSRF-Prüfung für OIDC-Sitzungen
- Same-Origin-Härtung mit erlaubten Backend-Origins
- Security-Header für Browserantworten
- Rate Limits für Verifikation, Kursräume und Audit
- Ed25519-signierte Auditdatensätze
- Skriptinterpreter ohne JavaScript-Eval und ohne Dateizugriff
- Größen- und Befehlsgrenzen für Skripte und Projektdateien

## Nicht behauptete Zertifizierungen

Das Projekt besitzt keine behauptete ISO-27001-, SOC-2-, WCAG-, DSGVO-Zertifizierung oder Sicherheitszulassung. Audit-, Prüfungs- und Datenschutzfunktionen erfordern eine externe Prüfung und produktbezogene Konfiguration.
