/**
 * Input sanitization & error-safe helpers.
 * Strips control characters and enforces bounded string lengths without corrupting legitimate punctuation.
 */

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function sanitizeText(value: string, maxLength = 4000): string {
  return value.replace(CONTROL_CHARS_RE, '').trim().slice(0, maxLength);
}

export function sanitizeOptionalText(value: unknown, maxLength = 4000): string | undefined {
  if (typeof value !== 'string') return undefined;
  const cleaned = sanitizeText(value, maxLength);
  return cleaned.length > 0 ? cleaned : undefined;
}

export function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function getSafeErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  return 'An unexpected internal error occurred.';
}
