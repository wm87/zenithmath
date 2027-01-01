import { expect, test } from '@playwright/test';

async function waitForStatisticsStyles(statistics) {
  await expect.poll(() => statistics.locator('body').evaluate(
    (body) => getComputedStyle(body).backgroundColor,
  )).not.toBe('rgba(0, 0, 0, 0)');
}

test('matrices, geometry, and statistics load through the shared origin', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  const modules = [
    { path: '/modules/matrices', heading: 'Lineare Algebra', embedded: false },
    { path: '/modules/geometry', heading: 'Geometrie & Analysis', embedded: true },
    { path: '/modules/statistics', heading: 'Stochastik & Datenanalyse', embedded: true },
  ];

  let sharedOrigin;
  for (const module of modules) {
    const response = await page.goto(module.path);
    expect(response?.ok()).toBe(true);
    sharedOrigin ??= new URL(page.url()).origin;
    expect(new URL(page.url()).origin).toBe(sharedOrigin);

    let tabBar;
    if (module.embedded) {
      const frame = page.frameLocator('iframe');
      if (module.path === '/modules/geometry') {
        tabBar = frame.locator('.module-nav');
        await expect(frame.getByRole('tab', { name: 'Geometrie 2D' })).toBeVisible();
      } else {
        tabBar = frame.locator('.statistics-section-tabs');
        await expect(frame.getByRole('heading', { name: module.heading })).toBeVisible();
        await expect(frame.locator('.statistics-topbar')).toBeVisible();
        const statisticsNavigation = frame.getByRole('navigation', { name: 'Statistikbereiche' });
        await expect(statisticsNavigation).toBeVisible();
        await expect(statisticsNavigation.getByRole('link', { name: 'Datensatz' })).toHaveAttribute('aria-current', 'location');
        await statisticsNavigation.getByRole('link', { name: 'Regression' }).click();
        await expect(statisticsNavigation.getByRole('link', { name: 'Regression' })).toHaveAttribute('aria-current', 'location');
      }
      const embeddedFrame = page.frames().find((candidate) => candidate !== page.mainFrame());
      expect(embeddedFrame).toBeTruthy();
      expect(new URL(embeddedFrame.url()).origin).toBe(sharedOrigin);
    } else {
      tabBar = page.locator('.mp-sidebar-tabs');
      await expect(page.getByRole('heading', { name: module.heading })).toBeVisible();
      await expect(page.locator('.mp-header .mp-tabs')).toHaveCount(0);
      await expect(page.getByRole('tab', { name: 'SVD & Niedrigrang' })).toBeVisible();
      await expect(page.locator('.mp-header .mp-diagnostics-bar')).toHaveCount(0);
      await expect(page.locator('.mp-main > .mp-diagnostics-bar')).toBeVisible();
      await page.getByRole('tab', { name: 'Eigenwerte & Eigenvektoren' }).click();
      await expect(page.getByRole('heading', { name: 'Eigenwerte und Eigenvektoren' })).toBeVisible();
      await expect(page.getByRole('table', { name: 'Re(v1)' })).toBeVisible();
      await page.getByText('Komplexe Eingabematrix').click();
      await page.locator('#complex-eigen-real').fill('1; 2\n0; 3');
      await page.locator('#complex-eigen-imaginary').fill('1; 0\n0; -2');
      await page.getByRole('button', { name: 'Komplexe Eigenzerlegung berechnen' }).click();
      await expect(page.locator('#complex-eigen-results')).toContainText('1.0000 + 1.0000i');
      await expect(page.locator('#complex-eigen-results')).toContainText('3.0000 − 2.0000i');
      const svdTab = page.getByRole('tab', { name: 'SVD & Niedrigrang' });
      await svdTab.click();
      await expect(page.getByRole('heading', { name: 'Singulärwertzerlegung' })).toBeVisible();
      await expect(page.getByRole('table', { name: 'Rang-k-Näherung Aₖ' })).toBeVisible();
      const rankSlider = page.getByRole('slider', { name: 'Näherungsrang k' });
      await rankSlider.focus();
      await rankSlider.press('ArrowLeft');
      await expect(rankSlider).toHaveValue('2');
      await expect(page.getByText(/‖A − Aₖ‖F =/)).toBeVisible();
      await page.getByRole('tab', { name: 'Solver, RREF & eᴬ' }).click();
      await expect(page.getByRole('heading', { name: 'Mehrere rechte Seiten AX = B' })).toBeVisible();
      await expect(page.getByRole('table', { name: 'Lösungsmatrix X' })).toBeVisible();
      await expect(page.getByText(/Residuum ‖AX − B‖F =/)).toBeVisible();
      await page.getByRole('tab', { name: 'Arbeitsfläche' }).click();
      await page.getByRole('combobox', { name: 'Zeilen Matrix A' }).selectOption('2');
      await page.getByRole('combobox', { name: 'Spalten Matrix A' }).selectOption('3');
      await page.getByRole('combobox', { name: 'Zeilen Matrix B' }).selectOption('2');
      await page.getByRole('tab', { name: 'Solver, RREF & eᴬ' }).click();
      await expect(page.getByRole('table', { name: 'Least-Squares-Lösung X' })).toBeVisible();
      await expect(page.getByText(/numerischer Rang A = 2/)).toBeVisible();
    }
    if (module.path === '/modules/matrices') {
      await expect(tabBar).toHaveAttribute('aria-orientation', 'vertical');
    } else {
      await expect(tabBar).toHaveClass(/zenith-tabs/);
      await expect(tabBar.locator('.zenith-tab').first()).toBeVisible();
      const tabBarBox = await tabBar.boundingBox();
      expect(Math.round(tabBarBox?.height ?? -1)).toBe(44);
      expect(Math.round(tabBarBox?.y ?? -1)).toBe(128);
      const tabBarOverflow = await tabBar.evaluate((element) => ({
        clientHeight: element.clientHeight,
        overflowY: getComputedStyle(element).overflowY,
        scrollHeight: element.scrollHeight,
      }));
      expect(tabBarOverflow.overflowY).toBe('hidden');
      expect(tabBarOverflow.scrollHeight).toBeLessThanOrEqual(tabBarOverflow.clientHeight);
    }
    if (module.path !== '/modules/statistics') {
      const sidebarToggle = module.path === '/modules/matrices'
        ? page.locator('.mp-sidebar .zenith-sidebar-toggle')
        : page.frameLocator('iframe').locator('#sidebar-toggle');
      const sidebar = module.path === '/modules/matrices'
        ? page.locator('.mp-layout')
        : page.frameLocator('iframe').locator('.workspace');
      if (module.path === '/modules/geometry') {
        const sidebarBox = await sidebar.locator('.sidebar').boundingBox();
        const tabBarBox = await tabBar.boundingBox();
        expect(Math.round(sidebarBox?.y ?? -1)).toBe(Math.round(tabBarBox?.y ?? -2));
        expect(sidebarBox?.height ?? 0).toBeGreaterThan(tabBarBox?.height ?? 0);
      }
      const collapsedClass = module.path === '/modules/matrices'
        ? /mp-layout--sidebar-collapsed/
        : /sidebar-collapsed/;
      if (module.path === '/modules/geometry') {
        await expect(page.frameLocator('iframe').locator('.heading-tools #reset-button')).toBeVisible();
      }
      await expect(sidebarToggle).toHaveAttribute('aria-expanded', 'true');
      await sidebarToggle.click();
      await expect(sidebarToggle).toHaveAttribute('aria-expanded', 'false');
      await expect(sidebar).toHaveClass(collapsedClass);
      await sidebarToggle.click();
      await expect(sidebarToggle).toHaveAttribute('aria-expanded', 'true');
    }
    await expect(page.locator('.zm-footer')).toBeVisible();
  }

  expect(pageErrors).toEqual([]);
});

