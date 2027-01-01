import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createOidcAuth } from './oidc.mjs';

const issuer = 'http://127.0.0.1:8899/realms/classroom';
const clientId = 'geolab-test-client';
const now = () => 2_000_000_000_000;

function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function makeToken(privateKey, claims, kid = 'test-key') {
  const header = encode({ alg: 'RS256', typ: 'JWT', kid });
  const payload = encode(claims);
  const content = `${header}.${payload}`;
  return `${content}.${sign('RSA-SHA256', Buffer.from(content), privateKey).toString('base64url')}`;
}

function createMockProvider({ tokenIssuer = issuer } = {}) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key', use: 'sig', alg: 'RS256' };
  let tokenNonce = '';
  let tokenOverride;
  let verifierReceived = '';
  let clientSecretReceived = null;
  const fetchImpl = async (input, options = {}) => {
    const url = new URL(input);
    if (url.pathname.endsWith('/.well-known/openid-configuration')) {
      return Response.json({
        issuer: tokenIssuer,
        authorization_endpoint: 'https://id.example.test/authorize',
        token_endpoint: `${issuer}/token`,
        jwks_uri: `${issuer}/keys`,
      });
    }
    if (url.pathname.endsWith('/keys')) return Response.json({ keys: [jwk] });
    if (url.pathname.endsWith('/token')) {
      const body = new URLSearchParams(options.body);
      verifierReceived = body.get('code_verifier') ?? '';
      clientSecretReceived = body.get('client_secret');
      const claims = {
        iss: issuer,
        aud: clientId,
        sub: 'oidc-user-1',
        name: 'Testperson',
        email: 'test@example.invalid',
        groups: ['geolab-teachers'],
        nonce: tokenNonce,
        iat: Math.floor(now() / 1000),
        exp: Math.floor(now() / 1000) + 300,
      };
      return Response.json({
        id_token: tokenOverride ?? makeToken(privateKey, claims),
        access_token: 'not-used-by-app',
        token_type: 'Bearer',
      });
    }
    throw new Error(`Unexpected mock provider URL: ${url.href}`);
  };
  return {
    privateKey,
    fetchImpl,
    getVerifier: () => verifierReceived,
    getClientSecret: () => clientSecretReceived,
    setNonce(value) { tokenNonce = value; },
    setToken(value) { tokenOverride = value; },
  };
}

function createAuth(provider, overrides = {}) {
  return createOidcAuth({
    env: {
      NODE_ENV: 'test',
      MATRIXPRO_OIDC_ISSUER: issuer,
      MATRIXPRO_OIDC_CLIENT_ID: clientId,
      MATRIXPRO_OIDC_REDIRECT_URI: 'http://127.0.0.1:5190/api/classroom/auth/callback',
      MATRIXPRO_CLASSROOM_FRONTEND_URL: 'http://127.0.0.1:5191/',
      MATRIXPRO_OIDC_TEACHER_ROLE: 'geolab-teachers',
      ...overrides,
    },
    fetchImpl: provider.fetchImpl,
    now,
  });
}

test('OIDC uses PKCE, binds state and nonce, and creates a role-scoped session', async () => {
  const provider = createMockProvider();
  const auth = createAuth(provider);
  const login = await auth.beginLogin();
  const authorizationUrl = new URL(login.url);
  const nonce = authorizationUrl.searchParams.get('nonce');
  const challenge = authorizationUrl.searchParams.get('code_challenge');
  provider.setNonce(nonce);

  assert.equal(authorizationUrl.searchParams.get('state'), login.state);
  assert.equal(authorizationUrl.searchParams.get('code_challenge_method'), 'S256');
  await assert.rejects(auth.completeLogin({
    code: 'code',
    state: login.state,
    cookieState: 'mismatched',
  }), /stimmt nicht überein/);

  const result = await auth.completeLogin({
    code: 'authorization-code',
    state: login.state,
    cookieState: login.state,
  });
  assert.equal(
    createHash('sha256').update(provider.getVerifier()).digest('base64url'),
    challenge,
  );
  assert.equal(result.user.role, 'teacher');
  assert.equal(result.user.id, 'oidc-user-1');
  assert.equal(auth.getSession(result.sessionId).user.name, 'Testperson');
  assert.equal(typeof auth.getSession(result.sessionId).csrfToken, 'string');
  await assert.rejects(auth.completeLogin({
    code: 'authorization-code',
    state: login.state,
    cookieState: login.state,
  }), /abgelaufen oder wurde bereits verwendet/);
  auth.revokeSession(result.sessionId);
  assert.equal(auth.getSession(result.sessionId), null);
});

