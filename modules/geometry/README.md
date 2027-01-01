# ZenithMath — Geometrie & Analysis

Dieses Verzeichnis enthält das Geometrie- und Analysis-Modul von ZenithMath. Im gemeinsamen Projekt lässt sich das Modul über die ZenithMath-Modulauswahl neben Linearer Algebra und Stochastik & Datenanalyse öffnen; der Produktionsbuild bindet es unter `/geometry/` in dieselbe Webanwendung ein.

## Start

Für die integrierte Anwendung im Projektstamm:

```powershell
npm run dev
```

Die integrierte ZenithMath-Anwendung läuft unter `http://127.0.0.1:5191/`; Geometrie wird dort als Vite-Middleware über denselben Port ausgeliefert. Nur der separat gestartete Modul-Devserver (`npm run dev --workspace @zenithmath/geometry`) verwendet Port 5192.

## Desktop und Mobilgeräte

Ein portables Windows-Paket lässt sich mit `npm run desktop:portable` erstellen. Die ZIP-Datei liegt unter `release/`; nach dem Entpacken wird `ZenithMath.exe` gestartet. `npm run desktop:package` versucht zusätzlich, einen Windows-NSIS-Installer zu bauen. In der aktuellen Build-Umgebung endet dieser Schritt mit `spawn UNKNOWN`, daher ist der Installer nicht als erfolgreich verifiziert.

`npm run mobile:sync` baut die Weboberfläche und synchronisiert sie in die Capacitor-Projekte. Android- und iOS-Installationspakete müssen anschließend mit den jeweiligen nativen SDKs gebaut und auf Zielgeräten geprüft werden.

## Funktionen

