import { IdentityError } from '../../application/identity/contracts.ts';
import type { AccountStore, ManagedAccount } from '../../application/identity/account-service.ts';
import type { PostgresDatabase } from './database.ts';

const failures = new Set(['session_required', 'password_change_required', 'reauthentication_required',
  'forbidden', 'not_found', 'conflict', 'last_administrator', 'assignment_conflict', 'invalid_input']);

export function createPostgresAccountStore(database: PostgresDatabase): AccountStore {
  const call = async (sql: string, values: unknown[]): Promise<ManagedAccount> => {
    let row: Record<string, unknown>;
    try {
      row = (await database.query(sql, values)).rows[0];
    } catch (error) {
      const failure = error as { code?: string; message?: string; constraint?: string };
      if (failure.code === 'P0001' && failures.has(failure.message ?? '')) {
        throw new IdentityError(failure.message as IdentityError['code']);
      }
      if (failure.code === '23505' && failure.constraint === 'accounts_email_identity') throw new IdentityError('email_in_use');
      throw error;
    }
    if (!row) throw new Error('Account transaction returned no result');
    const expiry = row.temporary_password_expires_at;
    return { accountId: String(row.account_id), email: String(row.email), role: row.role_code as ManagedAccount['role'],
      status: row.status as ManagedAccount['status'], version: String(row.account_version),
      passwordChangeRequired: row.password_change_required === true,
      temporaryPasswordExpiresAt: expiry == null ? null : expiry instanceof Date ? expiry.toISOString() : String(expiry) };
  };
  return {
    async list(digest, query) {
      try {
        const row = (await database.query('SELECT tingo_identity.list_accounts($1,$2,$3,$4,$5) AS result',
          [digest, query.q, query.role, query.status, query.after])).rows[0]?.result as
          { items: ({ id: string } & Omit<ManagedAccount, 'accountId'>)[]; nextAfter: string | null } | undefined;
        if (!row || !Array.isArray(row.items)) throw new Error('Account directory returned no result');
        return { items: row.items.map((item: { id: string } & Omit<ManagedAccount, 'accountId'>) => ({
          accountId: item.id, email: item.email, role: item.role, status: item.status, version: item.version,
          passwordChangeRequired: item.passwordChangeRequired, temporaryPasswordExpiresAt: item.temporaryPasswordExpiresAt
        })), nextAfter: row.nextAfter };
      } catch (error) {
        const failure = error as { code?: string; message?: string };
        if (failure.code === 'P0001' && failures.has(failure.message ?? '')) throw new IdentityError(failure.message as IdentityError['code']);
        throw error;
      }
    },
    account: (digest, id) => call('SELECT * FROM tingo_identity.managed_account($1,$2)', [digest, id]),
    create: (digest, id, email, role, hash, audit) => call('SELECT * FROM tingo_identity.create_account($1,$2,$3,$4,$5,$6)', [digest, id, email, role, hash, audit]),
    resetPassword: (digest, id, version, hash, audit) => call('SELECT * FROM tingo_identity.reset_account_password($1,$2,$3,$4,$5)', [digest, id, version, hash, audit]),
    changeAccess: (digest, id, version, role, status, audit) => call('SELECT * FROM tingo_identity.change_account_access($1,$2,$3,$4,$5,$6)', [digest, id, version, role, status, audit]),
  };
}
