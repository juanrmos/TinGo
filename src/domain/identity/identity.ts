// Passwords retain their exact Unicode and whitespace; no silent normalization.
export function isAcceptablePassword(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 256) return false;
  const length = [...value].length;
  return length >= 15 && length <= 128 && !/[\uD800-\uDFFF]/u.test(value);
}