- Bewegliche Punkte, abhängige Mittelpunkte, Strecken, Geraden, Kreise und Polygone
- Mittelpunktkonstruktionen aktualisieren sich beim Verschieben ihrer Ausgangspunkte und bleiben in gespeicherten Arbeitsflächen erhalten
- Abhängige Schnittpunkte für Gerade–Gerade, Gerade–Kreis und Kreis–Kreis; Tangentialfälle erzeugen einen Punkt
- Abhängige Parallelen und Senkrechte durch einen Durchgangspunkt
- Winkelmessung aus drei Punkten mit Scheitelpunkt, abhängiger Bogen und Gradzahl
- Regelmäßige Polygone mit einstellbarer Seitenzahl (3–32), dynamisch abhängig von Mittelpunkt und erstem Eckpunkt
- Längen- und Flächenmessungen, Objektliste, Rückgängig-Funktion und Konstruktion zurücksetzen
- Bis zu fünf editierbare Funktionen, Funktions-Presets und interaktive Parameter `a`
- Implizite Gleichungen `F(x,y) = G(x,y)` als numerisch abgetastete Konturen im gemeinsamen Koordinatensystem
- Parametrische Kurven `x(t), y(t)` mit einstellbarem t-Intervall, Parameter `a`, lokaler Speicherung, Teilen und SVG-Export
- Sicherer Parser für Potenzen, Klammern, implizite Multiplikation, Konstanten und gebräuchliche Funktionen
- Gemeinsame, quadratisch skalierte Zeichenfläche für Geometrie und Graphen mit Zoom und Verschieben
- Numerische Ableitung, Simpson-Integration und näherungsweise Nullstellensuche
- Graphing-Trace mit Live-Koordinaten und numerische Schnittpunkte zwischen sichtbaren Funktionsgraphen
- Leere 2D-Startfläche ohne voreingetragene Konstruktionen oder Graphen; vorhandene gespeicherte Arbeitsflächen bleiben ladbar
- Konstruktion und Graphing haben getrennte Leeren-Aktionen; Leeren speichert den gelöschten Zustand lokal, während Ansichts-Zurücksetzen Zeichnungen erhält
- Wertetabelle, CSV- und SVG-Export, Teilen per Link und lokale Speicherung
- Separater 3D-Flächenplot mit drehbarer Perspektive und sicherem Ausdrucksparser
- 3D-Punkte und Vektoren mit Koordinateneingabe, Sichtbarkeit, lokaler Speicherung und gemeinsamer Perspektivprojektion
- Vektorrechnung mit Addition, Subtraktion, Skalarprodukt, Kreuzprodukt, Betrag und Einheitsvektor
- Ebenengleichungen aus drei Punkten in Koordinatenform und über Normalenvektor
- 3D-Linien und Ebenen auf vorhandenen Punkten, mit Sichtbarkeit, Persistenz und Löschkaskaden
- 3D-Quader/Würfel, Pyramide und Prisma mit abhängigen Flächen/Kanten, Sichtbarkeit, Persistenz und Löschkaskaden
- Freie Gerade durch Stützpunkt und Richtungsvektor sowie Ebenen aus linearen Koordinatengleichungen; sichere Eingabe akzeptiert lineare x/y/z-Terme
- Kugel–Kugel-, koplanare Kreis–Kreis- und Ebene–Körper-Schnitte; Kreisschnittpunkte und Schnittpolygone werden berechnet
- Freie 3D-Polygone aus vorhandenen Punkten mit gerader Extrusion zu geschlossenen Polyedern, Netzflächen und Volumenmessung
- Drei synchronisierte orthogonale XY/XZ/YZ-Projektionen, drehbare Perspektive und separate zweidimensionale Polyederschnittansicht
- Vollständiges 3D-Undo/Redo für Konstruktionen, Bearbeitung, Sichtbarkeit und Löschkaskaden (bis 50 Schritte; Ctrl+Z / Ctrl+Shift+Z)
- Lokaler 3D-Dokumentimport/-export als GeoLab-JSON und Polyeder-/Körperexport als Wavefront-OBJ
- CAS-Verknüpfung zum Lösen des x-Achsenabschnitts einer gewählten Ebene
- CAS mit linearer/quadratischer Gleichungslösung, Sammlung gleichartiger polynomialer Terme und Ausmultiplizieren bis Grad 8, symbolischer Ableitung und Stammfunktion, numerischer Ableitung, bestimmtem Simpson-Integral, Taylorpolynom bis Ordnung 8 und einstellbarem Suchintervall für Nullstellen
- Tabellenkalkulation mit Zellbezügen, Bereichsfunktionen, Zirkelbezugserkennung und CSV-Export
- Befehlsleiste mit Ctrl/Cmd + K für schnellen Modulwechsel, Speichern, Teilen und Projektexport
- Sichere GLJS-Skriptsprache mit Variablen, begrenzten Schleifen, Arrays, Matrizen und reproduzierbaren Ausgaben
- Lokaler Skriptverlauf in der Seitenleiste mit Wiedervorlage von Ergebnissen, Einzellöschen und per Tastatur änderbarer Reihenfolge
- Matrixoperationen, lineare Systeme, Polynomregression, FFT und normierte Vektoren
- Eigenwerte symmetrischer Matrizen, Pseudoinverse, Konditionsdiagnostik und Monte-Carlo
- CAS-Grenzwerte und Polynomfaktorisierung
- Mehrdimensionale CAS-Auswertung mit Gradient, Hesse-Matrix und Jacobi-Matrix aus symbolischen partiellen Ableitungen sowie bestimmten Mehrfachintegralen per tensorproduktierter Simpson-Näherung
- Eigenwerte symmetrischer Matrizen, Pseudoinverse, Konditionsdiagnostik und beschränkte Einminimalisierung
- Monte-Carlo, Bildfaltung, gleitende Mittelwerte, AR(1)-Prognosen und neuronale Vorwärtsnetze
- CSR-Sparse-Matrizen mit Matrix-Vektor-Produkt, Dense-Konvertierung und konjugiertem Gradientenverfahren für symmetrische positiv definite Systeme
- Parallele dichte Matrixmultiplikation über CPU-Web-Worker und WebGPU mit lokalem Laufzeitvergleich zur seriellen Rechnung
- Beschränkte gemischt-ganzzahlige lineare Optimierung für kleine Modelle mit kontinuierlichen und ganzzahligen Variablen
- Skalare und gekoppelte ODE-Integration mit festem RK4, adaptivem Dormand-Prince 4(5) und implizitem Backward Euler
- ODE-Systeme bis zehn Zustandsvariablen mit anpassbaren Fehlertoleranzen beim adaptiven Verfahren und sichtbarer Begrenzung auf eine Million gespeicherte Werte
- 1D- und 2D-Wärmeleitungsgleichungen mit explizitem Euler, implizitem Backward Euler und Crank-Nicolson
- Implizite Wärmeleitung mit festen Randwerten, tridiagonalem 1D-Löser und konjugiertem Gradientenverfahren in 2D
- Binäre MATLAB-v5-`.mat`-Importe und -Exporte für reelle, dichte double-Matrizen; komprimierte MATLAB-v5-Eingabedateien werden unterstützt
- Echte GeoGebra-`.ggb`-Archive für freie Punkte und Funktionen; beim Export werden andere Geometrieobjekte ausdrücklich als ausgelassen gemeldet
- Weiterhin getrennte GeoLab-JSON-Austauschformate sowie Notebook-Exporte
- Versionierte GeoLab-Projektdateien mit Import und Export über die Befehlsleiste
- Installierbare, offlinefähige Produktoberfläche über Web App Manifest und Service Worker
- Lokaler Aufgabenpool mit Antwortprüfung, JSON-Import/-Export (idempotenter Zusammenführung), begrenztem Dateiumfang und Countdown-Trainingsmodus
- OIDC-Anmeldung mit PKCE für geteilte Kursräume; Lehrkraftrechte stammen aus konfigurierten `groups`-/`roles`-Claims
- Serverseitige Kursräume mit geteilten Aufgaben, geschützten Musterlösungen und lehrkraftbeschränkter Ergebnissicht
- Zeitbegrenzte Prüfungen mit serverseitig festgelegter Frist, einmaliger Einreichung pro Aufgabe und Ereignisprotokoll

