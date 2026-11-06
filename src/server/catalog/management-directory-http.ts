import type { AccountRole } from '../../application/identity/contracts.ts';
import type { ManagedAccount } from '../../application/identity/account-service.ts';
import { projectAccount, type AccountService } from '../identity/account-http.ts';
import type { OwnershipDirectory, OwnershipQuery } from '../../application/catalog/ownership-service.ts';
import type { OwnershipService } from './ownership-http.ts';

export function directoryOperation(path: string, method: string) {
  if (method !== 'GET' && path !== 'manage/owners') return undefined;
  if (path === 'admin/accounts') return { kind: 'accounts' as const, fields: ['q','role','status','after'] };
  if (path === 'manage/businesses') return { kind: 'businesses' as const, fields: ['q','state','after'] };
  if (path === 'manage/owners') return { kind: 'owners' as const, fields: ['q','after'] };
  if (path === 'manage/ownership-requests') return { kind: 'requests' as const, fields: ['q','state','after'] };
  return undefined;
}

export async function readDirectory(route: NonNullable<ReturnType<typeof directoryOperation>>, token: string,
  params: URLSearchParams, accounts?: AccountService, ownership?: OwnershipService) {
  const q = params.get('q') ?? '', after = params.get('after');
  if (route.kind === 'accounts') {
    const page = await accounts!.list(token, { q, after, role: params.get('role') as AccountRole | null,
      status: params.get('status') as ManagedAccount['status'] | null });
    return { items: page.items.map(projectAccount), nextAfter: page.nextAfter };
  }
  const page = await ownership!.list(token, route.kind, { q, after, state: params.get('state') as OwnershipQuery['state'] });
  // Explicit DTO allowlists protect the directory if a store later gains fields.
  return { items: page.items.map((item) => {
    if (route.kind === 'businesses') {
      const row = item as OwnershipDirectory['businesses'];
      return { id: row.id, name: row.name, version: row.version, ownerAccountId: row.ownerAccountId };
    }
    if (route.kind === 'owners') { const row = item as OwnershipDirectory['owners']; return { id: row.id, email: row.email }; }
    const row = item as OwnershipDirectory['requests'];
    return { id: row.id, name: row.name, state: row.state, version: row.version, authorId: row.authorId, updatedAt: row.updatedAt };
  }), nextAfter: page.nextAfter };
}
