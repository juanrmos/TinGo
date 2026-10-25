import { Client } from 'pg';
import { spawn } from 'node:child_process';
import { randomUUID, createHash } from 'node:crypto';
import { mkdir, rename, rmdir, open, readdir } from 'node:fs/promises';
import { resolve, join, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDatabase, assumeMigrationRole } from './roles.mjs';
import { serverConfig } from '../../src/config/server.ts';
import { resolveRuntimeFiles } from '../../scripts/runtime-files.mjs';
import { readRemovalManifest } from '../../src/infrastructure/removal/manifest-files.ts';
import { verifyMediaStore } from '../../src/infrastructure/removal/cleanup-files.ts';
import { verifyRemovalRestore } from '../../src/infrastructure/postgres/removal-restore.ts';
import { backupStoragePaths, copyBackupMedia, fingerprintFile, writeBackupReceipt, verifyBackup,
  syncDirectory } from '../../src/infrastructure/backup/archive-files.ts';

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
async function available(database, ledger) {
  await verifyRemovalRestore(database, ledger);
  const row = (await database.query('SELECT tingo_review.removal_runtime_available() AS available', [])).rows[0];
  if (row?.available !== true) throw new Error('Complete removal/replay before backup');
}

// The caller stops application AND offline writers for the entire operation.
export async function createCoordinatedBackup(database, options, dumpDatabase) {
  if (options.offline !== true || !uuid.test(options.datasetId) || typeof dumpDatabase !== 'function') throw new Error('Explicit offline backup configuration required');
  const paths = await backupStoragePaths(options.backupRoot, options.mediaRoot, options.ledgerRoot);
  const lock = join(paths.backup, '.backup-lock'); await mkdir(lock, { mode: 0o700 });
  let transaction = false;
  try {
    if ((await readdir(paths.backup)).some(name => name === '.expiry.json' || name.startsWith('.expired-'))) throw new Error('Backup expiry recovery required');
    const manifest = await readRemovalManifest(paths.ledger);
    if (manifest.datasetId !== options.datasetId) throw new Error('Foreign backup dataset');
    await verifyMediaStore(paths.media, options.datasetId);
    await available(database, paths.ledger);
    await database.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY', []); transaction = true;
    await available(database, paths.ledger);
    const inventory = (await database.query('SELECT tingo_review.removal_media_inventory() AS inventory', [])).rows[0]?.inventory;
    if (!inventory || inventory.datasetId !== options.datasetId || !Array.isArray(inventory.keys) || inventory.keys.some(key => typeof key !== 'string')) throw new Error('Invalid backup inventory');
    const snapshot = (await database.query('SELECT pg_export_snapshot() AS snapshot', [])).rows[0]?.snapshot;
    if (typeof snapshot !== 'string' || !/^[0-9A-Fa-f]+-[0-9A-Fa-f]+-\d+$/.test(snapshot)) throw new Error('Invalid database snapshot');
    const id = randomUUID(), staging = join(paths.backup, '.incomplete-' + id);
    await mkdir(staging, { mode: 0o700 });
    await dumpDatabase(snapshot, join(staging, 'database.dump'));
    const dump = await fingerprintFile(join(staging, 'database.dump'));
    const dumpFile = await open(join(staging, 'database.dump'), 'r+');
    try { await dumpFile.chmod(0o600); await dumpFile.sync(); } finally { await dumpFile.close(); }
    const media = await copyBackupMedia(paths.media, join(staging, 'media'), inventory.keys);
    await database.query('COMMIT', []); transaction = false;
    // Detect new ledger/DB state as well as snapshot-consistent state. Offline
    // assertions are mandatory: this cannot drain independent filesystem writers.
    await available(database, paths.ledger);
    if (JSON.stringify(await readRemovalManifest(paths.ledger)) !== JSON.stringify(manifest)) throw new Error('Removal history changed during backup');
    const receipt = { format: 1, id, datasetId: options.datasetId, createdAt: new Date().toISOString(),
      ledgerSha256: createHash('sha256').update(JSON.stringify(manifest) + '\n').digest('hex'), database: dump, media };
    await writeBackupReceipt(staging, receipt);
    await verifyBackup(staging, options.datasetId);
    await available(database, paths.ledger);
    if (JSON.stringify(await readRemovalManifest(paths.ledger)) !== JSON.stringify(manifest)) throw new Error('Removal history changed during backup');
    await rename(staging, join(paths.backup, id)); await syncDirectory(paths.backup);
    return { id, datasetId: options.datasetId, mediaFiles: media.length - 1, databaseBytes: dump.bytes };
  } catch (error) {
    if (transaction) await database.query('ROLLBACK', []);
    // Failures before rename retain private incomplete bytes. A rename/sync
    // failure may have published a complete UUID bundle; inspect before retry.
    // Never recursively delete a caller-selected directory on uncertainty.
    throw error;
  } finally { await rmdir(lock); }
}