Alle mathematischen Berechnungen laufen lokal im Browser. Die CAS-Funktionen kombinieren dokumentierte symbolische Regeln mit numerischen Näherungsverfahren. Nicht unterstützte symbolische Fälle werden als Fehler angezeigt. Bestimmte Integrale, numerische Ableitungen und Taylorentwicklungen sind Näherungen und keine exakten Zertifikate. Der Ausdrucksparser wertet keine JavaScript-Eingabe aus. Lokale Aufgaben, Tabellen und Arbeitsflächen bleiben lokal gespeichert; geteilte Kursräume und deren Prüfungsdaten werden separat auf dem Backend gespeichert.

Rationale-polynomiale Grenzwerte bis Grad 8 werden algebraisch über die Nullstellenordnung von Zähler und Nenner bestimmt, jedoch mit Gleitkommaarithmetik und ohne formalen Beweis. Nicht-rationale Grenzwerte verwenden weiterhin numerische Näherungen. Der GLJS-RK4-Löser integriert skalare Anfangswertprobleme als `oderk4(y0, "f(t,y)", t0, tf, steps)` und gibt Zeit-Zustand-Paare zurück. Gekoppelte Anfangswertprobleme verwenden `oderk4system([y0, y1], "f0(t,y0,y1); f1(t,y0,y1)", t0, tf, steps)`; der Verlauf enthält pro Zeile Zeit und danach alle Zustandskomponenten. Der adaptive Dormand-Prince-Löser 4(5) verwendet `oderk45(y0, "f(t,y)", t0, tf, relativeTolerance, absoluteTolerance, maxSteps)` beziehungsweise `oderk45system([y0, y1], "f0(t,y0,y1); f1(t,y0,y1)", t0, tf, relativeTolerance, absoluteTolerance, maxSteps)`. Die drei letzten Argumente sind optional; Standardwerte sind `1e-8`, `1e-10` und `100000`. Die zurückgegebenen Zeitpunkte entsprechen den akzeptierten adaptiven Schritten, und Integrationsrichtung kann auch rückwärts gewählt werden. Die Toleranzen steuern die lokale Fehlerabschätzung, sie sind kein globales Fehlerzertifikat. Für steife Systeme steht der implizite Backward-Euler-Löser `odebackward(y0, "f(t,y)", t0, tf, steps)` beziehungsweise `odebackwardsystem([y0, y1], "f0(t,y0,y1); f1(t,y0,y1)", t0, tf, steps)` zur Verfügung. Er verwendet pro Zeitschritt gedämpfte Newton-Iteration mit numerischer Jacobi-Matrix und meldet Nichtkonvergenz ausdrücklich. Backward Euler ist robust, aber nur erster Ordnung und benötigt feste Schritte; der Solver bietet keine lokale Fehlerschätzung oder Schrittweitensteuerung. `heat1d(u0, alpha, dx, dt, steps)` und `heat2d(u0, alpha, dx, dy, dt, steps)` verwenden explizites Vorwärts-Euler mit festen Randwerten. Sie verlangen `alpha*dt/dx² <= 0.5` beziehungsweise `alpha*dt*(1/dx² + 1/dy²) <= 0.5`. Für größere Zeitschritte bieten `heat1dimplicit(u0, alpha, dx, dt, steps)` und `heat2dimplicit(u0, alpha, dx, dy, dt, steps)` implizites Backward Euler. Die 1D-Systeme werden tridiagonal direkt gelöst, in 2D wird die positiv definite diskrete Gleichung iterativ mit konjugiertem Gradienten und begrenzter Iterationszahl gelöst. `heat1dcn(u0, alpha, dx, dt, steps)` und `heat2dcn(u0, alpha, dx, dy, dt, steps)` verwenden das zeitlich zentrierte Crank-Nicolson-Verfahren zweiter Ordnung und lösen ebenfalls pro Schritt ein lineares System. Die impliziten und Crank-Nicolson-Varianten haben keine explizite CFL-Stabilitätsgrenze, sind aber nicht frei von Diskretisierungsfehlern. Crank-Nicolson kann bei sehr großen Zeitschritten nichtphysikalische Vorzeichenwechsel zeigen; 2D-Nichtkonvergenz wird als Fehler ausgegeben. Der Sparse-Löser `cg(A, b, tolerance, maxIterations)` verwendet CSR-Daten und setzt eine symmetrische positiv definite Matrix voraus. Er prüft Symmetrie und numerischen Abbruch, ist aber keine externe oder formale SPD-Zertifizierung.

