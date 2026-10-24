import type { CatalogWorkspaceStore, CatalogWorkspace, EditableContent, CatalogSource } from '../../application/catalog/workspace-service.ts';
import { ContentError } from '../../application/catalog/content-service.ts';
import type { PostgresDatabase } from './database.ts';

export function createPostgresWorkspaceStore(database: PostgresDatabase): CatalogWorkspaceStore {
  async function call<T>(sql: string, values: unknown[]): Promise<T> {
    try {
      const row = (await database.query(sql, values)).rows[0];
      if (!row?.result) throw new Error('Catalog workspace returned no result');
      return row.result as T;
    } catch (error) {
      const failure = error as { code?: string; message?: string };
      const known = ['invalid_input', 'session_required', 'password_change_required', 'forbidden', 'not_found'] as const;
      const code = known.find((code) => code === failure.message);
      if (failure.code === 'P0001' && code) throw new ContentError(code);
      throw error;
    }
  }
  return {
    catalog: (d, q) => call<CatalogWorkspace>('SELECT tingo_review.workspace_catalog($1,$2) AS result', [d, q]),
    live: (d, kind, id) => call<EditableContent>('SELECT tingo_review.live_content($1,$2,$3) AS result', [d, kind, id]),
    source: (d, id, url, title, audit) => call<CatalogSource>('SELECT tingo_review.register_source($1,$2,$3,$4,$5) AS result', [d, id, url, title, audit])
  };
}
