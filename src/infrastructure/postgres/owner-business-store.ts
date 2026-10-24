import type { OwnerBusinessStore, OwnerBusinesses } from '../../application/catalog/owner-business-service.ts';
import { IdentityError } from '../../application/identity/contracts.ts';
import type { PostgresDatabase } from './database.ts';

export function createPostgresOwnerBusinessStore(database: PostgresDatabase): OwnerBusinessStore {
  return {
    async list(digest, after) {
      try {
        const row = (await database.query('SELECT tingo_review.owner_businesses($1,$2) AS result', [digest, after])).rows[0];
        if (!row?.result) throw new Error('Owner lookup returned no result');
        return row.result as OwnerBusinesses;
      } catch (error) {
        const failure = error as { code?: string; message?: string };
        const code = (['session_required', 'password_change_required', 'forbidden'] as const).find((value) => value === failure.message);
        if (failure.code === 'P0001' && code) throw new IdentityError(code);
        throw error;
      }
    }
  };
}
