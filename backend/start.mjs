import { createServer } from 'node:http';
import { exactForwardBound } from './server-exact.mjs';
import {
  auditKeyId,
  publicKeyBase64,
  signAuditPayload,
  verifyAuditRecord,
} from './audit.mjs';
import { calculateInputBound } from './server.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createOidcAuth } from './oidc.mjs';
import { createClassroomStore } from './classroom-store.mjs';

const PORT = Number(process.env.MATRIXPRO_BACKEND_PORT ?? 5190);
const HOST = process.env.MATRIXPRO_BACKEND_HOST ?? '127.0.0.1';
const MAX_BODY = 8 * 1024 * 1024;
const startedAt = Date.now();
const allowedOrigins = new Set(
  (
    process.env.MATRIXPRO_BACKEND_ALLOWED_ORIGINS ??
    'http://127.0.0.1:5191,http://localhost:5191,http://127.0.0.1:5192,http://localhost:5192'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
);
const rateWindows = new Map();

function addCorsHeaders(response, request) {
  const origin =
    typeof request.headers.origin === 'string' ? request.headers.origin : '';
  if (origin && allowedOrigins.has(origin)) {
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Vary', 'Origin');
    response.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Client-Request-ID, X-Geolab-Token, X-CSRF-Token');
  response.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  response.setHeader('Cache-Control', 'no-store');
  const requestId = typeof request.headers['x-client-request-id'] === 'string'
    ? request.headers['x-client-request-id'].slice(0, 80)
    : randomBytes(12).toString('hex');
  response.setHeader('X-Request-ID', requestId);
}

function rateLimit(request, pathname) {
  const ip = request.socket.remoteAddress ?? 'unknown';
  const category = pathname.startsWith('/api/audit') ? 'audit'
    : pathname.startsWith('/api/geolab') ? 'geolab'
      : pathname.startsWith('/api/classroom/auth') ? 'classroom-auth'
        : pathname.startsWith('/api/classrooms') ? 'classroom'
          : 'verify';
  const key = `${category}:${ip}`;
  const now = Date.now();
  const limit = category === 'audit' ? 30
    : category === 'classroom-auth' ? 240
      : category === 'classroom' ? 600
      : category === 'geolab' ? 240 : 120;
  const windowMs = 60_000;
  const current = rateWindows.get(key);
  if (!current || current.resetAt <= now) {
    rateWindows.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count++;
  return true;
}

function jsonResponse(response, status, payload) {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.end(JSON.stringify(payload));
}

async function readJson(request, maxBytes = MAX_BODY) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) throw new Error(`Request body exceeds ${Math.floor(maxBytes / 1024)} KB.`);
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

const geolabStore = process.env.MATRIXPRO_GEOLAB_STORE
  ? path.resolve(process.env.MATRIXPRO_GEOLAB_STORE)
  : path.resolve(process.cwd(), 'backend', 'geolab-store');
await mkdir(geolabStore, { recursive: true });
const geolabEvents = new Map();
const geolabMutationQueues = new Map();
const classroomAuth = createOidcAuth();
const geolabRequiresOidc = process.env.NODE_ENV === 'production' ||
  process.env.MATRIXPRO_OIDC_REQUIRED === 'true';
const classroomStore = createClassroomStore(
  process.env.MATRIXPRO_CLASSROOM_STORE
    ? path.resolve(process.env.MATRIXPRO_CLASSROOM_STORE)
    : path.resolve(process.cwd(), 'backend', 'classroom-store'),
);
if (classroomAuth.enabled && !allowedOrigins.has(classroomAuth.frontendOrigin)) {
  throw new Error('MATRIXPRO_CLASSROOM_FRONTEND_URL muss in MATRIXPRO_BACKEND_ALLOWED_ORIGINS enthalten sein.');
}

function tokenDigest(token) {
  return createHash('sha256').update(String(token)).digest('hex');
}

async function readGeolabRecord(id) {
  try {
    return JSON.parse(await readFile(await geolabWorkspacePath(id), 'utf8'));
  } catch (error) {
    if (error?.code === 'ENOENT') return null;
    throw error;
  }
}

async function withGeolabMutation(id, operation) {
  const previous = geolabMutationQueues.get(id) ?? Promise.resolve();
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const queued = previous.then(() => gate);
  geolabMutationQueues.set(id, queued);
  await previous;
  try {
    return await operation();
  } finally {
    release();
    if (geolabMutationQueues.get(id) === queued) geolabMutationQueues.delete(id);
  }
}

function authorizeGeolab(record, request, minimumRole = 'viewer') {
  if (!record?.permissions) return 'owner';
  const token = request.headers['x-geolab-token'];
  if (typeof token !== 'string') return null;
  const digest = tokenDigest(token);
  const match = Object.entries(record.permissions).find(([, permission]) =>
    permission.tokenDigest === digest);
  if (!match) return null;
  const role = match[1].role;
  const rank = { viewer: 1, editor: 2, owner: 3 };
  return rank[role] >= rank[minimumRole] ? role : null;
}

function safeWorkspaceId(value) {
  return /^[a-zA-Z0-9_-]{1,80}$/.test(value) ? value : null;
}

function readCookie(request, name) {
  const cookies = request.headers.cookie?.split(';') ?? [];
  for (const cookie of cookies) {
    const separator = cookie.indexOf('=');
    if (separator > 0 && cookie.slice(0, separator).trim() === name) {
      return cookie.slice(separator + 1).trim();
    }
  }
  return '';
}

function validCsrfToken(request, session) {
  const supplied = request.headers['x-csrf-token'];
  if (typeof supplied !== 'string' || supplied.length !== session.csrfToken.length) return false;
  return timingSafeEqual(Buffer.from(supplied), Buffer.from(session.csrfToken));
}

function getClassroomSession(request, response, mutating = false) {
  const session = classroomAuth.getSession(readCookie(request, 'geolab_session'));
  if (!session) {
    jsonResponse(response, 401, { error: 'Anmeldung erforderlich.' });
    return null;
  }
  if (mutating) {
    const origin = request.headers.origin;
    if (typeof origin !== 'string' || !allowedOrigins.has(origin) ||
      !validCsrfToken(request, session)) {
      jsonResponse(response, 403, { error: 'Ungültige Herkunft oder CSRF-Prüfung fehlgeschlagen.' });
      return null;
    }
  }
  return session;
}

function getGeolabSession(request, response, mutating = false) {
  if (!classroomAuth.enabled) {
    jsonResponse(response, 503, { error: 'GeoLab-Räume benötigen eine aktive OIDC-Anmeldung.' });
    return null;
  }
  return getClassroomSession(request, response, mutating);
}

function geolabIdentityRole(record, userId) {
  if (record?.ownerSub === userId) return 'owner';
  const role = record?.permissions?.[userId]?.role;
  return ['viewer', 'editor'].includes(role) ? role : null;
}

function authorizeGeolabRequest(record, request, response, minimumRole = 'viewer', mutating = false) {
  const rank = { viewer: 1, editor: 2, owner: 3 };
  if (geolabRequiresOidc) {
    const session = getGeolabSession(request, response, mutating);
    if (!session) return null;
    const role = geolabIdentityRole(record, session.user.id);
    if (!role || rank[role] < rank[minimumRole]) {
      jsonResponse(response, 403, { error: 'Kein ausreichender Zugriff auf diesen GeoLab-Raum.' });
      return null;
    }
    return { role, principal: session.user.name, session };
  }

  const role = authorizeGeolab(record, request, minimumRole);
  if (!role) {
    jsonResponse(response, 403, { error: 'Kein ausreichender Zugriff auf diesen GeoLab-Raum.' });
    return null;
  }
  const token = request.headers['x-geolab-token'];
  const principal = Object.entries(record.permissions ?? {}).find(([, permission]) =>
    permission.tokenDigest === tokenDigest(String(token)))?.[0] ?? 'Anonym';
  return { role, principal, session: null };
}

function authCookie(name, value, path, maxAge, secure) {
  return `${name}=${value}; Path=${path}; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

async function geolabWorkspacePath(id) {
  const safeId = safeWorkspaceId(id);
  if (!safeId) throw new Error('Ungültige GeoLab-Arbeitsflächen-ID.');
  return path.join(geolabStore, `${safeId}.json`);
}

export async function handleBackendRequest(request, response) {
  addCorsHeaders(response, request);
  const url = new URL(
    request.url ?? '/',
    `http://${request.headers.host ?? '127.0.0.1'}`
  );
  const origin =
    typeof request.headers.origin === 'string' ? request.headers.origin : '';
  if (origin && !allowedOrigins.has(origin)) {
    jsonResponse(response, 403, { error: 'Origin is not allowed.' });
    return;
  }
  if (request.method === 'OPTIONS') {
    response.writeHead(204, {
      'Access-Control-Allow-Origin': origin || '*',
      'Access-Control-Allow-Headers': 'Content-Type, X-Client-Request-ID, X-Geolab-Token, X-CSRF-Token',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      ...(origin ? { 'Access-Control-Allow-Credentials': 'true', Vary: 'Origin' } : {}),
    });
    response.end();
    return;
  }
  const requestIdHeader = request.headers['x-client-request-id'];
  const requestId =
    typeof requestIdHeader === 'string'
      ? requestIdHeader.slice(0, 128)
      : '';
  if (requestId) response.setHeader('X-Request-ID', requestId);
  if (!rateLimit(request, url.pathname)) {
    jsonResponse(response, 429, { error: 'Rate limit exceeded.' });
    return;
  }
  try {
    if (request.method === 'GET' && url.pathname === '/api/classroom/auth/config') {
      jsonResponse(response, 200, {
        enabled: classroomAuth.enabled,
        geolabOidcRequired: geolabRequiresOidc,
      });
      return;
    }
    if (request.method === 'GET' && url.pathname === '/api/classroom/auth/login') {
      const login = await classroomAuth.beginLogin();
      response.writeHead(302, {
        Location: login.url,
        'Set-Cookie': authCookie(
          'geolab_oidc_state', login.state, '/api/classroom/auth', 600, classroomAuth.secureCookies,
        ),
      });
      response.end();
      return;
    }
    if (request.method === 'GET' && url.pathname === '/api/classroom/auth/callback') {
      const result = await classroomAuth.completeLogin({
        code: url.searchParams.get('code'),
        state: url.searchParams.get('state'),
        cookieState: readCookie(request, 'geolab_oidc_state'),
      });
      const destination = new URL(result.redirectUrl);
      destination.searchParams.set('classroom-auth', 'success');
      response.writeHead(302, {
        Location: destination.href,
        'Set-Cookie': [
          authCookie(
            'geolab_session', result.sessionId, '/api', 8 * 60 * 60,
            classroomAuth.secureCookies,
          ),
          authCookie('geolab_session', '', '/api/classroom', 0, classroomAuth.secureCookies),
          authCookie('geolab_oidc_state', '', '/api/classroom/auth', 0, classroomAuth.secureCookies),
        ],
      });
      response.end();
      return;
    }
    if (request.method === 'GET' && url.pathname === '/api/classroom/auth/me') {
      const session = classroomAuth.getSession(readCookie(request, 'geolab_session'));
      if (!session) {
        jsonResponse(response, 401, { error: 'Anmeldung erforderlich.' });
        return;
      }
      jsonResponse(response, 200, session);
      return;
    }
    if (request.method === 'POST' && url.pathname === '/api/classroom/auth/logout') {
      const sessionId = readCookie(request, 'geolab_session');
      const session = getClassroomSession(request, response, true);
      if (!session) return;
      classroomAuth.revokeSession(sessionId);
      response.writeHead(204, {
        'Set-Cookie': [
          authCookie('geolab_session', '', '/api', 0, classroomAuth.secureCookies),
          authCookie('geolab_session', '', '/api/classroom', 0, classroomAuth.secureCookies),
        ],
      });
      response.end();
      return;
    }
    if (request.method === 'POST' && url.pathname === '/api/classrooms') {
      const session = getClassroomSession(request, response, true);
      if (!session) return;
      const body = await readJson(request, 256 * 1024);
      jsonResponse(response, 201, await classroomStore.create(session.user, body.title));
      return;
    }
    if (request.method === 'GET' && url.pathname.match(/^\/api\/classrooms\/[^/]+$/)) {
      const session = getClassroomSession(request, response);
      if (!session) return;
      const id = decodeURIComponent(url.pathname.split('/')[3] ?? '');
      jsonResponse(response, 200, await classroomStore.load(id, session.user));
      return;
    }
    if (request.method === 'GET' && url.pathname.match(/^\/api\/classrooms\/[^/]+\/results$/)) {
      const session = getClassroomSession(request, response);
      if (!session) return;
      const id = decodeURIComponent(url.pathname.split('/')[3] ?? '');
      jsonResponse(response, 200, await classroomStore.results(id, session.user));
      return;
    }
    if (request.method === 'POST' && url.pathname.match(/^\/api\/classrooms\/[^/]+\/tasks$/)) {
      const session = getClassroomSession(request, response, true);
      if (!session) return;
      const id = decodeURIComponent(url.pathname.split('/')[3] ?? '');
      const body = await readJson(request, 256 * 1024);
      jsonResponse(response, 200, await classroomStore.setTasks(id, session.user, body.tasks));
      return;
    }
    if (request.method === 'POST' && url.pathname.match(/^\/api\/classrooms\/[^/]+\/exams$/)) {
      const session = getClassroomSession(request, response, true);
      if (!session) return;
      const id = decodeURIComponent(url.pathname.split('/')[3] ?? '');
      const body = await readJson(request, 256 * 1024);
      jsonResponse(response, 201, await classroomStore.startExam(id, session.user, body));
      return;
    }
    if (request.method === 'POST' && url.pathname.match(/^\/api\/classrooms\/[^/]+\/submissions$/)) {
      const session = getClassroomSession(request, response, true);
      if (!session) return;
      const id = decodeURIComponent(url.pathname.split('/')[3] ?? '');
      const body = await readJson(request, 256 * 1024);
      jsonResponse(response, 201, await classroomStore.submitAnswer(id, session.user, body));
      return;
    }
    if (request.method === 'POST' && url.pathname.match(/^\/api\/classrooms\/[^/]+\/exams\/[^/]+\/end$/)) {
      const session = getClassroomSession(request, response, true);
      if (!session) return;
      const parts = url.pathname.split('/');
      const id = decodeURIComponent(parts[3] ?? '');
      const examId = decodeURIComponent(parts[5] ?? '');
      jsonResponse(response, 200, await classroomStore.endExam(id, session.user, examId));
      return;
    }
    if (request.method === 'GET' && url.pathname === '/health') {
      jsonResponse(response, 200, {
        status: 'ok',
        service: 'matrixpro-verification-backend',
        timestamp: new Date().toISOString(),
        uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
        startedAt: new Date(startedAt).toISOString(),
      });
      return;
    }
    if (request.method === 'GET' && url.pathname === '/api/audit/public-key') {
      jsonResponse(response, 200, {
        algorithm: 'Ed25519',
        publicKey: await publicKeyBase64(),
        keyId: await auditKeyId(),
      });
      return;
    }
    if (
      request.method === 'POST' &&
      url.pathname === '/api/verify/input-forward'
    ) {
      const body = await readJson(request);
      jsonResponse(response, 200, {
        ...calculateInputBound(body),
        method: 'outward-rounded interval Krawczyk',
        timestamp: new Date().toISOString(),
      });
      return;
    }
    if (
      request.method === 'POST' &&
      url.pathname === '/api/verify/exact-forward'
    ) {
      const body = await readJson(request);
      jsonResponse(response, 200, {
        ...exactForwardBound(body),
        method: 'exact rational Gaussian/normal equation',
        timestamp: new Date().toISOString(),
      });
      return;
    }
    if (request.method === 'POST' && url.pathname === '/api/audit/sign') {
      const body = await readJson(request);
      if (!body || typeof body !== 'object' || !body.payload) {
        throw new Error('Audit payload is required.');
      }
      const record = await signAuditPayload(body.payload);
      jsonResponse(response, 200, {
        record,
        publicKey: await publicKeyBase64(),
      });
      return;
    }
    if (request.method === 'POST' && url.pathname === '/api/audit/verify') {
      const body = await readJson(request);
      if (!body || typeof body !== 'object' || !body.record) {
        throw new Error('Audit record is required.');
      }
      jsonResponse(response, 200, {
        valid: verifyAuditRecord(body.record),
      });
      return;
    }
    if (request.method === 'POST' && url.pathname.match(/^\/api\/geolab\/workspaces\/[^/]+\/access$/)) {
      const id = decodeURIComponent(url.pathname.split('/')[4] ?? '');
      await geolabWorkspacePath(id);
      const session = geolabRequiresOidc ? getGeolabSession(request, response, true) : null;
      if (geolabRequiresOidc && !session) return;
      const body = await readJson(request);
      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : 'Anonym';
      let record = await readGeolabRecord(id);
      if (geolabRequiresOidc) {
        if (!record) {
          if (session.user.role !== 'teacher') {
            jsonResponse(response, 403, { error: 'Nur Lehrkräfte können einen GeoLab-Raum anlegen.' });
            return;
          }
          record = {
            id,
            ownerSub: session.user.id,
            revision: 0,
            document: null,
            updatedAt: new Date().toISOString(),
            permissions: {},
            locks: {},
          };
          await writeFile(await geolabWorkspacePath(id), JSON.stringify(record), 'utf8');
          jsonResponse(response, 200, {
            role: 'owner', room: id, name: session.user.name, accountId: session.user.id,
          });
          return;
        }
        const role = geolabIdentityRole(record, session.user.id);
        if (!role) {
          jsonResponse(response, 403, { error: 'Du wurdest nicht zu diesem GeoLab-Raum eingeladen.' });
          return;
        }
        jsonResponse(response, 200, {
          role, room: id, name: session.user.name, accountId: session.user.id,
        });
        return;
      }
      if (!record) {
        const token = randomBytes(24).toString('base64url');
        record = {
          id,
          revision: 0,
          document: null,
          updatedAt: new Date().toISOString(),
          permissions: {
            [name]: { role: 'owner', tokenDigest: tokenDigest(token) },
          },
          locks: {},
        };
        await writeFile(await geolabWorkspacePath(id), JSON.stringify(record), 'utf8');
        jsonResponse(response, 200, { token, role: 'owner', room: id, name });
      } else {
        const existingToken = typeof request.headers['x-geolab-token'] === 'string'
          ? request.headers['x-geolab-token']
          : '';
        const existing = record.permissions?.[name];
        if (existing && existing.tokenDigest === tokenDigest(existingToken)) {
          jsonResponse(response, 200, { token: existingToken, role: existing.role, room: id, name });
          return;
        }
        const requestedRole = body.role === 'editor' ? 'editor' : 'viewer';
        const token = randomBytes(24).toString('base64url');
        record.permissions ??= {};
        record.permissions[name] = { role: requestedRole, tokenDigest: tokenDigest(token) };
        await writeFile(await geolabWorkspacePath(id), JSON.stringify(record), 'utf8');
        jsonResponse(response, 200, { token, role: requestedRole, room: id, name });
      }
      return;
    }
    if (request.method === 'POST' && url.pathname.match(/^\/api\/geolab\/workspaces\/[^/]+\/permissions$/)) {
      const id = decodeURIComponent(url.pathname.split('/')[4] ?? '');
      const record = await readGeolabRecord(id);
      if (!record) throw new Error('Arbeitsfläche wurde nicht gefunden.');
      const authorization = authorizeGeolabRequest(record, request, response, 'owner', true);
      if (!authorization) return;
      const body = await readJson(request);
      if (geolabRequiresOidc) {
        const accountId = typeof body.accountId === 'string' ? body.accountId.trim() : '';
        const role = ['viewer', 'editor'].includes(body.role) ? body.role : null;
        if (!accountId || accountId.length > 256 || !role || accountId === record.ownerSub) {
          throw new Error('OIDC-Konto-ID und Rolle viewer oder editor sind erforderlich.');
        }
        record.permissions ??= {};
        record.permissions[accountId] = { role };
        await writeFile(await geolabWorkspacePath(id), JSON.stringify(record), 'utf8');
        jsonResponse(response, 200, { accountId, role });
        return;
      }
      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
      const role = ['viewer', 'editor', 'owner'].includes(body.role) ? body.role : null;
      if (!name || !role) throw new Error('Name und gültige Rolle sind erforderlich.');
      const existing = record.permissions?.[name];
      const token = existing?.tokenDigest ? null : randomBytes(24).toString('base64url');
      record.permissions ??= {};
      record.permissions[name] = {
        role,
        tokenDigest: existing?.tokenDigest ?? tokenDigest(token),
      };
      await writeFile(await geolabWorkspacePath(id), JSON.stringify(record), 'utf8');
      jsonResponse(response, 200, { name, role, token });
      return;
    }
    if (request.method === 'POST' && url.pathname.match(/^\/api\/geolab\/workspaces\/[^/]+\/locks$/)) {
      const id = decodeURIComponent(url.pathname.split('/')[4] ?? '');
      const record = await readGeolabRecord(id);
      if (!record) throw new Error('Arbeitsfläche wurde nicht gefunden.');
      const authorization = authorizeGeolabRequest(record, request, response, 'editor', true);
      if (!authorization) return;
      const body = await readJson(request);
      const objectId = typeof body.objectId === 'string' ? body.objectId.slice(0, 80) : '';
      if (!objectId) throw new Error('Objekt-ID ist erforderlich.');
      const principal = authorization.principal;
      const now = Date.now();
      const existing = record.locks?.[objectId];
      if (existing && existing.expiresAt > now && existing.principal !== principal) {
        jsonResponse(response, 409, {
          error: `Objekt ist von ${existing.principal} gesperrt.`,
          lock: existing,
        });
        return;
      }
      record.locks ??= {};
      record.locks[objectId] = {
        principal,
        expiresAt: now + 5 * 60 * 1000,
        acquiredAt: new Date(now).toISOString(),
      };
      await writeFile(await geolabWorkspacePath(id), JSON.stringify(record), 'utf8');
      jsonResponse(response, 200, { objectId, lock: record.locks[objectId] });
      return;
    }
    if (request.method === 'DELETE' && url.pathname.match(/^\/api\/geolab\/workspaces\/[^/]+\/locks\/[^/]+$/)) {
      const parts = url.pathname.split('/');
      const id = decodeURIComponent(parts[4] ?? '');
      const objectId = decodeURIComponent(parts[6] ?? '');
      const record = await readGeolabRecord(id);
      if (!record) throw new Error('Arbeitsfläche wurde nicht gefunden.');
      const authorization = authorizeGeolabRequest(record, request, response, 'editor', true);
      if (!authorization) return;
      record.locks ??= {};
      delete record.locks[objectId];
      await writeFile(await geolabWorkspacePath(id), JSON.stringify(record), 'utf8');
      jsonResponse(response, 200, { objectId, released: true });
      return;
    }
    if (request.method === 'PUT' && url.pathname.startsWith('/api/geolab/workspaces/')) {
      const id = decodeURIComponent(url.pathname.split('/').pop() ?? '');
      const existing = await readGeolabRecord(id);
      if (geolabRequiresOidc && !existing) {
        jsonResponse(response, 404, { error: 'Arbeitsfläche wurde nicht gefunden.' });
        return;
      }
      if (existing?.permissions || geolabRequiresOidc) {
        const authorization = authorizeGeolabRequest(existing, request, response, 'editor', true);
        if (!authorization) return;
      }
      const body = await readJson(request);
      if (!body || typeof body !== 'object' || typeof body.document !== 'object') {
        throw new Error('Ein GeoLab-Dokument ist erforderlich.');
      }
      const record = await withGeolabMutation(id, async () => {
        const latest = await readGeolabRecord(id);
        if (geolabRequiresOidc && !latest) {
          jsonResponse(response, 404, { error: 'Arbeitsfläche wurde nicht gefunden.' });
          return null;
        }
        if (latest?.permissions || geolabRequiresOidc) {
          const authorization = authorizeGeolabRequest(latest, request, response, 'editor', true);
          if (!authorization) return null;
        }
        const nextRevision = (latest?.revision ?? 0) + 1;
        if (!Number.isSafeInteger(body.revision) || body.revision !== nextRevision) {
          jsonResponse(response, 409, {
            error: 'Die Arbeitsfläche wurde inzwischen geändert. Lade den aktuellen Stand neu.',
            revision: latest?.revision ?? 0,
          });
          return null;
        }
        const updated = {
          id,
          revision: nextRevision,
          document: body.document,
          updatedAt: new Date().toISOString(),
          permissions: latest?.permissions,
          ...(latest?.ownerSub ? { ownerSub: latest.ownerSub } : {}),
          locks: latest?.locks ?? {},
        };
        await writeFile(await geolabWorkspacePath(id), JSON.stringify(updated), 'utf8');
        return updated;
      });
      if (!record) return;
      const subscribers = geolabEvents.get(id) ?? [];
      subscribers.forEach((subscriber) => subscriber(record));
      jsonResponse(response, 200, record);
      return;
    }
    if (request.method === 'GET' && url.pathname.startsWith('/api/geolab/workspaces/')) {
      const id = decodeURIComponent(url.pathname.split('/').pop() ?? '');
      await geolabWorkspacePath(id);
      const record = await readGeolabRecord(id);
      if (!record) {
        if (geolabRequiresOidc) {
          jsonResponse(response, 404, { error: 'Arbeitsfläche wurde nicht gefunden.' });
        } else {
          jsonResponse(response, 200, { id, revision: 0, document: null, updatedAt: null });
        }
        return;
      }
      if (geolabRequiresOidc && !authorizeGeolabRequest(record, request, response)) return;
      jsonResponse(response, 200, {
        id: record.id,
        revision: record.revision,
        document: record.document,
        updatedAt: record.updatedAt,
        ...(!geolabRequiresOidc ? {
          permissions: Object.fromEntries(
            Object.entries(record.permissions ?? {}).map(([name, permission]) =>
              [name, { role: permission.role }]),
          ),
        } : {}),
      });
      return;
    }
    if (request.method === 'POST' && url.pathname.startsWith('/api/geolab/events/')) {
      const id = decodeURIComponent(url.pathname.split('/').pop() ?? '');
      const record = await readGeolabRecord(id);
      if (!record) {
        jsonResponse(response, 404, { error: 'Arbeitsfläche wurde nicht gefunden.' });
        return;
      }
      if (!authorizeGeolabRequest(record, request, response, 'editor', true)) return;
      const body = await readJson(request);
      const event = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        type: typeof body.type === 'string' ? body.type.slice(0, 80) : 'update',
        payload: body.payload && typeof body.payload === 'object' ? body.payload : {},
        at: new Date().toISOString(),
      };
      const subscribers = geolabEvents.get(id) ?? [];
      subscribers.forEach((subscriber) => subscriber(event));
      jsonResponse(response, 200, event);
      return;
    }
    if (request.method === 'GET' && url.pathname.startsWith('/api/geolab/events/')) {
      const id = decodeURIComponent(url.pathname.split('/').pop() ?? '');
      const record = await readGeolabRecord(id);
      if (!record) {
        jsonResponse(response, 404, { error: 'Arbeitsfläche wurde nicht gefunden.' });
        return;
      }
      if (geolabRequiresOidc && !authorizeGeolabRequest(record, request, response)) return;
      response.statusCode = 200;
      response.setHeader('Content-Type', 'text/event-stream');
      response.setHeader('Cache-Control', 'no-cache');
      response.setHeader('Connection', 'keep-alive');
      response.write(': connected\n\n');
      const subscriber = (event) => {
        response.write(`data: ${JSON.stringify(event)}\n\n`);
      };
      const subscribers = geolabEvents.get(id) ?? [];
      subscribers.push(subscriber);
      geolabEvents.set(id, subscribers);
      const heartbeat = setInterval(() => response.write(': heartbeat\n\n'), 25_000);
      request.on('close', () => {
        clearInterval(heartbeat);
        const remaining = (geolabEvents.get(id) ?? []).filter((entry) => entry !== subscriber);
        geolabEvents.set(id, remaining);
      });
      return;
    }
    jsonResponse(response, 404, { error: 'Not found.' });
  } catch (error) {
    const status = Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599
      ? error.status : 400;
    jsonResponse(response, status, {
      error:
        error instanceof Error
          ? error.message
          : 'Verification backend request failed.',
    });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createServer(handleBackendRequest);
  server.listen(PORT, HOST, () => {
    console.log(`MatrixPro verification backend listening on http://${HOST}:${PORT}`);
  });

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      server.close(() => {
        process.exit(0);
      });
    });
  }
}
