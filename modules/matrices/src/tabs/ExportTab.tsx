import { useEffect, useRef, useState } from 'react';
import { Copy } from 'lucide-react';
import {
  identity,
  inverseMatrix,
  luDecomposition,
  matrixDimensions,
  multiply,
  pseudoinverse,
  qrHouseholder,
  toLatex,
  toMatlab,
  toNumPy,
  transpose,
  type Matrix,
} from '../math/linalg';
import { verifyMatrixEquality } from '../math/verification';

export function ExportTab({ matrixA }: { matrixA: Matrix }) {
  const [copyFeedback, setCopyFeedback] = useState<{
    id: string;
    status: 'success' | 'error';
  } | null>(null);
  const copyTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    },
    []
  );

  const { rows, cols } = matrixDimensions(matrixA);
  const isSquare = rows === cols;
  const lu = isSquare ? luDecomposition(matrixA) : null;
  const qr = qrHouseholder(matrixA);
  const inv = isSquare ? inverseMatrix(matrixA) : null;
  const pinv = pseudoinverse(matrixA);
  const pinvA = multiply(pinv, matrixA);
  const aPinv = multiply(matrixA, pinv);

  const tests = [
    ...(lu
      ? [
          {
            name: 'PA = LU',
            actual: multiply(lu.P, matrixA),
            expected: multiply(lu.L, lu.U),
          },
        ]
      : []),
    {
      name: 'QᵀQ = I',
      actual: multiply(transpose(qr.Q), qr.Q),
      expected: identity(rows),
    },
    {
      name: 'QR = A',
      actual: multiply(qr.Q, qr.R),
      expected: matrixA,
    },
    ...(inv
      ? [
          {
            name: 'A · A⁻¹ = I',
            actual: multiply(matrixA, inv),
            expected: identity(rows),
          },
        ]
      : []),
  ];
  const testResults = tests.map((test) => ({
    name: test.name,
    ...verifyMatrixEquality(test.actual, test.expected),
  }));
  const pseudoinverseTests = [
    {
      name: 'A · A† · A = A',
      actual: multiply(aPinv, matrixA),
      expected: matrixA,
    },
    {
      name: 'A† · A · A† = A†',
      actual: multiply(pinvA, pinv),
      expected: pinv,
    },
    {
      name: '(A · A†)ᵀ = A · A†',
      actual: transpose(aPinv),
      expected: aPinv,
    },
    {
      name: '(A† · A)ᵀ = A† · A',
      actual: transpose(pinvA),
      expected: pinvA,
    },
  ].map((test) => ({
    name: test.name,
    ...verifyMatrixEquality(test.actual, test.expected),
  }));

  const blocks = [
    { id: 'latex', label: 'LaTeX (ansmath)', code: toLatex(matrixA) },
    { id: 'numpy', label: 'NumPy (Python)', code: toNumPy(matrixA) },
    { id: 'matlab', label: 'MATLAB', code: toMatlab(matrixA) },
  ];

  const handleCopy = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopyFeedback({ id, status: 'success' });
    } catch {
      setCopyFeedback({ id, status: 'error' });
    }

    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => {
      setCopyFeedback(null);
      copyTimer.current = null;
    }, 2000);
  };

  return (
    <div className="mp-export-tab space-y-5">
      <section className="mp-card">
        <h2 className="mp-section-title mb-3">Live IEEE-754 Verifikation</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {testResults.map((t) => (
            <div key={t.name} className="mp-test-row">
              <div>
                <div className="font-semibold text-slate-800">{t.name}</div>
                <div className={t.passes ? 'text-emerald-700' : 'text-amber-700'}>
                  ‖Fehler‖F = {t.absoluteError.toExponential(2)}
                  <span className="ml-2">relativ {t.relativeError.toExponential(2)}</span>
                </div>
              </div>
              <span className={`mp-badge ${t.passes ? 'mp-badge--success' : 'mp-badge--warning'}`}>
                {t.passes ? 'PASS' : 'PRÜFEN'}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {pseudoinverseTests.map((test) => (
            <div key={test.name} className="mp-test-row">
              <div>
                <div className="font-semibold text-slate-800">{test.name}</div>
                <div className={test.passes ? 'text-emerald-700' : 'text-amber-700'}>
                  ‖Fehler‖F = {test.absoluteError.toExponential(2)}
                  <span className="ml-2">relativ {test.relativeError.toExponential(2)}</span>
                </div>
              </div>
              <span className={`mp-badge ${test.passes ? 'mp-badge--success' : 'mp-badge--warning'}`}>
                {test.passes ? 'PASS' : 'PRÜFEN'}
              </span>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        {blocks.map((b) => (
          <section key={b.id} className="mp-card">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {b.label}
              </h3>
              <button
                type="button"
                aria-label={`Copy ${b.label} code`}
                onClick={() => {
                  void handleCopy(b.id, b.code);
                }}
                className="mp-btn mp-btn-primary"
              >
                <Copy size={12} aria-hidden="true" />
                {copyFeedback?.id === b.id && copyFeedback.status === 'success'
                  ? 'Copied ✓'
                  : copyFeedback?.id === b.id && copyFeedback.status === 'error'
                    ? 'Copy failed'
                    : 'Copy'}
              </button>
            </div>
            <pre className="mp-code-block">
              {b.code}
            </pre>
          </section>
        ))}
      </div>
    </div>
  );
}
