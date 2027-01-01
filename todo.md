# Produktiver Todo-Stand

- [ ] Native Desktop- und Mobilanwendungen (Windows-Portable-ZIP und Capacitor-Projekte sind erstellt und synchronisiert; der NSIS-Build endet mit `spawn UNKNOWN`, Android-/iOS-Builds und Zielgerätetests sind noch nicht verifiziert).
- [x] Lokale CPU-Web-Worker- und WebGPU-Matrixmultiplikation mit numerischem Vergleich, Aufwärmphase und Medianlaufzeiten.
- [x] Reproduzierbarer lokaler Benchmarkbericht mit Eingabemuster, Browserumgebung, Genauigkeitsgrenzen und Laufzeiten zum manuellen Export.
- [ ] GPU-/CPU-Leistungsvalidierung über unterstützte Browser, Desktop- und Mobilgeräte hinweg (lokale Berichte sind exportierbar, unabhängige Messungen anderer Geräte fehlen).
- [x] Begrenzte lokale Referenzvalidierung gegen SciPy und dessen LAPACK-Treiber für dokumentierte Matrix- und GeoLab-Fälle (`npm run validate:scipy`).
- [ ] Vollständige MATLAB-, Eigen-, LAPACK- und SciPy-Referenzvalidierung aller Verfahren, Randfälle und Zielplattformen.
- [x] Begrenzte Solver-Basis: explizite 1D-/2D-Wärmeleitung, CSR-Conjugate-Gradient und enumerativer MILP-Solver für kleine Modelle.
- [x] QR-basiertes Least-Squares-Polynomfit und einseitige Jacobi-SVD, ergänzt um lokale SciPy-Referenztests.
- [ ] Produktionsreife PDE-, Sparse- und Mixed-Integer-Solver mit Skalierungs-, Stabilitäts-, Randfall- und Referenzvalidierung (explizite Wärmeleitung, CG und enumeratives MILP bleiben begrenzte Basisverfahren).
- [ ] ISO-, SOC- oder WCAG-Zertifizierungen (erfordern ein unabhängiges Audit und können nicht durch lokale Codeänderungen behauptet werden).
- [ ] DSGVO-Betriebsprüfung und externe Penetrationstests (erfordern einen festgelegten Produktionsbetrieb, autorisierten Umfang und unabhängige Prüfer).
