import { MediaError, type MediaFailure, type MediaStore, type StoredUpload } from '../../application/catalog/media-service.ts';
import type { PostgresDatabase } from './database.ts';

export function createPostgresMediaStore(database: PostgresDatabase): MediaStore {
  async function call<T>(sql: string, values: unknown[]): Promise<T> {
    try {
      const row = (await database.query(sql, values)).rows[0];
      if (!row?.result) throw new Error('Media transaction returned no result'); return row.result as T;
    } catch (error) {
      const value = error as { code?: string; message?: string };
      const known: MediaFailure[] = ['invalid_input', 'session_required', 'password_change_required', 'forbidden', 'reauthentication_required', 'not_found', 'conflict', 'quota_exceeded'];
      if (value.code === 'P0001' && known.includes(value.message as MediaFailure)) throw new MediaError(value.message as MediaFailure);
      if (['23502', '23503', '23505', '23514', '22P02', '22003'].includes(value.code ?? '')) throw new MediaError('invalid_input');
      throw error;
    }
  }
  return {
    reserve: (d, id, e, a) => call<StoredUpload>('SELECT tingo_review.reserve_media_upload($1,$2,$3,$4,$5,$6,$7) AS result', [d, id, e.credit, e.sourceUrl, e.licenseUrl, e.rightsEvidence, a]),
    read: (d, id) => call<StoredUpload>('SELECT tingo_review.read_media_upload($1,$2) AS result', [d, id]),
    list: (d, q) => call('SELECT tingo_review.list_media_uploads($1,$2) AS result', [d, q]),
    finish: (d, id, v, k, w, h, hash, a) => call<StoredUpload>('SELECT tingo_review.finish_media_upload($1,$2,$3,$4,$5,$6,$7,$8) AS result', [d, id, v, k, w, h, hash, a]),
    decide: (d, id, v, out, confirmed, reason, a) => call<StoredUpload>('SELECT tingo_review.decide_media_upload($1,$2,$3,$4,$5,$6,$7) AS result', [d, id, v, out, confirmed, reason, a])
  };
}
