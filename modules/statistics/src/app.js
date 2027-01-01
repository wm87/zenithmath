import './styles.css';
import {
  adjustPValues, analyzePairedData, binaryClassificationMetrics, bootstrapMeanInterval, bootstrapMedianInterval, bootstrapMeanBcaInterval, betaCdf, betaQuantile, binomialDistribution,
  chiSquareCdf, chiSquareQuantile, cohenD, chiSquareContingency, chiSquareGoodnessOfFit,
  exactBinomialTest, fisherExactTest,
  describeData, exponentialCdf, exponentialQuantile, fCdf, fQuantile, gammaCdf,
  gammaQuantile, histogram, kruskalWallisTest, leveneTest, mannWhitneyTest,
  meanConfidenceInterval, normalDensity, normalProbability, normalQuantile,
  logisticRegression, mcnemarTest, multipleLinearRegression, poissonRegression, principalComponentAnalysis, oneSampleTTest, pairedTTest, pairedEffectSize, oneWayAnova, welchOneWayAnova, parseDataSet,
  parseRegressionMatrix, parseTwoWayAnovaData,
  poissonCdf, poissonProbability, poissonQuantile, regressionDiagnostics,
  repeatedMeasuresAnova, twoSampleTTestPower, twoWayAnova, wilcoxonSignedRankTest, welchTTest,
} from '@zenithmath/statistics';

const STORAGE_KEY = 'zenithmath.statistics.workspace.v1';
const STAT_MODES = ['sample', 'normal', 'binomial', 'poisson', 'exponential', 'gamma', 'beta', 'chisquare', 'f'];
const CONFIDENCE_LEVELS = [0.9, 0.95, 0.99];
const state = {
  statsSource: document.querySelector('#statistics-data').value,
  statsMode: 'sample',
  statsConfidence: 0.95,
  statsXSource: '',
  statsYSource: '',
  multipleXSource: '',
  multipleYSource: '',
  pcaSource: '',
  twoWayAnovaSource: '',
  repeatedMeasuresSource: '',
  logisticXSource: '',
  logisticYSource: '',
  logisticThreshold: 0.5,
  poissonXSource: '',
  poissonYSource: '',
  poissonExposureSource: '',
  statistics: null,
  bivariate: null,
};
let statisticsObserver;
let pairedObserver;

function restoreWorkspace() {
  const saved = localStorage.getItem(STORAGE_KEY);
  let snapshot;
  let migrated = false;
  if (saved === null) {
    const legacy = localStorage.getItem('geolab-workspace');
    if (legacy === null) return;
    snapshot = JSON.parse(legacy)?.modules;
    if (!snapshot || typeof snapshot !== 'object') return;
    migrated = typeof snapshot.statsSource === 'string';
    if (!migrated) return;
  } else {
    snapshot = JSON.parse(saved);
  }
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    throw new TypeError('Die gespeicherte Statistik-Arbeitsfläche hat ein ungültiges Format.');
  }
  if (typeof snapshot.statsSource === 'string' && snapshot.statsSource.length <= 100000) {
    state.statsSource = snapshot.statsSource;
    document.querySelector('#statistics-data').value = state.statsSource;
  }
  if (STAT_MODES.includes(snapshot.statsMode)) {
    state.statsMode = snapshot.statsMode;
    document.querySelector('#statistics-mode').value = state.statsMode;
  }
  if (CONFIDENCE_LEVELS.includes(snapshot.statsConfidence)) {
    state.statsConfidence = snapshot.statsConfidence;
    document.querySelector('#statistics-confidence').value = String(state.statsConfidence);
    document.querySelector('#inference-confidence').value = String(state.statsConfidence);
  }
  if (Number.isFinite(snapshot.logisticThreshold) &&
      snapshot.logisticThreshold >= 0 && snapshot.logisticThreshold <= 1) {
    state.logisticThreshold = snapshot.logisticThreshold;
    document.querySelector('#statistics-logistic-threshold').value = String(state.logisticThreshold);
  }
  const inferenceKind = document.querySelector('#inference-kind');
  if ([...inferenceKind.options].some((option) => option.value === snapshot.inferenceKind)) {
    inferenceKind.value = snapshot.inferenceKind;
  }
  if (CONFIDENCE_LEVELS.includes(snapshot.inferenceConfidence)) {
    document.querySelector('#inference-confidence').value = String(snapshot.inferenceConfidence);
  }
  if (['none', 'bonferroni', 'holm', 'benjamini-hochberg'].includes(snapshot.multipleCorrection)) {
    document.querySelector('#statistics-multiple-correction').value = snapshot.multipleCorrection;
  }
  if (typeof snapshot.pcaStandardize === 'boolean') {
    document.querySelector('#statistics-pca-scaling').value =
      snapshot.pcaStandardize ? 'standardize' : 'covariance';
  }
  for (const [key, selector] of [
    ['inferenceHypothesis', '#inference-hypothesis'],
    ['inferenceFirstData', '#inference-first-data'],
    ['inferenceSecondData', '#inference-second-data'],
    ['inferenceChiData', '#inference-chi-data'],
  ]) {
    if (typeof snapshot[key] === 'string' && snapshot[key].length <= 100000) {
      document.querySelector(selector).value = snapshot[key];
    }
  }
  for (const [key, selector] of [
    ['statsXSource', '#statistics-x-data'],
    ['statsYSource', '#statistics-y-data'],
    ['multipleXSource', '#statistics-multiple-x'],
    ['multipleYSource', '#statistics-multiple-y'],
    ['pcaSource', '#statistics-pca-data'],
    ['twoWayAnovaSource', '#statistics-two-way-data'],
    ['repeatedMeasuresSource', '#statistics-repeated-data'],
    ['logisticXSource', '#statistics-logistic-x'],
    ['logisticYSource', '#statistics-logistic-y'],
    ['poissonXSource', '#statistics-poisson-x'],
    ['poissonYSource', '#statistics-poisson-y'],
    ['poissonExposureSource', '#statistics-poisson-exposure'],
  ]) {
    if (typeof snapshot[key] === 'string' && snapshot[key].length <= 100000) {
      state[key] = snapshot[key];
      document.querySelector(selector).value = state[key];
    }
  }
  if (migrated) saveWorkspace();
}

