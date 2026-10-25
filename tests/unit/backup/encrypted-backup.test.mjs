import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, link, symlink, chmod, copyFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { exportEncryptedBackup, verifyEncryptedBackup, recoverEncryptedBackup } from '../../../src/infrastructure/backup/encrypted-files.ts';
import { fingerprintFile, writeBackupReceipt, verifyBackup } from '../../../src/infrastructure/backup/archive-files.ts';
import { bindMediaStore } from '../../../src/infrastructure/removal/cleanup-files.ts';

const datasetId = '11111111-1111-4111-8111-111111111111', id = '22222222-2222-4222-8222-222222222222';
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'tingo-encrypted-backup-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { datasetId, id, offline: true, backupRoot: join(root, 'backups'), encryptedRoot: join(root, 'encrypted'),
    mediaRoot: join(root, 'active-media'), ledgerRoot: join(root, 'ledger'), recoveryRoot: join(root, 'recovery'), keyFile: join(root, 'keys', 'backup.key') };
  for (const path of [options.backupRoot, options.encryptedRoot, options.mediaRoot, options.ledgerRoot, options.recoveryRoot, join(root, 'keys')]) await mkdir(path, { mode: 0o700 });
  await writeFile(options.keyFile, randomBytes(32), { mode: 0o600 });
  await writeFile(join(options.ledgerRoot, 'independent-history'), 'CURRENT_REMOVAL_HISTORY');
  await writeFile(join(options.mediaRoot, 'active.webp'), 'ACTIVE_PRIVATE_MEDIA');
  const backup = join(options.backupRoot, id), media = join(backup, 'media');
  await mkdir(backup); await mkdir(media); await bindMediaStore(media, datasetId);
  await mkdir(join(media, 'nested')); await writeFile(join(media, 'nested', 'photo.webp'), 'PRIVATE_SYNTHETIC_PHOTO');
  // Cross multiple chunk boundaries without buffering a database-sized archive.
  const database = Buffer.concat([Buffer.from('PGDMP PRIVATE_SYNTHETIC_DATABASE'), Buffer.alloc(2 * 1024 * 1024 + 29, 0x5a)]);
  await writeFile(join(backup, 'database.dump'), database);
  const entries = [];
  for (const key of ['.tingo-media-store.json', 'nested/photo.webp']) entries.push({ key, ...await fingerprintFile(join(media, key)) });
  await writeBackupReceipt(backup, { format: 1, id, datasetId, createdAt: '2026-10-25T00:00:00.000Z', ledgerSha256: 'a'.repeat(64),
    database: await fingerprintFile(join(backup, 'database.dump')), media: entries });
  return { root, options, backup, database, encrypted: join(options.encryptedRoot, id) };
}
async function intact(options) {
  assert.equal(await readFile(join(options.ledgerRoot, 'independent-history'), 'utf8'), 'CURRENT_REMOVAL_HISTORY');
  assert.equal(await readFile(join(options.mediaRoot, 'active.webp'), 'utf8'), 'ACTIVE_PRIVATE_MEDIA');
}

test('encrypted export verifies and recovers identical database/media bytes without changing active stores', async t => {
  const { options, backup, database, encrypted } = await fixture(t);
  assert.equal((await exportEncryptedBackup(options)).encrypted, true);
  assert.deepEqual((await readdir(encrypted)).sort(), ['00000.bin', '00001.bin', '00002.bin', '00003.bin', 'envelope.json']);
  for (const name of await readdir(encrypted)) {
    const data = await readFile(join(encrypted, name));
    assert.equal(data.includes(Buffer.from('PRIVATE_SYNTHETIC')), false);
    assert.equal(data.includes(Buffer.from('nested/photo.webp')), false);
    assert.equal(data.includes(Buffer.from('CURRENT_REMOVAL_HISTORY')), false);
  }
  assert.equal((await verifyEncryptedBackup(options)).verified, true);
  assert.deepEqual(await readdir(options.recoveryRoot), []);
  const result = await recoverEncryptedBackup(options); assert.equal(result.databaseRestored, false);
  const recovered = join(options.recoveryRoot, id);
  assert.deepEqual(await verifyBackup(recovered, datasetId), await verifyBackup(backup, datasetId));
  assert.deepEqual(await readFile(join(recovered, 'database.dump')), database);
  assert.equal(await readFile(join(recovered, 'media', 'nested', 'photo.webp'), 'utf8'), 'PRIVATE_SYNTHETIC_PHOTO');
  await intact(options);
  await assert.rejects(recoverEncryptedBackup(options), /empty isolated recovery root/);
  await assert.rejects(exportEncryptedBackup(options), /already exists/);
});

