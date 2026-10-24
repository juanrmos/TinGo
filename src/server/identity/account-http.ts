import type { createAccountService, ManagedAccount } from '../../application/identity/account-service.ts';
import { IdentityError, type AccountRole } from '../../application/identity/contracts.ts';

export type AccountService = ReturnType<typeof createAccountService>;

export const projectAccount = (account: ManagedAccount) => ({
  id: account.accountId, email: account.email, role: account.role, status: account.status,
  version: account.version, passwordChangeRequired: account.passwordChangeRequired,
  temporaryPasswordExpiresAt: account.temporaryPasswordExpiresAt
});

export function accountOperation(path: string) {
  if (path === 'admin/accounts') return { kind: 'create' as const, method: 'POST', fields: ['email', 'role'], id: '' };
  const match = /^admin\/accounts\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(\/password-reset)?$/i.exec(path);
  if (!match) return undefined;
  return match[2]
    ? { kind: 'reset' as const, method: 'POST', fields: ['version'], id: match[1] }
    : { kind: 'account' as const, method: 'GET, PATCH', fields: ['version', 'role', 'status'], id: match[1] };
}

export async function handleAccountOperation(service: AccountService, route: NonNullable<ReturnType<typeof accountOperation>>,
  method: string, token: string, body: Record<string, string>) {
  if (route.kind === 'create') {
    if (!['operator', 'business_owner'].includes(body.role)) throw new IdentityError('invalid_input');
    const result = await service.createAccount(token, body.email, body.role as AccountRole);
    return { status: 201, location: `/api/v1/admin/accounts/${result.account.accountId}/`, value: {
      account: projectAccount(result.account), temporaryPassword: result.temporaryPassword,
      temporaryPasswordExpiresAt: result.account.temporaryPasswordExpiresAt
    } };
  }
  if (route.kind === 'reset') {
    const result = await service.resetPassword(token, route.id, body.version);
    return { status: 200, value: { account: projectAccount(result.account), temporaryPassword: result.temporaryPassword,
      temporaryPasswordExpiresAt: result.account.temporaryPasswordExpiresAt } };
  }
  const account = method === 'GET' ? await service.account(token, route.id) :
    await service.changeAccess(token, route.id, body.version, body.role as AccountRole, body.status as ManagedAccount['status']);
  return { status: 200, value: { account: projectAccount(account) } };
}
