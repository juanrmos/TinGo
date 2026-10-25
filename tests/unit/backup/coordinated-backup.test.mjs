import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, readdir, rm, rmdir, link, symlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createCoordinatedBackup, pgDumpCommand, runPgDump } from '../../../tools/database/backup.mjs';
import { verifyBackup, mediaInventory, backupStoragePaths } from '../../../src/infrastructure/backup/archive-files.ts';
import { bindMediaStore } from '../../../src/infrastructure/removal/cleanup-files.ts';
import { writeRemovalManifest } from '../../../src/infrastructure/removal/manifest-files.ts';

const datasetId = '11111111-1111-4111-8111-111111111111';
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'tingo-backup-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { offline: true, datasetId, backupRoot: join(root, 'backups'), mediaRoot: join(root, 'media'), ledgerRoot: join(root, 'ledger') };
  await mkdir(options.backupRoot); await mkdir(options.mediaRoot);
  await writeFile(join(options.mediaRoot, 'retained.webp'), 'PRIVATE_SYNTHETIC_MEDIA');
  await bindMediaStore(options.mediaRoot, datasetId);
  await writeRemovalManifest(options.ledgerRoot, { format: 1, datasetId, operations: [] }, true);
  const queries = [], database = { async query(sql) {
    queries.push(sql);
    if (sql.includes('removal_restore_matches')) return { rows: [{ safe: true }] };
    if (sql.includes('removal_runtime_available')) return { rows: [{ available: true }] };
    if (sql.includes('removal_media_inventory')) return { rows: [{ inventory: { datasetId, keys: ['retained.webp'] } }] };
    if (sql.includes('pg_export_snapshot')) return { rows: [{ snapshot: '00000001-00000001-1' }] };
    return { rows: [] };
  } };
  const dump = async (snapshot, path) => {
    assert.equal(snapshot, '00000001-00000001-1');
    assert.ok(queries.includes('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'));
    assert.ok(!queries.includes('COMMIT'));
    await writeFile(path, 'PGDMP SYNTHETIC CUSTOM ARCHIVE', { mode: 0o600 });
  };
  return { root, options, database, queries, dump };
}

test('offline backup publishes a complete self-verifying dataset bundle and excludes independent ledger', async (t) => {
  const { options, database, queries, dump } = await fixture(t);
  const result = await createCoordinatedBackup(database, options, dump), path = join(options.backupRoot, result.id);
  assert.equal(result.mediaFiles, 1); assert.ok(queries.includes('COMMIT'));
  assert.deepEqual(await readdir(options.backupRoot), [result.id]);
  const receipt = await verifyBackup(path, datasetId);
  assert.equal(receipt.id, result.id);
  assert.deepEqual(receipt.media.map(file => file.key), ['.tingo-media-store.json', 'retained.webp']);
  assert.ok(!(await readFile(join(path, 'receipt.json'), 'utf8')).includes('PRIVATE_SYNTHETIC_MEDIA'));
  assert.deepEqual((await readdir(path)).sort(), ['database.dump', 'media', 'receipt.json']);
  const checked = spawnSync(process.execPath, ['tools/database/backup.mjs', 'verify', result.id], { encoding: 'utf8', timeout: 10000,
    env: { ...process.env, TINGO_BACKUP_ROOT: options.backupRoot, TINGO_STORAGE_DATASET_ID: datasetId } });
  assert.equal(checked.status, 0, checked.stderr); assert.equal(JSON.parse(checked.stdout).verified, true);
});

test('failed dump rolls back and keeps an incomplete private attempt without publishing or deleting source bytes', async (t) => {
  const { options, database, queries } = await fixture(t);
  await assert.rejects(createCoordinatedBackup(database, options, async (_snapshot, path) => {
    await writeFile(path, 'partial'); throw new Error('Synthetic process failure');
  }), /Synthetic process failure/);
  assert.ok(queries.includes('ROLLBACK')); assert.ok(!queries.includes('COMMIT'));
  const names = await readdir(options.backupRoot); assert.equal(names.length, 1); assert.match(names[0], /^\.incomplete-/);
  await assert.rejects(verifyBackup(join(options.backupRoot, names[0]), datasetId));
  assert.equal(await readFile(join(options.mediaRoot, 'retained.webp'), 'utf8'), 'PRIVATE_SYNTHETIC_MEDIA');
});

test('missing retained media, offline refusal, competing lock and changed independent history never publish', async (t) => {
  const { options, database, dump } = await fixture(t);
  await assert.rejects(createCoordinatedBackup(database, { ...options, offline: false }, dump));
  await mkdir(join(options.backupRoot, '.backup-lock'));
  await assert.rejects(createCoordinatedBackup(database, options, dump));
  await rmdir(join(options.backupRoot, '.backup-lock'));
  await assert.rejects(createCoordinatedBackup(database, options, async (snapshot, path) => {
    await dump(snapshot, path); await rm(join(options.mediaRoot, 'retained.webp'));
  }), /Retained backup media missing/);
  await writeFile(join(options.mediaRoot, 'retained.webp'), 'PRIVATE_SYNTHETIC_MEDIA');
  await assert.rejects(createCoordinatedBackup(database, options, async (_snapshot, path) => {
    await writeFile(path, 'PGDMP synthetic');
    await writeRemovalManifest(options.ledgerRoot, { format: 1, datasetId, operations: [{ id: '22222222-2222-4222-8222-222222222222',
      actorId: datasetId, reasonCode: 'privacy', createdAt: '2026-10-24T00:00:00.000Z', targets: [] }] });
  }), /Removal history changed during backup/);
  assert.ok((await readdir(options.backupRoot)).every(name => name.startsWith('.incomplete-')));
});