test('OIDC rejects incorrect nonces, bad signatures, and issuer metadata mismatches', async () => {
  const provider = createMockProvider();
  const auth = createAuth(provider);
  const wrongNonceLogin = await auth.beginLogin();
  provider.setNonce('not-the-issued-nonce');
  await assert.rejects(auth.completeLogin({
    code: 'authorization-code',
    state: wrongNonceLogin.state,
    cookieState: wrongNonceLogin.state,
  }), /Ansprüche/);

  const badSignatureLogin = await auth.beginLogin();
  const badKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  provider.setNonce(new URL(badSignatureLogin.url).searchParams.get('nonce'));
  provider.setToken(makeToken(badKey, {
    iss: issuer,
    aud: clientId,
    sub: 'attacker',
    nonce: new URL(badSignatureLogin.url).searchParams.get('nonce'),
    iat: Math.floor(now() / 1000),
    exp: Math.floor(now() / 1000) + 300,
  }));
  await assert.rejects(auth.completeLogin({
    code: 'authorization-code',
    state: badSignatureLogin.state,
    cookieState: badSignatureLogin.state,
  }), /Signatur ist ungültig/);

  const expiredLogin = await auth.beginLogin();
  const expiredNonce = new URL(expiredLogin.url).searchParams.get('nonce');
  provider.setNonce(expiredNonce);
  provider.setToken(makeToken(provider.privateKey, {
    iss: issuer,
    aud: clientId,
    sub: 'expired-user',
    nonce: expiredNonce,
    iat: Math.floor(now() / 1000),
    exp: Math.floor(now() / 1000) - 120,
  }));
  await assert.rejects(auth.completeLogin({
    code: 'authorization-code',
    state: expiredLogin.state,
    cookieState: expiredLogin.state,
  }), /Ansprüche/);

  const wrongIssuer = createAuth(createMockProvider({ tokenIssuer: `${issuer}/wrong` }));
  await assert.rejects(wrongIssuer.beginLogin(), /Discovery/);
});

test('disabled OIDC does not impose production HTTPS requirements', () => {
  const auth = createOidcAuth({
    env: { NODE_ENV: 'production' },
    fetchImpl: async () => { throw new Error('OIDC should remain disabled.'); },
  });
  assert.equal(auth.enabled, false);
  assert.equal(auth.secureCookies, true);
  assert.throws(() => createOidcAuth({
    env: {
      NODE_ENV: 'production',
      MATRIXPRO_OIDC_ISSUER: 'https://id.example.test',
      MATRIXPRO_OIDC_CLIENT_ID: 'client',
      MATRIXPRO_OIDC_REDIRECT_URI: 'http://127.0.0.1:5190/callback',
      MATRIXPRO_CLASSROOM_FRONTEND_URL: 'http://127.0.0.1:5191/',
    },
  }), /HTTPS verwenden/);
});

test('OIDC rejects partial configuration and supports required production setup', () => {
  assert.throws(() => createOidcAuth({
    env: {
      NODE_ENV: 'production',
      MATRIXPRO_OIDC_ISSUER: 'https://id.example.test',
    },
  }), /müssen gemeinsam konfiguriert werden/);
  assert.throws(() => createOidcAuth({
    env: {
      NODE_ENV: 'production',
      MATRIXPRO_OIDC_REQUIRED: 'true',
    },
  }), /als erforderlich markiert/);

  const auth = createOidcAuth({
    env: {
      NODE_ENV: 'production',
      MATRIXPRO_OIDC_REQUIRED: 'true',
      MATRIXPRO_OIDC_ISSUER: 'https://id.example.test',
      MATRIXPRO_OIDC_CLIENT_ID: 'zenithmath',
      MATRIXPRO_OIDC_REDIRECT_URI: 'https://math.example.test/api/classroom/auth/callback',
      MATRIXPRO_CLASSROOM_FRONTEND_URL: 'https://math.example.test/',
    },
  });
  assert.equal(auth.enabled, true);
});

test('OIDC reads a confidential client secret from a file', async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'zenithmath-oidc-'));
  const secretFile = path.join(directory, 'client-secret');
  await writeFile(secretFile, 'test-client-secret\n', { mode: 0o600 });
  t.after(() => rm(directory, { recursive: true, force: true }));

  const provider = createMockProvider();
  const auth = createAuth(provider, { MATRIXPRO_OIDC_CLIENT_SECRET_FILE: secretFile });
  const login = await auth.beginLogin();
  provider.setNonce(new URL(login.url).searchParams.get('nonce'));
  await auth.completeLogin({
    code: 'authorization-code',
    state: login.state,
    cookieState: login.state,
  });

  assert.equal(provider.getClientSecret(), 'test-client-secret');
});

test('OIDC rejects configuring the client secret both inline and by file', () => {
  assert.throws(() => createAuth(createMockProvider(), {
    MATRIXPRO_OIDC_CLIENT_SECRET: 'test-client-secret',
    MATRIXPRO_OIDC_CLIENT_SECRET_FILE: '/run/secrets/oidc-client-secret',
  }), /dürfen nicht gemeinsam gesetzt sein/);
});
