export interface ContentDifference {
  path: string[]; before: string | number | boolean | null | undefined; after: string | number | boolean | null | undefined;
}
type ObjectValue = Record<string, unknown>;
const object = (value: unknown): value is ObjectValue => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const identityFields = ['id', 'media_id', 'source_id', 'section_id', 'item_id', 'quote_id', 'feature_id', 'locale'];

// Match normalized rows by identity, not their current array position. Ordering
// is an explicit display_order field; translating or reordering a row must not
// appear to replace unrelated prices, images or menu items.
export function compareContentSnapshots(before: unknown, after: unknown): ContentDifference[] {
  const changes: ContentDifference[] = []; let visited = 0;
  function identity(value: unknown, index: number) {
    if (!object(value)) return 'position:' + index;
    const fields = identityFields.filter(field => typeof value[field] === 'string');
    return fields.length ? fields.map(field => field + ':' + value[field]).join('|') : 'position:' + index;
  }
  function rows(values: unknown[]) {
    const result = new Map<string, { value: unknown; index: number }>();
    values.forEach((value, index) => {
      const key = identity(value, index);
      if (result.has(key)) throw new Error('Ambiguous content comparison row');
      result.set(key, { value, index });
    });
    return result;
  }
  function visit(old: unknown, next: unknown, path: string[], depth: number) {
    if (++visited > 100000 || depth > 10) throw new Error('Content comparison exceeds bounds');
    if (old === next) return;
    if (Array.isArray(old) || Array.isArray(next)) {
      if (old !== undefined && !Array.isArray(old) || next !== undefined && !Array.isArray(next)) throw new Error('Incompatible content comparison shape');
      const previous = rows(old ?? []), proposed = rows(next ?? []);
      for (const key of new Set([...previous.keys(), ...proposed.keys()])) {
        const left = previous.get(key), right = proposed.get(key), row = right ?? left!;
        const locale = object(row.value) && typeof row.value.locale === 'string' ? ':' + row.value.locale : '';
        visit(left?.value, right?.value, [...path, `row:${row.index + 1}${locale}`], depth + 1);
      }
    } else if (object(old) || object(next)) {
      if (old !== undefined && !object(old) || next !== undefined && !object(next)) throw new Error('Incompatible content comparison shape');
      for (const key of [...new Set([...Object.keys(old ?? {}), ...Object.keys(next ?? {})])].sort()) {
        visit(old?.[key], next?.[key], [...path, key], depth + 1);
      }
    } else {
      const scalar = (value: unknown): value is ContentDifference['before'] => value === undefined || value === null ||
        typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number' && Number.isFinite(value);
      if (!scalar(old) || !scalar(next)) throw new Error('Invalid content comparison value');
      changes.push({ path, before: old, after: next });
    }
  }
  visit(before ?? undefined, after ?? undefined, [], 0);
  return changes;
}
