import { PriceReportError, type PriceReportStore } from '../../application/catalog/price-report-service.ts';
import type { PostgresDatabase } from './database.ts';

export function createPostgresPriceReportStore(database: PostgresDatabase): PriceReportStore {
  async function call<T>(sql: string, values: unknown[]): Promise<T> {
    try {
      const row = (await database.query(sql, values)).rows[0];
      if (!row?.result) throw new Error('Price report operation returned no result');
      return row.result as T;
    } catch (error) {
      const failure = error as { code?: string; message?: string };
      const code = (['invalid_input','session_required','password_change_required','forbidden','not_found','conflict','stale_public_base','quota_exceeded'] as const).find((code) => code === failure.message);
      if (failure.code === 'P0001' && code) throw new PriceReportError(code);
      throw error;
    }
  }
  return {
    context: (d, id) => call('SELECT tingo_review.owner_price_context($1,$2) AS result', [d,id]),
    create: (d, i, audit) => call('SELECT tingo_review.create_price_report($1,$2,$3,$4,$5,$6,$7,$8) AS result', [d,i.id,i.businessId,i.placeId,i.baseRevisionId,i.baseHeadVersion,i.status,audit]),
    list: (d, staff, state, after) => call('SELECT tingo_review.list_price_reports($1,$2,$3,$4) AS result', [d,staff,state,after]),
    review: (d, id, i, audit) => call('SELECT tingo_review.review_price_report($1,$2,$3,$4,$5,$6,$7) AS result', [d,id,i.id,i.version,i.outcome,i.followupRequestId,audit])
  };
}
