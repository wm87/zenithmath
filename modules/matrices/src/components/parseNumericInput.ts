export function parseNumericInput(rawValue: string): number | null {
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  const normalized =
    trimmed.includes(',') && !trimmed.includes('.') ? trimmed.replace(',', '.') : trimmed;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}
