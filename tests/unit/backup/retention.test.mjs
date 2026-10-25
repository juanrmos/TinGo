import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, rmdir, rename, symlink } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { retentionPolicy, retentionCandidates, backupFreshness } from '../../../src/domain/backup/retention.ts';
import { checkBackups, planBackupExpiry, expireBackups, readRetentionPolicy } from '../../../src/infrastructure/backup/retention-files.ts';
import { copyBackupMedia, fingerprintFile, writeBackupReceipt, verifyBackup } from '../../../src/infrastructure/backup/archive-files.ts';
import { bindMediaStore } from '../../../src/infrastructure/removal/cleanup-files.ts';
import { writeRemovalManifest } from '../../../src/infrastructure/removal/manifest-files.ts';
import { createCoordinatedBackup } from '../../../tools/database/backup.mjs';

const datasetId = '11111111-1111-4111-8111-111111111111', now = Date.parse('2026-10-24T12:00:00.000Z');
const id = number => '00000000-0000-4000-8000-' + String(number).padStart(12, '0');
const canonical = value => JSON.stringify(value) + '\n';
const policy = () => ({ format: 1, datasetId, keepLatest: 2, minAgeDays: 7, maxAgeHours: 36, holdIds: [id(2)] });
async function fixture(t, ages = [40, 25, 10, 1, 0], referenceTime = now) {
  const root = await mkdtemp(join(tmpdir(), 'tingo-retention-'));
  t.after(() => { assert.match(basename(root), /^tingo-retention-/); return rm(root, { recursive: true, force: true }); });
  const options = { backupRoot: join(root, 'backups'), mediaRoot: join(root, 'media'), ledgerRoot: join(root, 'ledger'),
    planRoot: join(root, 'plans'), datasetId, policy: policy() };
  for (const path of [options.backupRoot, options.mediaRoot, options.planRoot]) await mkdir(path);
  await writeFile(join(options.mediaRoot, 'private.webp'), 'SYNTHETIC_PRIVATE_BYTES'); await bindMediaStore(options.mediaRoot, datasetId);
  await writeRemovalManifest(options.ledgerRoot, { format: 1, datasetId, operations: [] }, true);
  const add = async (number, age) => {
    const path = join(options.backupRoot, id(number)); await mkdir(path);
    await writeFile(join(path, 'database.dump'), 'PGDMP SYNTHETIC DATABASE', { mode: 0o600 });
    const media = await copyBackupMedia(options.mediaRoot, join(path, 'media'), ['private.webp']);
    await writeBackupReceipt(path, { format: 1, id: id(number), datasetId, createdAt: new Date(referenceTime - age * 86400000).toISOString(),
      ledgerSha256: 'a'.repeat(64), database: await fingerprintFile(join(path, 'database.dump')), media });
  };
  for (const [index, age] of ages.entries()) await add(index + 1, age);
  const policyFile = join(options.planRoot, 'policy.json'); await writeFile(policyFile, canonical(options.policy));
  return { options, policyFile, add };
}

test('retention keeps latest recovery points and manual holds, respects minimum age and rejects unsafe policies/clocks', () => {
  const entries = [40, 25, 10, 1, 0].map((age, index) => ({ id: id(index + 1), createdAt: new Date(now - age * 86400000).toISOString() }));
  assert.deepEqual(retentionCandidates(entries, policy(), now), [id(1), id(3)]);
  assert.equal(backupFreshness(entries, policy(), now).healthy, true);
  assert.equal(backupFreshness(entries.slice(0, 1), policy(), now).healthy, false);
  for (const invalid of [{ ...policy(), keepLatest: 1 }, { ...policy(), minAgeDays: 0 }, { ...policy(), maxAgeHours: 0 },
    { ...policy(), holdIds: [id(2), id(2)] }, { ...policy(), unexpected: true }, { ...policy(), datasetId: [datasetId] }]) assert.throws(() => retentionPolicy(invalid));
  assert.throws(() => retentionCandidates(entries, policy(), now - 1));
  assert.throws(() => retentionCandidates([...entries, entries[0]], policy(), now));
});

