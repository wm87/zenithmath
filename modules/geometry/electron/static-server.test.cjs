const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createStaticServer } = require('./static-server.cjs');

test('serves only files rooted in the bundled web directory on loopback', async (context) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'geolab-desktop-test-'));
  await fs.writeFile(path.join(root, 'index.html'), '<title>GeoLab</title>');
  await fs.mkdir(path.join(root, 'assets'));
  await fs.writeFile(path.join(root, 'assets', 'main.js'), 'export const ready = true;');
  context.after(() => fs.rm(root, { recursive: true, force: true }));

  const server = createStaticServer(root);
  context.after(() => server.close());
  const origin = await server.listen();
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);

  const page = await fetch(origin);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.equal(await page.text(), '<title>GeoLab</title>');

  const asset = await fetch(`${origin}/assets/main.js`);
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get('content-type'), /javascript/);

  assert.equal((await fetch(`${origin}/missing.js`)).status, 404);
  assert.equal((await fetch(`${origin}/%2e%2e%2foutside`)).status, 404);
  assert.equal((await fetch(origin, { method: 'POST' })).status, 405);
});