test('module picker is readable and stays within the viewport', async ({ page }) => {
  for (const width of [1151, 390]) {
    for (const route of ['/', '/modules/statistics']) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(route);
      await expect(page.getByRole('link', { name: 'Alle Module' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Module' }).click();

      const menu = page.locator('.zm-module-menu');
      await expect(menu).toBeVisible();
      const bounds = await menu.boundingBox();
      expect(bounds?.x ?? -1).toBeGreaterThanOrEqual(0);
      expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(width);
      const options = await menu.locator('.zm-module-option').evaluateAll((elements) =>
        elements.map((element) => ({
          height: element.getBoundingClientRect().height,
          descriptionsFit: [...element.querySelectorAll('small')].every((description) =>
            description.scrollWidth <= description.clientWidth,
          ),
        })),
      );
      expect(options).toHaveLength(5);
      expect(options.every((option) => option.height >= 72 && option.descriptionsFit)).toBe(true);
    }
  }
});

test('module navigation remains usable on narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto('/modules/matrices');
  const matrixTab = page.getByRole('tab', { name: 'Eigenwerte & Eigenvektoren' });
  const matrixSidebarToggle = page.locator('.mp-sidebar .zenith-sidebar-toggle');
  await expect(matrixSidebarToggle).toHaveAttribute('aria-expanded', 'false');
  await matrixSidebarToggle.click();
  await expect(matrixSidebarToggle).toHaveAttribute('aria-expanded', 'true');
  await matrixTab.click();
  await expect(matrixTab).toHaveAttribute('aria-selected', 'true');

  await page.goto('/modules/geometry');
  const geometry = page.frameLocator('iframe');
  const geometrySidebarToggle = geometry.locator('#sidebar-toggle');
  const graphingTab = geometry.getByRole('tab', { name: 'Graphing 2D' });
  await graphingTab.click();
  await expect(graphingTab).toHaveAttribute('aria-selected', 'true');
  await geometrySidebarToggle.scrollIntoViewIfNeeded();
  await geometrySidebarToggle.click();
  await expect(geometrySidebarToggle).toHaveAttribute('aria-expanded', 'false');

  await page.goto('/modules/statistics');
  const statistics = page.frameLocator('iframe');
  await expect(page.locator('.zm-header')).toBeVisible();
  await expect(statistics.getByRole('heading', { name: 'Stochastik & Datenanalyse' })).toBeVisible();
  await expect(statistics.locator('.statistics-topbar')).toBeVisible();
});

test('new math modules and platform pages work on one responsive origin', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/modules/number-theory');
  await expect(page.getByRole('heading', { name: 'Zahlen untersuchen' })).toBeVisible();
  await page.getByRole('button', { name: 'Berechnen', exact: true }).click();
  await expect(page.getByText('ggT(84, 30) = 6, kgV = 420')).toBeVisible();

  await page.goto('/modules/vector-geometry');
  await expect(page.getByRole('heading', { name: 'Vektoren, Geraden und Ebenen' })).toBeVisible();
  await page.getByRole('button', { name: 'Schnitt berechnen' }).click();
  await expect(page.getByText('Schnittpunkt: (3; 3; 3) (t = 3).')).toBeVisible();
  const dimensions = await page.locator('html').evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);

  await page.goto('/hilfe');
  await expect(page.getByRole('heading', { name: 'Schnell loslegen' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Vektorgeometrie/ })).toHaveAttribute(
    'href',
    '/modules/vector-geometry',
  );

  await page.goto('/impressum');
  await expect(page.getByText('Demoentwurf, nicht rechtsverbindlich.')).toBeVisible();
  await page.goto('/datenschutz');
  await expect(page.getByRole('heading', { name: 'Datenschutzhinweise' })).toBeVisible();
  await page.goto('/feedback');
  await expect(page.getByRole('button', { name: 'GitHub-Issue vorbereiten' })).toBeDisabled();
  await expect(page.getByRole('link', { name: 'Bericht lokal herunterladen' })).toBeVisible();

  expect(pageErrors).toEqual([]);
});

