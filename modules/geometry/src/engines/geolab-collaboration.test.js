import assert from 'node:assert/strict';
import test from 'node:test';
import { createCollaborationClient } from './geolab-collaboration.js';

test('OIDC GeoLab clients use authenticated, CSRF-protected requests across devices', async (context) => {
  const storage = new Map([['geolab-token-room-1', 'legacy-token']]);
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const previousFetch = globalThis.fetch;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
    },
  });
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    const payload = url.endsWith('/api/classroom/auth/config')
      ? { enabled: true, geolabOidcRequired: true }
      : url.endsWith('/api/classroom/auth/me')
        ? { user: { id: 'oidc-sub-1' }, csrfToken: 'csrf-token' }
        : url.endsWith('/access')
          ? { role: 'owner', room: 'room-1', accountId: 'oidc-sub-1' }
          : options.method === 'PUT'
            ? { id: 'room-1', revision: 2, document: { value: 3 } }
            : url.endsWith('/room-1')
            ? { id: 'room-1', revision: 1, document: { value: 2 } }
              : { id: 'room-1', revision: 2, document: { value: 3 } };
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  context.after(() => {
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
    globalThis.fetch = previousFetch;
  });

  const client = createCollaborationClient({
    baseUrl: 'https://math.example.test',
    roomId: 'room-1',
  });
  const access = await client.access('Lehrkraft', 'viewer');
  assert.equal(access.role, 'owner');
  assert.equal(client.getAccountId(), 'oidc-sub-1');
  assert.equal(storage.has('geolab-token-room-1'), false);

  const loaded = await client.load();
  assert.deepEqual(loaded.document, { value: 2 });
  const saved = await client.save({ value: 3 });
  assert.equal(saved.revision, 2);

  const mutatingRequests = requests.filter(({ options }) => options.method === 'POST' || options.method === 'PUT');
  assert.equal(mutatingRequests.length, 2);
  for (const { options } of mutatingRequests) {
    assert.equal(options.credentials, 'include');
    assert.equal(options.headers['X-CSRF-Token'], 'csrf-token');
    assert.equal(options.headers['X-Geolab-Token'], undefined);
  }
  assert.equal(requests[0].url, 'https://math.example.test/api/classroom/auth/config');
});