test('verification rejects corrupt database/media, unknown files, wrong datasets and edited canonical receipts', async (t) => {
  const { options, database, dump } = await fixture(t), result = await createCoordinatedBackup(database, options, dump);
  const path = join(options.backupRoot, result.id), media = join(path, 'media', 'retained.webp');
  await assert.rejects(verifyBackup(path, '22222222-2222-4222-8222-222222222222'));
  await writeFile(media, 'CORRUPTED'); await assert.rejects(verifyBackup(path, datasetId));
  await writeFile(media, 'PRIVATE_SYNTHETIC_MEDIA');
  const dumpPath = join(path, 'database.dump'), originalDump = await readFile(dumpPath);
  await writeFile(dumpPath, 'PGDMP altered'); await assert.rejects(verifyBackup(path, datasetId)); await writeFile(dumpPath, originalDump);
  await writeFile(join(path, 'unexpected'), 'x'); await assert.rejects(verifyBackup(path, datasetId)); await rm(join(path, 'unexpected'));
  const receiptPath = join(path, 'receipt.json'), original = await readFile(receiptPath, 'utf8');
  await writeFile(receiptPath, original + '\n'); await assert.rejects(verifyBackup(path, datasetId));
  await writeFile(receiptPath, original.replace('"key":"retained.webp"', '"key":"../outside.webp"'));
  await assert.rejects(verifyBackup(path, datasetId));
});

test('backup media refuses links, unrecognized files, missing bindings and storage overlap', async (t) => {
  const { root, options, database, dump } = await fixture(t);
  await assert.rejects(backupStoragePaths(options.mediaRoot, options.mediaRoot, options.ledgerRoot));
  await assert.rejects(backupStoragePaths(resolve('public'), options.mediaRoot, options.ledgerRoot));
  const outside = join(root, 'outside.webp'); await writeFile(outside, 'KEEP');
  await link(outside, join(options.mediaRoot, 'hard.webp')); await assert.rejects(mediaInventory(options.mediaRoot));
  await rm(join(options.mediaRoot, 'hard.webp'));
  await symlink(root, join(options.mediaRoot, 'linked'), process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(mediaInventory(options.mediaRoot)); await rm(join(options.mediaRoot, 'linked'));
  await writeFile(join(options.mediaRoot, 'unknown.txt'), 'KEEP'); await assert.rejects(mediaInventory(options.mediaRoot));
  assert.equal(await readFile(outside, 'utf8'), 'KEEP');
  await rm(join(options.mediaRoot, 'unknown.txt')); await rm(join(options.mediaRoot, '.tingo-media-store.json'));
  await assert.rejects(createCoordinatedBackup(database, options, dump));
  assert.deepEqual(await readdir(options.backupRoot), []);
});

test('maintenance and failed coverage deny backup before exporting any payload', async (t) => {
  const { options, database, dump } = await fixture(t);
  for (const denied of ['removal_restore_matches', 'removal_runtime_available']) {
    const guarded = { query: (sql, args) => sql.includes(denied) ? { rows: [{ safe: false, available: false }] } : database.query(sql, args) };
    await assert.rejects(createCoordinatedBackup(guarded, options, dump));
    assert.deepEqual(await readdir(options.backupRoot), []);
  }
});

test('failed pg_dump process reports a fixed error without forwarding private diagnostics', async () => {
  await assert.rejects(runPgDump({ executable: process.execPath, args: ['-e', 'process.stderr.write("PRIVATE_SENTINEL");process.exit(7)'], env: {} }),
    { message: 'Database backup process failed' });
});

test('pg_dump receives a snapshot and restricted role without command-line secrets or inherited PG overrides', () => {
  const secret = 'PRIVATE_SHELL_$(sentinel)', environment = { TINGO_PG_DUMP_PATH: process.execPath,
    TINGO_MIGRATION_DATABASE_URL: 'postgresql://backup:' + encodeURIComponent(secret) + '@127.0.0.1/synthetic',
    TINGO_MIGRATION_DATABASE: 'synthetic', TINGO_ORIGIN: 'https://tingo.example',
    PGOPTIONS: 'unsafe', PGSERVICE: 'unexpected', NODE_OPTIONS: 'unexpected', TINGO_AUTH_SECRET: 'private' };
  const command = pgDumpCommand(environment, '00000001-00000001-1', resolve('synthetic.dump'));
  assert.equal(command.env.PGPASSWORD, secret); assert.equal(command.env.PGSSLMODE, 'disable');
  assert.ok(command.args.includes('--role=tingo_migrator')); assert.ok(!command.args.join(' ').includes(secret));
  for (const key of ['PGOPTIONS', 'PGSERVICE', 'NODE_OPTIONS', 'TINGO_AUTH_SECRET']) assert.equal(command.env[key], undefined);
  assert.equal(pgDumpCommand({ ...environment, TINGO_MIGRATION_DATABASE_URL: 'postgresql://backup:secret@database.example/synthetic' },
    '00000001-00000001-1', resolve('synthetic.dump')).env.PGSSLMODE, 'verify-full');
  assert.throws(() => pgDumpCommand(environment, 'bad snapshot', resolve('synthetic.dump')));
});
