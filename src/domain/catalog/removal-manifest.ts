export interface RemovalTarget {
  resourceKind: 'place' | 'category' | 'business' | 'media' | 'source' | 'request';
  resourceId: string; revisionId: string;
  fieldCode: 'all_content' | 'name' | 'contact' | 'price' | 'menu' | 'media' | 'source' | 'public_id' | 'review_note' | 'scalar_scope' | 'coverage_revision';
}
export interface RemovalManifest {
  format: 1; datasetId: string;
  operations: { id: string; actorId: string; reasonCode: 'owner_request' | 'privacy' | 'rights' | 'editorial'; createdAt: string; targets: RemovalTarget[] }[];
}
const invalid = (): never => { throw new Error('Invalid removal manifest'); };
function object(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== keys.length ||
      Object.keys(value).some((key) => !keys.includes(key))) return invalid();
  return value as Record<string, unknown>;
}
const uuid = (value: unknown) => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value) ? value : invalid();
function enumeration<T extends string>(value: unknown, allowed: readonly T[]): T {
  return typeof value === 'string' && allowed.includes(value as T) ? value as T : invalid();
}
export const targetKey = (target: RemovalTarget) => [target.resourceKind, target.resourceId, target.revisionId, target.fieldCode].join(':');

// A closed metadata schema: no names, URLs, locators, hashes or deleted values.
export function removalManifest(value: unknown): RemovalManifest {
  const row = object(value, ['format', 'datasetId', 'operations']);
  if (row.format !== 1 || !Array.isArray(row.operations) || row.operations.length > 10000) return invalid();
  let targets = 0;
  const operations = row.operations.map((value) => {
    const op = object(value, ['id', 'actorId', 'reasonCode', 'createdAt', 'targets']);
    if (typeof op.createdAt !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(op.createdAt) ||
        !Number.isFinite(Date.parse(op.createdAt)) || new Date(op.createdAt).toISOString() !== op.createdAt ||
        !Array.isArray(op.targets) || (targets += op.targets.length) > 100000) return invalid();
    const entries = op.targets.map((value) => {
      const item = object(value, ['resourceKind', 'resourceId', 'revisionId', 'fieldCode']);
      return {
        resourceKind: enumeration(item.resourceKind, ['place', 'category', 'business', 'media', 'source', 'request'] as const),
        resourceId: uuid(item.resourceId), revisionId: uuid(item.revisionId),
        fieldCode: enumeration(item.fieldCode, ['all_content', 'name', 'contact', 'price', 'menu', 'media', 'source', 'public_id', 'review_note', 'scalar_scope', 'coverage_revision'] as const)
      };
    }).sort((a, b) => targetKey(a).localeCompare(targetKey(b), 'en'));
    if (new Set(entries.map(targetKey)).size !== entries.length) return invalid();
    return { id: uuid(op.id), actorId: uuid(op.actorId), reasonCode: enumeration(op.reasonCode, ['owner_request', 'privacy', 'rights', 'editorial'] as const),
      createdAt: op.createdAt, targets: entries };
  }).sort((a, b) => a.id.localeCompare(b.id, 'en'));
  if (new Set(operations.map((op) => op.id)).size !== operations.length) return invalid();
  return { format: 1, datasetId: uuid(row.datasetId), operations };
}

export function extendsRemovalManifest(previous: RemovalManifest, next: RemovalManifest) {
  if (previous.datasetId !== next.datasetId) return false;
  const operations = new Map(next.operations.map((op) => [op.id, op]));
  return previous.operations.every((old) => {
    const current = operations.get(old.id);
    if (!current || old.actorId !== current.actorId || old.reasonCode !== current.reasonCode || old.createdAt !== current.createdAt) return false;
    const targets = new Set(current.targets.map(targetKey));
    return old.targets.every((target) => targets.has(targetKey(target)));
  });
}
