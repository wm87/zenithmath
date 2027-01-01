import { expect, test } from '@playwright/test';
import { exportGeoGebraFile } from '../modules/geometry/src/engines/compatibility.js';

test('geometry module, multivariable CAS, scripts, and classroom CORS work in Chromium', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  const response = await page.goto('/modules/geometry');
  expect(response?.ok()).toBe(true);

  const geometry = page.frameLocator('iframe');
  await expect(geometry.getByRole('tab', { name: 'Geometrie 2D' })).toBeVisible();
  await geometry.getByRole('tab', { name: 'CAS' }).click();
  await geometry.locator('#cas-expression').fill('x*y + y');
  await geometry.locator('#cas-symbol-variable').selectOption('y');
  await geometry.getByRole('button', { name: 'Symbolisch ableiten' }).click();
  await expect(geometry.locator('#cas-output')).toContainText('1 + x');
  await geometry.locator('#cas-multivariable-expression').fill('x^2 + x*y + y^2');
  await geometry.locator('[data-multivariable-action="gradient"]').click();
  await expect(geometry.locator('#cas-output')).toContainText('[4, 5]');
  await geometry.locator('[data-multivariable-action="hessian"]').click();
  await expect(geometry.locator('#cas-output')).toContainText('[2, 1] · [1, 2]');
  await geometry.locator('[data-multivariable-action="jacobian"]').click();
  await expect(geometry.locator('#cas-output')).toContainText('[4, 5] · [1, −1]');
  await geometry.locator('#cas-multivariable-expression').fill('x*y');
  await geometry.locator('[data-multivariable-action="integrate"]').click();
  await expect(geometry.locator('#cas-output')).toContainText('0,25');
  await geometry.locator('#cas-multivariable-expression').fill('x^2 + y^2');
  await geometry.locator('#cas-multivariable-x-lower').fill('-2');
  await geometry.locator('#cas-multivariable-x-upper').fill('2');
  await geometry.locator('#cas-multivariable-y-lower').fill('-2');
  await geometry.locator('#cas-multivariable-y-upper').fill('2');
  await geometry.locator('#cas-multivariable-coordinates').fill('1; 2');
  await geometry.locator('[data-multivariable-action="minimize"]').click();
  await expect(geometry.locator('#cas-output')).toContainText('Konvergiert');
  await expect(geometry.locator('#cas-output')).toContainText('x = 0, y = 0');

  await geometry.getByRole('tab', { name: 'Skripte' }).click();
  await geometry.locator('#script-editor').fill('let matrix = [1 2; 3 4]\nprint(trace(matrix))');
  await geometry.locator('#script-run').click();
  await expect(geometry.locator('#script-output')).toContainText('5');

  const construction = exportGeoGebraFile({
    objects: [
      { id: 'a', type: 'point', name: 'A', x: 0, y: 0 },
      { id: 'b', type: 'point', name: 'B', x: 2, y: 1 },
      { id: 's', type: 'segment', name: 's', from: 'a', to: 'b' },
      { id: 'g', type: 'line', name: 'g', from: 'a', to: 'b' },
      { id: 'k', type: 'circle', name: 'k', center: 'a', radiusPoint: 'b' },
      { id: 'i', type: 'point', name: 'I', intersectionOf: ['g', 'k', 1], x: 2, y: 1 },
    ],
    functions: [],
  });
  await geometry.getByRole('tab', { name: 'Geometrie 2D' }).click();
  await geometry.locator('#geogebra-ggb-import').setInputFiles({
    name: 'construction.ggb',
    mimeType: 'application/zip',
    buffer: Buffer.from(construction),
  });
  await expect(geometry.locator('#toast')).toContainText('3 Punkte, 3 Konstruktionen');
  await expect(geometry.getByRole('button', { name: 'I auswählen' })).toBeVisible();

  const classroomConfig = await geometry.locator('body').evaluate(async () => {
    const result = await fetch('/api/classroom/auth/config');
    return { status: result.status, body: await result.json() };
  });
  expect(classroomConfig.status).toBe(200);
  expect(classroomConfig.body).toMatchObject({ enabled: false, geolabOidcRequired: false });
  expect(pageErrors).toEqual([]);
});