Die mehrdimensionale CAS-Oberfläche unterstützt ein bis drei Variablen aus x, y und z. Gradient, Hesse-Matrix und Jacobi-Matrix werden durch wiederholte symbolische Differentiation gebildet. Mehrfachintegrale verwenden tensorproduktierte zusammengesetzte Simpson-Regeln mit gerader Schrittzahl und höchstens einer Million Auswertungsstützstellen. Eine box-beschränkte lokale Minimierung verwendet projizierten Gradientenabstieg mit Armijo-Liniensuche und gibt Nichtkonvergenz sichtbar zurück. Sie zertifiziert keine globale Optimalität und setzt innerhalb des Suchbereichs unterstützte differenzierbare Ausdrücke voraus. Diese Resultate sind numerische Näherungen, keine Fehlerzertifikate; nicht unterstützte symbolische Ableitungen werden als Fehler gemeldet.

`milp(c, A, b, lower, upper, integerIndices)` minimiert `c·x` unter `A·x <= b` und endlichen unteren/oberen Schranken. Ganzzahlige Variablen werden vollständig über die angegebenen Schranken enumeriert; für die übrigen Variablen werden LP-Ecken geprüft. Der Solver ist auf 8 Variablen, 20 Nebenbedingungen, 10.000 ganzzahlige Belegungen und 250.000 LP-Ecken begrenzt. Er nutzt Gleitkommatoleranzen und ist kein Ersatz für einen industriellen Branch-and-Cut-Solver oder ein extern zertifiziertes Optimierungssystem. Die bisherige lokale SciPy-/LAPACK-Validierung deckt nur festgelegte Referenzfälle ab und ist kein umfassender Vergleich gegen MATLAB, Eigen oder weitere Plattformen.

Der Skriptbereich enthält einen Matrixbenchmark für serielle JavaScript-, CPU-Web-Worker- und WebGPU-Rechnungen. Er prüft die Resultate numerisch, weist Initialisierung/Aufwärmen getrennt aus und vergleicht den Median aus drei warmen Läufen. Ein optionaler JSON-Export speichert Eingabegröße, Messwerte, Browserkennung, logische Prozessorkerne und bekannte Abweichungsgrenzen lokal. Der Bericht wird nicht automatisch übertragen. Das misst nur die aktuelle Browser-/Gerätekonfiguration und ist kein Leistungsnachweis für andere Rechner. WebGPU ist optional; wenn der Browser oder Adapter fehlt, wird die GPU-Berechnung als nicht verfügbar gemeldet und nicht still durch CPU-Code ersetzt.

Der Skriptverlauf wird separat lokal im Browser gespeichert, umfasst höchstens 20 Einträge und kürzt gespeicherte Ausgaben bei Bedarf. Ein Verlaufseintrag lädt den Quelltext und die aufgezeichnete Ausgabe, führt das Skript aber nicht erneut aus.

### Dateikompatibilität

