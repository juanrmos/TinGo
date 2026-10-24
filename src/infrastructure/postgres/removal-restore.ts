import { readRemovalManifest } from '../removal/manifest-files.ts';
import type { PostgresDatabase } from './database.ts';

export async function verifyRemovalRestore(database: PostgresDatabase, directory: string) {
  const manifest = await readRemovalManifest(directory);
  const row = (await database.query('SELECT tingo_review.removal_restore_matches($1::jsonb) AS safe', [JSON.stringify(manifest)])).rows[0];
  if (row?.safe !== true) throw new Error('Removal restore verification required');
}
