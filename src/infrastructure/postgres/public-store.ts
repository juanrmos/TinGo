import { parsePublicCatalog } from '../../application/catalog/public-catalog.ts';
import type { IdentityDatabase } from './identity-store.ts';

export function createPublicStore(database: IdentityDatabase) {
  return {
    async catalog() {
      const row=(await database.query('SELECT tingo_public.catalog() AS result',[])).rows[0];
      if (!row) throw new Error('Public catalog returned no result');
      return parsePublicCatalog(row.result);
    },
    async media(id: string) {
      if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;
      const row=(await database.query('SELECT * FROM tingo_public.media($1)',[id])).rows[0];
      return row ? { storageKey:String(row.storage_key),width:Number(row.width),height:Number(row.height) } : null;
    },
  };
}
