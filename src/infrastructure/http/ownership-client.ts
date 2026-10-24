import { AuthClientError, createPrivateClient } from './auth-client.ts';

export interface Assignment { businessId: string; baseBusinessVersion: string; ownerAccountId: string | null }
export interface OwnershipProposal {
  id: string; authorId: string; state: 'draft' | 'submitted' | 'approved' | 'rejected'; version: string;
  submittedVersion: string | null; submittedBy: string | null; decidedBy: string | null;
  rejectionReason: string | null; blockedByRemovalId: string | null; decisionCatalogRevision: string | null;
  createdAt: string; updatedAt: string; submittedAt: string | null; decidedAt: string | null;
  members: (Assignment & { revisionId: string; businessName: string | null; currentBusinessVersion: string; currentOwnerAccountId: string | null })[];
}
export interface Business { id: string; name: string; version: string }
export interface OwnershipDirectory {
  businesses: Business & { ownerAccountId: string | null };
  owners: { id: string; email: string };
  requests: Pick<OwnershipProposal, 'id' | 'state' | 'version' | 'authorId' | 'updatedAt'> & { name: string };
}
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const version = (value: unknown): value is string => typeof value === 'string' && /^[1-9][0-9]{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n;
const unavailable = (): never => { throw new AuthClientError('temporarily_unavailable'); };
function path(id: string) {
  if (!uuid(id)) throw new AuthClientError('invalid_input');
  return 'manage/ownership-requests/' + id;
}
function proposal(value: unknown): OwnershipProposal {
  const item = value as OwnershipProposal | null;
  if (!item || !uuid(item.id) || !uuid(item.authorId) || !version(item.version) ||
      !['draft', 'submitted', 'approved', 'rejected'].includes(item.state) ||
      (item.submittedVersion !== null && !version(item.submittedVersion)) ||
      !Array.isArray(item.members) || item.members.length > 100) return unavailable();
  const members = item.members.map((row) => {
    if (!row || !uuid(row.businessId) || !uuid(row.revisionId) || !version(row.baseBusinessVersion) ||
        !version(row.currentBusinessVersion) || (row.ownerAccountId !== null && !uuid(row.ownerAccountId)) ||
        (row.currentOwnerAccountId !== null && !uuid(row.currentOwnerAccountId)) ||
        (row.businessName !== null && typeof row.businessName !== 'string')) return unavailable();
    return { businessId: row.businessId, baseBusinessVersion: row.baseBusinessVersion, ownerAccountId: row.ownerAccountId,
      revisionId: row.revisionId, businessName: row.businessName, currentBusinessVersion: row.currentBusinessVersion,
      currentOwnerAccountId: row.currentOwnerAccountId };
  });
  for (const key of ['submittedBy', 'decidedBy', 'blockedByRemovalId'] as const) if (item[key] !== null && !uuid(item[key])) return unavailable();
  for (const key of ['createdAt', 'updatedAt'] as const) if (typeof item[key] !== 'string' || !Number.isFinite(Date.parse(item[key]))) return unavailable();
  for (const key of ['submittedAt', 'decidedAt'] as const) {
    if (item[key] !== null && (typeof item[key] !== 'string' || !Number.isFinite(Date.parse(item[key]!)))) return unavailable();
  }
  if (item.rejectionReason !== null && !['content_invalid', 'source_missing', 'conflict', 'other'].includes(item.rejectionReason)) return unavailable();
  if (item.decisionCatalogRevision !== null && !version(item.decisionCatalogRevision)) return unavailable();
  return { id: item.id, authorId: item.authorId, state: item.state, version: item.version, submittedVersion: item.submittedVersion,
    submittedBy: item.submittedBy, decidedBy: item.decidedBy, rejectionReason: item.rejectionReason,
    blockedByRemovalId: item.blockedByRemovalId, decisionCatalogRevision: item.decisionCatalogRevision,
    createdAt: item.createdAt, updatedAt: item.updatedAt, submittedAt: item.submittedAt, decidedAt: item.decidedAt, members };
}
export function createOwnershipClient(send: typeof fetch = fetch) {
  const client = createPrivateClient(send);
  return {
    async list<K extends keyof OwnershipDirectory>(kind: K, query: { q: string; state: string; after: string | null }) {
      const params = new URLSearchParams({ q: query.q });
      if (query.state) params.set('state', query.state);
      if (query.after) params.set('after', query.after);
      const endpoint = kind === 'requests' ? 'ownership-requests' : kind;
      const value = await client.request('manage/' + endpoint + '?' + params);
      if (!Array.isArray(value?.items) || value.items.length > 25 ||
          (value.nextAfter !== null && !uuid(value.nextAfter))) return unavailable();
      const items = value.items.map((row) => {
        if (!row || !uuid(row.id)) return unavailable();
        if (kind === 'owners') {
          if (typeof row.email !== 'string') return unavailable();
          return { id: row.id, email: row.email };
        }
        if (!version(row.version)) return unavailable();
        if (kind === 'businesses') {
          if (typeof row.name !== 'string' || (row.ownerAccountId !== null && !uuid(row.ownerAccountId))) return unavailable();
          return { id: row.id, name: row.name, version: row.version, ownerAccountId: row.ownerAccountId };
        }
        if (typeof row.name !== 'string' || !uuid(row.authorId) || !['draft','submitted','approved','rejected'].includes(row.state) ||
            typeof row.updatedAt !== 'string' || !Number.isFinite(Date.parse(row.updatedAt))) return unavailable();
        return { id: row.id, name: row.name, state: row.state, version: row.version, authorId: row.authorId, updatedAt: row.updatedAt };
      }) as OwnershipDirectory[K][];
      return { items, nextAfter: value.nextAfter as string | null };
    },
    async createBusiness(name: string): Promise<Business> {
      const item = (await client.mutate('manage/businesses', { name }))?.business as Business | undefined;
      if (!item || !uuid(item.id) || !version(item.version) || typeof item.name !== 'string') return unavailable();
      return { id: item.id, name: item.name, version: item.version };
    },
    async create() { return proposal((await client.mutate('manage/ownership-requests', {}))?.request); },
    async request(id: string) { return proposal((await client.request(path(id)))?.request); },
    async save(current: OwnershipProposal, assignments: readonly Assignment[]) {
      return proposal((await client.mutate(path(current.id) + '/members', { version: current.version,
        members: assignments.map((row) => ({ businessId: row.businessId, baseBusinessVersion: row.baseBusinessVersion, ownerAccountId: row.ownerAccountId })) }, 'PUT'))?.request);
    },
    async submit(current: OwnershipProposal) {
      return proposal((await client.mutate(path(current.id) + '/submission', { version: current.version }))?.request);
    },
    async decide(current: OwnershipProposal, outcome: 'approved' | 'rejected', reasonCode: string | null) {
      return proposal((await client.mutate(path(current.id) + '/decision', { version: current.version,
        submittedVersion: current.submittedVersion, outcome, reasonCode }))?.request);
    }
  };
}
