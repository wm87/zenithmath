# Numerische Validierung

## Aktueller Zustand

Die numerischen Module enthalten lokale Referenztests für lineare Algebra, Verteilungen, Regression, Signifikanzverfahren, Matrixoperationen und Skripte.

Der 3D-Geometriekern prüft Eingaben auf endliche Koordinaten, normalisiert Richtungsvektoren vor Abstands- und Winkelberechnungen und skaliert Ebenengleichungen vor der Schnittberechnung. Degenerierte Geraden und Nullnormalen werden zurückgewiesen. Diese Maßnahmen reduzieren skalierungsabhängige Fehler, sind aber weiterhin IEEE-754-Gleitkommarechnung und keine exakte oder formale geometrische Verifikation.

## Lokaler SciPy-/LAPACK-Vergleich

Ein reproduzierbarer, optionaler Vergleich steht mit `npm run validate:scipy` bereit. Er benötigt Python 3, NumPy und SciPy und protokolliert deren installierte Versionen. Die festen Eingaben stehen in `scripts/scipy-reference-cases.json`; SciPy berechnet die Referenzen zur Laufzeit. Getestet werden MatrixPro-Determinante, Inverse, direktes Lösen, Least Squares über LAPACK `gelsd`, einseitige Jacobi-SVD gegen LAPACK `gesdd`, Pseudoinverse und Cholesky, GeoLab-CG, 1D-Wärmeleitung und ein kleines MILP gegen SciPy `optimize.milp` sowie Statistik-Kennzahlen, Quartile, Einstichproben-t-Test, Welch-t-Statistik, Normalquantil und Binomialverteilung.

Die Toleranzen sind im Vergleichsskript festgelegt und die Validierung schlägt bei fehlenden Python-Abhängigkeiten oder Abweichungen fehl. Das ist eine lokale Teilvalidierung auf der gerade installierten SciPy-/LAPACK-Plattform. Sie deckt weder alle Eingabefälle noch MATLAB, Eigen oder weitere Hardware ab und ersetzt keine unabhängige Zertifizierung.

## Verbindliche Validierungsrichtlinie

Vor produktiver wissenschaftlicher Nutzung müssen zentrale Ergebnisse unabhängig gegen etablierte Laufzeiten geprüft werden. Dazu gehören MATLAB, Octave, R, SciPy, Eigen und LAPACK.

Für jede veröffentlichte Rechenregel sind mindestens festzuhalten:

- Referenzimplementierung
- Plattform und Version
- Eingabedaten
- Sollwerte und Toleranzen
- Anzahl signifikanter Stellen
- Grenz-, Singularitäts- und Überlauffälle

Der aktuelle Browsercode ersetzt keine zertifizierte numerische Referenzbibliothek.
