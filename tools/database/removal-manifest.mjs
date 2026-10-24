import { Client } from 'pg';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assumeMigrationRole, checkDatabase } from './roles.mjs';
import { removalManifest } from '../../src/domain/catalog/removal-manifest.ts';
import { writeRemovalManifest } from '../../src/infrastructure/removal/manifest-files.ts';
import { verifyRemovalRestore } from '../../src/infrastructure/postgres/removal-restore.ts';

export async function exportRemovalManifest(database, directory, initialize = false) {
  const row = (await database.query('SELECT tingo_review.removal_manifest() AS manifest', [])).rows[0];
  const manifest = removalManifest(row?.manifest);
  // Persist and read back independently before any database acknowledgement.
  const stored = await writeRemovalManifest(directory, manifest, initialize);
  await database.query('SELECT tingo_review.acknowledge_removal_manifest($1::jsonb)', [JSON.stringify(stored)]);
  return { operations: stored.operations.length, targets: stored.operations.reduce((n, op) => n + op.targets.length, 0) };
}

async function main() {
  const action = process.argv[2], directory = process.env.TINGO_REMOVAL_MANIFEST_DIR;
  if (process.argv.length !== 3 || !['init', 'export', 'verify'].includes(action) || !directory ||
      !process.env.TINGO_MIGRATION_DATABASE_URL || !process.env.TINGO_MIGRATION_DATABASE) {
    throw new Error('Set explicit migration database and removal manifest directory; use init, export or verify');
  }
  const client = new Client({ connectionString: process.env.TINGO_MIGRATION_DATABASE_URL, connectionTimeoutMillis: 5000,
    statement_timeout: 10000, lock_timeout: 3000, application_name: 'tingo_removal_manifest', options: '-c timezone=UTC' });
  try {
    await client.connect();
    await checkDatabase(client, process.env.TINGO_MIGRATION_DATABASE);
    await assumeMigrationRole(client);
    if (action === 'verify') { await verifyRemovalRestore(client, directory); return { verified: true }; }
    return await exportRemovalManifest(client, directory, action === 'init');
  } finally { await client.end(); }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((result) => console.log(JSON.stringify(result))).catch(() => {
    // Never echo driver errors, credentials, paths or malformed ledger contents.
    console.error('Removal manifest command failed; verify configuration, independent storage and current removal coverage.');
    process.exitCode = 1;
  });
}
