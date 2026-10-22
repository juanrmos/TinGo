import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const migrationsDir = resolve(root, 'database/migrations');
export const snapshotHeader = `-- Generated review snapshot of database/migrations; not an upgrade script.
-- Source of truth: ordered SQL migrations and database/migration-manifest.json.
-- No real database, bootstrap credentials, catalog import or runtime grants.
-- Run tools/database/verify.mjs before migration; see database/README.md.
BEGIN;\n\n`;

export const normalize = (text) => text.replaceAll('\r\n', '\n');
export const checksum = (text) => createHash('sha256').update(normalize(text)).digest('hex');

export function migrationUp(text) {
  const normalized = normalize(text);
  const parts = normalized.split(/^-- (?:Up|Down) Migration\s*$/m);
  if (parts.length !== 3 || !normalized.includes('-- Up Migration\n') ||
      normalized.indexOf('-- Up Migration') > normalized.indexOf('-- Down Migration')) {
    throw new Error('Migration requires one Up and one Down marker in order');
  }
  const up = parts[1].trim();
  if (!up || /^\s*(?:BEGIN|COMMIT|ROLLBACK)\s*;/mi.test(up) || /--\s*noTransaction/i.test(normalized)) {
    throw new Error('Migration must leave transaction control to node-pg-migrate');
  }
  return up;
}

export async function verifyArtifacts({
  directory = migrationsDir,
  manifestPath = resolve(root, 'database/migration-manifest.json'),
  snapshotPath = resolve(root, 'docs/data-platform/schema.proposed.sql'),
} = {}) {
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  if (manifest.format !== 1 || !Array.isArray(manifest.migrations) || !manifest.migrations.length) {
    throw new Error('Invalid migration manifest');
  }
  const actual = await readdir(directory, { withFileTypes: true });
  const names = manifest.migrations.map(({ file }) => file);
  if (actual.some((entry) => !entry.isFile()) ||
      JSON.stringify(actual.map(({ name }) => name).sort()) !== JSON.stringify([...names].sort())) {
    throw new Error('Migration directory differs from the checked-in manifest');
  }
  let previous = 0;
  const bodies = [];
  for (const entry of manifest.migrations) {
    if (typeof entry.file !== 'string' || !/^\d{13}_[a-z0-9_]+\.sql$/.test(entry.file) ||
        !/^[a-f0-9]{64}$/.test(entry.sha256)) {
      throw new Error('Invalid migration name or checksum');
    }
    const version = Number(entry.file.split('_')[0]);
    if (version <= previous) throw new Error('Migration versions must be unique and ascending');
    previous = version;
    const text = await readFile(resolve(directory, entry.file), 'utf8');
    if (checksum(text) !== entry.sha256) throw new Error(`Migration checksum mismatch: ${entry.file}`);
    bodies.push(migrationUp(text));
  }
  const snapshot = snapshotHeader + bodies.join('\n\n') + '\n\nCOMMIT;\n';
  if (normalize(await readFile(snapshotPath, 'utf8')) !== snapshot) {
    throw new Error('Review snapshot differs from versioned migrations');
  }
  return manifest;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const manifest = await verifyArtifacts();
    console.log(`Verified ${manifest.migrations.length} migration checksums, order and review snapshot.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