test('scheduled check verifies integrity/freshness without modifying a backup and exposes only safe counts', async (t) => {
  const { options, policyFile } = await fixture(t), before = await readdir(options.backupRoot);
  assert.deepEqual(await readRetentionPolicy(policyFile), options.policy);
  assert.deepEqual(await checkBackups(options, now), { healthy: true, backups: 5, newestAgeHours: 0, expiryCandidates: 2 });
  assert.deepEqual(await readdir(options.backupRoot), before);
  await writeFile(join(options.backupRoot, id(4), 'media/private.webp'), 'CORRUPTED');
  await assert.rejects(checkBackups(options, now));
  assert.deepEqual(await readdir(options.backupRoot), before);
});

test('a reviewed plan expires only eligible UUID bundles, preserves held/latest bytes and retries idempotently', async (t) => {
  const { options, add } = await fixture(t), plan = await planBackupExpiry(options, now);
  assert.deepEqual(plan.expires, [id(1), id(3)]); assert.equal(plan.retained, 3);
  const text = await readFile(join(options.planRoot, plan.id + '.json'), 'utf8');
  assert.equal(createHash('sha256').update(text).digest('hex'), plan.sha256);
  assert.ok(!text.includes('private.webp')); assert.equal((await readdir(options.backupRoot)).length, 5);
  await assert.rejects(expireBackups(options, plan.id, plan.sha256, false, now));
  await assert.rejects(expireBackups(options, plan.id, '0'.repeat(64), true, now));
  const result = await expireBackups(options, plan.id, plan.sha256, true, now);
  assert.equal(result.expired, 2); assert.deepEqual((await readdir(options.backupRoot)).sort(), [id(2), id(4), id(5)]);
  for (const retained of [2, 4, 5]) await verifyBackup(join(options.backupRoot, id(retained)), datasetId);
  await add(6, 0);
  assert.deepEqual(await expireBackups(options, plan.id, plan.sha256, true, now + 3 * 86400000), result);
  assert.equal((await readdir(options.backupRoot)).length, 4);
});

test('stale plans, changed policy/root inventory and lost freshness deny expiry before intent or file removal', async (t) => {
  const { options, add } = await fixture(t), plan = await planBackupExpiry(options, now);
  const before = (await readdir(options.backupRoot)).sort();
  await assert.rejects(expireBackups(options, plan.id, plan.sha256, true, now + 86400001), /stale/);
  await assert.rejects(expireBackups({ ...options, policy: { ...options.policy, holdIds: [id(1), id(2)] } }, plan.id, plan.sha256, true, now));
  assert.deepEqual((await readdir(options.backupRoot)).sort(), before);
  const short = { ...options, policy: { ...options.policy, maxAgeHours: 1 } }, shortPlan = await planBackupExpiry(short, now);
  await assert.rejects(expireBackups(short, shortPlan.id, shortPlan.sha256, true, now + 2 * 3600000), /Fresh recovery points/);
  await add(6, 0);
  await assert.rejects(expireBackups(options, plan.id, plan.sha256, true, now), /inventory changed/);
  assert.equal((await readdir(options.backupRoot)).length, 6);
});

test('pending expiry resumes after a renamed bundle and missing known files without touching live media or ledger', async (t) => {
  const { options } = await fixture(t), plan = await planBackupExpiry(options, now);
  const ledgerBefore = await readFile(join(options.ledgerRoot, 'ledger.json'));
  await writeFile(join(options.backupRoot, '.expiry.json'), canonical({ format: 1, id: plan.id, sha256: plan.sha256 }));
  const retired = join(options.backupRoot, '.expired-' + id(1)); await rename(join(options.backupRoot, id(1)), retired);
  await rm(join(retired, 'media/private.webp'));
  await assert.rejects(checkBackups(options, now));
  await assert.rejects(createCoordinatedBackup({}, { offline: true, datasetId, backupRoot: options.backupRoot, mediaRoot: options.mediaRoot, ledgerRoot: options.ledgerRoot }, async () => {}), /expiry recovery/);
  assert.equal((await expireBackups(options, plan.id, plan.sha256, true, now + 2 * 86400000)).expired, 2);
  assert.equal(await readFile(join(options.mediaRoot, 'private.webp'), 'utf8'), 'SYNTHETIC_PRIVATE_BYTES');
  assert.deepEqual(await readFile(join(options.ledgerRoot, 'ledger.json')), ledgerBefore);
  assert.deepEqual((await readdir(options.backupRoot)).sort(), [id(2), id(4), id(5)]);
});