test('wrong key, foreign dataset and package identity fail before plaintext recovery is created', async t => {
  const { options, encrypted } = await fixture(t); await exportEncryptedBackup(options);
  const correct = await readFile(options.keyFile); await writeFile(options.keyFile, randomBytes(32));
  await assert.rejects(verifyEncryptedBackup(options)); await assert.rejects(recoverEncryptedBackup(options));
  assert.deepEqual(await readdir(options.recoveryRoot), []); await writeFile(options.keyFile, correct);
  await assert.rejects(verifyEncryptedBackup({ ...options, datasetId: id }));
  const envelope = join(encrypted, 'envelope.json'), original = await readFile(envelope);
  const edited = JSON.parse(original); edited.id = datasetId;
  await writeFile(envelope, JSON.stringify(edited) + '\n'); await assert.rejects(verifyEncryptedBackup(options));
  await writeFile(envelope, original); await intact(options);
});

test('ciphertext corruption and truncation retain only incomplete private recovery attempts', async t => {
  const { options, encrypted } = await fixture(t); await exportEncryptedBackup(options);
  const file = join(encrypted, '00001.bin'), original = await readFile(file), changed = Buffer.from(original);
  changed[1100] ^= 1; await writeFile(file, changed);
  await assert.rejects(verifyEncryptedBackup(options)); await assert.rejects(recoverEncryptedBackup(options));
  const names = await readdir(options.recoveryRoot); assert.equal(names.length, 1); assert.match(names[0], /^\.incomplete-/);
  assert.equal(names.includes(id), false); await intact(options);
  for (const length of [0, 11, 27, original.length - 1]) {
    await writeFile(file, original.subarray(0, length)); await assert.rejects(verifyEncryptedBackup(options));
  }
  await writeFile(file, Buffer.concat([original, Buffer.from('x')])); await assert.rejects(verifyEncryptedBackup(options));
});

test('authenticated metadata and member positions prevent swaps and mixing independent exports', async t => {
  const { root, options, encrypted } = await fixture(t); await exportEncryptedBackup(options);
  const original = await readFile(join(encrypted, '00002.bin'));
  await copyFile(join(encrypted, '00003.bin'), join(encrypted, '00002.bin')); await assert.rejects(verifyEncryptedBackup(options));
  await writeFile(join(encrypted, '00002.bin'), original);
  const otherRoot = join(root, 'other-encrypted'); await mkdir(otherRoot);
  await exportEncryptedBackup({ ...options, encryptedRoot: otherRoot });
  const other = join(otherRoot, id);
  assert.notDeepEqual(await readFile(join(other, '00001.bin')), await readFile(join(encrypted, '00001.bin')));
  await copyFile(join(other, '00002.bin'), join(encrypted, '00002.bin')); await assert.rejects(verifyEncryptedBackup(options));
});

test('unknown or missing members and hard links are refused without altering source packages', async t => {
  const { root, options, encrypted } = await fixture(t); await exportEncryptedBackup(options);
  const extra = join(encrypted, 'unexpected'); await writeFile(extra, 'x'); await assert.rejects(verifyEncryptedBackup(options)); await rm(extra);
  const member = join(encrypted, '00003.bin'), original = await readFile(member); await rm(member);
  await assert.rejects(verifyEncryptedBackup(options)); await writeFile(member, original);
  const linked = join(root, 'linked'); await link(member, linked); await assert.rejects(verifyEncryptedBackup(options)); await rm(linked);
  await link(options.keyFile, linked); await assert.rejects(verifyEncryptedBackup(options)); await rm(linked);
  assert.equal((await verifyEncryptedBackup(options)).verified, true); await intact(options);
});