test('geometry sidebar collapses across every module tab', async ({ page }) => {
  await page.setViewportSize({ width: 1151, height: 800 });
  await page.goto('/modules/geometry');

  const geometry = page.frameLocator('iframe');
  const workspace = geometry.locator('.workspace');
  const sidebar = geometry.locator('#workspace-sidebar');
  const toggle = geometry.locator('#sidebar-toggle');
  const tabs = ['Geometrie 2D', 'Graphing 2D', '3D-Raum', 'CAS', 'Tabelle', 'Skripte', 'Unterricht'];

  for (const name of tabs) {
    const tab = geometry.getByRole('tab', { name });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect.poll(() => workspace.evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).gridTemplateColumns.split(' ')[0]),
    )).toBeLessThanOrEqual(60);
    const visibleSidebarChildren = await sidebar.evaluate((element) =>
      [...element.children]
        .filter((child) => getComputedStyle(child).display !== 'none')
        .map((child) => child.id || child.className),
    );
    expect(visibleSidebarChildren).toEqual(['sidebar-heading']);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  }
});

test('geometry workspace avoids horizontal overflow at tablet widths', async ({ page }) => {
  await page.goto('/modules/geometry');

  const geometry = page.frameLocator('iframe');
  const mainContent = geometry.locator('.main-content');
  const title = geometry.locator('#page-title');
  const sidebarTitle = geometry.locator('#workspace-title');
  const constructionTools = geometry.locator('.construction-tools');
  const coordinatePresetLabel = geometry.locator(
    '.geometry2d-preset-grid [data-geometry2d-preset="coordinate"] strong',
  );
  for (const width of [950, 1210]) {
    await page.setViewportSize({ width, height: 700 });
    await expect(mainContent).toBeVisible();
    await expect(title).toHaveCSS('white-space', 'nowrap');
    await expect(sidebarTitle).toHaveCSS('white-space', 'nowrap');
    const toolLayout = await constructionTools.evaluate((element) => ({
      columns: getComputedStyle(element).gridTemplateColumns.split(/\s+/).length,
      pointWidth: element.querySelector('[data-mode="point"]').getBoundingClientRect().width,
    }));
    expect(toolLayout.columns).toBe(3);
    expect(toolLayout.pointWidth).toBeGreaterThanOrEqual(60);
    const coordinateLabelFits = await coordinatePresetLabel.evaluate((element) =>
      element.scrollWidth <= element.clientWidth,
    );
    expect(coordinateLabelFits).toBe(true);
    const dimensions = await mainContent.evaluate((element) => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
    }));
    expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);
  }
});