export function pgDumpCommand(environment, snapshot, destination) {
  if (!environment.TINGO_PG_DUMP_PATH || !isAbsolute(environment.TINGO_PG_DUMP_PATH) || !isAbsolute(destination) ||
      !/^[0-9A-Fa-f]+-[0-9A-Fa-f]+-\d+$/.test(snapshot) || environment.TINGO_DATABASE_CA !== undefined) throw new Error('Explicit pg_dump executable and CA file required');
  const resolved = resolveRuntimeFiles({ TINGO_DATABASE_URL: environment.TINGO_MIGRATION_DATABASE_URL,
    TINGO_DATABASE_URL_FILE: environment.TINGO_MIGRATION_DATABASE_URL_FILE,
    TINGO_DATABASE_CA_FILE: environment.TINGO_DATABASE_CA_FILE });
  const config = serverConfig({ ...resolved, TINGO_DATABASE_NAME: environment.TINGO_MIGRATION_DATABASE,
    TINGO_ORIGIN: environment.TINGO_ORIGIN });
  const url = new URL(config.connectionString);
  if (!url.password) throw new Error('Password-authenticated backup login required');
  const env = Object.fromEntries(Object.entries(environment).filter(([key, value]) => value !== undefined &&
    !/^(PG|TINGO_|NODE_OPTIONS$)/i.test(key)));
  Object.assign(env, { PGHOST: url.hostname.replace(/^\[|\]$/g, ''), PGPORT: url.port || '5432', PGDATABASE: config.databaseName,
    PGUSER: decodeURIComponent(url.username), PGPASSWORD: decodeURIComponent(url.password), PGCONNECT_TIMEOUT: '5',
    PGAPPNAME: 'tingo_backup_dump', PGSSLMODE: config.ssl ? 'verify-full' : 'disable',
    PGSSLROOTCERT: environment.TINGO_DATABASE_CA_FILE || 'system', PGSSLMINPROTOCOLVERSION: 'TLSv1.2' });
  return { executable: environment.TINGO_PG_DUMP_PATH, args: ['--format=custom', '--no-owner', '--no-privileges',
    '--no-password', '--role=tingo_migrator', '--lock-wait-timeout=3s', '--snapshot=' + snapshot, '--file=' + destination], env, config };
}
export async function runPgDump(command) {
  await new Promise((accept, reject) => {
    const child = spawn(command.executable, command.args, { env: command.env, windowsHide: true, stdio: ['ignore', 'ignore', 'ignore'] });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, 15 * 60 * 1000);
    child.once('error', () => { clearTimeout(timer); reject(new Error('Database backup process failed')); });
    child.once('close', code => { clearTimeout(timer); if (code === 0 && !timedOut) accept(); else reject(new Error('Database backup process failed')); });
  });
}
async function main() {
  const [action, id, ...extra] = process.argv.slice(2), env = process.env;
  if (extra.length || !env.TINGO_BACKUP_ROOT || !isAbsolute(env.TINGO_BACKUP_ROOT) || !uuid.test(env.TINGO_STORAGE_DATASET_ID ?? '')) throw new Error('Explicit backup configuration required');
  if (action === 'verify' && uuid.test(id ?? '')) {
    const receipt = await verifyBackup(join(env.TINGO_BACKUP_ROOT, id), env.TINGO_STORAGE_DATASET_ID);
    if (receipt.id !== id) throw new Error('Backup identity mismatch');
    return { id, verified: true, datasetId: receipt.datasetId };
  }
  if (action !== 'create' || id !== undefined || env.TINGO_BACKUP_OFFLINE !== '1') throw new Error('Explicit offline backup required');
  const probe = pgDumpCommand(env, '00000001-00000001-1', join(env.TINGO_BACKUP_ROOT, 'probe.dump'));
  const database = new Client({ ...probe.config, connectionTimeoutMillis: 5000, statement_timeout: 15000,
    lock_timeout: 3000, application_name: 'tingo_coordinated_backup', options: '-c timezone=UTC' });
  try {
    await database.connect(); await checkDatabase(database, env.TINGO_MIGRATION_DATABASE); await assumeMigrationRole(database);
    return await createCoordinatedBackup(database, { offline: true, datasetId: env.TINGO_STORAGE_DATASET_ID,
      backupRoot: env.TINGO_BACKUP_ROOT, mediaRoot: env.TINGO_MEDIA_ROOT, ledgerRoot: env.TINGO_REMOVAL_MANIFEST_DIR },
    (snapshot, destination) => runPgDump(pgDumpCommand(env, snapshot, destination)));
  } finally { await database.end(); }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().then(result => console.log(JSON.stringify(result))).catch(() => {
  console.error('Backup command failed; verify offline writers, database identity, independent ledger, private stores and PostgreSQL tools. Inspect incomplete attempts and UUID bundles before retry.');
  process.exitCode = 1;
});
