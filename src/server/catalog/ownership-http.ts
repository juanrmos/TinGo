import { OwnershipError, type OwnershipRequest, type OwnershipMember, type RejectionReason, type createOwnershipService } from '../../application/catalog/ownership-service.ts';

export type OwnershipService = ReturnType<typeof createOwnershipService>;
export function ownershipOperation(path: string) {
  if (path === 'manage/businesses') return { kind: 'business' as const, method: 'POST', fields: ['name'], id: '' };
  if (path === 'manage/ownership-requests') return { kind: 'create' as const, method: 'POST', fields: [], id: '' };
  const found = /^manage\/ownership-requests\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:\/(members|submission|decision))?$/i.exec(path);
  if (!found) return undefined;
  switch (found[2]) {
    case 'members': return { kind: 'members' as const, method: 'PUT', fields: ['version', 'members'], id: found[1] };
    case 'submission': return { kind: 'submission' as const, method: 'POST', fields: ['version'], id: found[1] };
    case 'decision': return { kind: 'decision' as const, method: 'POST', fields: ['version', 'submittedVersion', 'outcome', 'reasonCode'], id: found[1] };
    default: return { kind: 'read' as const, method: 'GET', fields: [], id: found[1] };
  }
}

function project(request: OwnershipRequest) {
  return { id: request.id, authorId: request.authorId, state: request.state, version: request.version,
    submittedVersion: request.submittedVersion, submittedBy: request.submittedBy, decidedBy: request.decidedBy,
    rejectionReason: request.rejectionReason, blockedByRemovalId: request.blockedByRemovalId,
    decisionCatalogRevision: request.decisionCatalogRevision, createdAt: request.createdAt, updatedAt: request.updatedAt,
    submittedAt: request.submittedAt, decidedAt: request.decidedAt,
    members: request.members.map((member) => ({ revisionId: member.revisionId, businessId: member.businessId,
      baseBusinessVersion: member.baseBusinessVersion, ownerAccountId: member.ownerAccountId,
      businessName: member.businessName, currentBusinessVersion: member.currentBusinessVersion,
      currentOwnerAccountId: member.currentOwnerAccountId })) };
}
const invalid = (): never => { throw new OwnershipError('invalid_input'); };
function string(value: unknown): string { return typeof value === 'string' && value.length > 0 ? value : invalid(); }
function members(value: unknown): Omit<OwnershipMember, 'revisionId'>[] {
  if (!Array.isArray(value) || value.length > 25) return invalid();
  return value.map((row) => {
    if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).length !== 3 ||
      Object.keys(row).some((key) => !['businessId', 'baseBusinessVersion', 'ownerAccountId'].includes(key))) return invalid();
    return { businessId: string(row.businessId), baseBusinessVersion: string(row.baseBusinessVersion),
      ownerAccountId: row.ownerAccountId === null ? null : string(row.ownerAccountId) };
  });
}
export async function handleOwnershipOperation(service: OwnershipService, route: NonNullable<ReturnType<typeof ownershipOperation>>,
  token: string, body: Record<string, unknown>) {
  if (route.kind === 'business') {
    const business = await service.createBusiness(token, string(body.name));
    return { status: 201, value: { business: { id: business.id, name: business.name, version: business.version } } };
  }
  if (route.kind === 'create') {
    const result = await service.createRequest(token);
    return { status: 201, location: `/api/v1/manage/ownership-requests/${result.id}/`, value: { request: project(result) } };
  }
  let result: OwnershipRequest;
  if (route.kind === 'read') result = await service.request(token, route.id);
  else if (route.kind === 'members') result = await service.save(token, route.id, string(body.version), members(body.members));
  else if (route.kind === 'submission') result = await service.submit(token, route.id, string(body.version));
  else {
    const version = string(body.version), submitted = string(body.submittedVersion);
    if (!['approved', 'rejected'].includes(body.outcome as string) ||
      (body.outcome === 'approved' ? body.reasonCode !== null : !['content_invalid', 'source_missing', 'conflict', 'other'].includes(body.reasonCode as string))) return invalid();
    const current = await service.request(token, route.id);
    if (current.version !== version || current.submittedVersion !== submitted) throw new OwnershipError('conflict');
    result = await service.decide(token, route.id, submitted, body.outcome as 'approved' | 'rejected', body.reasonCode as RejectionReason | null);
  }
  return { status: 200, value: { request: project(result) } };
}
