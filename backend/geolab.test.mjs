import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

async function waitForServer(url, attempts = 30) {
  for (let index = 0; index < attempts; index++) {
    try {
      const response = await fetch(`${url}/health`);
      if (response.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('GeoLab backend did not start.');
}

test('GeoLab roles, writes and object locks are enforced', async (context) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'geolab-backend-'));
  const port = 53610 + Math.floor(Math.random() * 1000);
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['backend/start.mjs'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'test',
      MATRIXPRO_BACKEND_PORT: String(port),
      MATRIXPRO_GEOLAB_STORE: temp,
      MATRIXPRO_CLASSROOM_STORE: path.join(temp, 'classrooms'),
      MATRIXPRO_BACKEND_ALLOWED_ORIGINS: 'http://127.0.0.1:5173',
    },
    stdio: 'ignore',
  });
  context.after(async () => {
    child.kill('SIGTERM');
    await rm(temp, { recursive: true, force: true });
  });

  await waitForServer(baseUrl);
  const room = `test-${Date.now()}`;

  const ownerResponse = await fetch(`${baseUrl}/api/geolab/workspaces/${room}/access`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Owner', role: 'owner' }),
  });
  assert.equal(ownerResponse.status, 200);
  const owner = await ownerResponse.json();

  const editorResponse = await fetch(`${baseUrl}/api/geolab/workspaces/${room}/access`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Editor', role: 'editor' }),
  });
  assert.equal(editorResponse.status, 200);
  const editor = await editorResponse.json();

  const viewerResponse = await fetch(`${baseUrl}/api/geolab/workspaces/${room}/access`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Viewer', role: 'viewer' }),
  });
  assert.equal(viewerResponse.status, 200);
  const viewer = await viewerResponse.json();

  const ownerWrite = await fetch(`${baseUrl}/api/geolab/workspaces/${room}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-Geolab-Token': owner.token },
    body: JSON.stringify({ revision: 1, document: { surfaceExpression: 'x^2' } }),
  });
  assert.equal(ownerWrite.status, 200);

  const editorWrite = await fetch(`${baseUrl}/api/geolab/workspaces/${room}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-Geolab-Token': editor.token },
    body: JSON.stringify({ revision: 2, document: { surfaceExpression: 'y^2' } }),
  });
  assert.equal(editorWrite.status, 200);

  const viewerWrite = await fetch(`${baseUrl}/api/geolab/workspaces/${room}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-Geolab-Token': viewer.token },
    body: JSON.stringify({ revision: 3, document: { surfaceExpression: 'z^2' } }),
  });
  assert.equal(viewerWrite.status, 403);

  const firstLock = await fetch(`${baseUrl}/api/geolab/workspaces/${room}/locks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Geolab-Token': owner.token },
    body: JSON.stringify({ objectId: 'solid-1' }),
  });
  assert.equal(firstLock.status, 200);

  const editorConflict = await fetch(`${baseUrl}/api/geolab/workspaces/${room}/locks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Geolab-Token': editor.token },
    body: JSON.stringify({ objectId: 'solid-1' }),
  });
  assert.equal(editorConflict.status, 409);

  const unlock = await fetch(`${baseUrl}/api/geolab/workspaces/${room}/locks/solid-1`, {
    method: 'DELETE',
    headers: { 'X-Geolab-Token': owner.token },
  });
  assert.equal(unlock.status, 200);

  const loaded = await fetch(`${baseUrl}/api/geolab/workspaces/${room}`);
  assert.equal(loaded.status, 200);
  const record = await loaded.json();
  assert.equal(record.revision, 2);
  assert.equal(record.document.surfaceExpression, 'y^2');
});
