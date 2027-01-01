import { describe, expect, it } from 'vitest';
import { parseNumericInput } from '../parseNumericInput';

describe('parseNumericInput', () => {
  it('accepts finite numeric forms and German decimal commas', () => {
    expect(parseNumericInput(' -1.25 ')).toBe(-1.25);
    expect(parseNumericInput('1,25')).toBe(1.25);
    expect(parseNumericInput('2e3')).toBe(2000);
  });

  it('rejects empty, malformed, and non-finite values', () => {
    expect(parseNumericInput('')).toBeNull();
    expect(parseNumericInput('   ')).toBeNull();
    expect(parseNumericInput('1,2.3')).toBeNull();
    expect(parseNumericInput('Infinity')).toBeNull();
    expect(parseNumericInput('1e10000')).toBeNull();
  });
});