function saveWorkspace() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      statsSource: document.querySelector('#statistics-data').value,
      statsMode: document.querySelector('#statistics-mode').value,
      statsConfidence: Number(document.querySelector('#statistics-confidence').value),
      statsXSource: document.querySelector('#statistics-x-data').value,
      statsYSource: document.querySelector('#statistics-y-data').value,
      multipleXSource: document.querySelector('#statistics-multiple-x').value,
      multipleYSource: document.querySelector('#statistics-multiple-y').value,
      multipleCorrection: document.querySelector('#statistics-multiple-correction').value,
      pcaSource: document.querySelector('#statistics-pca-data').value,
      pcaStandardize: document.querySelector('#statistics-pca-scaling').value === 'standardize',
      twoWayAnovaSource: document.querySelector('#statistics-two-way-data').value,
      repeatedMeasuresSource: document.querySelector('#statistics-repeated-data').value,
      logisticXSource: document.querySelector('#statistics-logistic-x').value,
      logisticYSource: document.querySelector('#statistics-logistic-y').value,
      logisticThreshold: document.querySelector('#statistics-logistic-threshold').valueAsNumber,
      poissonXSource: document.querySelector('#statistics-poisson-x').value,
      poissonYSource: document.querySelector('#statistics-poisson-y').value,
      poissonExposureSource: document.querySelector('#statistics-poisson-exposure').value,
      inferenceKind: document.querySelector('#inference-kind').value,
      inferenceConfidence: Number(document.querySelector('#inference-confidence').value),
      inferenceHypothesis: document.querySelector('#inference-hypothesis').value,
      inferenceFirstData: document.querySelector('#inference-first-data').value,
      inferenceSecondData: document.querySelector('#inference-second-data').value,
      inferenceChiData: document.querySelector('#inference-chi-data').value,
    }));
    return true;
  } catch (error) {
    toast(`Statistik-Arbeitsfläche konnte nicht gespeichert werden: ${error.message}`);
    return false;
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function formatValue(value, digits = 4) {
  if (!Number.isFinite(value)) return 'nicht definiert';
  if (Math.abs(value) < 1e-10) return '0';
  if (Math.abs(value) >= 1e8 || Math.abs(value) < 1e-6) return value.toExponential(3).replace('.', ',');
  return Number(value.toFixed(digits)).toString().replace('.', ',').replace('-', '−');
}

function downloadText(filename, content, mimeType) {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function toast(message) {
  const status = document.querySelector('#statistics-status');
  status.textContent = message;
  status.hidden = false;
  window.clearTimeout(Number(status.dataset.timeout));
  status.dataset.timeout = String(window.setTimeout(() => { status.hidden = true; }, 3200));
}
  function setupStatistics() {
    try {
      restoreWorkspace();
    } catch (error) {
      toast(`Statistik-Arbeitsfläche konnte nicht geladen werden: ${error.message}`);
    }
    const canvas = document.querySelector('#statistics-chart');
    statisticsObserver = new ResizeObserver(drawDistribution);
    statisticsObserver.observe(canvas.parentElement);
    const pairedPlot = document.querySelector('#bivariate-plot');
    pairedObserver = new ResizeObserver(drawBivariateChart);
    pairedObserver.observe(pairedPlot);
    document.querySelector('#statistics-data').addEventListener('input', saveWorkspace);
    document.querySelector('#statistics-analyze').addEventListener('click', () => {
      renderStatistics();
      saveWorkspace();
    });
    document.querySelector('#statistics-export-report').addEventListener('click', exportStatisticsReport);
    document.querySelector('#statistics-import-data').addEventListener('click', () =>
      document.querySelector('#statistics-import-file').click());
    document.querySelector('#statistics-import-file').addEventListener('change', importStatisticsData);
    document.querySelector('#statistics-export-data').addEventListener('click', exportStatisticsData);
    document.querySelector('#statistics-confidence').addEventListener('change', (event) => {
      state.statsConfidence = Number(event.target.value);
      document.querySelector('#inference-confidence').value = String(state.statsConfidence);
      renderStatistics();
      if (state.statsXSource || state.statsYSource) renderBivariateAnalysis();
      if (document.querySelector('#statistics-multiple-x').value ||
          document.querySelector('#statistics-multiple-y').value) renderMultipleRegression();
      saveWorkspace();
    });
    document.querySelector('#statistics-mode').addEventListener('change', (event) => {
      state.statsMode = event.target.value;
      renderStatistics();
      saveWorkspace();
    });
    document.querySelectorAll('[data-stat-preset]').forEach((button) => {
      button.addEventListener('click', () => {
        const data = {
          grades: '1; 1; 2; 2; 2; 3; 3; 3; 3; 4; 4; 5',
          dice: '1; 6; 3; 4; 2; 5; 2; 3; 6; 1; 4; 4; 5; 2; 6; 3; 1; 5; 4; 2',
        };
        state.statsSource = data[button.dataset.statPreset];
        document.querySelector('#statistics-data').value = state.statsSource;
        renderStatistics();
        saveWorkspace();
      });
    });
    document.querySelector('[data-paired-example]')?.addEventListener('click', () => {
      state.statsXSource = '1; 2; 3; 4; 5; 6; 7; 8';
      state.statsYSource = '52; 55; 61; 65; 64; 70; 74; 78';
      document.querySelector('#statistics-x-data').value = state.statsXSource;
      document.querySelector('#statistics-y-data').value = state.statsYSource;
      renderBivariateAnalysis();
      saveWorkspace();
    });
    for (const selector of ['#statistics-x-data', '#statistics-y-data']) {
      document.querySelector(selector).addEventListener('input', () => {
        state.statsXSource = document.querySelector('#statistics-x-data').value;
        state.statsYSource = document.querySelector('#statistics-y-data').value;
        saveWorkspace();
      });
    }
    document.querySelector('#statistics-paired-analyze').addEventListener('click', () => {
      renderBivariateAnalysis();
      saveWorkspace();
    });
    for (const selector of ['#statistics-multiple-x', '#statistics-multiple-y']) {
      document.querySelector(selector).addEventListener('input', saveWorkspace);
    }
    document.querySelector('#statistics-multiple-analyze').addEventListener('click', () => {
      renderMultipleRegression();
      saveWorkspace();
    });
    document.querySelector('#statistics-multiple-correction').addEventListener('change', () => {
      if (document.querySelector('#statistics-multiple-x').value &&
          document.querySelector('#statistics-multiple-y').value) renderMultipleRegression();
      saveWorkspace();
    });
    document.querySelector('[data-multiple-regression-example]').addEventListener('click', () => {
      document.querySelector('#statistics-multiple-x').value =
        '0; 0\n1; 0\n0; 1\n1; 1\n2; 0\n0; 2\n2; 1\n1; 2';
      document.querySelector('#statistics-multiple-y').value = '10; 13; 12; 16; 13; 17; 13; 17';
      renderMultipleRegression();
      saveWorkspace();
    });
    for (const selector of ['#statistics-logistic-x', '#statistics-logistic-y']) {
      document.querySelector(selector).addEventListener('input', saveWorkspace);
    }
    document.querySelector('#statistics-logistic-threshold').addEventListener('input', () => {
      const threshold = document.querySelector('#statistics-logistic-threshold').valueAsNumber;
      if (Number.isFinite(threshold) && threshold >= 0 && threshold <= 1) {
        state.logisticThreshold = threshold;
      }
      if (document.querySelector('#statistics-logistic-x').value ||
          document.querySelector('#statistics-logistic-y').value) renderLogisticRegression();
      saveWorkspace();
    });
    document.querySelector('#statistics-logistic-analyze').addEventListener('click', () => {
      renderLogisticRegression();
      saveWorkspace();
    });
    document.querySelector('[data-logistic-example]').addEventListener('click', () => {
      document.querySelector('#statistics-logistic-x').value = '0\n0\n0\n0\n0\n1\n1\n1\n1\n1';
      document.querySelector('#statistics-logistic-y').value = '0; 0; 0; 1; 1; 0; 1; 1; 1; 1';
      renderLogisticRegression();
      saveWorkspace();
    });
    for (const selector of ['#statistics-poisson-x', '#statistics-poisson-y', '#statistics-poisson-exposure']) {
      document.querySelector(selector).addEventListener('input', saveWorkspace);
    }
    document.querySelector('#statistics-poisson-analyze').addEventListener('click', () => {
      renderPoissonRegression();
      saveWorkspace();
    });
    document.querySelector('[data-poisson-example]').addEventListener('click', () => {
      document.querySelector('#statistics-poisson-x').value = '0\n0\n0\n0\n1\n1\n1\n1';
      document.querySelector('#statistics-poisson-y').value = '2; 4; 2; 4; 6; 12; 6; 12';
      document.querySelector('#statistics-poisson-exposure').value = '1; 2; 1; 2; 1; 2; 1; 2';
      renderPoissonRegression();
      saveWorkspace();
    });
    document.querySelector('#statistics-pca-data').addEventListener('input', saveWorkspace);
    document.querySelector('#statistics-pca-scaling').addEventListener('change', () => {
      if (document.querySelector('#statistics-pca-data').value) renderPca();
      saveWorkspace();
    });
    document.querySelector('#statistics-pca-analyze').addEventListener('click', () => {
      renderPca();
      saveWorkspace();
    });
    document.querySelector('[data-pca-example]').addEventListener('click', () => {
      document.querySelector('#statistics-pca-data').value = '1; 2; 3\n2; 4; 3\n3; 6; 5\n4; 8; 4\n5; 10; 6';
      renderPca();
      saveWorkspace();
    });
    document.querySelector('#statistics-two-way-data').addEventListener('input', saveWorkspace);
    document.querySelector('#statistics-two-way-analyze').addEventListener('click', () => {
      renderTwoWayAnova();
      saveWorkspace();
    });
    document.querySelector('[data-two-way-anova-example]').addEventListener('click', () => {
      document.querySelector('#statistics-two-way-data').value =
        'A1; B1; 1\nA1; B1; 2\nA1; B2; 5\nA1; B2; 6\nA2; B1; 5\nA2; B1; 6\nA2; B2; 1\nA2; B2; 2';
      renderTwoWayAnova();
      saveWorkspace();
    });
    document.querySelector('#statistics-repeated-data').addEventListener('input', saveWorkspace);
    document.querySelector('#statistics-repeated-analyze').addEventListener('click', () => {
      renderRepeatedMeasuresAnova();
      saveWorkspace();
    });
    document.querySelector('[data-repeated-anova-example]').addEventListener('click', () => {
      document.querySelector('#statistics-repeated-data').value =
        '3; 4; 7\n4; 3; 6\n6; 8; 7\n5; 7; 10\n8; 9; 10\n9; 11; 12';
      renderRepeatedMeasuresAnova();
      saveWorkspace();
    });
    document.querySelector('#inference-kind').addEventListener('change', () => {
      configureInferenceFields();
      saveWorkspace();
    });
    document.querySelector('#inference-run').addEventListener('click', renderInference);
    document.querySelector('#inference-example').addEventListener('click', () => {
      loadInferenceExample();
      saveWorkspace();
    });
    document.querySelectorAll('#inference-confidence, #inference-hypothesis, #inference-first-data, #inference-second-data, #inference-chi-data')
      .forEach((input) => input.addEventListener('input', saveWorkspace));
    configureInferenceFields();
    renderStatistics();
    if (state.statsXSource || state.statsYSource) renderBivariateAnalysis();
    if (document.querySelector('#statistics-multiple-x').value ||
        document.querySelector('#statistics-multiple-y').value) renderMultipleRegression();
    if (state.pcaSource) renderPca();
    if (state.twoWayAnovaSource) renderTwoWayAnova();
    if (state.repeatedMeasuresSource) renderRepeatedMeasuresAnova();
    if (state.logisticXSource || state.logisticYSource) renderLogisticRegression();
    if (state.poissonXSource || state.poissonYSource) renderPoissonRegression();
  }

  async function importStatisticsData(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      toast('Die Statistikdatei darf höchstens 1 MB groß sein.');
      event.target.value = '';
      return;
    }
    try {
      const text = await file.text();
      let values;
      if (file.name.toLowerCase().endsWith('.json')) {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed)) values = parsed;
        else if (Array.isArray(parsed?.values)) values = parsed.values;
        else throw new Error('JSON benötigt ein Wertefeld oder ein Zahlenarray.');
      } else {
        values = text.split(/[;,|\r\n\t\s]+/).filter(Boolean).map((value) => {
          const number = Number(value.replace(',', '.'));
          if (!Number.isFinite(number)) throw new Error(`Ungültiger numerischer Wert: ${value}`);
          return number;
        });
      }
      if (!values.length || values.length > 10000) throw new Error('Es werden 1 bis 10.000 numerische Werte benötigt.');
      if (values.some((value) => typeof value !== 'number' || !Number.isFinite(value))) {
        throw new Error('Alle Werte müssen endliche Zahlen sein.');
      }
      document.querySelector('#statistics-data').value = values.join('; ');
      state.statsSource = document.querySelector('#statistics-data').value;
      renderStatistics();
      saveWorkspace();
      toast(`${values.length} Datenwerte importiert.`);
    } catch (error) {
      toast(`Statistikimport fehlgeschlagen: ${error.message}`);
    } finally {
      event.target.value = '';
    }
  }

  function exportStatisticsData() {
    try {
      const values = parseDataSet(document.querySelector('#statistics-data').value);
      const csv = `\uFEFFwert\r\n${values.map((value) => `"${String(value).replace('.', ',')}"`
      ).join('\r\n')}`;
      downloadText('zenithmath-statistik.csv', csv, 'text/csv;charset=utf-8');
      toast('Statistikdaten als CSV exportiert.');
    } catch (error) {
      toast(error.message);
    }
  }

  function exportStatisticsReport() {
    try {
      const values = parseDataSet(document.querySelector('#statistics-data').value);
      const descriptive = describeData(values);
      const confidence = Number(document.querySelector('#statistics-confidence').value);
      const report = {
        format: 'geolab-statistics-report',
        version: 1,
        generatedAt: new Date().toISOString(),
        confidence,
        singleSample: {
          source: values,
          ...descriptive,
          sorted: undefined,
          confidenceInterval: meanConfidenceInterval(values, confidence),
        },
      };
      if (state.bivariate) {
        report.pairedAnalysis = {
          x: state.bivariate.xValues,
          y: state.bivariate.yValues,
          fit: state.bivariate.fit,
          residualDiagnostics: regressionDiagnostics(state.bivariate.xValues, state.bivariate.yValues),
        };
      }
      downloadText('zenithmath-statistikbericht.json', JSON.stringify(report, null, 2), 'application/json;charset=utf-8');
      toast('Reproduzierbarer Statistikbericht exportiert.');
    } catch (error) {
      toast(error.message);
    }
  }

  function configureInferenceFields() {
    const kind = document.querySelector('#inference-kind').value;
    const chi = kind === 'chi-fit' || kind === 'chi-contingency' || kind === 'fisher-exact';
    document.querySelector('#inference-chi-data').parentElement.hidden = !chi;
    const showHypothesis = kind === 'one-sample' || kind === 'power' || kind === 'binomial';
    document.querySelector('#hypothesized-mean-field').hidden = !showHypothesis;
    const hypothesisLabel = document.querySelector('#hypothesized-mean-field');
    hypothesisLabel.childNodes[0].textContent = kind === 'power'
      ? 'Cohen d '
      : kind === 'binomial' ? 'Nullanteil p₀ ' : 'Hypothesenmittelwert ';
    document.querySelector('label[for="inference-first-data"]').childNodes[0].textContent =
      kind === 'binomial' ? 'Erfolge ' : 'Stichprobe A / Vorher ';
    document.querySelector('label[for="inference-second-data"]').childNodes[0].textContent =
      kind === 'binomial' ? 'Versuche ' : 'Stichprobe B / Nachher ';
    document.querySelector('#inference-assumption').textContent = {
      'one-sample': 'Der Einstichproben-t-Test vergleicht den Stichprobenmittelwert mit einem festen Referenzwert und setzt ungefähr unabhängige Beobachtungen voraus.',
      paired: 'Der gepaarte t-Test prüft die Mittelwerte der Beobachtungsdifferenzen. Ausreißer in den Differenzen können das Ergebnis stark beeinflussen.',
      mcnemar: 'McNemar prüft gepaarte binäre Ergebnisse anhand der beiden Richtungen diskordanter Paare. Der zweiseitige p-Wert und das Intervall für die Richtungswahrscheinlichkeit sind exakt.',
      welch: 'Der Welch-t-Test vergleicht zwei Mittelwerte ohne Gleichheit der Varianzen. Er ist robuster als der klassische gepoolte t-Test.',
      anova: 'Einweg-ANOVA prüft mindestens zwei Gruppen auf gemeinsame Mittelwerte. Unabhängigkeit und annähernd homogene Residuenvarianzen werden vorausgesetzt.',
      'welch-anova': 'Die Welch-ANOVA vergleicht Gruppenmittelwerte ohne Varianzhomogenität anzunehmen. Paarweise Welch-t-Folgetests sind mit Holm korrigiert. Es gelten unabhängige Beobachtungen und annähernde Normalverteilung.',
      'mann-whitney': 'Der Mann-Whitney-U-Test vergleicht Rangpositionen zweier unabhängiger Stichproben. Bis insgesamt 20 Beobachtungen wird ein exakter, auch bei Bindungen gültiger Permutationstest verwendet, darüber eine tie-korrigierte Normalapproximation.',
      wilcoxon: 'Der Wilcoxon-Vorzeichenrangtest wertet die Ränge nicht-null gepaarter Differenzen aus. Bis zu 20 solchen Paaren wird ein exakter Permutationstest mit Bindungen verwendet, darüber eine tie-korrigierte Normalapproximation.',
      kruskal: 'Der Kruskal-Wallis-Test vergleicht mehrere unabhängige Gruppen über ihre Ränge. Die paarweisen Dunn-Folgetests verwenden eine Holm-Korrektur.',
      levene: 'Der Levene-Test prüft Varianzhomogenität auf Basis der Medianabweichungen.',
      bootstrap: 'Das percentile Bootstrap-Intervall verwendet reproduzierbare Ziehungen mit ersetztem Sampling.',
      'bootstrap-median': 'Das Bootstrap-Perzentilintervall für den Median ist robust gegenüber extremen Einzelwerten. Ziehungen werden mit festem Seed reproduzierbar erzeugt.',
      'bootstrap-bca': 'Das BCa-Intervall für den Mittelwert korrigiert Bootstrap-Verzerrung und Schiefe mithilfe der Jackknife-Beschleunigung. Die Ziehungen sind reproduzierbar.',
      binomial: 'Der exakte Binomialtest prüft unabhängige Bernoulli-Versuche mit konstantem Erfolgsanteil. Das zweiseitige p wird durch Verdopplung der kleineren exakten Randwahrscheinlichkeit bestimmt; das Intervall ist Clopper-Pearson.',
      power: 'Die Poweranalyse liefert eine Näherung für den zweiseitigen Zwei-Stichproben-t-Test.',
      'chi-fit': 'Der Chi-Quadrat-Anpassungstest benötigt erwartete Häufigkeiten. Für verlässliche asymptotische Näherung sollten erwartete Zellen meist mindestens 5 betragen.',
      'chi-contingency': 'Der Kontingenztest prüft Unabhängigkeit in einer Häufigkeitstafel. Erwartete Zellhäufigkeiten kleiner als 5 werden fachlich abgelehnt.',
      'fisher-exact': 'Der Fisher-Test prüft Unabhängigkeit in einer 2 × 2-Tafel exakt bei festen Randhäufigkeiten. Der zweiseitige p-Wert summiert Tabellen, deren Wahrscheinlichkeit höchstens so groß wie die beobachtete ist.',
    }[kind];
  }

  function loadInferenceExample() {
    const kind = document.querySelector('#inference-kind').value;
    if (kind === 'binomial') {
      document.querySelector('#inference-first-data').value = '7';
      document.querySelector('#inference-second-data').value = '10';
      document.querySelector('#inference-hypothesis').value = '0.5';
    } else if (kind === 'mcnemar') {
      document.querySelector('#inference-first-data').value = '1; 1; 1; 1; 1; 1; 0';
      document.querySelector('#inference-second-data').value = '0; 0; 0; 0; 0; 0; 1';
    } else if (kind === 'paired') {
      document.querySelector('#inference-first-data').value = '72; 68; 75; 82; 79; 74';
      document.querySelector('#inference-second-data').value = '76; 71; 80; 86; 83; 79';
    } else if (kind === 'welch') {
      document.querySelector('#inference-first-data').value = '12; 15; 14; 18; 16; 13';
      document.querySelector('#inference-second-data').value = '20; 22; 19; 25; 24; 21';
    } else if (kind === 'anova') {
      document.querySelector('#inference-first-data').value = 'Gruppe A: 5; 6; 7 | Gruppe B: 8; 9; 10 | Gruppe C: 11; 12; 13';
      document.querySelector('#inference-second-data').value = '';
    } else if (kind === 'welch-anova') {
      document.querySelector('#inference-first-data').value =
        'Gruppe A: 1; 2; 3; 4 | Gruppe B: 4; 8; 9; 10; 11 | Gruppe C: 2; 3; 5';
      document.querySelector('#inference-second-data').value = '';
    } else if (kind === 'chi-fit') {
      document.querySelector('#inference-chi-data').value = 'Beobachtet: 18; 22\nErwartet: 20; 20';
    } else if (kind === 'chi-contingency') {
      document.querySelector('#inference-chi-data').value = '10,20 | 20,10';
    } else if (kind === 'fisher-exact') {
      document.querySelector('#inference-chi-data').value = '1,9 | 11,3';
    } else if (kind === 'mann-whitney') {
      document.querySelector('#inference-first-data').value = '1; 2; 3; 4';
      document.querySelector('#inference-second-data').value = '8; 9; 10; 11';
    } else if (kind === 'wilcoxon') {
      document.querySelector('#inference-first-data').value = '72; 68; 75; 82; 79';
      document.querySelector('#inference-second-data').value = '76; 71; 80; 86; 83';
    } else if (kind === 'kruskal' || kind === 'levene') {
      document.querySelector('#inference-first-data').value = 'Gruppe A: 5; 6; 7 | Gruppe B: 8; 9; 10 | Gruppe C: 11; 12; 13';
      document.querySelector('#inference-second-data').value = '';
    } else if (kind === 'bootstrap' || kind === 'bootstrap-median' || kind === 'bootstrap-bca') {
      document.querySelector('#inference-first-data').value = kind !== 'bootstrap'
        ? '12; 15; 16,5; 18; 18; 20; 21; 23; 25; 27; 30; 100'
        : '12; 15; 16,5; 18; 18; 20; 21; 23; 25; 27; 30; 34';
    } else if (kind === 'power') {
      document.querySelector('#inference-hypothesis').value = '0.5';
      document.querySelector('#inference-first-data').value = '30';
      document.querySelector('#inference-second-data').value = '';
    } else {
      document.querySelector('#inference-hypothesis').value = '3';
      document.querySelector('#inference-first-data').value = '1; 2; 3; 4; 5';
      document.querySelector('#inference-second-data').value = '';
    }
  }

  function renderInference() {
    const kind = document.querySelector('#inference-kind').value;
    const confidence = Number(document.querySelector('#inference-confidence').value);
    const summary = document.querySelector('#inference-summary');
    const details = document.querySelector('#inference-details');
    details.innerHTML = '';
    try {
      let result;
      if (kind === 'binomial') {
        const successesInput = parseDataSet(document.querySelector('#inference-first-data').value);
        const trialsInput = parseDataSet(document.querySelector('#inference-second-data').value);
        if (successesInput.length !== 1 || trialsInput.length !== 1) {
          throw new RangeError('Für den Binomialtest gib genau eine Erfolgszahl und eine Versuchszahl ein.');
        }
        result = exactBinomialTest(
          successesInput[0],
          trialsInput[0],
          Number(document.querySelector('#inference-hypothesis').value),
          confidence,
        );
        summary.innerHTML = inferenceCards([
          ['Erfolge / Versuche', `${result.successes} / ${result.trials}`],
          ['Beobachteter Anteil', formatValue(result.observedProportion)],
          ['Nullanteil p₀', formatValue(result.nullProbability)],
          ['Exakter zweiseitiger p-Wert', formatPValue(result.pValue)],
          [`${Math.round(confidence * 100)} % Clopper-Pearson-KI`,
            `${formatValue(result.confidenceInterval.lower)} bis ${formatValue(result.confidenceInterval.upper)}`],
        ]);
      } else if (kind === 'one-sample') {
        const values = parseDataSet(document.querySelector('#inference-first-data').value);
        result = oneSampleTTest(values, Number(document.querySelector('#inference-hypothesis').value), confidence);
        summary.innerHTML = inferenceCards([
          ['Mittelwert', formatValue(result.mean)],
          ['H₀-Mittelwert', formatValue(result.hypothesizedMean)],
          ['t-Statistik', formatValue(result.testStatistic, 6)],
          ['Freiheitsgrade', String(result.degreesOfFreedom)],
          ['zweiseitiger p-Wert', formatPValue(result.pValue)],
          [`${Math.round(confidence * 100)} % KI`, `${formatValue(result.confidenceInterval.lower)} bis ${formatValue(result.confidenceInterval.upper)}`],
        ]);
      } else if (kind === 'mcnemar') {
        const before = parseDataSet(document.querySelector('#inference-first-data').value);
        const after = parseDataSet(document.querySelector('#inference-second-data').value);
        result = mcnemarTest(before, after, confidence);
        summary.innerHTML = inferenceCards([
          ['Gepaarte Beobachtungen', String(result.pairCount)],
          ['Diskordant: vorher 1, nachher 0', String(result.firstOnly)],
          ['Diskordant: vorher 0, nachher 1', String(result.secondOnly)],
          ['Exakter zweiseitiger p-Wert', formatPValue(result.pValue)],
          [`${Math.round(confidence * 100)} % KI Richtungsanteil`,
            result.confidenceInterval
              ? `${formatValue(result.confidenceInterval.lower)} bis ${formatValue(result.confidenceInterval.upper)}`
              : 'nicht definiert (keine diskordanten Paare)'],
        ]);
      } else if (kind === 'paired') {
        const before = parseDataSet(document.querySelector('#inference-first-data').value);
        const after = parseDataSet(document.querySelector('#inference-second-data').value);
        result = pairedTTest(before, after, confidence);
        summary.innerHTML = inferenceCards([
          ['Mittlere Differenz', formatValue(result.meanDifference)],
          ['t-Statistik', formatValue(result.testStatistic, 6)],
          ['Freiheitsgrade', String(result.degreesOfFreedom)],
          ['Standardfehler', formatValue(result.standardError)],
          ['zweiseitiger p-Wert', formatPValue(result.pValue)],
          [`${Math.round(confidence * 100)} % KI`, `${formatValue(result.confidenceInterval.lower)} bis ${formatValue(result.confidenceInterval.upper)}`],
        ]);
      } else if (kind === 'welch') {
        const first = parseDataSet(document.querySelector('#inference-first-data').value);
        const second = parseDataSet(document.querySelector('#inference-second-data').value);
        result = welchTTest(first, second, confidence);
        summary.innerHTML = inferenceCards([
          ['Mittelwertdifferenz A-B', formatValue(result.difference)],
          ['t-Statistik', formatValue(result.testStatistic, 6)],
          ['Welch-Freiheitsgrade', formatValue(result.degreesOfFreedom, 4)],
          ['Standardfehler', formatValue(result.standardError)],
          ['zweiseitiger p-Wert', formatPValue(result.pValue)],
          [`${Math.round(confidence * 100)} % KI`, `${formatValue(result.confidenceInterval.lower)} bis ${formatValue(result.confidenceInterval.upper)}`],
        ]);
      } else if (kind === 'mann-whitney') {
        const first = parseDataSet(document.querySelector('#inference-first-data').value);
        const second = parseDataSet(document.querySelector('#inference-second-data').value);
        result = mannWhitneyTest(first, second, confidence);
        summary.innerHTML = inferenceCards([
          ['U₁', formatValue(result.u1, 6)],
          ['U₂', formatValue(result.u2, 6)],
          ['z-Statistik', formatValue(result.z, 6)],
          ['Rang-biseriale r', formatValue(result.rankBiserial, 6)],
          ['Methode', result.method === 'exact' ? 'Exakter Permutationstest' : 'Normalapproximation'],
          ['p-Wert', formatPValue(result.pValue)],
        ]);
      } else if (kind === 'wilcoxon') {
        const before = parseDataSet(document.querySelector('#inference-first-data').value);
        const after = parseDataSet(document.querySelector('#inference-second-data').value);
        result = wilcoxonSignedRankTest(before, after, confidence);
        summary.innerHTML = inferenceCards([
          ['Wilcoxon W', formatValue(result.w, 6)],
          ['Positive Rangsumme', formatValue(result.positiveRankSum, 6)],
          ['Negative Rangsumme', formatValue(result.negativeRankSum, 6)],
          ['z-Statistik', formatValue(result.z, 6)],
          ['Nicht-null-Paare', String(result.nonZeroPairs)],
          ['Methode', result.method === 'exact' ? 'Exakter Permutationstest' : 'Normalapproximation'],
          ['p-Wert', formatPValue(result.pValue)],
        ]);
      } else if (kind === 'kruskal') {
        const source = document.querySelector('#inference-first-data').value;
        const sections = source.split('|').map((section) => section.trim()).filter(Boolean);
        const groupLabels = sections.map((section, index) =>
          section.match(/^([^:]+):/)?.[1].trim() || `Gruppe ${index + 1}`);
        result = kruskalWallisTest(sections.map((section) =>
          parseDataSet(section.replace(/^[^:]*:/, '').trim())));
        summary.innerHTML = inferenceCards([
          ['H-Statistik', formatValue(result.statistic, 6)],
          ['Freiheitsgrade', String(result.degreesOfFreedom)],
          ['p-Wert', formatPValue(result.pValue)],
          ['Rangsummen', result.rankSums.map(formatValue).join(', ')],
        ]);
        const rows = result.pairwiseComparisons.map((comparison) => {
          const label = `${groupLabels[comparison.firstGroup - 1]} vs. ${groupLabels[comparison.secondGroup - 1]}`;
          return `<tr><th scope="row">${escapeHtml(label)}</th>` +
            `<td>${formatValue(comparison.meanRankDifference, 6)}</td>` +
            `<td>${formatValue(comparison.statistic, 6)}</td>` +
            `<td>${formatPValue(comparison.pValue)}</td>` +
            `<td>${formatPValue(comparison.adjustedPValue)}</td></tr>`;
        }).join('');
        details.innerHTML = `<table class="regression-table"><caption>Paarweise Dunn-Tests mit Holm-Korrektur</caption>` +
          '<thead><tr><th scope="col">Gruppenvergleich</th><th scope="col">Mittlere Rangdifferenz</th>' +
          '<th scope="col">z</th><th scope="col">p</th><th scope="col">p Holm</th></tr></thead>' +
          `<tbody>${rows}</tbody></table>`;
      } else if (kind === 'levene') {
        const source = document.querySelector('#inference-first-data').value;
        const sections = source.split('|').map((section) => section.replace(/^[^:]*:/, '').trim()).filter(Boolean);
        result = leveneTest(sections.map((section) => parseDataSet(section)));
        summary.innerHTML = inferenceCards([
          ['Levene W', formatValue(result.statistic, 6)],
          ['FG Gruppen', String(result.degrees1)],
          ['FG Rest', String(result.degrees2)],
          ['p-Wert', formatPValue(result.pValue)],
        ]);
      } else if (kind === 'bootstrap' || kind === 'bootstrap-median' || kind === 'bootstrap-bca') {
        const values = parseDataSet(document.querySelector('#inference-first-data').value);
        const useMedian = kind === 'bootstrap-median';
        const useBca = kind === 'bootstrap-bca';
        result = useMedian
          ? bootstrapMedianInterval(values, confidence, 2000)
          : useBca
            ? bootstrapMeanBcaInterval(values, confidence, 2000)
            : bootstrapMeanInterval(values, confidence, 2000);
        summary.innerHTML = inferenceCards([
          [useMedian ? 'Bootstrap-Median' : 'Bootstrap-Mittelwert', formatValue(result.estimate)],
          [`${Math.round(confidence * 100)} % ${useBca ? 'BCa-KI' : 'Perzentil-KI'}`,
            `${formatValue(result.lower)} bis ${formatValue(result.upper)}`],
          ['Wiederholungen', String(result.repetitions)],
        ]);
      } else if (kind === 'power') {
        const effectSize = Number(document.querySelector('#inference-hypothesis').value);
        const sampleSize = parseDataSet(document.querySelector('#inference-first-data').value)[0];
        result = twoSampleTTestPower(effectSize, sampleSize, 1 - confidence);
        summary.innerHTML = inferenceCards([
          ['Geschätzte Power', `${(result.power * 100).toLocaleString('de-DE', { maximumFractionDigits: 2 })} %`],
          ['Cohens d', formatValue(result.effectSize)],
          ['N je Gruppe', formatValue(result.sampleSizePerGroup)],
          ['Alpha', formatValue(result.alpha)],
        ]);
      } else if (kind === 'anova' || kind === 'welch-anova') {
        const source = `${document.querySelector('#inference-first-data').value}|${document.querySelector('#inference-second-data').value}`.replace(/\|$/, '');
        const sections = source.split('|').map((section) => section.trim()).filter(Boolean);
        const groupLabels = sections.map((section, index) =>
          section.match(/^([^:]+):/)?.[1].trim() || `Gruppe ${index + 1}`);
        const groups = sections.map((section) => parseDataSet(section.replace(/^[^:]*:/, '').trim()));
        if (kind === 'welch-anova') {
          result = welchOneWayAnova(groups);
          summary.innerHTML = inferenceCards([
            ['Gruppen', String(result.groupCount)],
            ['Beobachtungen', String(result.observationCount)],
            ['F-Statistik', formatValue(result.statistic, 6)],
            ['FG Zähler', String(result.numeratorDegreesOfFreedom)],
            ['FG Nenner', formatValue(result.denominatorDegreesOfFreedom, 4)],
            ['p-Wert', formatPValue(result.pValue)],
          ]);
          const rows = result.pairwiseComparisons.map((comparison) => {
            const label = `${groupLabels[comparison.firstGroup - 1]} vs. ${groupLabels[comparison.secondGroup - 1]}`;
            return `<tr><th scope="row">${escapeHtml(label)}</th>` +
              `<td>${formatValue(comparison.meanDifference, 6)}</td>` +
              `<td>${formatValue(comparison.statistic, 6)}</td>` +
              `<td>${formatValue(comparison.degreesOfFreedom, 4)}</td>` +
              `<td>${formatPValue(comparison.pValue)}</td>` +
              `<td>${formatPValue(comparison.adjustedPValue)}</td></tr>`;
          }).join('');
          details.innerHTML = `<table class="regression-table"><caption>Paarweise Welch-t-Tests mit Holm-Korrektur</caption>` +
            '<thead><tr><th scope="col">Gruppenvergleich</th><th scope="col">Mittelwertdifferenz</th>' +
            '<th scope="col">t</th><th scope="col">FG</th><th scope="col">p</th>' +
            '<th scope="col">p Holm</th></tr></thead>' +
            `<tbody>${rows}</tbody></table>`;
        } else {
          result = oneWayAnova(groups);
          summary.innerHTML = inferenceCards([
            ['F-Statistik', formatValue(result.statistic, 6)],
            ['FG zwischen', String(result.betweenDegreesOfFreedom)],
            ['FG innerhalb', String(result.withinDegreesOfFreedom)],
            ['Restmittleres Quadrat', formatValue(result.withinMeanSquare)],
            ['p-Wert', formatPValue(result.pValue)],
            ['Quadratsumme gesamt', formatValue(result.totalSumSquares)],
          ]);
        }
      } else {
        const chiText = document.querySelector('#inference-chi-data').value;
        if (kind === 'chi-fit') {
          const observedLine = chiText.match(/(?:Beobachtet|Observed)\s*:\s*(.+)/i)?.[1] ??
            chiText.split(/\n/)[0]?.replace(/^[^:]*:/, '').trim() ?? '';
          const expectedLine = chiText.match(/(?:Erwartet|Expected)\s*:\s*(.+)/i)?.[1] ??
            chiText.split(/\n/)[1]?.replace(/^[^:]*:/, '').trim() ?? '';
          const observed = parseDataSet(observedLine.replace(/,/g, ';'));
          const expected = parseDataSet(expectedLine.replace(/,/g, ';'));
          result = chiSquareGoodnessOfFit(observed, expected);
          summary.innerHTML = inferenceCards([
            ['Chi-Quadrat', formatValue(result.statistic, 6)],
            ['Freiheitsgrade', String(result.degreesOfFreedom)],
            ['p-Wert', formatPValue(result.pValue)],
            ['Max. standard. Residuum', formatValue(Math.max(...result.standardizedResiduals.map(Math.abs)), 4)],
          ]);
        } else {
          const table = chiText.split('|').map((row) => parseDataSet(row.replace(/,/g, ';')));
          if (kind === 'fisher-exact') {
            result = fisherExactTest(table);
            summary.innerHTML = inferenceCards([
              ['Exakter Fisher-p-Wert', formatPValue(result.pValue)],
              ['Beobachtete Tabellenwahrscheinlichkeit', formatValue(result.observedProbability, 8)],
              ['Mögliche Tabellen', String(result.probabilityTableCount)],
              ['Mindestens so extreme Tabellen', String(result.extremeTableCount)],
            ]);
          } else {
            result = chiSquareContingency(table);
            summary.innerHTML = inferenceCards([
              ['Chi-Quadrat', formatValue(result.statistic, 6)],
              ['Freiheitsgrade', String(result.degreesOfFreedom)],
              ['p-Wert', formatPValue(result.pValue)],
              ['Cramérs V', formatValue(result.cramerV, 6)],
              ['Phi-Koeffizient', formatValue(result.phi, 6)],
            ]);
          }
        }
      }
    } catch (error) {
      summary.innerHTML = `<div class="module-error">${escapeHtml(error.message)}</div>`;
    }
  }

  function inferenceCards(items) {
    return items.map(([label, value]) =>
      `<article class="stat-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></article>`,
    ).join('');
  }

  function renderStatistics() {
    state.statsSource = document.querySelector('#statistics-data').value;
    state.statsMode = document.querySelector('#statistics-mode').value;
    state.statsConfidence = Number(document.querySelector('#statistics-confidence').value);
    const summary = document.querySelector('#statistics-summary');
    try {
      const values = parseDataSet(state.statsSource);
      state.statistics = describeData(values);
      const stats = state.statistics;
      const interval = stats.count >= 2 ? meanConfidenceInterval(values, state.statsConfidence) : null;
      const confidenceLabel = `${Math.round(state.statsConfidence * 100)} %`;
      summary.innerHTML = [
        ['n', stats.count],
        ['Mittelwert', formatValue(stats.mean)],
        ['Median', formatValue(stats.median)],
        ['Stichproben-s', formatValue(stats.standardDeviation)],
        ['Stichprobenvarianz s²', formatValue(stats.variance)],
        ['Standardfehler', formatStatistic(stats.standardError)],
        [`${confidenceLabel} KI für μ`, interval ? `${formatValue(interval.lower)} bis ${formatValue(interval.upper)}` : 'mindestens 2 Werte'],
        ['Schiefe', formatStatistic(stats.skewness)],
        ['Exzess (Fisher)', formatStatistic(stats.excessKurtosis)],
        ['MAD', formatValue(stats.medianAbsoluteDeviation)],
      ].map(([label, value]) => `<article class="stat-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></article>`).join('');
      renderBoxPlot(stats);
      drawDistribution();
    } catch (error) {
      state.statistics = null;
      summary.innerHTML = `<div class="module-error">${escapeHtml(error.message)}</div>`;
      document.querySelector('#box-plot').replaceChildren();
      const context = document.querySelector('#statistics-chart').getContext('2d');
      context.clearRect(0, 0, context.canvas.width, context.canvas.height);
      document.querySelector('#probability-result').textContent = '';
    }
  }

  function formatStatistic(value) {
    return Number.isFinite(value) ? formatValue(value) : 'nicht definiert';
  }

  function renderBoxPlot(stats) {
    const sorted = stats.sorted;
    const lowerWhisker = sorted.find((value) => value >= stats.lowerFence);
    const upperWhisker = [...sorted].reverse().find((value) => value <= stats.upperFence);
    const span = stats.range || Math.max(1, Math.abs(stats.median) * 0.1);
    const minimum = stats.min - span * 0.06;
    const maximum = stats.max + span * 0.06;
    const x = (value) => 32 + (value - minimum) / (maximum - minimum) * 576;
    const outliers = stats.outliers.slice(0, 200);
    const outlierMarks = outliers.map((value, index) =>
      `<circle cx="${x(value)}" cy="${56 + (index % 5 - 2) * 5}" r="3.5" fill="#d97878"><title>${escapeHtml(formatValue(value))}</title></circle>`,
    ).join('');
    const boxPlot = `
      <svg class="statistics-boxplot" viewBox="0 0 640 112" role="img" aria-label="Boxplot mit Tukey-Ausreißergrenzen">
        <line x1="${x(lowerWhisker)}" y1="56" x2="${x(upperWhisker)}" y2="56" stroke="#71819b" stroke-width="2" />
        <line x1="${x(lowerWhisker)}" y1="43" x2="${x(lowerWhisker)}" y2="69" stroke="#71819b" stroke-width="2" />
        <line x1="${x(upperWhisker)}" y1="43" x2="${x(upperWhisker)}" y2="69" stroke="#71819b" stroke-width="2" />
        <rect x="${x(stats.q1)}" y="36" width="${Math.max(1, x(stats.q3) - x(stats.q1))}" height="40" rx="4" fill="#edf1ff" stroke="#6b86e4" stroke-width="2" />
        <line x1="${x(stats.median)}" y1="35" x2="${x(stats.median)}" y2="77" stroke="#344967" stroke-width="3" />
        ${outlierMarks}
        <text x="${x(stats.min)}" y="103" text-anchor="middle">${escapeHtml(formatValue(stats.min))}</text>
        <text x="${x(stats.q1)}" y="23" text-anchor="middle">Q₁</text>
        <text x="${x(stats.median)}" y="23" text-anchor="middle">Median</text>
        <text x="${x(stats.q3)}" y="23" text-anchor="middle">Q₃</text>
        <text x="${x(stats.max)}" y="103" text-anchor="middle">${escapeHtml(formatValue(stats.max))}</text>
      </svg>`;
    const mode = stats.modes.length
      ? stats.modes.map(formatValue).join(', ')
      : 'kein eindeutiger Modus';
    const outlierDescription = stats.outliers.length
      ? `Ausreißer nach Tukey: ${stats.outliers.slice(0, 12).map(formatValue).join(', ')}${stats.outliers.length > 12 ? ', …' : ''}`
      : 'Keine Ausreißer nach der 1,5 × IQR-Regel.';
    document.querySelector('#box-plot').innerHTML = `
      <div class="module-section-heading"><div><h3>Verteilung & Ausreißer</h3><p>Boxplot mit Tukey-Whiskern, interpolierte Quartile nach Methode 7</p></div><span class="module-chip">${stats.outliers.length} AUSREISSER</span></div>
      ${boxPlot}
      <div class="box-summary">${[
        ['Minimum', stats.min], ['Q₁', stats.q1], ['Median', stats.median], ['Q₃', stats.q3], ['Maximum', stats.max],
      ].map(([label, value]) => `<span><small>${label}</small><strong>${formatValue(value)}</strong></span>`).join('')}</div>
      <p class="statistics-outliers">${escapeHtml(outlierDescription)} · IQR ${formatValue(stats.interquartileRange)} · Spannweite ${formatValue(stats.range)} · Modus ${escapeHtml(mode)}</p>`;
  }

  function drawDistribution() {
    const canvas = document.querySelector('#statistics-chart');
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width < 1 || bounds.height < 1 || !state.statistics) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(bounds.width * ratio);
    canvas.height = Math.round(Math.max(250, bounds.height) * ratio);
    const context = canvas.getContext('2d');
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const width = bounds.width;
    const height = Math.max(250, bounds.height);
    context.clearRect(0, 0, width, height);
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    const mode = state.statsMode;
    const controls = document.querySelector('#distribution-controls');
    if (controls.dataset.mode !== mode) configureDistributionControls(mode);
    const margin = { top: 16, right: 24, bottom: 40, left: 48 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;
    const x0 = margin.left;
    const y0 = margin.top + plotHeight;
    context.strokeStyle = '#dce3ee';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(x0, margin.top);
    context.lineTo(x0, y0);
    context.lineTo(x0 + plotWidth, y0);
    context.stroke();
    context.fillStyle = '#78869c';
    context.font = '11px "DM Sans", sans-serif';

    if (mode === 'sample') {
      document.querySelector('#statistics-chart-title').textContent = 'Häufigkeitsverteilung';
      document.querySelector('#statistics-chart-caption').textContent = 'Histogramm mit adaptiver Klassenbreite';
      const bins = histogram(state.statistics.sorted);
      const maxCount = Math.max(1, ...bins.map((bin) => bin.count));
      const gap = Math.min(3, plotWidth / bins.length / 5);
      const barWidth = plotWidth / bins.length - gap;
      bins.forEach((bin, index) => {
        const barHeight = (bin.count / maxCount) * plotHeight;
        const x = x0 + index * plotWidth / bins.length + gap / 2;
        context.fillStyle = '#6b86e4';
        context.fillRect(x, y0 - barHeight, barWidth, barHeight);
        if (bins.length <= 16) {
          context.fillStyle = '#65738b';
          context.textAlign = 'center';
          context.fillText(formatValue((bin.start + bin.end) / 2, 2), x + barWidth / 2, y0 + 17);
        }
      });
      context.textAlign = 'left';
      context.fillText(String(maxCount), 9, margin.top + 4);
      document.querySelector('#probability-result').textContent = '';
      return;
    }

    if (mode === 'normal') {
      document.querySelector('#statistics-chart-title').textContent = 'Normalverteilung';
      document.querySelector('#statistics-chart-caption').textContent = 'Dichtefunktion, Intervallfläche und z-standardisierte Grenzen';
      const mean = Number(controls.querySelector('#normal-mean').value);
      const standardDeviation = Number(controls.querySelector('#normal-deviation').value);
      const intervalLower = Number(controls.querySelector('#normal-lower').value);
      const intervalUpper = Number(controls.querySelector('#normal-upper').value);
      let probability;
      try {
        probability = normalProbability(intervalLower, intervalUpper, mean, standardDeviation);
      } catch (error) {
        document.querySelector('#probability-result').textContent = error.message;
        return;
      }
      const lower = mean - 4 * standardDeviation;
      const upper = mean + 4 * standardDeviation;
      const points = Array.from({ length: 121 }, (_, index) => {
        const x = lower + (upper - lower) * index / 120;
        return { x, y: normalDensity(x, mean, standardDeviation) };
      });
      const maxDensity = Math.max(...points.map((point) => point.y));
      const yFor = (value) => y0 - value / maxDensity * plotHeight * 0.9;
      const xFor = (value) => x0 + (value - lower) / (upper - lower) * plotWidth;
      const shaded = points.filter((point) => point.x >= intervalLower && point.x <= intervalUpper);
      if (shaded.length > 0) {
        context.beginPath();
        context.moveTo(xFor(shaded[0].x), y0);
        shaded.forEach((point) => context.lineTo(xFor(point.x), yFor(point.y)));
        context.lineTo(xFor(shaded.at(-1).x), y0);
        context.closePath();
        context.fillStyle = '#dfe7ff';
        context.fill();
      }
      context.strokeStyle = '#5676db';
      context.lineWidth = 2.5;
      context.beginPath();
      points.forEach((point, index) => {
        const px = xFor(point.x);
        const py = yFor(point.y);
        if (index === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      });
      context.stroke();
      context.fillStyle = '#65738b';
      context.textAlign = 'center';
      context.fillText(formatValue(lower, 2), x0, y0 + 18);
      context.fillText(formatValue(mean, 2), x0 + plotWidth / 2, y0 + 18);
      context.fillText(formatValue(upper, 2), x0 + plotWidth, y0 + 18);
      context.textAlign = 'left';
      const zLower = (intervalLower - mean) / standardDeviation;
      const zUpper = (intervalUpper - mean) / standardDeviation;
      document.querySelector('#probability-result').textContent =
        `P(${formatValue(intervalLower)} ≤ X ≤ ${formatValue(intervalUpper)}) ≈ ${(probability * 100).toLocaleString('de-DE', { maximumFractionDigits: 4 })} % · z = (${formatValue(zLower)}, ${formatValue(zUpper)})`;
      return;
    }

    if (['poisson', 'exponential', 'gamma', 'beta', 'chisquare', 'f'].includes(mode)) {
      document.querySelector('#statistics-chart-title').textContent = ({
        poisson: 'Poisson-Verteilung',
        exponential: 'Exponentialverteilung',
        gamma: 'Gamma-Verteilung',
        beta: 'Beta-Verteilung',
        chisquare: 'Chi-Quadrat-Verteilung',
        f: 'F-Verteilung',
      })[mode];
      document.querySelector('#statistics-chart-caption').textContent = 'Dichte- oder Wahrscheinlichkeitsfunktion mit Quantilberechnung';
      let values;
      if (mode === 'poisson') {
        const lambda = Number(controls.querySelector('#poisson-lambda').value);
        const kMax = Math.max(12, Math.ceil(lambda + 5 * Math.sqrt(lambda + 1)));
        values = Array.from({ length: kMax + 1 }, (_, k) => ({ x: k, y: poissonProbability(lambda, k) }));
      } else {
        let density;
        let lower = 0;
        let upper = 1;
        if (mode === 'exponential') {
          const rate = Number(controls.querySelector('#exponential-rate').value);
          lower = 0;
          upper = Math.max(1, 5 / rate);
          density = (x) => rate * Math.exp(-rate * x);
        } else if (mode === 'gamma') {
          const shape = Number(controls.querySelector('#gamma-shape').value);
          const scale = Number(controls.querySelector('#gamma-scale').value);
          upper = Math.max(1, shape * scale * 3);
          density = (x) => {
            const epsilon = upper / 400;
            return Math.max(0, (gammaCdf(Math.min(upper, x + epsilon), shape, scale) -
              gammaCdf(Math.max(0, x - epsilon), shape, scale)) / (2 * epsilon));
          };
        } else if (mode === 'beta') {
          const alpha = Number(controls.querySelector('#beta-alpha').value);
          const beta = Number(controls.querySelector('#beta-beta').value);
          density = (x) => {
            const epsilon = 0.0025;
            return Math.max(0, (betaCdf(Math.min(1, x + epsilon), alpha, beta) -
              betaCdf(Math.max(0, x - epsilon), alpha, beta)) / (2 * epsilon));
          };
        } else if (mode === 'chisquare') {
          const degrees = Number(controls.querySelector('#chisquare-df').value);
          upper = Math.max(1, degrees * 3);
          density = (x) => {
            const epsilon = upper / 400;
            return Math.max(0, (chiSquareCdf(Math.min(upper, x + epsilon), degrees) -
              chiSquareCdf(Math.max(0, x - epsilon), degrees)) / (2 * epsilon));
          };
        } else {
          const degrees1 = Number(controls.querySelector('#f-df1').value);
          const degrees2 = Number(controls.querySelector('#f-df2').value);
          upper = 5;
          density = (x) => {
            const epsilon = upper / 400;
            return Math.max(0, (fCdf(Math.min(upper, x + epsilon), degrees1, degrees2) -
              fCdf(Math.max(0, x - epsilon), degrees1, degrees2)) / (2 * epsilon));
          };
        }
        values = Array.from({ length: 181 }, (_, index) => {
          const x = lower + (upper - lower) * index / 180;
          return { x, y: density(x) };
        });
      }
      const maximum = Math.max(1e-12, ...values.map((item) => item.y));
      if (mode === 'poisson') {
        const barWidth = plotWidth / values.length - Math.min(3, plotWidth / values.length / 5);
        values.forEach((item, index) => {
          const barHeight = item.y / maximum * plotHeight;
          context.fillStyle = '#5676db';
          context.fillRect(x0 + index * plotWidth / values.length, y0 - barHeight, barWidth, barHeight);
        });
      } else {
        context.strokeStyle = '#5676db';
        context.lineWidth = 2.5;
        context.beginPath();
        values.forEach((item, index) => {
          const px = x0 + index / (values.length - 1) * plotWidth;
          const py = y0 - item.y / maximum * plotHeight * 0.9;
          if (index === 0) context.moveTo(px, py);
          else context.lineTo(px, py);
        });
        context.stroke();
      }
      document.querySelector('#probability-result').textContent =
        `${mode} · Parameter berechnet; Quantile über die Eingabewerte.`;
      return;
    }

    document.querySelector('#statistics-chart-title').textContent = 'Binomialverteilung';
    document.querySelector('#statistics-chart-caption').textContent = 'Wahrscheinlichkeitsfunktion mit markiertem Ereignis';
    const trials = Number(controls.querySelector('#binomial-trials').value);
    const probability = Number(controls.querySelector('#binomial-probability').value);
    let distribution;
    try {
      distribution = binomialDistribution(trials, probability);
    } catch (error) {
      document.querySelector('#probability-result').textContent = error.message;
      return;
    }
    const event = controls.querySelector('#binomial-event').value;
    const selectedCount = Number(controls.querySelector('#binomial-k').value);
    const lower = Number(controls.querySelector('#binomial-lower').value);
    const upper = Number(controls.querySelector('#binomial-upper').value);
    let selected;
    let eventDescription;
    if (event === 'exact' || event === 'at-most' || event === 'at-least') {
      if (!Number.isInteger(selectedCount) || selectedCount < 0 || selectedCount > trials) {
        document.querySelector('#probability-result').textContent = 'k muss eine ganze Zahl zwischen 0 und n sein.';
        return;
      }
      selected = distribution.filter((item) => event === 'exact'
        ? item.k === selectedCount
        : event === 'at-most' ? item.k <= selectedCount : item.k >= selectedCount);
      eventDescription = event === 'exact'
        ? `P(X = ${selectedCount})`
        : event === 'at-most' ? `P(X ≤ ${selectedCount})` : `P(X ≥ ${selectedCount})`;
    } else {
      if (!Number.isInteger(lower) || !Number.isInteger(upper) || lower < 0 || upper > trials || lower > upper) {
        document.querySelector('#probability-result').textContent = 'Die Grenzen müssen ganze Zahlen mit 0 ≤ a ≤ b ≤ n sein.';
        return;
      }
      selected = distribution.filter((item) => item.k >= lower && item.k <= upper);
      eventDescription = `P(${lower} ≤ X ≤ ${upper})`;
    }
    const eventProbability = selected.reduce((total, item) => total + item.probability, 0);
    const selectedValues = new Set(selected.map((item) => item.k));
    document.querySelector('#probability-result').textContent =
      `${eventDescription} = ${(eventProbability * 100).toLocaleString('de-DE', { maximumFractionDigits: 4 })} % · E(X) = ${formatValue(trials * probability)} · Var(X) = ${formatValue(trials * probability * (1 - probability))}`;
    const maxProbability = Math.max(1e-12, ...distribution.map((item) => item.probability));
    const axisMaximum = maxProbability * 1.12;
    const gap = Math.min(3, plotWidth / distribution.length / 5);
    const barWidth = plotWidth / distribution.length - gap;
    distribution.forEach((item, index) => {
      const barHeight = item.probability / axisMaximum * plotHeight;
      const x = x0 + index * plotWidth / distribution.length + gap / 2;
      context.fillStyle = selectedValues.has(item.k) ? '#5676db' : '#cbd5e6';
      context.fillRect(x, y0 - barHeight, barWidth, barHeight);
      if (trials <= 30) {
        context.fillStyle = '#65738b';
        context.textAlign = 'center';
        context.fillText(String(item.k), x + barWidth / 2, y0 + 17);
      }
    });
    context.fillStyle = '#78869c';
    context.font = '10px "DM Sans", sans-serif';
    context.textAlign = 'right';
    context.fillText(`${(axisMaximum * 100).toLocaleString('de-DE', { maximumFractionDigits: 2 })} %`, x0 - 6, margin.top + 4);
    context.textAlign = 'left';
  }

  function configureDistributionControls(mode) {
    const controls = document.querySelector('#distribution-controls');
    controls.hidden = mode === 'sample';
    controls.dataset.mode = mode;
    controls.replaceChildren();
    const field = (labelText, id, value, attributes = '') =>
      `<label>${labelText}<input id="${id}" type="number" value="${escapeHtml(value)}" ${attributes}></label>`;
    if (mode === 'normal') {
      const mean = state.statistics?.mean ?? 0;
      const deviation = state.statistics?.standardDeviation || 1;
      controls.innerHTML = `${field('μ', 'normal-mean', mean, 'step="any"')}${field('σ', 'normal-deviation', deviation, 'min="0.000001" step="any"')}${field('Untere Grenze', 'normal-lower', mean - deviation, 'step="any"')}${field('Obere Grenze', 'normal-upper', mean + deviation, 'step="any"')}<button id="normal-calculate" class="button button-outline" type="button">Intervall berechnen</button>`;
      controls.querySelectorAll('input').forEach((input) => input.addEventListener('input', drawDistribution));
      controls.querySelector('#normal-calculate').addEventListener('click', drawDistribution);
    } else if (mode === 'binomial') {
      controls.innerHTML = `${field('Versuche n', 'binomial-trials', 10, 'min="0" max="200" step="1"')}${field('Treffer p', 'binomial-probability', 0.5, 'min="0" max="1" step="any"')}<label>Ereignis<select id="binomial-event"><option value="exact">Genau k Treffer</option><option value="at-most">Höchstens k Treffer</option><option value="at-least">Mindestens k Treffer</option><option value="range">Intervall a bis b</option></select></label>${field('k', 'binomial-k', 5, 'min="0" max="200" step="1"')}${field('Untere Grenze a', 'binomial-lower', 2, 'min="0" max="200" step="1"')}${field('Obere Grenze b', 'binomial-upper', 6, 'min="0" max="200" step="1"')}`;
      controls.querySelectorAll('input, select').forEach((input) => input.addEventListener('input', drawDistribution));
      controls.querySelectorAll('select').forEach((input) => input.addEventListener('change', drawDistribution));
    } else if (mode === 'poisson') {
      controls.innerHTML = `${field('λ', 'poisson-lambda', 3, 'min="0" step="any"')}${field('Quantil p', 'poisson-p', 0.95, 'min="0.000001" max="0.999999" step="any"')}<button id="distribution-quantile" class="button button-outline" type="button">Quantil berechnen</button>`;
      controls.querySelectorAll('input').forEach((input) => input.addEventListener('input', drawDistribution));
    } else if (mode === 'exponential') {
      controls.innerHTML = `${field('Rate λ', 'exponential-rate', 1, 'min="0.000001" step="any"')}${field('Quantil p', 'exponential-p', 0.95, 'min="0.000001" max="0.999999" step="any"')}<button id="distribution-quantile" class="button button-outline" type="button">Quantil berechnen</button>`;
      controls.querySelectorAll('input').forEach((input) => input.addEventListener('input', drawDistribution));
    } else if (mode === 'gamma') {
      controls.innerHTML = `${field('Form k', 'gamma-shape', 2, 'min="0.000001" step="any"')}${field('Skala θ', 'gamma-scale', 1, 'min="0.000001" step="any"')}${field('Quantil p', 'gamma-p', 0.95, 'min="0.000001" max="0.999999" step="any"')}<button id="distribution-quantile" class="button button-outline" type="button">Quantil berechnen</button>`;
      controls.querySelectorAll('input').forEach((input) => input.addEventListener('input', drawDistribution));
    } else if (mode === 'beta') {
      controls.innerHTML = `${field('Alpha α', 'beta-alpha', 2, 'min="0.000001" step="any"')}${field('Beta β', 'beta-beta', 2, 'min="0.000001" step="any"')}${field('Quantil p', 'beta-p', 0.95, 'min="0.000001" max="0.999999" step="any"')}<button id="distribution-quantile" class="button button-outline" type="button">Quantil berechnen</button>`;
      controls.querySelectorAll('input').forEach((input) => input.addEventListener('input', drawDistribution));
    } else if (mode === 'chisquare') {
      controls.innerHTML = `${field('Freiheitsgrade ν', 'chisquare-df', 5, 'min="1" max="1000" step="1"')}${field('Quantil p', 'chisquare-p', 0.95, 'min="0.000001" max="0.999999" step="any"')}<button id="distribution-quantile" class="button button-outline" type="button">Quantil berechnen</button>`;
      controls.querySelectorAll('input').forEach((input) => input.addEventListener('input', drawDistribution));
    } else if (mode === 'f') {
      controls.innerHTML = `${field('FG Zähler ν₁', 'f-df1', 5, 'min="1" max="1000" step="1"')}${field('FG Nenner ν₂', 'f-df2', 10, 'min="1" max="1000" step="1"')}${field('Quantil p', 'f-p', 0.95, 'min="0.000001" max="0.999999" step="any"')}<button id="distribution-quantile" class="button button-outline" type="button">Quantil berechnen</button>`;
      controls.querySelectorAll('input').forEach((input) => input.addEventListener('input', drawDistribution));
    } else {
      document.querySelector('#probability-result').textContent = '';
    }
    const quantileButton = controls.querySelector('#distribution-quantile');
    if (quantileButton) quantileButton.addEventListener('click', () => calculateDistributionQuantile(mode, controls));
  }

  function calculateDistributionQuantile(mode, controls) {
    try {
      let quantile;
      if (mode === 'poisson') {
        quantile = poissonQuantile(Number(controls.querySelector('#poisson-p').value), Number(controls.querySelector('#poisson-lambda').value));
      } else if (mode === 'exponential') {
        quantile = exponentialQuantile(Number(controls.querySelector('#exponential-p').value), Number(controls.querySelector('#exponential-rate').value));
      } else if (mode === 'gamma') {
        quantile = gammaQuantile(Number(controls.querySelector('#gamma-p').value), Number(controls.querySelector('#gamma-shape').value), Number(controls.querySelector('#gamma-scale').value));
      } else if (mode === 'beta') {
        quantile = betaQuantile(Number(controls.querySelector('#beta-p').value), Number(controls.querySelector('#beta-alpha').value), Number(controls.querySelector('#beta-beta').value));
      } else if (mode === 'chisquare') {
        quantile = chiSquareQuantile(Number(controls.querySelector('#chisquare-p').value), Number(controls.querySelector('#chisquare-df').value));
      } else if (mode === 'f') {
        quantile = fQuantile(Number(controls.querySelector('#f-p').value), Number(controls.querySelector('#f-df1').value), Number(controls.querySelector('#f-df2').value));
      } else {
        return;
      }
      document.querySelector('#probability-result').textContent =
        `${mode === 'poisson' ? 'diskretes Quantil' : 'Quantil'} q ≈ ${formatValue(quantile, 8)}`;
    } catch (error) {
      document.querySelector('#probability-result').textContent = error.message;
    }
  }

  function renderBivariateAnalysis() {
    state.statsXSource = document.querySelector('#statistics-x-data').value;
    state.statsYSource = document.querySelector('#statistics-y-data').value;
    const summary = document.querySelector('#bivariate-summary');
    try {
      const xValues = parseDataSet(state.statsXSource);
      const yValues = parseDataSet(state.statsYSource);
      const fit = analyzePairedData(xValues, yValues, state.statsConfidence);
      state.bivariate = { xValues, yValues, fit };
      const interval = fit.slopeConfidenceInterval;
      summary.innerHTML = [
        ['Wertepaare n', fit.count],
        ['Pearson r', formatValue(fit.correlation, 6)],
        ['Spearman ρ', formatValue(fit.spearmanCorrelation, 6)],
        ['Steigung b₁', formatValue(fit.slope)],
        ['Achsenabschnitt b₀', formatValue(fit.intercept)],
        ['Bestimmtheitsmaß R²', formatValue(fit.rSquared)],
        [`${Math.round(state.statsConfidence * 100)} % KI für b₁`, `${formatValue(interval.lower)} bis ${formatValue(interval.upper)}`],
        ['p-Wert für b₁ = 0', formatPValue(fit.pValue)],
        ['Standardfehler der Residuen', formatValue(fit.residualStandardError)],
      ].map(([label, value]) =>
        `<article class="stat-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></article>`,
      ).join('');
      const diagnostics = regressionDiagnostics(xValues, yValues);
      summary.insertAdjacentHTML('beforeend',
        `<article class="stat-card"><span>Durbin-Watson</span><strong>${diagnostics.durbinWatson === null ? 'nicht definiert' : formatValue(diagnostics.durbinWatson, 6)}</strong></article>` +
        `<article class="stat-card"><span>Einflussreich nach Cook d</span><strong>${diagnostics.influential.length}</strong></article>` +
        `<article class="stat-card"><span>Max. standard. Residuum</span><strong>${formatValue(Math.max(...diagnostics.standardizedResiduals.map(Math.abs)), 6)}</strong></article>`);
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-label', 'Streudiagramm mit linearer Regressionsgerade');
      document.querySelector('#bivariate-plot').replaceChildren(canvas);
      drawBivariateChart();
    } catch (error) {
      state.bivariate = null;
      summary.innerHTML = `<div class="module-error">${escapeHtml(error.message)}</div>`;
      document.querySelector('#bivariate-plot').replaceChildren();
    }
  }

  function renderMultipleRegression() {
    const summary = document.querySelector('#multiple-regression-summary');
    const table = document.querySelector('#multiple-regression-coefficients');
    try {
      const predictors = parseRegressionMatrix(document.querySelector('#statistics-multiple-x').value);
      const response = parseDataSet(document.querySelector('#statistics-multiple-y').value);
      const fit = multipleLinearRegression(predictors, response, state.statsConfidence);
      const correction = document.querySelector('#statistics-multiple-correction').value;
      const adjustedPValues = adjustPValues(
        fit.coefficients.slice(1).map((coefficient) => coefficient.pValue),
        correction,
      );
      summary.innerHTML = [
        ['Beobachtungen n', fit.count],
        ['Prädiktoren', fit.predictorCount],
        ['Bestimmtheitsmaß R²', formatValue(fit.rSquared)],
        ['Korrigiertes R²', formatValue(fit.adjustedRSquared)],
        ['F-Modelltest', formatValue(fit.fStatistic)],
        ['p-Wert Modell', formatPValue(fit.modelPValue)],
        ['Residuenstandardfehler', formatValue(fit.residualStandardError)],
      ].map(([label, value]) =>
        `<article class="stat-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></article>`,
      ).join('');
      const rows = fit.coefficients.map((coefficient, index) =>
        `<tr><th scope="row">${escapeHtml(coefficient.term)}</th><td>${formatValue(coefficient.estimate, 6)}</td>` +
        `<td>${formatValue(coefficient.standardError, 6)}</td><td>${formatValue(coefficient.testStatistic, 6)}</td>` +
        `<td>${formatPValue(coefficient.pValue)}</td><td>${index === 0 ? 'nicht anwendbar' : formatPValue(adjustedPValues[index - 1])}</td>` +
        `<td>${formatValue(coefficient.confidenceInterval.lower, 6)} bis ${formatValue(coefficient.confidenceInterval.upper, 6)}</td></tr>`,
      ).join('');
      table.innerHTML = `<table class="regression-table"><caption>Koeffizientenschätzung und ${Math.round(fit.confidence * 100)} % Konfidenzintervalle</caption>` +
        `<thead><tr><th scope="col">Term</th><th scope="col">Schätzung</th><th scope="col">SE</th><th scope="col">t</th><th scope="col">p unbereinigt</th><th scope="col">p bereinigt (${escapeHtml(correction)})</th><th scope="col">Konfidenzintervall</th></tr></thead>` +
        `<tbody>${rows}</tbody></table>`;
    } catch (error) {
      summary.innerHTML = `<div class="module-error">${escapeHtml(error.message)}</div>`;
      table.replaceChildren();
    }
  }

  function renderLogisticRegression() {
    const summary = document.querySelector('#logistic-summary');
    const confusion = document.querySelector('#logistic-confusion');
    const table = document.querySelector('#logistic-coefficients');
    try {
      const predictors = parseRegressionMatrix(document.querySelector('#statistics-logistic-x').value);
      const response = parseDataSet(document.querySelector('#statistics-logistic-y').value);
      const fit = logisticRegression(predictors, response);
      const classification = binaryClassificationMetrics(
        fit.probabilities,
        response,
        document.querySelector('#statistics-logistic-threshold').valueAsNumber,
      );
      summary.innerHTML = [
        ['Beobachtungen n', fit.count],
        ['Prädiktoren', fit.predictorCount],
        ['Likelihood-Ratio χ²', formatValue(fit.likelihoodRatio, 6)],
        ['Freiheitsgrade', String(fit.likelihoodRatioDegreesOfFreedom)],
        ['p-Wert Modell', formatPValue(fit.likelihoodRatioPValue)],
        ['McFadden R²', formatValue(fit.mcfaddenRSquared, 6)],
        ['Deviance', formatValue(fit.deviance, 6)],
        ['ROC-AUC', formatValue(fit.rocAuc, 6)],
        ['Brier-Score', formatValue(fit.brierScore, 6)],
        ['Entscheidungsschwelle', `${formatValue(classification.threshold * 100, 2)} %`],
        ['Klassifikationsgenauigkeit', `${formatValue(classification.accuracy * 100, 2)} %`],
        ['Sensitivität', `${formatValue(classification.sensitivity * 100, 2)} %`],
        ['Spezifität', `${formatValue(classification.specificity * 100, 2)} %`],
      ].map(([label, value]) =>
        `<article class="stat-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></article>`,
      ).join('');
      confusion.innerHTML = `<table class="regression-table"><caption>Konfusionsmatrix bei Schwelle ${formatValue(classification.threshold, 2)}</caption>` +
        '<thead><tr><th scope="col">Tatsächliche Klasse</th><th scope="col">Vorhergesagt 1</th><th scope="col">Vorhergesagt 0</th></tr></thead>' +
        `<tbody><tr><th scope="row">1</th><td data-confusion-cell="true-positive">${classification.truePositives}</td>` +
        `<td data-confusion-cell="false-negative">${classification.falseNegatives}</td></tr>` +
        `<tr><th scope="row">0</th><td data-confusion-cell="false-positive">${classification.falsePositives}</td>` +
        `<td data-confusion-cell="true-negative">${classification.trueNegatives}</td></tr></tbody></table>`;
      const rows = fit.coefficients.map((coefficient) =>
        `<tr><th scope="row">${escapeHtml(coefficient.term)}</th><td>${formatValue(coefficient.estimate, 6)}</td>` +
        `<td>${formatValue(coefficient.oddsRatio, 6)}</td>` +
        `<td>${formatValue(coefficient.oddsRatioConfidenceInterval.lower, 6)} bis ${formatValue(coefficient.oddsRatioConfidenceInterval.upper, 6)}</td>` +
        `<td>${formatValue(coefficient.standardError, 6)}</td><td>${formatValue(coefficient.statistic, 6)}</td>` +
        `<td>${formatPValue(coefficient.pValue)}</td><td>${formatValue(coefficient.confidenceInterval.lower, 6)} bis ${formatValue(coefficient.confidenceInterval.upper, 6)}</td></tr>`,
      ).join('');
      table.innerHTML = `<table class="regression-table"><caption>Koeffizienten, Wald-Tests und ${Math.round(fit.coefficients[0].confidenceInterval.confidence * 100)} % Konfidenzintervalle</caption>` +
        '<thead><tr><th scope="col">Term</th><th scope="col">Logit-Koeffizient</th><th scope="col">Odds Ratio</th><th scope="col">KI Odds Ratio</th>' +
        '<th scope="col">SE</th><th scope="col">z</th><th scope="col">p-Wert</th><th scope="col">KI Koeffizient</th></tr></thead>' +
        `<tbody>${rows}</tbody></table>`;
    } catch (error) {
      summary.innerHTML = `<div class="module-error">${escapeHtml(error.message)}</div>`;
      confusion.replaceChildren();
      table.replaceChildren();
    }
  }

  function renderPoissonRegression() {
    const summary = document.querySelector('#poisson-summary');
    const table = document.querySelector('#poisson-coefficients');
    try {
      const predictors = parseRegressionMatrix(document.querySelector('#statistics-poisson-x').value);
      const response = parseDataSet(document.querySelector('#statistics-poisson-y').value);
      const exposureSource = document.querySelector('#statistics-poisson-exposure').value.trim();
      const exposure = exposureSource ? parseDataSet(exposureSource) : undefined;
      const fit = poissonRegression(predictors, response, exposure);
      summary.innerHTML = [
        ['Beobachtungen n', fit.count],
        ['Prädiktoren', fit.predictorCount],
        ['Likelihood-Ratio χ²', formatValue(fit.likelihoodRatio, 6)],
        ['Freiheitsgrade', String(fit.likelihoodRatioDegreesOfFreedom)],
        ['p-Wert Modell', formatPValue(fit.likelihoodRatioPValue)],
        ['Pearson-Dispersion χ²', formatValue(fit.pearsonChiSquare, 6)],
        ['Dispersion χ² / FG', formatValue(fit.pearsonDispersion, 6)],
        ['p-Wert Überdispersion', formatPValue(fit.overdispersionPValue)],
        ['McFadden R²', formatValue(fit.mcfaddenRSquared, 6)],
        ['Residuen-Deviance', formatValue(fit.deviance, 6)],
        ['Iterationen', String(fit.iterations)],
      ].map(([label, value]) =>
        `<article class="stat-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></article>`,
      ).join('');
      const rows = fit.coefficients.map((coefficient) =>
        `<tr><th scope="row">${escapeHtml(coefficient.term)}</th><td>${formatValue(coefficient.estimate, 6)}</td>` +
        `<td>${formatValue(coefficient.standardError, 6)}</td><td>${formatValue(coefficient.statistic, 6)}</td>` +
        `<td>${formatPValue(coefficient.pValue)}</td><td>${formatValue(coefficient.confidenceInterval.lower, 6)} bis ${formatValue(coefficient.confidenceInterval.upper, 6)}</td></tr>`,
      ).join('');
      table.innerHTML = `<table class="regression-table"><caption>Koeffizienten, Wald-Tests und ${Math.round(fit.coefficients[0].confidenceInterval.confidence * 100)} % Konfidenzintervalle</caption>` +
        '<thead><tr><th scope="col">Term</th><th scope="col">Schätzung</th><th scope="col">SE</th><th scope="col">z</th><th scope="col">p-Wert</th><th scope="col">Konfidenzintervall</th></tr></thead>' +
        `<tbody>${rows}</tbody></table>`;
    } catch (error) {
      summary.innerHTML = `<div class="module-error">${escapeHtml(error.message)}</div>`;
      table.replaceChildren();
    }
  }

  function renderPca() {
    const summary = document.querySelector('#pca-summary');
    const results = document.querySelector('#pca-results');
    try {
      const data = parseRegressionMatrix(document.querySelector('#statistics-pca-data').value);
      const standardize = document.querySelector('#statistics-pca-scaling').value === 'standardize';
      const pca = principalComponentAnalysis(data, standardize);
      summary.innerHTML = [
        ['Beobachtungen', pca.count],
        ['Variablen', pca.variableCount],
        ['Skalierung', standardize ? 'standardisiert' : 'Originalskala'],
        ['Anteil PC1', `${formatValue(pca.explainedVarianceRatios[0] * 100, 2)} %`],
      ].map(([label, value]) =>
        `<article class="stat-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></article>`,
      ).join('');
      const componentHeaders = pca.eigenvalues.map((_, index) => `<th scope="col">PC${index + 1}</th>`).join('');
      const componentRows = pca.eigenvalues.map((eigenvalue, index) =>
        `<tr><th scope="row">PC${index + 1}</th><td>${formatValue(eigenvalue, 6)}</td>` +
        `<td>${formatValue(pca.explainedVarianceRatios[index] * 100, 2)} %</td>` +
        `<td>${formatValue(pca.cumulativeExplainedVariance[index] * 100, 2)} %</td></tr>`,
      ).join('');
      const loadingRows = pca.loadings.map((loadings, variable) =>
        `<tr><th scope="row">Variable ${variable + 1}</th>${loadings.map((value) => `<td>${formatValue(value, 6)}</td>`).join('')}</tr>`,
      ).join('');
      const displayedScores = pca.scores.slice(0, 5).map((scores, observation) =>
        `<tr><th scope="row">${observation + 1}</th>${scores.map((value) => `<td>${formatValue(value, 6)}</td>`).join('')}</tr>`,
      ).join('');
      results.innerHTML =
        `<div class="pca-table-wrap"><table class="pca-table"><caption>Eigenwerte und erklärte Varianz</caption>` +
        '<thead><tr><th scope="col">Komponente</th><th scope="col">Eigenwert</th><th scope="col">Erklärt</th><th scope="col">Kumuliert</th></tr></thead>' +
        `<tbody>${componentRows}</tbody></table></div>` +
        `<div class="pca-table-wrap"><table class="pca-table"><caption>Komponentenladungen</caption><thead><tr><th scope="col">Variable</th>${componentHeaders}</tr></thead><tbody>${loadingRows}</tbody></table></div>` +
        `<div class="pca-table-wrap"><table class="pca-table"><caption>Komponentenwerte der ersten ${Math.min(5, pca.count)} Beobachtungen</caption>` +
        `<thead><tr><th scope="col">Beobachtung</th>${componentHeaders}</tr></thead><tbody>${displayedScores}</tbody></table></div>`;
    } catch (error) {
      summary.innerHTML = `<div class="module-error">${escapeHtml(error.message)}</div>`;
      results.replaceChildren();
    }
  }

  function renderTwoWayAnova() {
    const summary = document.querySelector('#two-way-anova-summary');
    const table = document.querySelector('#two-way-anova-results');
    try {
      const observations = parseTwoWayAnovaData(
        document.querySelector('#statistics-two-way-data').value,
      );
      const result = twoWayAnova(observations);
      summary.innerHTML = [
        ['Beobachtungen', result.count],
        ['Stufen Faktor A', result.factorALevels.length],
        ['Stufen Faktor B', result.factorBLevels.length],
        ['Design', result.balanced ? 'balanciert' : 'unbalanciert'],
        ['Wiederholungen pro Zelle', result.balanced
          ? String(result.replicateCount)
          : `${Math.min(...result.replicateCounts.flat())} bis ${Math.max(...result.replicateCounts.flat())}`],
      ].map(([label, value]) =>
        `<article class="stat-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></article>`,
      ).join('');
      const effects = [
        ['Faktor A', result.factorA],
        ['Faktor B', result.factorB],
        ['Interaktion A × B', result.interaction],
      ];
      const rows = effects.map(([label, effect]) =>
        `<tr><th scope="row">${escapeHtml(label)}</th><td>${formatValue(effect.sumSquares, 6)}</td>` +
        `<td>${effect.degreesOfFreedom}</td><td>${formatValue(effect.meanSquare, 6)}</td>` +
        `<td>${formatValue(effect.statistic, 6)}</td><td>${formatPValue(effect.pValue)}</td></tr>`,
      ).join('') +
        `<tr><th scope="row">Residuum</th><td>${formatValue(result.error.sumSquares, 6)}</td>` +
        `<td>${result.error.degreesOfFreedom}</td><td>${formatValue(result.error.meanSquare, 6)}</td>` +
        '<td>nicht anwendbar</td><td>nicht anwendbar</td></tr>';
      table.innerHTML = `<table class="regression-table"><caption>Zwei-Faktor-ANOVA${result.balanced ? '' : ' mit Typ-II-Haupteffekten'}</caption>` +
        '<thead><tr><th scope="col">Quelle</th><th scope="col">Quadratsumme</th><th scope="col">FG</th><th scope="col">Mittleres Quadrat</th><th scope="col">F</th><th scope="col">p-Wert</th></tr></thead>' +
        `<tbody>${rows}</tbody></table>`;
    } catch (error) {
      summary.innerHTML = `<div class="module-error">${escapeHtml(error.message)}</div>`;
      table.replaceChildren();
    }
  }

  function renderRepeatedMeasuresAnova() {
    const summary = document.querySelector('#repeated-anova-summary');
    try {
      const data = parseRegressionMatrix(document.querySelector('#statistics-repeated-data').value);
      const result = repeatedMeasuresAnova(data);
      summary.innerHTML = [
        ['Personen', result.participantCount],
        ['Bedingungen', result.conditionCount],
        ['F-Statistik', formatValue(result.statistic, 6)],
        ['Greenhouse-Geisser ε', formatValue(result.epsilonGreenhouseGeisser, 6)],
        ['df unkorrigiert', `${result.conditionDegreesOfFreedom}, ${result.errorDegreesOfFreedom}`],
        ['df korrigiert', `${formatValue(result.correctedDegreesOfFreedom.numerator, 4)}, ${formatValue(result.correctedDegreesOfFreedom.denominator, 4)}`],
        ['p-Wert korrigiert', formatPValue(result.pValue)],
        ['Quadratsumme Fehler', formatValue(result.errorSumSquares, 6)],
      ].map(([label, value]) =>
        `<article class="stat-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></article>`,
      ).join('');
    } catch (error) {
      summary.innerHTML = `<div class="module-error">${escapeHtml(error.message)}</div>`;
    }
  }

  function formatPValue(value) {
    return value < 0.0001 ? '< 0,0001' : formatValue(value, 6);
  }

  function drawBivariateChart() {
    const canvas = document.querySelector('#bivariate-plot canvas');
    const data = state.bivariate;
    if (!canvas || !data) return;
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width < 1 || bounds.height < 1) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(bounds.width * ratio);
    canvas.height = Math.round(bounds.height * ratio);
    const context = canvas.getContext('2d');
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const width = bounds.width;
    const height = bounds.height;
    const margin = { top: 16, right: 20, bottom: 40, left: 56 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;
    const xMin = Math.min(...data.xValues);
    const xMax = Math.max(...data.xValues);
    const yMin = Math.min(...data.yValues);
    const yMax = Math.max(...data.yValues);
    const xPadding = (xMax - xMin) * 0.06;
    const yPadding = (yMax - yMin) * 0.08;
    const xDomain = [xMin - xPadding, xMax + xPadding];
    const yDomain = [yMin - yPadding, yMax + yPadding];
    const xFor = (value) => margin.left + (value - xDomain[0]) / (xDomain[1] - xDomain[0]) * plotWidth;
    const yFor = (value) => margin.top + plotHeight - (value - yDomain[0]) / (yDomain[1] - yDomain[0]) * plotHeight;
    context.clearRect(0, 0, width, height);
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.font = '10px "DM Sans", sans-serif';
    for (let tick = 0; tick <= 4; tick++) {
      const xValue = xDomain[0] + (xDomain[1] - xDomain[0]) * tick / 4;
      const yValue = yDomain[0] + (yDomain[1] - yDomain[0]) * tick / 4;
      const xPosition = xFor(xValue);
      const yPosition = yFor(yValue);
      context.strokeStyle = '#edf0f5';
      context.beginPath();
      context.moveTo(xPosition, margin.top);
      context.lineTo(xPosition, margin.top + plotHeight);
      context.moveTo(margin.left, yPosition);
      context.lineTo(margin.left + plotWidth, yPosition);
      context.stroke();
      context.fillStyle = '#78869c';
      context.textAlign = 'center';
      context.fillText(formatValue(xValue, 2), xPosition, height - 13);
      context.textAlign = 'right';
      context.fillText(formatValue(yValue, 2), margin.left - 8, yPosition + 3);
    }
    context.strokeStyle = '#6b86e4';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(xFor(xDomain[0]), yFor(data.fit.intercept + data.fit.slope * xDomain[0]));
    context.lineTo(xFor(xDomain[1]), yFor(data.fit.intercept + data.fit.slope * xDomain[1]));
    context.stroke();
    context.fillStyle = '#52ad91';
    data.xValues.forEach((value, index) => {
      context.beginPath();
      context.arc(xFor(value), yFor(data.yValues[index]), 3.5, 0, Math.PI * 2);
      context.fill();
    });
    context.textAlign = 'left';
  }


setupStatistics();

function initializeStatisticsNavigation() {
  const links = [...document.querySelectorAll('.statistics-section-tabs a[href^="#"]')];
  if (links.length === 0) return;

  const setCurrentLink = (currentLink) => {
    for (const link of links) {
      if (link === currentLink) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  };

  const updateCurrentSection = () => {
    const headerHeight = document.querySelector('.statistics-topbar')?.getBoundingClientRect().height ?? 0;
    const navHeight = document.querySelector('.statistics-section-tabs')?.getBoundingClientRect().height ?? 0;
    const scrollOffset = headerHeight + navHeight + 8;
    let currentLink = links[0];

    for (const link of links) {
      const target = document.querySelector(link.hash);
      if (target && target.getBoundingClientRect().top <= scrollOffset) currentLink = link;
    }

    setCurrentLink(currentLink);
  };

  links.forEach((link) => {
    link.addEventListener('click', () => setCurrentLink(link));
  });
  window.addEventListener('scroll', updateCurrentSection, { passive: true });
  window.addEventListener('hashchange', updateCurrentSection);
  updateCurrentSection();
}

initializeStatisticsNavigation();
document.documentElement.removeAttribute('data-app-loading');
