import type { DashboardStore, CatalogSummary, AvailableMetrics } from '../../application/catalog/dashboard-service.ts';
import { IdentityError } from '../../application/identity/contracts.ts';
import type { PostgresDatabase } from './database.ts';

export function createPostgresDashboardStore(database: PostgresDatabase): DashboardStore {
  async function query(name: string, values: unknown[]) {
    try {
      const row = (await database.query(`SELECT ${name}(${values.map((_, i) => '$' + (i + 1)).join(',')}) AS result`, values)).rows[0];
      if (!row) throw new Error('Dashboard query returned no row');
      return row.result;
    } catch (error) {
      const failure = error as { code?: string; message?: string };
      const code = (['session_required', 'password_change_required', 'forbidden', 'invalid_input', 'not_found'] as const).find((code) => code === failure.message);
      if (failure.code === 'P0001' && code) throw new IdentityError(code);
      throw error;
    }
  }
  return {
    catalog: async (digest) => await query('tingo_review.dashboard_catalog', [digest]) as CatalogSummary,
    metrics: async (digest, from, to) => await query('tingo_review.dashboard_metrics', [digest, from, to]) as AvailableMetrics,
    async record(kind, place) { await query('tingo_public.record_page_view', [kind, place]); }
  };
}