MATLAB-Dateien werden im binären MATLAB-v5-Format geschrieben und gelesen. Unterstützt sind endliche, reelle, dichte double-Matrizen mit zwei Dimensionen, insgesamt höchstens 1.000.000 Werte pro Datei und bis zu 100 Variablen. Komprimierte v5-Eingaben werden entpackt. MATLAB-v7.3/HDF5, Sparse- und komplexe Matrizen, Zellen, Strukturen und andere Typen werden nicht unterstützt. MATLAB-JSON ist weiterhin ein separates GeoLab-Austauschformat und keine MATLAB-Datei.

GeoGebra-`.ggb`-Archive werden als ZIP-Dateien gelesen und geschrieben. Unterstützt werden freie Punkte, Strecken, Geraden, Kreise, Polygone, Regelpolygone, Winkel, Mittelpunkte, Schnittpunkte sowie ausgewählte abhängige Geraden und einfache Funktionen. Regelpolygone bleiben geometrisch erhalten, ihre Erzeugungsabhängigkeit wird zu festen Punkten abgeflacht und angezeigt. Nicht unterstützte Konstruktionen werden beim Import gemeldet oder beim Export mit einer Fehlermeldung abgelehnt. Diese begrenzte Kompatibilität ist keine vollständige GeoGebra- oder MATLAB-Parität.

### OIDC und serverseitige Kursräume

Für aktivierte Kursraum-Anmeldung müssen `MATRIXPRO_OIDC_ISSUER`, `MATRIXPRO_OIDC_CLIENT_ID`, `MATRIXPRO_OIDC_REDIRECT_URI` und `MATRIXPRO_CLASSROOM_FRONTEND_URL` gesetzt sein. `MATRIXPRO_OIDC_REQUIRED=true` lässt das Backend bei fehlender oder unvollständiger Konfiguration nicht starten. `MATRIXPRO_OIDC_TEACHER_ROLE` bestimmt den Gruppen-/Rollenwert für Lehrkräfte (Standard `geolab-teachers`); andere angemeldete Konten erhalten die Lernendenrolle. Der ZenithMath-Origin muss in `MATRIXPRO_BACKEND_ALLOWED_ORIGINS` stehen. Produktions-Callback und Frontend müssen HTTPS verwenden. In Produktion erfordern geteilte GeoLab-Räume OIDC, Eigentümer laden weitere Konten über deren OIDC-Konto-ID (`sub`) ein. Weitere Details und Docker-Variablen stehen in der [Projektkonfiguration](../README.md#kursraeume-und-oidc).

Das Backend speichert Kursräume als JSON-Dateien unter `MATRIXPRO_CLASSROOM_STORE` und ist für einen einzelnen Prozess ausgelegt. Sitzungen sind In-Memory und werden bei einem Neustart beendet. Der Server kontrolliert Prüfungsfrist, Einreichungszeit, Einmaligkeit der Antworten und Ergebnissicht; das API-seitig anhängbare Ereignisprotokoll ist nicht kryptografisch manipulationsgeschützt. GeoLab überwacht weder Bildschirm noch Kamera und verhindert kein Schummeln mit externen Hilfsmitteln. Das ist keine zertifizierte oder beaufsichtigte Prüfungsumgebung.

## Grenzen der 3D-Ansicht

Der 3D-Arbeitsbereich enthält acht Schnellstartvorlagen für Achsen, Quader, Kugeln, Zylinder, Schnitte, Vektoren, NURBS-Flächen und kombinierte Demos. Vorlagen können vollständig rückgängig gemacht und per Arbeitsflächenleeren entfernt werden.

Der interaktive 3D-Viewport wird lokal mit Three.js und WebGL gerendert; bei fehlendem oder verlorenem WebGL-Kontext steht ein Canvas-Fallback bereit. Orthogonale Projektionen und die 2D-Schnittansicht bleiben Canvas-Ansichten. Die Engine unterstützt Raycasting, Einrasten, Objekt-Auswahl, Schatten, parametrisierte Bezier- und NURBS-Flächen, Mesh-Booleans sowie STL-, PLY- und GLB/GLTF-Import oder -Export. Makros, lokale Versionsstände und serverbasierte GeoLab-Räume sind verfügbar. Räume verwenden Eigentümer-, Bearbeiter- und Betrachterrollen sowie zeitlich begrenzte Objekt-Sperren. Analytische Kugelschnitte verwenden maßstabsabhängige Fließkommatoleranzen, keine exakte rationale Arithmetik. Zylinder, Kegel und Kugeln werden für allgemeine Netzoperationen weiterhin polygonal angenähert. Volumenmessungen akzeptieren nur geschlossene, konsistent orientierte Polyedernetze.
