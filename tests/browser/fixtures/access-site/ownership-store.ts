import { createOwnershipService, OwnershipError } from '@app/application/catalog/ownership-service';
import { requireIdentityCapability } from '@app/application/identity/identity-service';
import { identitySecurity } from '@app/infrastructure/security/identity-security.mjs';

// Synthetic storage for UI acceptance only. Real transaction checks run separately.
export function ownershipFixture(context, ownerExists) {
  const businesses = new Map(), requests = new Map();
  let revision = 1;
  const actor = (digest, decide = false) => {
    const value = context(digest);
    requireIdentityCapability(value, decide ? 'ownership_transfer' : 'catalog', Date.now());
    return value;
  };
  function read(digest, id) {
    const principal = actor(digest), row = requests.get(id);
    if (!row) throw new OwnershipError('not_found');
    if (principal.role !== 'administrator' && row.authorId !== principal.accountId) throw new OwnershipError('forbidden');
    return row;
  }
  function project(row) {
    return structuredClone({ ...row, members: row.members.map((member) => ({ ...member,
      businessName: businesses.get(member.businessId)?.name ?? null,
      currentBusinessVersion: businesses.get(member.businessId)?.version ?? '1',
      currentOwnerAccountId: businesses.get(member.businessId)?.owner ?? null })) });
  }
  function validate(row) {
    if (!row.members.length) throw new OwnershipError('empty_request');
    for (const member of row.members) {
      const business = businesses.get(member.businessId);
      if (!business || business.version !== member.baseBusinessVersion) throw new OwnershipError('stale_public_base');
      if (member.ownerAccountId !== null && !ownerExists(member.ownerAccountId)) throw new OwnershipError('invalid_owner');
    }
  }
  const service = createOwnershipService({
    async createBusiness(digest, id, name) {
      actor(digest); const row = { id, name, version: '1', owner: null }; businesses.set(id, row); return row;
    },
    async createRequest(digest, id) {
      const principal = actor(digest), now = new Date().toISOString();
      const row = { id, authorId: principal.accountId, state: 'draft', version: '1', submittedVersion: null,
        submittedBy: null, decidedBy: null, rejectionReason: null, blockedByRemovalId: null, decisionCatalogRevision: null,
        createdAt: now, updatedAt: now, submittedAt: null, decidedAt: null, members: [] };
      requests.set(id, row); return project(row);
    },
    async request(digest, id) { return project(read(digest, id)); },
    async save(digest, id, version, members) {
      const row = read(digest, id);
      if (row.state !== 'draft' || row.version !== version) throw new OwnershipError('conflict');
      Object.assign(row, { members, version: String(BigInt(row.version) + 1n), updatedAt: new Date().toISOString() });
      return project(row);
    },
    async submit(digest, id, version) {
      const row = read(digest, id), principal = actor(digest);
      if (row.authorId !== principal.accountId && principal.role !== 'administrator') throw new OwnershipError('forbidden');
      if (row.state !== 'draft' || row.version !== version) throw new OwnershipError('conflict');
      validate(row);
      const next = String(BigInt(row.version) + 1n);
      Object.assign(row, { state: 'submitted', version: next, submittedVersion: next, submittedBy: principal.accountId, submittedAt: new Date().toISOString() });
      return project(row);
    },
    async decide(digest, id, submitted, outcome, reason) {
      const principal = actor(digest, true), row = read(digest, id);
      if (row.state !== 'submitted' || row.submittedVersion !== submitted) throw new OwnershipError('conflict');
      if (outcome === 'approved') {
        validate(row);
        for (const member of row.members) { const business = businesses.get(member.businessId);
          business.owner = member.ownerAccountId; business.version = String(BigInt(business.version) + 1n); }
        revision++;
      }
      Object.assign(row, { state: outcome, version: String(BigInt(row.version) + 1n), decidedBy: principal.accountId,
        rejectionReason: reason, decisionCatalogRevision: String(revision), decidedAt: new Date().toISOString() });
      return project(row);
    }
  }, identitySecurity);
  return { service, reset() { businesses.clear(); requests.clear(); revision = 1; },
    conflict() { for (const row of requests.values()) row.version = String(BigInt(row.version) + 1n); } };
}
