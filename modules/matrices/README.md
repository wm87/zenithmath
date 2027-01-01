# Lineare Algebra

Dieses Workspace-Paket enthält das Lineare-Algebra-Modul von ZenithMath. Die gemeinsame Plattformnavigation bleibt im Projektstamm; Matrixoberfläche, numerische Engines, Komponenten, Persistenz und Modultests liegen hier.

## Entwicklung und Prüfung

Die Plattform startet mit `npm run dev` im Projektstamm auf Port 5191. Die Matrixquellen werden direkt in den Plattformbuild eingebunden.

Die Matrixtests laufen mit `npm run test --workspace @zenithmath/matrices`. Der Root-Aufruf `npm run test:run` schließt sie ebenfalls ein; `npm run ci` führt die gesamte Plattform-Suite mit Coverage-Gates aus.

Die Spektralanalyse berechnet Eigenwerte und Eigenvektoren für reelle quadratische Matrizen sowie komplexe Matrizen, deren Real- und Imaginärteile getrennt eingegeben werden. Komplexe Werte und Vektoren werden komponentenweise dargestellt; die komplexe Eingabe ist auf 64 × 64 begrenzt und benötigt numerisch hinreichend unabhängige Eigenvektoren. Defekte oder schlecht konditionierte Matrizen können daher explizit abgewiesen werden. Jedes Eigenpaar zeigt ein skaliertes Residuum als numerische Diagnose, nicht als formales Genauigkeitszertifikat.

Der SVD-Tab zeigt die dünne Singulärwertzerlegung A = UΣVᵀ einschließlich Rekonstruktionsresiduum. Eine Rang-k-Auswahl bildet die Frobenius-optimale Näherung aus den größten k Singularwerten und zeigt erklärte Energie sowie den verbleibenden Frobeniusfehler. Der angezeigte Rang nutzt dieselbe dimensions- und skalenabhängige numerische Toleranz wie die SVD-basierten Solver.

Der Solver löst zusätzlich AX = B für mehrere rechte Seiten in einem Schritt. Bei quadratischem, regulärem A wird eine LU-Zerlegung geteilt verwendet. Für rechteckiges A berechnet die Pseudoinverse eine Mindestnorm-Least-Squares-Lösung. X und das Frobenius-Residuum werden angezeigt; B muss genauso viele Zeilen wie A haben.
