import type { AccountRole, Credential, IdentityStore, Principal } from '../../application/identity/contracts.ts';

// Structural driver boundary: pg is currently installed only in database tools.
// Runtime pool construction belongs to the later Node/SSR integration slice.
export interface IdentityDatabase {
  query(sql: string, values: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

const timestamp = (value: unknown): string => value instanceof Date ? value.toISOString() : String(value);
const credential = (row?: Record<string, unknown>): Credential | null => row ? {
  accountId: String(row.account_id), passwordHash: String(row.password_hash), accountVersion: String(row.account_version),
} : null;
const principal = (row?: Record<string, unknown>): Principal | null => row ? {
  accountId: String(row.account_id), role: row.role_code as AccountRole, accountVersion: String(row.account_version),
  restricted: row.restricted === true, reauthenticatedAt: timestamp(row.reauthenticated_at), expiresAt: timestamp(row.expires_at),
} : null;

export function createPostgresIdentityStore(database: IdentityDatabase): IdentityStore {
  const first = async (sql: string, values: unknown[]) => (await database.query(sql, values)).rows[0];
  return {
    async loginCredential(email) {
      return credential(await first('SELECT * FROM tingo_identity.login_credential($1)', [email]));
    },
    async sessionCredential(digest) {
      return credential(await first('SELECT * FROM tingo_identity.session_credential($1)', [digest]));
    },
    async openSession(value, digest, previousDigest) {
      return principal(await first('SELECT * FROM tingo_identity.open_session($1,$2,$3,$4,$5)',
        [value.accountId, value.passwordHash, value.accountVersion, digest, previousDigest]));
    },
    async sessionPrincipal(digest, touch) {
      return principal(await first('SELECT * FROM tingo_identity.session_principal($1,$2)', [digest, touch]));
    },
    async revokeSession(digest) { await database.query('SELECT tingo_identity.revoke_session($1)', [digest]); },
    async reauthenticate(digest, value) {
      return principal(await first('SELECT * FROM tingo_identity.reauthenticate_session($1,$2,$3)',
        [digest, value.passwordHash, value.accountVersion]));
    },
    async changePassword(digest, value, hash, newDigest, auditId) {
      return principal(await first('SELECT * FROM tingo_identity.change_own_password($1,$2,$3,$4,$5,$6)',
        [digest, value.passwordHash, value.accountVersion, hash, newDigest, auditId]));
    },
    async bootstrap(id, email, hash, auditId) {
      await database.query('SELECT tingo_identity.bootstrap_administrator($1,$2,$3,$4)', [id, email, hash, auditId]);
    },
  };
}
