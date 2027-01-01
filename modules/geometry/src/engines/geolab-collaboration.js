export function createCollaborationClient({ baseUrl = '', roomId, onRemote }) {
  let eventSource = null;
  let revision = 0;
  let token = localStorage.getItem(`geolab-token-${roomId}`) || '';
  let role = 'viewer';
  let accountId = '';
  let csrfToken = '';
  let oidcProtected = false;

  async function request(endpoint, { method = 'GET', body, allowNotFound = false } = {}) {
    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token && !oidcProtected) headers['X-Geolab-Token'] = token;
    if (method !== 'GET' && oidcProtected) {
      if (!csrfToken) throw new Error('Melde dich zuerst mit deinem Schulkonto an.');
      headers['X-CSRF-Token'] = csrfToken;
    }
    const url = endpoint.startsWith('classroom/')
      ? `${baseUrl}/api/${endpoint}`
      : `${baseUrl}/api/geolab/${endpoint}`;
    const response = await fetch(
      url,
      {
        method,
        credentials: 'include',
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      },
    );
    if (allowNotFound && response.status === 404) return null;
    if (!response.ok) {
      const payload = await response.json();
      throw new Error(payload.error ?? `GeoLab-Anfrage fehlgeschlagen: ${response.status}`);
    }
    if (response.status === 204) return null;
    return response.json();
  }

  async function access(name = 'Lokaler Nutzer', requestedRole = 'viewer') {
    const config = await request('classroom/auth/config');
    oidcProtected = config.geolabOidcRequired === true;
    if (oidcProtected) {
      const session = await request('classroom/auth/me');
      accountId = session.user.id;
      csrfToken = session.csrfToken;
    }
    const result = await request(`workspaces/${encodeURIComponent(roomId)}/access`, {
      method: 'POST',
      body: { name, role: requestedRole },
    });
    token = result.token ?? '';
    role = result.role;
    if (oidcProtected) localStorage.removeItem(`geolab-token-${roomId}`);
    else if (token) localStorage.setItem(`geolab-token-${roomId}`, token);
    return result;
  }

  async function load() {
    const record = await request(`workspaces/${encodeURIComponent(roomId)}`, { allowNotFound: true });
    if (!record) return null;
    revision = record.revision;
    return record;
  }

  async function save(document, nextRevision = revision + 1) {
    const record = await request(`workspaces/${encodeURIComponent(roomId)}`, {
      method: 'PUT',
      body: { revision: nextRevision, document },
    });
    revision = record.revision;
    return record;
  }

  function connect() {
    if (eventSource) eventSource.close();
    eventSource = new EventSource(
      `${baseUrl}/api/geolab/events/${encodeURIComponent(roomId)}`,
      { withCredentials: true },
    );
    eventSource.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (typeof payload.revision === 'number') revision = payload.revision;
        onRemote?.(payload);
      } catch {
        // Ignore malformed live events; persisted workspace remains authoritative.
      }
    };
    eventSource.onerror = () => {
      window.dispatchEvent(new CustomEvent('geolab-collaboration-state', {
        detail: { state: 'reconnecting', roomId },
      }));
    };
    eventSource.onopen = () => {
      window.dispatchEvent(new CustomEvent('geolab-collaboration-state', {
        detail: { state: 'connected', roomId },
      }));
    };
  }

  function close() {
    eventSource?.close();
    eventSource = null;
  }

  async function lock(objectId) {
    return request(`workspaces/${encodeURIComponent(roomId)}/locks`, {
      method: 'POST',
      body: { objectId },
    });
  }

  async function unlock(objectId) {
    return request(
      `workspaces/${encodeURIComponent(roomId)}/locks/${encodeURIComponent(objectId)}`,
      { method: 'DELETE' },
    );
  }

  async function setPermission(name, permissionRole) {
    return request(`workspaces/${encodeURIComponent(roomId)}/permissions`, {
      method: 'POST',
      body: oidcProtected
        ? { accountId: name, role: permissionRole }
        : { name, role: permissionRole },
    });
  }

  return {
    access, load, save, connect, close, lock, unlock, setPermission,
    getRevision: () => revision,
    getRole: () => role,
    getAccountId: () => accountId,
  };
}
