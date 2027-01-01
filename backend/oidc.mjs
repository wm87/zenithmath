import { createHash, randomBytes, webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const LOGIN_TTL_MS = 10 * 60 * 1000;
const CLOCK_TOLERANCE_SECONDS = 60;

function requiredString(value, name) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${name} ist nicht konfiguriert.`);
  return value.trim();
}

function parseJsonSegment(segment, label) {
  try {
    return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
  } catch {
    throw new Error(`Ungültiges OIDC-${label}.`);
  }
}

function safeEndpoint(value, name) {
  const endpoint = new URL(value);
  if (endpoint.protocol !== 'https:' &&
    !(endpoint.protocol === 'http:' && ['localhost', '127.0.0.1', '::1'].includes(endpoint.hostname))) {
    throw new Error(`Der OIDC-Endpunkt ${name} muss HTTPS verwenden.`);
  }
  return endpoint;
}

function safeWebUrl(value, name) {
  const url = new URL(value);
  if (!['https:', 'http:'].includes(url.protocol) || url.hash) {
    throw new Error(`${name} muss eine gültige HTTP(S)-URL ohne Fragment sein.`);
  }
  return url;
}

export function createOidcAuth({
  env = process.env,
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
} = {}) {
  const issuer = env.MATRIXPRO_OIDC_ISSUER?.trim() ?? '';
  const clientId = env.MATRIXPRO_OIDC_CLIENT_ID?.trim() ?? '';
  const configuredClientSecret = env.MATRIXPRO_OIDC_CLIENT_SECRET ?? '';
  const clientSecretFile = env.MATRIXPRO_OIDC_CLIENT_SECRET_FILE?.trim() ?? '';
  if (configuredClientSecret && clientSecretFile) {
    throw new Error('MATRIXPRO_OIDC_CLIENT_SECRET und MATRIXPRO_OIDC_CLIENT_SECRET_FILE dürfen nicht gemeinsam gesetzt sein.');
  }
  const enabled = Boolean(issuer && clientId);
  const required = env.MATRIXPRO_OIDC_REQUIRED === 'true';
  if (Boolean(issuer) !== Boolean(clientId)) {
    throw new Error('MATRIXPRO_OIDC_ISSUER und MATRIXPRO_OIDC_CLIENT_ID müssen gemeinsam konfiguriert werden.');
  }
  if (required && !enabled) {
    throw new Error('OIDC ist als erforderlich markiert, aber Issuer oder Client-ID fehlen.');
  }
  const teacherRole = env.MATRIXPRO_OIDC_TEACHER_ROLE?.trim() || 'geolab-teachers';
  const redirectUri = env.MATRIXPRO_OIDC_REDIRECT_URI?.trim() ||
    'http://127.0.0.1:5190/api/classroom/auth/callback';
  const frontendUrl = env.MATRIXPRO_CLASSROOM_FRONTEND_URL?.trim() || 'http://127.0.0.1:5191/';
  const issuerUrl = enabled ? safeEndpoint(issuer, 'Issuer') : null;
  const callbackUrl = safeWebUrl(redirectUri, 'OIDC-Callback');
  const frontendRedirect = safeWebUrl(frontendUrl, 'Unterrichts-Frontend');
  const secureCookies = env.NODE_ENV === 'production';
  if (issuerUrl?.search || issuerUrl?.hash) {
    throw new Error('Der OIDC-Issuer darf keine Query oder kein Fragment enthalten.');
  }
  if (secureCookies && enabled &&
    (callbackUrl.protocol !== 'https:' || frontendRedirect.protocol !== 'https:')) {
    throw new Error('OIDC-Callback und Unterrichts-Frontend müssen in Produktion HTTPS verwenden.');
  }
  const pendingLogins = new Map();
  const sessions = new Map();
  let clientSecretPromise;
  let discoveryCache = null;
  let signingKeysCache = null;

  async function getClientSecret() {
    if (!clientSecretFile) return configuredClientSecret;
    clientSecretPromise ??= readFile(clientSecretFile, 'utf8').then((value) => {
      const secret = value.replace(/\r?\n$/, '');
      if (!secret.trim()) throw new Error('Die OIDC-Client-Secret-Datei ist leer.');
      return secret;
    });
    return clientSecretPromise;
  }

  async function fetchJson(url, options = {}) {
    const response = await fetchImpl(url, {
      ...options,
      signal: AbortSignal.timeout(10_000),
      headers: { Accept: 'application/json', ...options.headers },
    });
    if (!response.ok) throw new Error(`OIDC-Anfrage fehlgeschlagen (${response.status}).`);
    return response.json();
  }

  async function getDiscovery() {
    if (discoveryCache && discoveryCache.expiresAt > now()) return discoveryCache.value;
    const discoveryUrl = new URL(
      `${issuerUrl.href.replace(/\/+$/, '')}/.well-known/openid-configuration`,
    );
    const metadata = await fetchJson(discoveryUrl);
    if (metadata.issuer !== issuer) throw new Error('OIDC-Issuer stimmt nicht mit der Discovery überein.');
    const value = {
      authorizationEndpoint: safeEndpoint(metadata.authorization_endpoint, 'Authorization-Endpunkt'),
      tokenEndpoint: safeEndpoint(metadata.token_endpoint, 'Token-Endpunkt'),
      jwksUri: safeEndpoint(metadata.jwks_uri, 'JWKS-Endpunkt'),
    };
    discoveryCache = { value, expiresAt: now() + 60 * 60 * 1000 };
    return value;
  }

  async function getSigningKey(kid, forceRefresh = false) {
    if (!forceRefresh && signingKeysCache?.expiresAt > now() &&
      signingKeysCache.keys.some((key) => key.kid === kid)) {
      return signingKeysCache.keys.find((key) => key.kid === kid);
    }
    const discovery = await getDiscovery();
    const result = await fetchJson(discovery.jwksUri.href);
    if (!Array.isArray(result.keys)) throw new Error('OIDC-JWKS enthält keine Schlüssel.');
    signingKeysCache = { keys: result.keys, expiresAt: now() + 60 * 60 * 1000 };
    const key = result.keys.find((candidate) => candidate.kid === kid &&
      (!candidate.use || candidate.use === 'sig'));
    if (!key) throw new Error('OIDC-Signaturschlüssel wurde nicht gefunden.');
    return key;
  }

  async function verifyIdToken(token, expectedNonce) {
    if (typeof token !== 'string' || token.length > 16_384) throw new Error('OIDC-ID-Token fehlt oder ist zu groß.');
    const parts = token.split('.');
    if (parts.length !== 3) throw new Error('Ungültiges OIDC-ID-Token.');
    const [encodedHeader, encodedPayload, encodedSignature] = parts;
    const header = parseJsonSegment(encodedHeader, 'Token-Header');
    const claims = parseJsonSegment(encodedPayload, 'Token-Inhalt');
    if (!['RS256', 'ES256'].includes(header.alg) || typeof header.kid !== 'string') {
      throw new Error('OIDC-ID-Token verwendet keinen unterstützten Signaturalgorithmus.');
    }
    const discovery = await getDiscovery();
    const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    const timestamp = Math.floor(now() / 1000);
    if (claims.iss !== issuer || !audiences.includes(clientId) ||
      audiences.length > 1 && claims.azp !== clientId ||
      typeof claims.sub !== 'string' || !claims.sub ||
      !Number.isFinite(claims.exp) || claims.exp < timestamp - CLOCK_TOLERANCE_SECONDS ||
      !Number.isFinite(claims.iat) || claims.iat > timestamp + CLOCK_TOLERANCE_SECONDS ||
      claims.nbf !== undefined &&
        (!Number.isFinite(claims.nbf) || claims.nbf > timestamp + CLOCK_TOLERANCE_SECONDS) ||
      claims.nonce !== expectedNonce) {
      throw new Error('OIDC-ID-Token enthält ungültige oder abgelaufene Ansprüche.');
    }

    let key = await getSigningKey(header.kid);
    const algorithm = header.alg === 'RS256'
      ? { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
      : { name: 'ECDSA', namedCurve: 'P-256' };
    if (header.alg === 'RS256' && key.kty !== 'RSA' ||
      header.alg === 'ES256' && (key.kty !== 'EC' || key.crv !== 'P-256')) {
      throw new Error('OIDC-JWKS-Schlüssel passt nicht zum Token-Algorithmus.');
    }
    const signatureAlgorithm = header.alg === 'RS256'
      ? { name: 'RSASSA-PKCS1-v1_5' }
      : { name: 'ECDSA', hash: 'SHA-256' };
    const verifySignature = async (signingKey) => {
      const importedKey = await webcrypto.subtle.importKey('jwk', signingKey, algorithm, false, ['verify']);
      return webcrypto.subtle.verify(
        signatureAlgorithm,
        importedKey,
        Buffer.from(encodedSignature, 'base64url'),
        Buffer.from(`${encodedHeader}.${encodedPayload}`),
      );
    };
    let validSignature = await verifySignature(key);
    if (!validSignature) {
      key = await getSigningKey(header.kid, true);
      validSignature = await verifySignature(key);
    }
    if (!validSignature) throw new Error('OIDC-ID-Token-Signatur ist ungültig.');
    return claims;
  }

  function pruneExpired() {
    const timestamp = now();
    pendingLogins.forEach((login, state) => {
      if (login.expiresAt <= timestamp) pendingLogins.delete(state);
    });
    sessions.forEach((session, id) => {
      if (session.expiresAt <= timestamp) sessions.delete(id);
    });
  }

  function beginLogin() {
    if (!enabled) throw new Error('OIDC ist nicht konfiguriert.');
    pruneExpired();
    if (pendingLogins.size >= 10_000) throw new Error('Zu viele laufende OIDC-Anmeldungen.');
    const state = randomBytes(32).toString('base64url');
    const nonce = randomBytes(32).toString('base64url');
    const verifier = randomBytes(32).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    pendingLogins.set(state, { nonce, verifier, expiresAt: now() + LOGIN_TTL_MS });
    return getDiscovery().then(({ authorizationEndpoint }) => {
      authorizationEndpoint.searchParams.set('response_type', 'code');
      authorizationEndpoint.searchParams.set('client_id', clientId);
      authorizationEndpoint.searchParams.set('redirect_uri', callbackUrl.href);
      authorizationEndpoint.searchParams.set('scope', 'openid profile email');
      authorizationEndpoint.searchParams.set('state', state);
      authorizationEndpoint.searchParams.set('nonce', nonce);
      authorizationEndpoint.searchParams.set('code_challenge', challenge);
      authorizationEndpoint.searchParams.set('code_challenge_method', 'S256');
      return { state, url: authorizationEndpoint.href };
    });
  }

  async function completeLogin({ code, state, cookieState }) {
    if (!enabled) throw new Error('OIDC ist nicht konfiguriert.');
    if (typeof state !== 'string' || state !== cookieState) throw new Error('OIDC-Loginstatus stimmt nicht überein.');
    const login = pendingLogins.get(state);
    pendingLogins.delete(state);
    if (!login || login.expiresAt <= now()) throw new Error('OIDC-Anmeldung ist abgelaufen oder wurde bereits verwendet.');
    if (typeof code !== 'string' || !code || code.length > 4096) throw new Error('OIDC-Autorisierungscode fehlt.');
    const { tokenEndpoint } = await getDiscovery();
    const form = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: callbackUrl.href,
      client_id: clientId,
      code_verifier: login.verifier,
    });
    const clientSecret = await getClientSecret();
    if (clientSecret) form.set('client_secret', clientSecret);
    const tokens = await fetchJson(tokenEndpoint.href, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form,
    });
    const claims = await verifyIdToken(tokens.id_token, login.nonce);
    const roleClaims = [
      ...(Array.isArray(claims.groups) ? claims.groups : []),
      ...(Array.isArray(claims.roles) ? claims.roles : []),
    ];
    const user = {
      id: claims.sub,
      name: typeof claims.name === 'string' ? claims.name
        : typeof claims.preferred_username === 'string' ? claims.preferred_username
          : typeof claims.email === 'string' ? claims.email : claims.sub,
      ...(typeof claims.email === 'string' ? { email: claims.email } : {}),
      role: roleClaims.includes(teacherRole) ? 'teacher' : 'student',
    };
    pruneExpired();
    if (sessions.size >= 50_000) throw new Error('Maximale Zahl aktiver Unterrichtssitzungen erreicht.');
    const sessionId = randomBytes(32).toString('base64url');
    const csrfToken = randomBytes(32).toString('base64url');
    sessions.set(sessionId, { user, csrfToken, expiresAt: now() + SESSION_TTL_MS });
    return { sessionId, user, csrfToken, redirectUrl: frontendRedirect.href };
  }

  function getSession(sessionId) {
    pruneExpired();
    const session = sessions.get(sessionId);
    return session ? { user: session.user, csrfToken: session.csrfToken } : null;
  }

  function revokeSession(sessionId) {
    sessions.delete(sessionId);
  }

  return {
    enabled,
    beginLogin,
    completeLogin,
    getSession,
    revokeSession,
    frontendOrigin: frontendRedirect.origin,
    secureCookies,
  };
}
