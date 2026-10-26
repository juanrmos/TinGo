// Offline selectors identify typed resources or values from one place revision.
export function isLiteralRemovalSelector(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 512 &&
    /^(literal|literal-group):\/([a-z][a-z0-9_]{0,63}|0|[1-9][0-9]{0,5})(\/([a-z][a-z0-9_]{0,63}|0|[1-9][0-9]{0,5})){0,11}$/.test(value);
}

export function isRemovalSelector(value: unknown): value is string {
  return typeof value === 'string' && (
    ['media', 'source', 'business', 'category', 'address', 'contacts.phone', 'contacts.whatsapp', 'prices.PEN', 'prices.USD', 'menu'].includes(value) ||
    /^(es|en)\.(name|description|visit_notes|access_text|hours_text|admission_text)$/.test(value) ||
    isLiteralRemovalSelector(value)
  );
}
