import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  signAuditRecord,
  verifyExactForward,
  verifyInputForward,
} from '../backendVerification';

afterEach(() => {
  vi.unstubAllGlobals();
});

function urlText(url: string | URL | Request): string {
  if (typeof url === 'string') return url;
  if (url instanceof URL) return url.toString();
  return url.url;
}

describe('backend verification client', () => {
  it('posts input, exact, and audit requests and returns typed payloads', async () => {
    const fetchMock = vi.fn((url: string | URL | Request) => Promise.resolve({
      ok: true,
      json: () => Promise.resolve(
        urlText(url).includes('/exact-forward')
          ? { available: true, upperBound: 0 }
          : urlText(url).includes('/audit/sign')
            ? { record: { integrity: {}, signature: {} } }
            : {
                available: true,
                contractionUpper: 1e-12,
                residualNormUpper: 1e-12,
                upperBound: 1e-12,
                solutionBoxes: [],
              }
      ),
    }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      verifyInputForward({
        matrixA: [[1]],
        rhs: [1],
        approximateSolution: [1],
        inputUncertaintyA: 0,
        inputUncertaintyB: 0,
        leastSquares: false,
      })
    ).resolves.toMatchObject({ available: true });
    await expect(
      verifyExactForward({
        matrixA: [[1]],
        rhs: [1],
        approximateSolution: [1],
        leastSquares: false,
      })
    ).resolves.toMatchObject({ upperBound: 0 });
    await expect(signAuditRecord({ format: 'test' })).resolves.toMatchObject({
      record: { integrity: {}, signature: {} },
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('reports backend errors and unreachable network failures', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({
        ok: false,
        json: () => Promise.resolve({ error: 'Backend rejected payload.' }),
      }))
    );
    await expect(
      verifyExactForward({
        matrixA: [[1]],
        rhs: [1],
        approximateSolution: [1],
        leastSquares: false,
      })
    ).rejects.toThrow('Backend rejected payload.');

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network down')));
    await expect(
      verifyInputForward({
        matrixA: [[1]],
        rhs: [1],
        approximateSolution: [1],
        inputUncertaintyA: 0,
        inputUncertaintyB: 0,
        leastSquares: false,
      })
    ).rejects.toThrow('Backend nicht erreichbar: Network down');
  });

  it('uses the generic backend error when a response has no error field', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({
        ok: false,
        json: () => Promise.resolve({}),
      }))
    );
    await expect(
      verifyExactForward({
        matrixA: [[1]],
        rhs: [1],
        approximateSolution: [1],
        leastSquares: false,
      })
    ).rejects.toThrow('Backend-Anfrage fehlgeschlagen.');
  });
});