test('private separate roots, bounded key files and explicit offline assertions are required', async t => {
  const { options } = await fixture(t);
  await assert.rejects(exportEncryptedBackup({ ...options, offline: false }));
  await assert.rejects(recoverEncryptedBackup({ ...options, offline: false }));
  await assert.rejects(exportEncryptedBackup({ ...options, encryptedRoot: options.backupRoot }));
  await assert.rejects(exportEncryptedBackup({ ...options, encryptedRoot: options.mediaRoot }));
  await assert.rejects(exportEncryptedBackup({ ...options, encryptedRoot: resolve('public') }));
  await assert.rejects(exportEncryptedBackup({ ...options, keyFile: 'relative.key' }));
  await assert.rejects(exportEncryptedBackup({ ...options, id: '../escape' }));
  await assert.rejects(exportEncryptedBackup({ ...options, keyFile: join(options.encryptedRoot, 'key') }));
  for (const size of [0, 31, 33, 5000]) {
    await writeFile(options.keyFile, randomBytes(size)); await assert.rejects(exportEncryptedBackup(options));
  }
  await intact(options); assert.deepEqual(await readdir(options.encryptedRoot), []);
});

test('POSIX keys require owner-only permissions and linked roots/members are refused', { skip: process.platform === 'win32' }, async t => {
  const { root, options, encrypted } = await fixture(t); await chmod(options.keyFile, 0o644);
  await assert.rejects(exportEncryptedBackup(options)); await chmod(options.keyFile, 0o600);
  assert.equal((await exportEncryptedBackup(options)).encrypted, true);
  const linkedRoot = join(root, 'linked-root'); await symlink(options.encryptedRoot, linkedRoot, 'dir');
  await assert.rejects(verifyEncryptedBackup({ ...options, encryptedRoot: linkedRoot }));
  const member = join(encrypted, '00003.bin'), original = await readFile(member), external = join(root, 'external');
  await writeFile(external, original); await rm(member); await symlink(external, member);
  await assert.rejects(verifyEncryptedBackup(options));
});

test('competing writers and pending expiry block encryption while existing destinations remain intact', async t => {
  const { options } = await fixture(t);
  for (const [root, lock] of [[options.backupRoot, '.backup-lock'], [options.encryptedRoot, '.export-lock']]) {
    await mkdir(join(root, lock)); await assert.rejects(exportEncryptedBackup(options)); await rm(join(root, lock), { recursive: true });
  }
  await writeFile(join(options.backupRoot, '.expiry.json'), '{}'); await assert.rejects(exportEncryptedBackup(options));
  await rm(join(options.backupRoot, '.expiry.json'));
  await mkdir(join(options.encryptedRoot, id)); await assert.rejects(exportEncryptedBackup(options));
  assert.deepEqual(await readdir(join(options.encryptedRoot, id)), []); await intact(options);
});

test('encryption CLI verifies copied packages and reports fixed private errors', async t => {
  const { root, options, encrypted } = await fixture(t);
  const env = { ...process.env, TINGO_BACKUP_ENCRYPTED_ROOT: options.encryptedRoot, TINGO_BACKUP_KEY_FILE: options.keyFile,
    TINGO_STORAGE_DATASET_ID: datasetId, TINGO_BACKUP_ROOT: options.backupRoot, TINGO_MEDIA_ROOT: options.mediaRoot,
    TINGO_REMOVAL_MANIFEST_DIR: options.ledgerRoot, TINGO_BACKUP_OFFLINE: '1', TINGO_BACKUP_RECOVERY_ROOT: options.recoveryRoot };
  const run = (action, ...args) => spawnSync(process.execPath, ['tools/database/backup-encryption.mjs', action, id, ...args], { env, encoding: 'utf8', timeout: 15000 });
  const exported = run('export'); assert.equal(exported.status, 0, exported.stderr);
  const copiedRoot = join(root, 'copied-encrypted'); await mkdir(copiedRoot); await mkdir(join(copiedRoot, id));
  for (const name of await readdir(encrypted)) await copyFile(join(encrypted, name), join(copiedRoot, id, name));
  env.TINGO_BACKUP_ENCRYPTED_ROOT = copiedRoot;
  const verified = run('verify'); assert.equal(verified.status, 0, verified.stderr); assert.equal(JSON.parse(verified.stdout).verified, true);
  const recovered = run('recover'); assert.equal(recovered.status, 0, recovered.stderr); assert.equal(JSON.parse(recovered.stdout).recovered, true);
  const failed = run('verify', 'extra'); assert.equal(failed.status, 1); assert.equal(failed.stdout, '');
  assert.ok(!failed.stderr.includes(options.keyFile)); assert.ok(!failed.stderr.includes('PRIVATE_SYNTHETIC'));
  assert.equal(run('delete').status, 1); await intact(options);
});
