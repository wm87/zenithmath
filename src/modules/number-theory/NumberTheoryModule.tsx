import { useState, type SyntheticEvent } from 'react';
import {
  euclideanModulo,
  factorize,
  greatestCommonDivisor,
  isPrime,
  leastCommonMultiple,
  parseInteger,
  primeSieve,
} from './math';
import '../math-module.css';

function showError(error: unknown): string {
  if (error instanceof Error) return error.message;
  throw error;
}

function renderFactorization(value: bigint, factors: ReturnType<typeof factorize>): string {
  if (value === 1n) return '1';
  return [
    ...(factors.sign < 0 ? ['−1'] : []),
    ...factors.factors.map(({ prime, exponent }) => (
      exponent === 1 ? prime.toString() : `${prime.toString()}^${exponent.toString()}`
    )),
  ].join(' · ');
}

export default function NumberTheoryModule() {
  const [gcdLeft, setGcdLeft] = useState('84');
  const [gcdRight, setGcdRight] = useState('30');
  const [gcdResult, setGcdResult] = useState<string | null>(null);
  const [gcdError, setGcdError] = useState('');
  const [primeInput, setPrimeInput] = useState('360');
  const [primeResult, setPrimeResult] = useState<string | null>(null);
  const [primeError, setPrimeError] = useState('');
  const [modValue, setModValue] = useState('-17');
  const [modulus, setModulus] = useState('5');
  const [modResult, setModResult] = useState<string | null>(null);
  const [modError, setModError] = useState('');
  const [sieveLimit, setSieveLimit] = useState('100');
  const [sieveResult, setSieveResult] = useState<number[] | null>(null);
  const [sieveError, setSieveError] = useState('');

  function calculateGcd(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const left = parseInteger(gcdLeft);
      const right = parseInteger(gcdRight);
      setGcdResult(`ggT(${left.toString()}, ${right.toString()}) = ${greatestCommonDivisor(left, right).toString()}, kgV = ${leastCommonMultiple(left, right).toString()}`);
      setGcdError('');
    } catch (error) {
      setGcdResult(null);
      setGcdError(showError(error));
    }
  }

  function calculatePrime(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const value = parseInteger(primeInput);
      const factors = factorize(value);
      const prime = isPrime(value);
      const factorText = renderFactorization(value, factors);
      const valueText = value.toString();
      setPrimeResult(`${valueText} ist ${prime ? 'eine Primzahl' : 'keine Primzahl'}. ${value === 0n ? '' : `${valueText} = ${factorText}`}`);
      setPrimeError('');
    } catch (error) {
      setPrimeResult(null);
      setPrimeError(showError(error));
    }
  }

  function calculateModulo(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const value = parseInteger(modValue);
      const divisor = parseInteger(modulus);
      setModResult(`${value.toString()} mod ${divisor.toString()} = ${euclideanModulo(value, divisor).toString()}`);
      setModError('');
    } catch (error) {
      setModResult(null);
      setModError(showError(error));
    }
  }

  function calculateSieve(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const limit = Number(parseInteger(sieveLimit));
      setSieveResult(primeSieve(limit));
      setSieveError('');
    } catch (error) {
      setSieveResult(null);
      setSieveError(showError(error));
    }
  }

  return (
    <main className="zm-math-module number-theory-module">
      <header className="zm-math-heading">
        <p className="zm-math-eyebrow">ZAHLENTHEORIE</p>
        <h1>Zahlen untersuchen</h1>
        <p>Berechne Teiler, Primzahlen und Reste. Ganzzahlige Eingaben bleiben exakt.</p>
      </header>

      <div className="zm-math-grid">
        <section className="zm-math-card" aria-labelledby="nt-gcd-title">
          <div className="zm-math-card-heading">
            <span className="zm-math-step">01</span>
            <div>
              <h2 id="nt-gcd-title">ggT und kgV</h2>
              <p>Euklidischer Algorithmus für ganze Zahlen</p>
            </div>
          </div>
          <form className="zm-math-form" onSubmit={calculateGcd}>
            <label>
              Zahl a
              <input aria-label="Zahl a" inputMode="numeric" value={gcdLeft} onChange={(event) => { setGcdLeft(event.target.value); }} />
            </label>
            <label>
              Zahl b
              <input aria-label="Zahl b" inputMode="numeric" value={gcdRight} onChange={(event) => { setGcdRight(event.target.value); }} />
            </label>
            <button className="zm-action-button" type="submit">Berechnen</button>
          </form>
          <p className="zm-math-output" aria-live="polite">
            {gcdError ? gcdError : gcdResult ?? 'Gib zwei ganze Zahlen ein.'}
          </p>
        </section>

        <section className="zm-math-card" aria-labelledby="nt-prime-title">
          <div className="zm-math-card-heading">
            <span className="zm-math-step">02</span>
            <div>
              <h2 id="nt-prime-title">Primzahl und Zerlegung</h2>
              <p>Primfaktoren für |n| bis 1 Billion</p>
            </div>
          </div>
          <form className="zm-math-form zm-math-form-single" onSubmit={calculatePrime}>
            <label>
              Ganze Zahl n
              <input aria-label="Ganze Zahl n" inputMode="numeric" value={primeInput} onChange={(event) => { setPrimeInput(event.target.value); }} />
            </label>
            <button className="zm-action-button" type="submit">Prüfen</button>
          </form>
          <p className="zm-math-output" aria-live="polite">
            {primeError ? primeError : primeResult ?? 'Prüfe, ob n prim ist, und zerlege n in Primfaktoren.'}
          </p>
        </section>

        <section className="zm-math-card" aria-labelledby="nt-modulo-title">
          <div className="zm-math-card-heading">
            <span className="zm-math-step">03</span>
            <div>
              <h2 id="nt-modulo-title">Modulo</h2>
              <p>Euklidischer Rest, auch für negative Zahlen</p>
            </div>
          </div>
          <form className="zm-math-form" onSubmit={calculateModulo}>
            <label>
              Zahl a
              <input aria-label="Modulo Zahl a" inputMode="numeric" value={modValue} onChange={(event) => { setModValue(event.target.value); }} />
            </label>
            <label>
              Modulus m
              <input aria-label="Modulus m" inputMode="numeric" value={modulus} onChange={(event) => { setModulus(event.target.value); }} />
            </label>
            <button className="zm-action-button" type="submit">Rest berechnen</button>
          </form>
          <p className="zm-math-output" aria-live="polite">
            {modError ? modError : modResult ?? 'Der Modulus darf nicht 0 sein.'}
          </p>
        </section>

        <section className="zm-math-card" aria-labelledby="nt-sieve-title">
          <div className="zm-math-card-heading">
            <span className="zm-math-step">04</span>
            <div>
              <h2 id="nt-sieve-title">Primzahlsieb</h2>
              <p>Sieb des Eratosthenes bis 100.000</p>
            </div>
          </div>
          <form className="zm-math-form zm-math-form-single" onSubmit={calculateSieve}>
            <label>
              Grenze n
              <input aria-label="Sieb Grenze n" inputMode="numeric" value={sieveLimit} onChange={(event) => { setSieveLimit(event.target.value); }} />
            </label>
            <button className="zm-action-button" type="submit">Primzahlen finden</button>
          </form>
          <p className="zm-math-output" aria-live="polite">
            {sieveError ? sieveError : sieveResult
              ? `${sieveResult.length.toString()} Primzahlen: ${sieveResult.slice(0, 40).join(', ')}${sieveResult.length > 40 ? ', …' : ''}`
              : 'Finde alle Primzahlen bis zu einer ganzzahligen Grenze.'}
          </p>
        </section>
      </div>
      <p className="zm-math-footnote">Die Primfaktorzerlegung und das Sieb sind aus Laufzeitgründen begrenzt. Die Eingaben werden nicht an einen Server übertragen.</p>
    </main>
  );
}
