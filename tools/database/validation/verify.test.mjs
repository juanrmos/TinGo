import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { checksum, migrationUp, root, verifyArtifacts } from '../verify.mjs';

async function fixture(t) {
  const cache = resolve(root, '.cache');
  const temporary = await mkdtemp(resolve(cache, 'migration-artifacts-'));
  t.after(async () => {
    if (!resolve(temporary).startsWith(cache + sep)) throw new Error('Unexpected fixture cleanup path');
    await rm(temporary, { recursive: true });
  });
  const options = {
    directory: resolve(temporary, 'migrations'),
    manifestPath: resolve(temporary, 'manifest.json'),
    snapshotPath: resolve(temporary, 'snapshot.sql'),
  };
  await cp(resolve(root, 'database/migrations'), options.directory, { recursive: true });
  await cp(resolve(root, 'database/migration-manifest.json'), options.manifestPath);
  await cp(resolve(root, 'docs/data-platform/schema.proposed.sql'), options.snapshotPath);
  return options;
}

test('release migrations and review snapshot agree', async () => {
  assert.equal((await verifyArtifacts()).migrations.length, 16);
});

test('checksums remain stable across Windows and Linux line endings', () => {
  assert.equal(checksum('one\r\ntwo\r\n'), checksum('one\ntwo\n'));
});

test('database publication uses the exact approved provincial ring without simplification', async () => {
  const migration = await readFile(resolve(root, 'database/migrations/1792627200006_content_review.sql'), 'utf8');
  const embedded = migration.match(/CREATE FUNCTION tingo_review\.province_ring\(\)[\s\S]*?SELECT '([^']+)'::jsonb/);
  assert.ok(embedded);
  const geometry = JSON.parse(await readFile(resolve(root, 'src/data/leoncio-prado-boundary.json'), 'utf8'));
  assert.deepEqual(JSON.parse(embedded[1]), geometry.coordinates[0]);
});

test('changed SQL is rejected even when its filename is unchanged', async (t) => {
  const options = await fixture(t);
  const manifest = JSON.parse(await readFile(options.manifestPath, 'utf8'));
  await writeFile(resolve(options.directory, manifest.migrations[0].file), '-- changed\n');
  await assert.rejects(verifyArtifacts(options), /checksum mismatch/);
});

test('unlisted SQL cannot enter the migration run', async (t) => {
  const options = await fixture(t);
  await writeFile(resolve(options.directory, '1792627200003_unreviewed.sql'), 'SELECT 1;');
  await assert.rejects(verifyArtifacts(options), /differs from the checked-in manifest/);
});

test('manifest order cannot disagree with numeric migration order', async (t) => {
  const options = await fixture(t);
  const manifest = JSON.parse(await readFile(options.manifestPath, 'utf8'));
  manifest.migrations.reverse();
  await writeFile(options.manifestPath, JSON.stringify(manifest));
  await assert.rejects(verifyArtifacts(options), /unique and ascending/);
});

test('a modified review snapshot is rejected', async (t) => {
  const options = await fixture(t);
  await writeFile(options.snapshotPath, 'SELECT 1;');
  await assert.rejects(verifyArtifacts(options), /snapshot differs/);
});

test('migration SQL cannot escape the shared transaction', () => {
  assert.throws(() => migrationUp('-- Up Migration\nCOMMIT;\n-- Down Migration\nSELECT 1;\n'), /transaction control/);
  assert.throws(() => migrationUp('-- noTransaction\n-- Up Migration\nSELECT 1;\n-- Down Migration\nSELECT 1;\n'), /transaction control/);
});
