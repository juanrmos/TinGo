import { IdentityError, type AccountRole, type IdentitySecurity } from './contracts.ts';

export interface ManagedAccount {
  accountId: string;
  email: string;
  role: AccountRole;
  status: 'active' | 'disabled';
  version: string;
  passwordChangeRequired: boolean;
  temporaryPasswordExpiresAt: string | null;
}

export interface AccountStore {
  list(digest: string, query: AccountQuery): Promise<AccountPage>;
  account(digest: string, accountId: string): Promise<ManagedAccount>;
  create(digest: string, accountId: string, email: string, role: AccountRole, hash: string, auditId: string): Promise<ManagedAccount>;
  resetPassword(digest: string, accountId: string, version: string, hash: string, auditId: string): Promise<ManagedAccount>;
  changeAccess(digest: string, accountId: string, version: string, role: AccountRole, status: ManagedAccount['status'], auditId: string): Promise<ManagedAccount>;
}

export interface AccountQuery { q: string; role: AccountRole | null; status: ManagedAccount['status'] | null; after: string | null }
export interface AccountPage { items: ManagedAccount[]; nextAfter: string | null }

const validRole = (role: AccountRole) => ['administrator', 'operator', 'business_owner'].includes(role);
const validId = (id: string) => typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
const target = (id: string, version?: string) => {
  if (!validId(id) || (version !== undefined && (typeof version !== 'string' || !/^[1-9][0-9]{0,18}$/.test(version) || BigInt(version) > 9223372036854775807n))) {
    throw new IdentityError('invalid_input');
  }
};

// SQL repeats authorization in the same locked transaction as every mutation.
export function createAccountService(store: AccountStore, security: IdentitySecurity) {
  const digest = (token: string) => {
    const value = security.sessionDigest(token);
    if (!value) throw new IdentityError('session_required');
    return value;
  };
  return {
    async list(token: string, query: AccountQuery) {
      const value = digest(token);
      if (typeof query.q !== 'string' || [...query.q].length > 80 || /[\u0000-\u001f\u007f\ud800-\udfff]/u.test(query.q) ||
          (query.role !== null && !validRole(query.role)) ||
          (query.status !== null && !['active', 'disabled'].includes(query.status)) ||
          (query.after !== null && !validId(query.after))) throw new IdentityError('invalid_input');
      return store.list(value, query);
    },
    async account(token: string, accountId: string) {
      const value = digest(token);
      target(accountId);
      return store.account(value, accountId);
    },
    async createAccount(token: string, email: string, role: AccountRole) {
      const value = digest(token);
      if (!validRole(role) || typeof email !== 'string' || email !== email.trim() || email.length > 254 ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)) throw new IdentityError('invalid_input');
      const temporaryPassword = security.generateTemporaryPassword();
      const hash = await security.hashPassword(temporaryPassword);
      const account = await store.create(value, security.randomId(), email, role, hash, security.randomId());
      return { account, temporaryPassword };
    },
    async resetPassword(token: string, accountId: string, version: string) {
      const value = digest(token);
      target(accountId, version);
      if (version === undefined) throw new IdentityError('invalid_input');
      const temporaryPassword = security.generateTemporaryPassword();
      const hash = await security.hashPassword(temporaryPassword);
      const account = await store.resetPassword(value, accountId, version, hash, security.randomId());
      return { account, temporaryPassword };
    },
    async changeAccess(token: string, accountId: string, version: string, role: AccountRole, status: ManagedAccount['status']) {
      const value = digest(token);
      target(accountId, version);
      if (version === undefined || !validRole(role) || !['active', 'disabled'].includes(status)) throw new IdentityError('invalid_input');
      return store.changeAccess(value, accountId, version, role, status, security.randomId());
    },
  };
}
