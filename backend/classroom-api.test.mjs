import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import test from 'node:test';

function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function signedToken(privateKey, claims) {
  const header = encode({ alg: 'RS256', typ: 'JWT', kid: 'api-test-key' });
  const payload = encode(claims);
  const content = `${header}.${payload}`;
  return `${content}.${sign('RSA-SHA256', Buffer.from(content), privateKey).toString('base64url')}`;
}

async function listen(server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server.address().port;
}

async function waitForServer(url) {
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      if ((await fetch(`${url}/health`)).ok) return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
  throw new Error('Backend did not start for classroom API test.');
}

test('OIDC-protected classroom API enforces CSRF, roles, timed access, and private results', async (context) => {
  const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'matrixpro-classroom-api-'));
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'api-test-key', use: 'sig', alg: 'RS256' };
  let issuedNonce = '';
  const provider = createServer(async (request, response) => {
    if (request.url === '/issuer/.well-known/openid-configuration') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({
        issuer,
        authorization_endpoint: `${issuer}/authorize`,
        token_endpoint: `${issuer}/token`,
        jwks_uri: `${issuer}/keys`,
      }));
      return;
    }
    if (request.url === '/issuer/keys') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ keys: [jwk] }));
      return;
    }
    if (request.url === '/issuer/token' && request.method === 'POST') {
      let rawBody = '';
      for await (const chunk of request) rawBody += chunk;
      const code = new URLSearchParams(rawBody).get('code');
      const isTeacher = code === 'teacher-code';
      const timestamp = Math.floor(Date.now() / 1000);
      const idToken = signedToken(privateKey, {
        iss: issuer,
        aud: 'classroom-api-test',
        sub: isTeacher ? 'teacher-api-user' : 'student-api-user',
        name: isTeacher ? 'Lehrkraft API' : 'Lernende API',
        groups: isTeacher ? ['geolab-teachers'] : [],
        nonce: issuedNonce,
        iat: timestamp,
        exp: timestamp + 300,
      });
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ id_token: idToken, access_token: 'unused', token_type: 'Bearer' }));
      return;
    }
    response.writeHead(404);
    response.end();
  });
  const providerPort = await listen(provider);
  const issuer = `http://127.0.0.1:${providerPort}/issuer`;
  const backendPort = 54600 + Math.floor(Math.random() * 500);
  const backendUrl = `http://127.0.0.1:${backendPort}`;
  const child = spawn(process.execPath, ['backend/start.mjs'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'test',
      MATRIXPRO_BACKEND_PORT: String(backendPort),
      MATRIXPRO_GEOLAB_STORE: path.join(temporaryDirectory, 'geolab'),
      MATRIXPRO_CLASSROOM_STORE: path.join(temporaryDirectory, 'classrooms'),
      MATRIXPRO_OIDC_ISSUER: issuer,
      MATRIXPRO_OIDC_CLIENT_ID: 'classroom-api-test',
      MATRIXPRO_OIDC_REQUIRED: 'true',
      MATRIXPRO_OIDC_REDIRECT_URI: `${backendUrl}/api/classroom/auth/callback`,
      MATRIXPRO_CLASSROOM_FRONTEND_URL: 'http://127.0.0.1:5191/',
      MATRIXPRO_BACKEND_ALLOWED_ORIGINS: 'http://127.0.0.1:5191',
    },
    stdio: 'ignore',
  });
  context.after(async () => {
    if (child.exitCode === null) {
      child.kill('SIGTERM');
      await new Promise((resolve) => child.once('exit', resolve));
    }
    await new Promise((resolve) => provider.close(resolve));
    await rm(temporaryDirectory, { recursive: true, force: true });
  });
  await waitForServer(backendUrl);
  const allowedOrigin = 'http://127.0.0.1:5191';
  const authConfig = await fetch(`${backendUrl}/api/classroom/auth/config`, {
    headers: { Origin: allowedOrigin },
  });
  assert.equal(authConfig.headers.get('access-control-allow-origin'), allowedOrigin);
  assert.equal(authConfig.headers.get('access-control-allow-credentials'), 'true');
  assert.deepEqual(await authConfig.json(), { enabled: true, geolabOidcRequired: true });
  const preflight = await fetch(`${backendUrl}/api/classrooms`, {
    method: 'OPTIONS',
    headers: {
      Origin: allowedOrigin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type,x-csrf-token',
    },
  });
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get('access-control-allow-headers'), /X-CSRF-Token/i);

  async function signIn(code) {
    const login = await fetch(`${backendUrl}/api/classroom/auth/login`, { redirect: 'manual' });
    assert.equal(login.status, 302);
    const authorizationUrl = new URL(login.headers.get('location'));
    issuedNonce = authorizationUrl.searchParams.get('nonce');
    const state = authorizationUrl.searchParams.get('state');
    const stateCookie = login.headers.get('set-cookie').match(/geolab_oidc_state=([^;,]+)/)?.[1];
    assert.ok(stateCookie);
    const callback = await fetch(
      `${backendUrl}/api/classroom/auth/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`,
      { headers: { Cookie: `geolab_oidc_state=${stateCookie}` }, redirect: 'manual' },
    );
    assert.equal(callback.status, 302);
    const responseCookies = callback.headers.getSetCookie();
    assert.ok(responseCookies.some((cookie) => /geolab_session=[^;,]+; Path=\/api;/.test(cookie)));
    assert.ok(responseCookies.some((cookie) => /geolab_session=; Path=\/api\/classroom;/.test(cookie)));
    const sessionCookie = responseCookies.find((cookie) => /geolab_session=[^;,]+; Path=\/api;/.test(cookie))
      ?.match(/geolab_session=([^;,]+)/)?.[1];
    assert.ok(sessionCookie);
    const sessionResponse = await fetch(`${backendUrl}/api/classroom/auth/me`, {
      headers: { Cookie: `geolab_session=${sessionCookie}` },
    });
    assert.equal(sessionResponse.status, 200);
    const session = await sessionResponse.json();
    return {
      cookie: `geolab_session=${sessionCookie}`,
      csrfToken: session.csrfToken,
      user: session.user,
    };
  }

  const teacher = await signIn('teacher-code');
  const student = await signIn('student-code');
  const origin = allowedOrigin;
  const authHeaders = (identity) => ({
    Cookie: identity.cookie,
    Origin: origin,
    'X-CSRF-Token': identity.csrfToken,
    'Content-Type': 'application/json',
  });
  const sharedWorkspaceId = `shared-${Date.now()}`;
  const unauthenticatedWorkspace = await fetch(
    `${backendUrl}/api/geolab/workspaces/${sharedWorkspaceId}`,
  );
  assert.equal(unauthenticatedWorkspace.status, 404);
  const studentCreateWorkspace = await fetch(
    `${backendUrl}/api/geolab/workspaces/${sharedWorkspaceId}/access`,
    {
      method: 'POST',
      headers: authHeaders(student),
      body: JSON.stringify({ name: 'Lernende API', role: 'owner' }),
    },
  );
  assert.equal(studentCreateWorkspace.status, 403);
  const createWorkspace = await fetch(
    `${backendUrl}/api/geolab/workspaces/${sharedWorkspaceId}/access`,
    {
      method: 'POST',
      headers: authHeaders(teacher),
      body: JSON.stringify({ name: 'Lehrkraft API', role: 'viewer' }),
    },
  );
  assert.equal(createWorkspace.status, 200);
  assert.deepEqual(await createWorkspace.json(), {
    role: 'owner', room: sharedWorkspaceId, name: 'Lehrkraft API', accountId: teacher.user.id,
  });
  const anonymousRead = await fetch(
    `${backendUrl}/api/geolab/workspaces/${sharedWorkspaceId}`,
  );
  assert.equal(anonymousRead.status, 401);
  const uninvitedJoin = await fetch(
    `${backendUrl}/api/geolab/workspaces/${sharedWorkspaceId}/access`,
    {
      method: 'POST',
      headers: authHeaders(student),
      body: JSON.stringify({ name: 'Lernende API', role: 'editor' }),
    },
  );
  assert.equal(uninvitedJoin.status, 403);
  const inviteWithoutCsrf = await fetch(
    `${backendUrl}/api/geolab/workspaces/${sharedWorkspaceId}/permissions`,
    {
      method: 'POST',
      headers: { Cookie: teacher.cookie, Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: student.user.id, role: 'editor' }),
    },
  );
  assert.equal(inviteWithoutCsrf.status, 403);
  const inviteStudent = await fetch(
    `${backendUrl}/api/geolab/workspaces/${sharedWorkspaceId}/permissions`,
    {
      method: 'POST',
      headers: authHeaders(teacher),
      body: JSON.stringify({ accountId: student.user.id, role: 'editor' }),
    },
  );
  assert.equal(inviteStudent.status, 200);
  const studentJoin = await fetch(
    `${backendUrl}/api/geolab/workspaces/${sharedWorkspaceId}/access`,
    {
      method: 'POST',
      headers: authHeaders(student),
      body: JSON.stringify({ name: 'Lernende API', role: 'viewer' }),
    },
  );
  assert.equal(studentJoin.status, 200);
  assert.equal((await studentJoin.json()).role, 'editor');
  const studentWorkspace = await fetch(
    `${backendUrl}/api/geolab/workspaces/${sharedWorkspaceId}`,
    { headers: { Cookie: student.cookie } },
  );
  assert.equal(studentWorkspace.status, 200);
  const updateWorkspace = await fetch(
    `${backendUrl}/api/geolab/workspaces/${sharedWorkspaceId}`,
    {
      method: 'PUT',
      headers: authHeaders(student),
      body: JSON.stringify({ revision: 1, document: { surfaceExpression: 'x^2 + y^2' } }),
    },
  );
  assert.equal(updateWorkspace.status, 200);
  const staleWorkspaceUpdate = await fetch(
    `${backendUrl}/api/geolab/workspaces/${sharedWorkspaceId}`,
    {
      method: 'PUT',
      headers: authHeaders(student),
      body: JSON.stringify({ revision: 1, document: { surfaceExpression: 'stale' } }),
    },
  );
  assert.equal(staleWorkspaceUpdate.status, 409);
  assert.equal((await staleWorkspaceUpdate.json()).revision, 1);
  const concurrentWorkspaceUpdates = await Promise.all(['x + y', 'x - y'].map((surfaceExpression) =>
    fetch(`${backendUrl}/api/geolab/workspaces/${sharedWorkspaceId}`, {
      method: 'PUT',
      headers: authHeaders(student),
      body: JSON.stringify({ revision: 2, document: { surfaceExpression } }),
    })));
  assert.deepEqual(concurrentWorkspaceUpdates.map(({ status }) => status).sort(), [200, 409]);
  const anonymousEvents = await fetch(
    `${backendUrl}/api/geolab/events/${sharedWorkspaceId}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' },
  );
  assert.equal(anonymousEvents.status, 401);

  const createWithoutCsrf = await fetch(`${backendUrl}/api/classrooms`, {
    method: 'POST',
    headers: { Cookie: teacher.cookie, Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Mathematik' }),
  });
  assert.equal(createWithoutCsrf.status, 403);

  const createResponse = await fetch(`${backendUrl}/api/classrooms`, {
    method: 'POST',
    headers: authHeaders(teacher),
    body: JSON.stringify({ title: 'Mathematik' }),
  });
  assert.equal(createResponse.status, 201);
  const room = await createResponse.json();
  const tasksResponse = await fetch(`${backendUrl}/api/classrooms/${room.id}/tasks`, {
    method: 'POST',
    headers: authHeaders(teacher),
    body: JSON.stringify({
      tasks: [{ id: 'q1', title: 'Gleichung', prompt: 'Löse 2x = 8.', answer: '4', points: 5 }],
    }),
  });
  assert.equal(tasksResponse.status, 200);
  const examResponse = await fetch(`${backendUrl}/api/classrooms/${room.id}/exams`, {
    method: 'POST',
    headers: authHeaders(teacher),
    body: JSON.stringify({ durationMinutes: 5, taskIds: ['q1'] }),
  });
  assert.equal(examResponse.status, 201);
  const { exam } = await examResponse.json();

  const studentRoomResponse = await fetch(`${backendUrl}/api/classrooms/${room.id}`, {
    headers: { Cookie: student.cookie },
  });
  assert.equal(studentRoomResponse.status, 200);
  const studentRoom = await studentRoomResponse.json();
  assert.equal(studentRoom.tasks[0].answer, undefined);
  assert.equal(studentRoom.tasks[0].prompt, 'Löse 2x = 8.');

  const forbiddenExamStart = await fetch(`${backendUrl}/api/classrooms/${room.id}/exams`, {
    method: 'POST',
    headers: authHeaders(student),
    body: JSON.stringify({ durationMinutes: 30, taskIds: ['q1'] }),
  });
  assert.equal(forbiddenExamStart.status, 403);
  const submissionResponse = await fetch(`${backendUrl}/api/classrooms/${room.id}/submissions`, {
    method: 'POST',
    headers: authHeaders(student),
    body: JSON.stringify({ examId: exam.id, taskId: 'q1', answer: '4' }),
  });
  assert.equal(submissionResponse.status, 201);
  const privateResults = await fetch(`${backendUrl}/api/classrooms/${room.id}/results`, {
    headers: { Cookie: student.cookie },
  });
  assert.equal(privateResults.status, 403);
  const teacherResults = await fetch(`${backendUrl}/api/classrooms/${room.id}/results`, {
    headers: { Cookie: teacher.cookie },
  });
  assert.equal(teacherResults.status, 200);
  assert.equal((await teacherResults.json()).submissions.length, 1);
});