test('geometry fits a 320px viewport and mobile actions have accessible names', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/modules/geometry');

  const geometry = page.frameLocator('iframe');
  const dimensions = await geometry.locator('html').evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(geometry.getByRole('button', { name: 'Arbeitsfläche exportieren' }))
    .toHaveAccessibleName('Arbeitsfläche exportieren');
  await expect(geometry.getByRole('button', { name: 'Arbeitsfläche speichern' }))
    .toHaveAccessibleName('Arbeitsfläche speichern');
});

test('secondary statistics text meets WCAG AA contrast', async ({ page }) => {
  await page.goto('/modules/statistics');

  const statistics = page.frameLocator('iframe');
  await waitForStatisticsStyles(statistics);
  const contrastRatios = await statistics.locator('body').evaluate((body) => {
    const luminance = (color) => {
      const channels = color.match(/\d+/g).slice(0, 3).map((channel) => Number(channel) / 255);
      const linear = channels.map((channel) => (
        channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
      ));
      return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
    };
    const contrast = (foreground, background) => {
      const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
      return (values[0] + 0.05) / (values[1] + 0.05);
    };
    const canvas = getComputedStyle(body).backgroundColor;
    return [
      ...[...body.querySelectorAll('.breadcrumb, .module-heading p, .statistics-method-note')]
        .map((element) => {
          const foreground = getComputedStyle(element).color;
          return {
            selector: element.className || element.tagName,
            foreground,
            background: canvas,
            ratio: contrast(foreground, canvas),
          };
        }),
      ...[...body.querySelectorAll('.stat-card span')]
        .map((element) => {
          const foreground = getComputedStyle(element).color;
          const background = getComputedStyle(element.parentElement).backgroundColor;
          return {
            selector: 'stat-card span',
            foreground,
            background,
            ratio: contrast(foreground, background),
          };
        }),
    ];
  });

  expect(contrastRatios.length).toBeGreaterThanOrEqual(4);
  expect(contrastRatios.every(({ ratio }) => ratio >= 4.5), JSON.stringify(contrastRatios)).toBe(true);
});