test('unknown retired files or links and missing intent never authorize broader deletion', async (t) => {
  const { options } = await fixture(t), plan = await planBackupExpiry(options, now);
  const retired = join(options.backupRoot, '.expired-' + id(1)); await rename(join(options.backupRoot, id(1)), retired);
  await assert.rejects(expireBackups(options, plan.id, plan.sha256, true, now));
  await writeFile(join(options.backupRoot, '.expiry.json'), canonical({ format: 1, id: plan.id, sha256: plan.sha256 }));
  await writeFile(join(retired, 'UNKNOWN.txt'), 'KEEP');
  await assert.rejects(expireBackups(options, plan.id, plan.sha256, true, now));
  assert.equal(await readFile(join(retired, 'UNKNOWN.txt'), 'utf8'), 'KEEP');
  assert.equal(await readFile(join(retired, 'media/private.webp'), 'utf8'), 'SYNTHETIC_PRIVATE_BYTES');
  await rm(join(retired, 'UNKNOWN.txt'));
  await symlink(options.mediaRoot, join(retired, 'media', 'linked'), process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(expireBackups(options, plan.id, plan.sha256, true, now));
  assert.equal(await readFile(join(options.mediaRoot, 'private.webp'), 'utf8'), 'SYNTHETIC_PRIVATE_BYTES');
});

test('CLI check returns a degraded exit for insufficient backups and hides malformed configuration', async (t) => {
  const { options, policyFile } = await fixture(t, [0], Date.now());
  const environment = { ...process.env, TINGO_STORAGE_DATASET_ID: datasetId, TINGO_BACKUP_ROOT: options.backupRoot,
    TINGO_MEDIA_ROOT: options.mediaRoot, TINGO_REMOVAL_MANIFEST_DIR: options.ledgerRoot,
    TINGO_BACKUP_PLAN_DIR: options.planRoot, TINGO_BACKUP_POLICY_FILE: policyFile };
  const result = spawnSync(process.execPath, ['tools/database/backup-maintenance.mjs', 'check'], { env: environment, encoding: 'utf8', timeout: 10000 });
  assert.equal(result.status, 1); assert.equal(JSON.parse(result.stdout).healthy, false); assert.equal(result.stderr, '');
  const denied = spawnSync(process.execPath, ['tools/database/backup-maintenance.mjs', 'expire', '../PRIVATE_SENTINEL', 'bad'],
    { env: environment, encoding: 'utf8', timeout: 10000 });
  assert.equal(denied.status, 1); assert.ok(!denied.stderr.includes('PRIVATE_SENTINEL')); assert.equal(denied.stdout, '');
});

test('changed protected backups and copied plans cannot redirect or broaden expiry', async (t) => {
  const first = await fixture(t), second = await fixture(t), plan = await planBackupExpiry(first.options, now);
  const planBytes = await readFile(join(first.options.planRoot, plan.id + '.json'));
  await writeFile(join(second.options.planRoot, plan.id + '.json'), planBytes);
  await assert.rejects(expireBackups(second.options, plan.id, plan.sha256, true, now), /authorization changed/);
  assert.equal((await readdir(second.options.backupRoot)).length, 5);
  await writeFile(join(first.options.backupRoot, id(5), 'database.dump'), 'PGDMP CHANGED');
  await assert.rejects(expireBackups(first.options, plan.id, plan.sha256, true, now));
  assert.equal((await readdir(first.options.backupRoot)).length, 5);
  assert.equal(await readFile(join(first.options.backupRoot, id(1), 'media/private.webp'), 'utf8'), 'SYNTHETIC_PRIVATE_BYTES');
});

test('expiry resumes an empty retired directory and a completed receipt safely clears only its matching intent', async (t) => {
  const { options } = await fixture(t, [40, 1, 0]), plan = await planBackupExpiry(options, now);
  const marker = join(options.backupRoot, '.expiry.json'), intent = canonical({ format: 1, id: plan.id, sha256: plan.sha256 });
  await writeFile(marker, intent);
  const retired = join(options.backupRoot, '.expired-' + id(1)); await rename(join(options.backupRoot, id(1)), retired);
  for (const file of ['media/private.webp', 'media/.tingo-media-store.json', 'database.dump', 'receipt.json']) await rm(join(retired, file));
  await rmdir(join(retired, 'media'));
  const result = await expireBackups(options, plan.id, plan.sha256, true, now); assert.equal(result.expired, 1);
  await writeFile(marker, intent);
  assert.deepEqual(await expireBackups(options, plan.id, plan.sha256, true, now), result);
  assert.deepEqual((await readdir(options.backupRoot)).sort(), [id(2), id(3)]);
});
