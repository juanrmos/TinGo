import type { RemovalStore, RemovalStatus } from '../../application/catalog/removal-service.ts';
import { IdentityError } from '../../application/identity/contracts.ts';
import type { PostgresDatabase } from './database.ts';

export function createPostgresRemovalStore(database: PostgresDatabase): RemovalStore {
  return {
    async status(digest, id) {
      try {
        const row = (await database.query('SELECT tingo_review.removal_status($1,$2) AS result', [digest, id])).rows[0];
        if (!row?.result) throw new Error('Removal status returned no row');
        return row.result as RemovalStatus;
      } catch (error) {
        const failure = error as { code?: string; message?: string };
        const code = (['session_required', 'password_change_required', 'forbidden', 'not_found'] as const).find((code) => code === failure.message);
        if (failure.code === 'P0001' && code) throw new IdentityError(code);
        throw error;
      }
    }
  };
}
