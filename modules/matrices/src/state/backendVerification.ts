export interface BackendInputForwardBound {
  available: boolean;
  reason: string | null;
  contractionUpper: number;
  residualNormUpper: number;
  upperBound: number;
  solutionBoxes: { lower: number; upper: number }[];
  method: string;
  timestamp: string;
}

export interface BackendExactForwardBound {
  available: boolean;
  reason: string | null;
  upperBound: number;
  method: string;
  timestamp: string;
}

export interface BackendAuditRecord {
  record: {
    integrity: { algorithm: string; hash: string; scope: string };
    signature: { algorithm: string; publicKey: string; signature: string };
  };
  publicKey: string;
}

const viteEnv = import.meta.env as Record<string, string | undefined>;
const BACKEND_URL =
  viteEnv.VITE_MATRIXPRO_BACKEND_URL ?? '';

async function postJson<T>(path: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BACKEND_URL}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Request-ID':
          Object.hasOwn(globalThis, 'crypto') &&
          typeof globalThis.crypto.randomUUID === 'function'
            ? globalThis.crypto.randomUUID()
            : `${String(Date.now())}-${Math.random().toString(16).slice(2)}`,
      },
      body: JSON.stringify(body),
    });
  } catch (error) {
    throw new Error(
      error instanceof Error
        ? `Backend nicht erreichbar: ${error.message}`
        : 'Backend nicht erreichbar.',
      { cause: error }
    );
  }
  const json = response.json.bind(response) as () => Promise<unknown>;
  const payload = await json();
  if (!response.ok) {
    const message =
      typeof payload === 'object' &&
      payload !== null &&
      'error' in payload &&
      typeof payload.error === 'string'
        ? payload.error
        : 'Backend-Anfrage fehlgeschlagen.';
    throw new Error(message, { cause: payload });
  }
  return payload as T;
}

export function verifyInputForward(payload: {
  matrixA: number[][];
  rhs: number[];
  approximateSolution: number[];
  inputUncertaintyA: number;
  inputUncertaintyB: number;
  leastSquares: boolean;
}): Promise<BackendInputForwardBound> {
  return postJson('/api/verify/input-forward', payload);
}

export function verifyExactForward(payload: {
  matrixA: number[][];
  rhs: number[];
  approximateSolution: number[];
  leastSquares: boolean;
}): Promise<BackendExactForwardBound> {
  return postJson('/api/verify/exact-forward', payload);
}

export function signAuditRecord(payload: unknown): Promise<BackendAuditRecord> {
  return postJson('/api/audit/sign', { payload });
}
