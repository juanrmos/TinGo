import { AuthClientError, createPrivateClient } from './auth-client.ts';
import type { ContentRequest, ContentSet, ContentMember, CategorySnapshot, PlaceSnapshot } from '../../application/catalog/content-service.ts';
import type { CatalogWorkspace, EditableContent, CatalogSource } from '../../application/catalog/workspace-service.ts';
import { compareContentSnapshots, type ContentDifference } from '../../domain/catalog/content-comparison.ts';

export interface ContentReviewComparison {
  state: 'ready' | 'stale';
  members: { kind: 'category' | 'place'; entityId: string; action: 'upsert' | 'withdraw'; differences: ContentDifference[] }[];
}

const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const version = (value: unknown, zero = false): value is string => typeof value === 'string' && /^(0|[1-9][0-9]{0,18})$/.test(value) && (zero || value !== '0') && BigInt(value) <= 9223372036854775807n;
const unavailable = (): never => { throw new AuthClientError('temporarily_unavailable'); };
function member(value: unknown, category: boolean, stored = false) {
  const row = value as ContentMember<CategorySnapshot | PlaceSnapshot> & { currentHeadVersion?: string; redacted?: boolean; revisionId?: string };
  if (!row || !uuid(row.entityId) || (!stored && (typeof row.publicId !== 'string' || !/^[a-z0-9][a-z0-9-]{0,127}$/.test(row.publicId))) ||
    !version(row.baseHeadVersion, true) || !['upsert', 'withdraw'].includes(row.action) ||
    (stored && (!uuid(row.revisionId) || !version(row.currentHeadVersion, true) || typeof row.redacted !== 'boolean'))) return unavailable();
  if (row.snapshot !== null) {
    const snapshot = row.snapshot as unknown as Record<string, unknown>;
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot) ||
      (category ? !Array.isArray(snapshot.translations) : !snapshot.root || typeof snapshot.root !== 'object')) return unavailable();
  } else if (!stored && row.action !== 'withdraw') return unavailable();
  return structuredClone(row);
}
const optionalText = (value: unknown, limit: number) => value === null || (typeof value === 'string' && value.length > 0 && value.length <= limit);
function proposal(value: unknown): ContentRequest {
  const row = value as ContentRequest;
  if (!row || !uuid(row.id) || !uuid(row.authorId) || !version(row.version) ||
    !['draft', 'submitted', 'approved', 'rejected', 'discarded'].includes(row.state) ||
    !optionalText(row.title, 120) || !optionalText(row.reviewNote, 500) || typeof row.authorEmail !== 'string' ||
    !optionalText(row.submittedByEmail, 320) || !optionalText(row.decidedByEmail, 320) ||
    (row.submittedVersion !== null && !version(row.submittedVersion)) || !Array.isArray(row.members) ||
    !Array.isArray(row.categories) || !Array.isArray(row.places) || row.categories.length + row.places.length > 100) return unavailable();
  row.categories.forEach((r) => member(r, true, true)); row.places.forEach((r) => member(r, false, true));
  return structuredClone(row);
}
export function contentSet(request: ContentRequest): ContentSet {
  const copy = <T>(row: Omit<ContentMember<T>, 'publicId'> & { publicId: string | null }) => {
    if (!row.publicId) throw new AuthClientError('blocked_request');
    return { entityId: row.entityId, publicId: row.publicId, baseHeadVersion: row.baseHeadVersion, action: row.action, snapshot: structuredClone(row.snapshot) };
  };
  return { categories: request.categories.map(copy), places: request.places.map(copy) };
}
export function createContentClient(send: typeof fetch = fetch) {
  const http = createPrivateClient(send);
  const path = (id: string) => { if (!uuid(id)) throw new AuthClientError('invalid_input'); return 'manage/content-requests/' + id; };
  return {
    async catalog(query = '') {
      const response = await http.request('manage/catalog' + (query ? '?q=' + encodeURIComponent(query) : ''));
      const row = (response as { catalog?: CatalogWorkspace })?.catalog;
      if (!row || typeof row.truncated !== 'boolean') return unavailable();
      for (const key of ['categories', 'places', 'businesses', 'media', 'sources', 'requests'] as const) {
        if (!Array.isArray(row[key]) || row[key].length > 100) return unavailable();
        for (const item of row[key]) {
          if (!uuid('entityId' in item ? item.entityId : item.id)) return unavailable();
        }
      }
      for (const request of row.requests) {
        if (!uuid(request.id) || (request.name !== null && typeof request.name !== 'string') || !optionalText(request.title, 120) || typeof request.authorEmail !== 'string' ||
          !['draft', 'submitted', 'approved', 'rejected', 'discarded'].includes(request.state) || !Number.isInteger(request.memberCount) ||
          [request.submittedAt, request.decidedAt].some((moment) => moment !== null && (typeof moment !== 'string' || Number.isNaN(Date.parse(moment))))) return unavailable();
      }
      for (const entry of [...row.categories, ...row.places]) {
        if (entry.updatedAt != null && (typeof entry.updatedAt !== 'string' || Number.isNaN(Date.parse(entry.updatedAt)))) return unavailable();
        if (entry.categoryName != null && typeof entry.categoryName !== 'string') return unavailable();
        if (entry.kind !== undefined && !['attraction', 'lodging', 'restaurant', 'other'].includes(entry.kind)) return unavailable();
      }
      return structuredClone(row);
    },
    async live(kind: 'category' | 'place', id: string) {
      if (!uuid(id) || !['category', 'place'].includes(kind)) throw new AuthClientError('invalid_input');
      const response = await http.request(`manage/catalog/${kind}/${id}`);
      return member((response as { member?: EditableContent })?.member, kind === 'category') as EditableContent;
    },
    async create() { return proposal((await http.mutate('manage/content-requests', {}))?.request); },
    async read(id: string) { return proposal((await http.request(path(id)))?.request); },
    async comparison(request: ContentRequest): Promise<ContentReviewComparison> {
      if (request.state !== 'submitted' || request.blockedByRemovalId || request.members.length ||
          [...request.categories, ...request.places].some(row => row.redacted || !row.publicId)) throw new AuthClientError('blocked_request');
      const result: ContentReviewComparison = { state: 'ready', members: [] };
      for (const kind of ['category', 'place'] as const) {
        for (const proposed of kind === 'category' ? request.categories : request.places) {
          if (proposed.currentHeadVersion !== proposed.baseHeadVersion) return { state: 'stale', members: [] };
          let previous = null;
          if (proposed.baseHeadVersion !== '0') {
            const response = await http.request(`manage/catalog/${kind}/${proposed.entityId}`);
            const live = member((response as { member?: EditableContent })?.member, kind === 'category') as EditableContent;
            if (live.entityId !== proposed.entityId || live.publicId !== proposed.publicId) return unavailable();
            if (live.baseHeadVersion !== proposed.baseHeadVersion) return { state: 'stale', members: [] };
            previous = live.snapshot;
          }
          result.members.push({ kind, entityId: proposed.entityId, action: proposed.action,
            differences: compareContentSnapshots(previous, proposed.action === 'withdraw' ? null : proposed.snapshot) });
        }
      }
      return result;
    },
    // A null title clears it.
    async save(request: ContentRequest, set: ContentSet, title: string | null = request.title) {
      return proposal((await http.mutate(path(request.id) + '/members', { version: request.version, ...set, title }, 'PUT'))?.request);
    },
    async discard(request: Pick<ContentRequest, 'id' | 'version'>) { return proposal((await http.mutate(path(request.id) + '/discard', { version: request.version }))?.request); },
    async submit(request: ContentRequest) { return proposal((await http.mutate(path(request.id) + '/submission', { version: request.version }))?.request); },
    async decide(request: ContentRequest, outcome: 'approved' | 'rejected', reasonCode: string | null, note: string | null = null) {
      return proposal((await http.mutate(path(request.id) + '/decision', { version: request.version, submittedVersion: request.submittedVersion, outcome, reasonCode, note }))?.request);
    },
    async source(url: string, title: string) {
      const row = (await http.mutate('manage/content-sources', { url, title }) as { source?: CatalogSource })?.source;
      if (!row || !uuid(row.id) || typeof row.title !== 'string' || typeof row.url !== 'string') return unavailable();
      return { id: row.id, title: row.title, url: row.url };
    }
  };
}
