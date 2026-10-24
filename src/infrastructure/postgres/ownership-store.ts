import { OwnershipError, type OwnershipFailure, type OwnershipRequest, type OwnershipStore, type PreparedBusiness } from '../../application/catalog/ownership-service.ts';
import type { PostgresDatabase } from './database.ts';

const failures = new Set<OwnershipFailure>(['invalid_input', 'session_required', 'password_change_required',
  'reauthentication_required', 'forbidden', 'not_found', 'conflict', 'stale_public_base',
  'invalid_owner', 'empty_request', 'blocked_request', 'unsupported_request']);

export function createPostgresOwnershipStore(database: PostgresDatabase): OwnershipStore {
  const call = async <T>(sql: string, values: unknown[]): Promise<T> => {
    try {
      const row = (await database.query(sql, values)).rows[0];
      if (!row?.result) throw new Error('Ownership transaction returned no result');
      return row.result as T;
    } catch (error) {
      const failure = error as { code?: string; message?: string };
      if (failure.code === 'P0001' && failures.has(failure.message as OwnershipFailure)) throw new OwnershipError(failure.message as OwnershipFailure);
      throw error;
    }
  };
  return {
    list: (digest, kind, query) => call('SELECT tingo_review.ownership_directory($1,$2,$3,$4,$5) AS result',
      [digest, kind, query.q, query.state, query.after]),
    createBusiness: (digest, id, name, audit) => call<PreparedBusiness>('SELECT tingo_review.create_business($1,$2,$3,$4) AS result', [digest, id, name, audit]),
    createRequest: (digest, id, audit) => call<OwnershipRequest>('SELECT tingo_review.create_request($1,$2,$3) AS result', [digest, id, audit]),
    request: (digest, id) => call<OwnershipRequest>('SELECT tingo_review.read_request($1,$2) AS result', [digest, id]),
    save: (digest, id, version, members, audit) => call<OwnershipRequest>('SELECT tingo_review.save_ownership($1,$2,$3,$4::jsonb,$5) AS result', [digest, id, version, JSON.stringify(members), audit]),
    submit: (digest, id, version, audit) => call<OwnershipRequest>('SELECT tingo_review.submit_ownership($1,$2,$3,$4) AS result', [digest, id, version, audit]),
    decide: (digest, id, version, decision, reason, audit) => call<OwnershipRequest>('SELECT tingo_review.decide_ownership($1,$2,$3,$4,$5,$6) AS result', [digest, id, version, decision, reason, audit]),
  };
}
