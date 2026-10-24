import { AuthClientError, createPrivateClient } from './auth-client.ts';

export interface ManagedAccount {
  id: string;
  email: string;
  role: 'administrator' | 'operator' | 'business_owner';
  status: 'active' | 'disabled';
  version: string;
  passwordChangeRequired: boolean;
  temporaryPasswordExpiresAt: string | null;
}
const uuid = (value: string) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
function path(id: string) {
  if (!uuid(id)) throw new AuthClientError('invalid_input');
  return 'admin/accounts/' + id;
}
function account(value: unknown): ManagedAccount {
  const item = value as ManagedAccount | null;
  if (!item || typeof item.id !== 'string' || !uuid(item.id) || typeof item.email !== 'string' ||
      !['administrator', 'operator', 'business_owner'].includes(item.role) || !['active', 'disabled'].includes(item.status) ||
      typeof item.version !== 'string' || !/^[1-9][0-9]{0,18}$/.test(item.version) ||
      typeof item.passwordChangeRequired !== 'boolean' ||
      (item.temporaryPasswordExpiresAt !== null && (typeof item.temporaryPasswordExpiresAt !== 'string' || !Number.isFinite(Date.parse(item.temporaryPasswordExpiresAt))))) {
    throw new AuthClientError('temporarily_unavailable');
  }
  return { id: item.id, email: item.email, role: item.role, status: item.status, version: item.version,
    passwordChangeRequired: item.passwordChangeRequired, temporaryPasswordExpiresAt: item.temporaryPasswordExpiresAt };
}
function credential(value: unknown) {
  const result = value as { account?: unknown; temporaryPassword?: unknown } | null;
  const parsed = account(result?.account);
  if (typeof result?.temporaryPassword !== 'string' || !result.temporaryPassword || !parsed.temporaryPasswordExpiresAt) throw new AuthClientError('temporarily_unavailable');
  return { account: parsed, temporaryPassword: result.temporaryPassword };
}
export function createAccountClient(send: typeof fetch = fetch) {
  const client = createPrivateClient(send);
  return {
    async list(query: { q: string; role: string; status: string; after: string | null }) {
      const params = new URLSearchParams({ q: query.q });
      for (const key of ['role', 'status', 'after'] as const) if (query[key]) params.set(key, query[key]!);
      const value = await client.request('admin/accounts?' + params);
      if (!Array.isArray(value?.items) || value.items.length > 25 ||
          (value.nextAfter !== null && (typeof value.nextAfter !== 'string' || !uuid(value.nextAfter)))) throw new AuthClientError('temporarily_unavailable');
      return { items: value.items.map(account), nextAfter: value.nextAfter as string | null };
    },
    async account(id: string) { return account((await client.request(path(id)))?.account); },
    async create(email: string, role: 'operator' | 'business_owner') { return credential(await client.mutate('admin/accounts', { email, role })); },
    async changeAccess(current: ManagedAccount, role: ManagedAccount['role'], status: ManagedAccount['status']) {
      return account((await client.mutate(path(current.id), { version: current.version, role, status }, 'PATCH'))?.account);
    },
    async reset(current: ManagedAccount) { return credential(await client.mutate(path(current.id) + '/password-reset', { version: current.version })); }
  };
}