test('statistics analysis and workspace survive a reload', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.removeItem('zenithmath.statistics.workspace.v1'));
  await page.goto('/modules/statistics');

  const statistics = page.frameLocator('iframe');
  await waitForStatisticsStyles(statistics);
  await expect(statistics.getByRole('heading', { name: 'Stochastik & Datenanalyse' })).toBeVisible();
  await statistics.locator('#statistics-data').fill('2; 4; 6');
  await statistics.getByRole('button', { name: 'Datensatz analysieren' }).click();
  await expect(statistics.locator('#statistics-summary')).toContainText('4');
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem('zenithmath.statistics.workspace.v1'))?.statsSource,
  )).toBe('2; 4; 6');
  await statistics.locator('[data-multiple-regression-example]').click();
  await expect(statistics.locator('#multiple-regression-coefficients')).toContainText('Achsenabschnitt');
  await expect(statistics.locator('#multiple-regression-summary')).toContainText('R²');
  await expect(statistics.locator('#multiple-regression-coefficients')).toContainText('p bereinigt (holm)');
  await statistics.locator('#statistics-multiple-correction').selectOption('bonferroni');
  await expect(statistics.locator('#multiple-regression-coefficients')).toContainText('p bereinigt (bonferroni)');
  await statistics.locator('[data-logistic-example]').click();
  await expect(statistics.locator('#logistic-coefficients')).toContainText('Achsenabschnitt');
  await expect(statistics.locator('#logistic-coefficients')).toContainText('Odds Ratio');
  await expect(statistics.locator('#logistic-summary')).toContainText('Likelihood-Ratio');
  await expect(statistics.locator('#logistic-summary')).toContainText('ROC-AUC');
  await expect(statistics.locator('#logistic-summary')).toContainText('Brier-Score');
  await expect(statistics.locator('#logistic-summary')).toContainText('Entscheidungsschwelle');
  await statistics.locator('#statistics-logistic-threshold').fill('0.9');
  await expect(statistics.locator('#logistic-summary').locator('.stat-card').filter({ hasText: 'Sensitivität' }))
    .toContainText('0 %');
  await expect(statistics.locator('#logistic-summary').locator('.stat-card').filter({ hasText: 'Spezifität' }))
    .toContainText('100 %');
  await expect(statistics.locator('#logistic-confusion')).toContainText('Konfusionsmatrix');
  await expect(statistics.locator('[data-confusion-cell="true-positive"]')).toHaveText('0');
  await expect(statistics.locator('[data-confusion-cell="false-negative"]')).toHaveText('6');
  await expect(statistics.locator('[data-confusion-cell="true-negative"]')).toHaveText('4');
  await statistics.locator('[data-poisson-example]').click();
  await expect(statistics.locator('#poisson-coefficients')).toContainText('Achsenabschnitt');
  await expect(statistics.locator('#poisson-summary')).toContainText('Likelihood-Ratio');
  await expect(statistics.locator('#poisson-summary')).toContainText('Pearson-Dispersion');
  await expect(statistics.locator('#statistics-poisson-exposure')).toHaveValue('1; 2; 1; 2; 1; 2; 1; 2');
  await statistics.locator('[data-pca-example]').click();
  await expect(statistics.locator('#pca-results')).toContainText('Komponentenladungen');
  await expect(statistics.locator('#pca-results')).toContainText('PC1');
  await statistics.locator('#statistics-pca-scaling').selectOption('covariance');
  await statistics.locator('[data-two-way-anova-example]').click();
  await expect(statistics.locator('#two-way-anova-results')).toContainText('Interaktion A × B');
  await expect(statistics.locator('#two-way-anova-summary')).toContainText('Wiederholungen pro Zelle');
  await statistics.locator('#statistics-two-way-data').fill(
    'A1; B1; 1\nA1; B1; 2\nA1; B2; 5\nA1; B2; 6\nA2; B1; 5\nA2; B1; 6\nA2; B2; 1\nA2; B2; 2\nA1; B1; 3',
  );
  await statistics.getByRole('button', { name: 'Faktorielle ANOVA berechnen' }).click();
  await expect(statistics.locator('#two-way-anova-summary')).toContainText('unbalanciert');
  await expect(statistics.locator('#two-way-anova-results')).toContainText('Typ-II-Haupteffekten');
  await statistics.locator('[data-repeated-anova-example]').click();
  await expect(statistics.locator('#repeated-anova-summary')).toContainText('Greenhouse-Geisser ε');
  await expect(statistics.locator('#repeated-anova-summary')).toContainText('p-Wert korrigiert');
  await statistics.locator('#inference-kind').selectOption('welch-anova');
  await statistics.locator('#inference-example').click();
  await statistics.locator('#inference-run').click();
  await expect(statistics.locator('#inference-summary')).toContainText('FG Nenner');
  await expect(statistics.locator('#inference-details')).toContainText('Paarweise Welch-t-Tests mit Holm-Korrektur');
  await expect(statistics.locator('#inference-details')).toContainText('Gruppe A vs. Gruppe B');
  await expect(statistics.locator('#inference-assumption')).toContainText('Holm korrigiert');
  await statistics.locator('#inference-kind').selectOption('kruskal');
  await statistics.locator('#inference-example').click();
  await statistics.locator('#inference-run').click();
  await expect(statistics.locator('#inference-summary')).toContainText('H-Statistik');
  await expect(statistics.locator('#inference-details')).toContainText('Paarweise Dunn-Tests mit Holm-Korrektur');
  await expect(statistics.locator('#inference-details')).toContainText('Gruppe A vs. Gruppe B');
  await statistics.locator('#inference-kind').selectOption('mann-whitney');
  await statistics.locator('#inference-example').click();
  await statistics.locator('#inference-run').click();
  await expect(statistics.locator('#inference-summary')).toContainText('Exakter Permutationstest');
  await statistics.locator('#inference-kind').selectOption('wilcoxon');
  await statistics.locator('#inference-example').click();
  await statistics.locator('#inference-run').click();
  await expect(statistics.locator('#inference-summary')).toContainText('Exakter Permutationstest');
  await expect(statistics.locator('#inference-summary')).toContainText('Nicht-null-Paare');
  await statistics.locator('#inference-kind').selectOption('bootstrap-median');
  await statistics.locator('#inference-example').click();
  await statistics.locator('#inference-run').click();
  await expect(statistics.locator('#inference-summary')).toContainText('Bootstrap-Median');
  await expect(statistics.locator('#inference-summary')).toContainText('Perzentil-KI');
  await statistics.locator('#inference-kind').selectOption('bootstrap-bca');
  await statistics.locator('#inference-example').click();
  await statistics.locator('#inference-run').click();
  await expect(statistics.locator('#inference-summary')).toContainText('BCa-KI');
  await statistics.locator('#inference-kind').selectOption('binomial');
  await statistics.locator('#inference-example').click();
  await statistics.locator('#inference-run').click();
  await expect(statistics.locator('#inference-summary')).toContainText('7 / 10');
  await expect(statistics.locator('#inference-summary')).toContainText('Clopper-Pearson-KI');
  await statistics.locator('#inference-kind').selectOption('fisher-exact');
  await statistics.locator('#inference-example').click();
  await statistics.locator('#inference-run').click();
  await expect(statistics.locator('#inference-summary')).toContainText('Exakter Fisher-p-Wert');
  await expect(statistics.locator('#inference-summary')).toContainText('Mögliche Tabellen');
  await statistics.locator('#inference-kind').selectOption('mcnemar');
  await statistics.locator('#inference-example').click();
  await statistics.locator('#inference-run').click();
  await expect(statistics.locator('#inference-summary')).toContainText('Exakter zweiseitiger p-Wert');
  await expect(statistics.locator('#inference-summary')).toContainText('Diskordant: vorher 1, nachher 0');

  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem('zenithmath.statistics.workspace.v1'))?.multipleXSource,
  )).toContain('0; 0');
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem('zenithmath.statistics.workspace.v1'))?.logisticXSource,
  )).toContain('0\n0');
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem('zenithmath.statistics.workspace.v1'))?.logisticThreshold,
  )).toBe(0.9);
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem('zenithmath.statistics.workspace.v1'))?.poissonExposureSource,
  )).toContain('1; 2; 1');
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem('zenithmath.statistics.workspace.v1'))?.twoWayAnovaSource,
  )).toContain('A1; B1; 1');
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem('zenithmath.statistics.workspace.v1'))?.repeatedMeasuresSource,
  )).toContain('3; 4; 7');

  await page.reload();
  const restoredStatistics = page.frameLocator('iframe');
  await expect(restoredStatistics.locator('#statistics-data')).toHaveValue('2; 4; 6');
  await expect(restoredStatistics.locator('#statistics-summary')).toContainText('4');
  await expect(restoredStatistics.locator('#statistics-multiple-x')).toHaveValue(
    '0; 0\n1; 0\n0; 1\n1; 1\n2; 0\n0; 2\n2; 1\n1; 2',
  );
  await expect(restoredStatistics.locator('#multiple-regression-coefficients')).toContainText('Achsenabschnitt');
  await expect(restoredStatistics.locator('#logistic-coefficients')).toContainText('Achsenabschnitt');
  await expect(restoredStatistics.locator('#logistic-summary')).toContainText('McFadden R²');
  await expect(restoredStatistics.locator('#statistics-logistic-threshold')).toHaveValue('0.9');
  await expect(restoredStatistics.locator('#statistics-poisson-exposure')).toHaveValue('1; 2; 1; 2; 1; 2; 1; 2');
  await expect(restoredStatistics.locator('#poisson-coefficients')).toContainText('Achsenabschnitt');
  await expect(restoredStatistics.locator('#statistics-pca-scaling')).toHaveValue('covariance');
  await expect(restoredStatistics.locator('#pca-results')).toContainText('Komponentenwerte');
  await expect(restoredStatistics.locator('#two-way-anova-results')).toContainText('Interaktion A × B');
  await expect(restoredStatistics.locator('#repeated-anova-summary')).toContainText('p-Wert korrigiert');
});

test('statistics adopts data from a previous shared workspace', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('geolab-workspace', JSON.stringify({
      modules: {
        statsSource: '8; 10',
        statsMode: 'sample',
        statsConfidence: 0.9,
        statsXSource: '1; 2',
        statsYSource: '2; 4',
      },
    }));
  });
  await page.goto('/modules/statistics');

  const statistics = page.frameLocator('iframe');
  await expect(statistics.locator('#statistics-data')).toHaveValue('8; 10');
  await expect(statistics.locator('#statistics-confidence')).toHaveValue('0.9');
  const migratedWorkspace = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('zenithmath.statistics.workspace.v1'))
  );
  expect(migratedWorkspace).toMatchObject({
    statsSource: '8; 10',
    statsConfidence: 0.9,
    statsXSource: '1; 2',
    statsYSource: '2; 4',
  });
});
