import type { IdentitySecurity } from '../identity/contracts.ts';

export type OwnershipFailure = 'invalid_input' | 'session_required' | 'password_change_required' |
  'reauthentication_required' | 'forbidden' | 'not_found' | 'conflict' | 'stale_public_base' |
  'invalid_owner' | 'empty_request' | 'blocked_request' | 'unsupported_request';

export class OwnershipError extends Error {
  readonly code: OwnershipFailure;
  constructor(code: OwnershipFailure) { super(code); this.name = 'OwnershipError'; this.code = code; }
}

export interface OwnershipMember {
  revisionId: string;
  businessId: string;
  baseBusinessVersion: string;
  ownerAccountId: string | null;
}

export type RejectionReason = 'content_invalid' | 'source_missing' | 'conflict' | 'other';
export interface OwnershipRequest {
  id: string;
  authorId: string;
  state: 'draft' | 'submitted' | 'approved' | 'rejected';
  version: string;
  submittedVersion: string | null;
  submittedBy: string | null;
  decidedBy: string | null;
  rejectionReason: RejectionReason | null;
  blockedByRemovalId: string | null;
  decisionCatalogRevision: string | null;
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  decidedAt: string | null;
  members: (OwnershipMember & { businessName: string | null; currentBusinessVersion: string; currentOwnerAccountId: string | null })[];
}

export interface PreparedBusiness { id: string; version: string; name: string }
export interface OwnershipDirectory {
  businesses: PreparedBusiness & { ownerAccountId: string | null };
  owners: { id: string; email: string };
  requests: Pick<OwnershipRequest, 'id' | 'state' | 'version' | 'authorId' | 'updatedAt'> & { name: string };
}
// `state` filters requests by workflow state and businesses by assignment.
export interface OwnershipQuery { q: string; state: OwnershipRequest['state'] | 'assigned' | 'unassigned' | null; after: string | null }
const stateFilters: Record<string, readonly string[]> = {
  requests: ['draft', 'submitted', 'approved', 'rejected'], businesses: ['assigned', 'unassigned'], owners: []
};
export interface OwnershipPage<K extends keyof OwnershipDirectory> { items: OwnershipDirectory[K][]; nextAfter: string | null }
export interface OwnershipStore {
  list<K extends keyof OwnershipDirectory>(digest: string, kind: K, query: OwnershipQuery): Promise<OwnershipPage<K>>;
  createBusiness(digest: string, id: string, name: string, auditId: string): Promise<PreparedBusiness>;
  createRequest(digest: string, id: string, auditId: string): Promise<OwnershipRequest>;
  request(digest: string, id: string): Promise<OwnershipRequest>;
  save(digest: string, id: string, version: string, members: OwnershipMember[], auditId: string): Promise<OwnershipRequest>;
  submit(digest: string, id: string, version: string, auditId: string): Promise<OwnershipRequest>;
  decide(digest: string, id: string, submittedVersion: string, decision: 'approved' | 'rejected', reason: RejectionReason | null, auditId: string): Promise<OwnershipRequest>;
}

const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const version = (value: unknown): value is string => typeof value === 'string' && /^[1-9][0-9]{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n;
const invalid = () => { throw new OwnershipError('invalid_input'); };
const target = (id: string, expected?: string) => { if (!uuid(id) || (expected !== undefined && !version(expected))) invalid(); };

// Every store mutation rechecks current authority inside its SQL transaction.
export function createOwnershipService(store: OwnershipStore, security: Pick<IdentitySecurity, 'sessionDigest' | 'randomId'>) {
  const digest = (token: string) => {
    const value = security.sessionDigest(token);
    if (!value) throw new OwnershipError('session_required');
    return value;
  };
  return {
    async list<K extends keyof OwnershipDirectory>(token: string, kind: K, query: OwnershipQuery) {
      const value = digest(token);
      if (!['businesses', 'owners', 'requests'].includes(kind) || typeof query.q !== 'string' ||
          [...query.q].length > 80 || /[\u0000-\u001f\u007f\ud800-\udfff]/u.test(query.q) ||
          (query.after !== null && !uuid(query.after)) ||
          (query.state !== null && !stateFilters[kind]?.includes(query.state))) invalid();
      return store.list(value, kind, query);
    },
    async createBusiness(token: string, name: string) {
      const value = digest(token);
      if (typeof name !== 'string' || name !== name.trim() || !name || [...name].length > 200 ||
          /[\u0000-\u001f\u007f\ud800-\udfff]/u.test(name)) invalid();
      return store.createBusiness(value, security.randomId(), name, security.randomId());
    },
    async createRequest(token: string) {
      return store.createRequest(digest(token), security.randomId(), security.randomId());
    },
    async request(token: string, id: string) {
      const value = digest(token); target(id);
      return store.request(value, id);
    },
    async save(token: string, id: string, expectedVersion: string, members: Omit<OwnershipMember, 'revisionId'>[]) {
      const value = digest(token); target(id, expectedVersion);
      if (!version(expectedVersion) || !Array.isArray(members) || members.length > 100) invalid();
      const seen = new Set<string>();
      const revisions = members.map((member) => {
        if (!member || !uuid(member.businessId) || !version(member.baseBusinessVersion) ||
            (member.ownerAccountId !== null && !uuid(member.ownerAccountId)) || seen.has(member.businessId.toLowerCase())) invalid();
        seen.add(member.businessId.toLowerCase());
        return { businessId: member.businessId, baseBusinessVersion: member.baseBusinessVersion,
          ownerAccountId: member.ownerAccountId, revisionId: security.randomId() };
      });
      return store.save(value, id, expectedVersion, revisions, security.randomId());
    },
    async submit(token: string, id: string, expectedVersion: string) {
      const value = digest(token); target(id, expectedVersion);
      if (!version(expectedVersion)) invalid();
      return store.submit(value, id, expectedVersion, security.randomId());
    },
    async decide(token: string, id: string, submittedVersion: string, decision: 'approved' | 'rejected', reason: RejectionReason | null = null) {
      const value = digest(token); target(id, submittedVersion);
      if (!version(submittedVersion) || !['approved', 'rejected'].includes(decision) ||
          (decision === 'approved' ? reason !== null : !['content_invalid', 'source_missing', 'conflict', 'other'].includes(reason as string))) invalid();
      return store.decide(value, id, submittedVersion, decision, reason, security.randomId());
    },
  };
}
