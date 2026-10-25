import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash, randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createS3Client, s3Configuration, runAwsCommand } from '../../../src/infrastructure/backup/s3-client.ts';
import { uploadS3Backup, downloadS3Backup } from '../../../src/infrastructure/backup/s3-files.ts';
import { exportEncryptedBackup, recoverEncryptedBackup } from '../../../src/infrastructure/backup/encrypted-files.ts';
import { fingerprintFile, writeBackupReceipt, verifyBackup } from '../../../src/infrastructure/backup/archive-files.ts';
import { bindMediaStore } from '../../../src/infrastructure/removal/cleanup-files.ts';

const datasetId = '11111111-1111-4111-8111-111111111111', id = '22222222-2222-4222-8222-222222222222';
const hash = data => createHash('sha256').update(data).digest('hex');
const config = { executable: process.execPath, profile: 'tingo-backup', region: 'us-east-1', bucket: 'synthetic-private-backups',
  accountId: '123456789012', prefix: 'tingo', retentionDays: 30 };
const flag = (args, name) => args.find(arg => arg.startsWith(name + '='))?.slice(name.length + 1) ?? args[args.indexOf(name) + 1];

function store() {
  const calls = [], objects = new Map(), state = { versioning: true, lock: true, private: true, corrupt: false, failPut: 0, shortRetention: false, nullVersion: false };
  let puts = 0;
  const runner = async (_executable, args, env) => {
    const operation = args[args.indexOf('s3api') + 1]; calls.push({ operation, args, env });
    assert.equal(flag(args, '--expected-bucket-owner'), config.accountId);
    assert.equal(flag(args, '--endpoint-url'), 'https://s3.us-east-1.amazonaws.com');
    if (operation === 'get-bucket-versioning') return { Status: state.versioning ? 'Enabled' : 'Suspended' };
    if (operation === 'get-object-lock-configuration') return { ObjectLockConfiguration: { ObjectLockEnabled: state.lock ? 'Enabled' : 'Disabled' } };
    if (operation === 'get-public-access-block') return { PublicAccessBlockConfiguration: {
      BlockPublicAcls: true, IgnorePublicAcls: true, BlockPublicPolicy: state.private, RestrictPublicBuckets: true } };
    const key = flag(args, '--key');
    if (operation === 'put-object') {
      puts++; if (state.failPut === puts) throw new Error('Synthetic transfer interruption');
      assert.equal(flag(args, '--if-none-match'), '*'); assert.equal(flag(args, '--object-lock-mode'), 'GOVERNANCE');
      assert.equal(objects.has(key), false, 'Conditional write must not overwrite an object');
      const data = await readFile(flag(args, '--body')), checksum = createHash('sha256').update(data).digest('base64');
      assert.equal(flag(args, '--checksum-sha256'), checksum);
      assert.ok(!data.includes(Buffer.from('PRIVATE_DATABASE'))); assert.ok(!data.includes(Buffer.from('PRIVATE_PHOTO')));
      const versionId = 'version-' + puts, until = flag(args, '--object-lock-retain-until-date');
      objects.set(key, { data, versionId, until });
      return { VersionId: state.nullVersion ? 'null' : versionId, ChecksumSHA256: checksum };
    }
    if (operation === 'get-object') {
      const object = objects.get(key); assert.ok(object, 'Requested object exists');
      assert.equal(flag(args, '--version-id'), object.versionId, 'Every GET pins the exact version');
      const max = Number(flag(args, '--range').split('-')[1]), data = Buffer.from(object.data.subarray(0, max + 1));
      if (state.corrupt && key.endsWith('00001.bin')) data[15] ^= 1;
      await writeFile(args.at(-1), data, { flag: 'wx', mode: 0o600 });
      return { ContentLength: data.length, VersionId: object.versionId, ObjectLockMode: 'GOVERNANCE',
        ObjectLockRetainUntilDate: state.shortRetention ? '2000-01-01T00:00:00.000Z' : object.until };
    }
    throw new Error('Unexpected operation, including remote deletion or listing');
  };
  return { calls, objects, state, runner, client: createS3Client(config, runner) };
}
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'tingo-s3-transfer-')); t.after(() => rm(root, { recursive: true, force: true }));
  const options = { datasetId, id, offline: true, backupRoot: join(root, 'backups'), encryptedRoot: join(root, 'encrypted'), mediaRoot: join(root, 'active'),
    ledgerRoot: join(root, 'ledger'), keyFile: join(root, 'keys', 'backup.key'), scratchRoot: join(root, 'scratch') };
  for (const path of [options.backupRoot, options.encryptedRoot, options.mediaRoot, options.ledgerRoot, options.scratchRoot, join(root, 'keys')]) await mkdir(path, { mode: 0o700 });
  await writeFile(options.keyFile, randomBytes(32), { mode: 0o600 });
  await writeFile(join(options.ledgerRoot, 'independent'), 'CURRENT_INDEPENDENT_HISTORY');
  const backup = join(options.backupRoot, id), media = join(backup, 'media'); await mkdir(backup); await mkdir(media); await bindMediaStore(media, datasetId);
  await writeFile(join(media, 'photo.webp'), 'PRIVATE_PHOTO'); await writeFile(join(backup, 'database.dump'), 'PGDMP PRIVATE_DATABASE');
  const entries = [];
  for (const key of ['.tingo-media-store.json', 'photo.webp']) entries.push({ key, ...await fingerprintFile(join(media, key)) });
  await writeBackupReceipt(backup, { format: 1, id, datasetId, createdAt: '2026-10-25T00:00:00.000Z', ledgerSha256: 'a'.repeat(64),
    database: await fingerprintFile(join(backup, 'database.dump')), media: entries });
  await exportEncryptedBackup(options);
  const destination = join(root, 'downloaded'); await mkdir(destination);
  return { root, options, destination, remote: store(), backup };
}

test('S3 upload publishes a version-pinned receipt only after full encrypted readback and round-trip recovery succeeds', async t => {
  const { root, options, destination, remote, backup } = await fixture(t);
  const checkpoint = await uploadS3Backup(options, remote.client);
  assert.equal(checkpoint.verified, true); assert.match(checkpoint.sha256, /^[0-9a-f]{64}$/);
  const puts = remote.calls.filter(call => call.operation === 'put-object');
  assert.ok(flag(puts.at(-1).args, '--key').endsWith('/receipt.json'));
  assert.ok(remote.calls.slice(0, remote.calls.indexOf(puts.at(-1))).filter(call => call.operation === 'get-object').length >= 5);
  assert.deepEqual(await readdir(options.scratchRoot), []);
  assert.ok(!JSON.stringify(checkpoint).includes('photo.webp'));
  const downloadOptions = { ...options, encryptedRoot: destination };
  assert.equal((await downloadS3Backup(downloadOptions, remote.client, checkpoint)).verified, true);
  assert.deepEqual(await readdir(destination), [id]); assert.deepEqual(await readdir(options.scratchRoot), []);
  const recoveryRoot = join(root, 'recovery'); await mkdir(recoveryRoot);
  await recoverEncryptedBackup({ ...downloadOptions, recoveryRoot });
  assert.deepEqual(await verifyBackup(join(recoveryRoot, id), datasetId), await verifyBackup(backup, datasetId));
  assert.equal(await readFile(join(options.ledgerRoot, 'independent'), 'utf8'), 'CURRENT_INDEPENDENT_HISTORY');
});

test('versioning, Object Lock and public-access preflight failures never upload an object', async t => {
  const { options } = await fixture(t);
  for (const field of ['versioning', 'lock', 'private']) {
    const remote = store(); remote.state[field] = false;
    await assert.rejects(uploadS3Backup(options, remote.client)); assert.equal(remote.objects.size, 0);
  }
});

test('interrupted upload preserves source and never publishes a receipt or deletes partial remote objects', async t => {
  const { options, remote } = await fixture(t); remote.state.failPut = 2;
  await assert.rejects(uploadS3Backup(options, remote.client)); assert.equal(remote.objects.size, 1);
  assert.ok([...remote.objects.keys()].every(key => !key.endsWith('/receipt.json')));
  assert.deepEqual(await readdir(options.encryptedRoot), [id]);
  assert.deepEqual(await readdir(options.scratchRoot), []);
});

test('damaged download, lost versioning and insufficient object retention prevent commit acknowledgement', async t => {
  const { options } = await fixture(t);
  for (const field of ['corrupt', 'nullVersion', 'shortRetention']) {
    const remote = store(); remote.state[field] = true;
    await assert.rejects(uploadS3Backup(options, remote.client));
    assert.ok([...remote.objects.keys()].every(key => !key.endsWith('/receipt.json')));
    assert.ok(!(await readdir(options.encryptedRoot)).includes('.export-lock'));
  }
});

test('wrong trusted receipt hash or version cannot publish a downloaded package', async t => {
  const { options, destination, remote } = await fixture(t), checkpoint = await uploadS3Backup(options, remote.client);
  const download = { ...options, encryptedRoot: destination };
  await assert.rejects(downloadS3Backup(download, remote.client, { ...checkpoint, sha256: '0'.repeat(64) }));
  await assert.rejects(downloadS3Backup(download, remote.client, { ...checkpoint, versionId: 'different-version' }));
  assert.deepEqual(await readdir(destination), []);
  assert.ok((await readdir(options.scratchRoot)).every(name => name.startsWith('.incomplete-')));
});

test('corrupt member versions preserve an incomplete download without publishing', async t => {
  const { options, destination, remote } = await fixture(t), checkpoint = await uploadS3Backup(options, remote.client);
  remote.state.corrupt = true;
  await assert.rejects(downloadS3Backup({ ...options, encryptedRoot: destination }, remote.client, checkpoint));
  assert.deepEqual(await readdir(destination), []);
});

test('even checkpointed malformed member paths and foreign receipts are refused', async t => {
  const { options, destination, remote } = await fixture(t), checkpoint = await uploadS3Backup(options, remote.client);
  const receiptKey = [...remote.objects.keys()].find(key => key.endsWith('/receipt.json')), stored = remote.objects.get(receiptKey), original = stored.data;
  for (const change of [value => { value.files[0].name = '../escape'; }, value => { value.datasetId = id; },
    value => { value.files[0].bytes = 5_000_000_001; }, value => { value.files.push(value.files[0]); }]) {
    const value = JSON.parse(original); change(value); stored.data = Buffer.from(JSON.stringify(value) + '\n');
    await assert.rejects(downloadS3Backup({ ...options, encryptedRoot: destination }, remote.client, { ...checkpoint, sha256: hash(stored.data) }));
    assert.deepEqual(await readdir(destination), []);
  }
});

test('unsafe roots, busy locks, existing destinations and wrong local keys fail closed', async t => {
  const { options, remote } = await fixture(t);
  await assert.rejects(uploadS3Backup({ ...options, scratchRoot: options.encryptedRoot }, remote.client));
  await mkdir(join(options.encryptedRoot, '.export-lock')); await assert.rejects(uploadS3Backup(options, remote.client));
  await rm(join(options.encryptedRoot, '.export-lock'), { recursive: true });
  await writeFile(options.keyFile, randomBytes(32)); await assert.rejects(uploadS3Backup(options, remote.client));
  assert.equal(remote.calls.length, 0);
  await assert.rejects(downloadS3Backup(options, remote.client, { transferId: datasetId, versionId: 'v1', sha256: 'a'.repeat(64), retainUntil: '2026-12-01T00:00:00.000Z' }));
  assert.equal(remote.calls.length, 0);
});

test('S3 configuration rejects overrides and client uses isolated profile credentials with no plaintext secrets', async () => {
  for (const changes of [{ executable: 'aws' }, { region: 'us-east-1/evil' }, { bucket: 'bucket;command' }, { accountId: 'foreign' },
    { prefix: '../outside' }, { prefix: 'tingo//x' }, { retentionDays: 29 }, { retentionDays: 3651 }, { profile: '--debug' }]) {
    assert.throws(() => s3Configuration({ ...config, ...changes }));
  }
  const remote = store(); await remote.client.check();
  for (const call of remote.calls) {
    assert.equal(call.env.AWS_MAX_ATTEMPTS, '1'); assert.equal(call.env.AWS_EC2_METADATA_DISABLED, 'true');
    assert.equal(call.env.AWS_ACCESS_KEY_ID, undefined); assert.equal(call.env.AWS_SECRET_ACCESS_KEY, undefined);
    assert.equal(call.env.AWS_ENDPOINT_URL, undefined); assert.ok(!call.args.includes('--no-verify-ssl'));
    assert.ok(!call.args.includes('--debug')); assert.ok(!call.args.includes('--no-sign-request'));
  }
});

test('reviewed child-process runner bounds JSON output, deadlines and private failures', async () => {
  assert.deepEqual(await runAwsCommand(process.execPath, ['-e', 'process.stdout.write(JSON.stringify({ok:true}))'], process.env, 3000), { ok: true });
  await assert.rejects(runAwsCommand(process.execPath, ['-e', 'process.stderr.write("PRIVATE_SECRET");process.exit(7)'], process.env, 3000), error => error.message === 'S3 client execution failed');
  await assert.rejects(runAwsCommand(process.execPath, ['-e', 'setInterval(()=>{},1000)'], process.env, 100), /S3 client execution failed/);
  await assert.rejects(runAwsCommand(process.execPath, ['-e', 'process.stdout.write("x".repeat(3*1024*1024))'], process.env, 3000));
  await assert.rejects(runAwsCommand(process.execPath, ['-e', 'process.stdout.write("not json")'], process.env, 3000), /Invalid S3 client response/);
});

test('transfer CLI fails privately before network when configuration or checkpoint is missing', () => {
  const result = spawnSync(process.execPath, ['tools/database/backup-transfer.mjs', 'download', id], { env: {}, encoding: 'utf8', timeout: 5000 });
  assert.equal(result.status, 1); assert.equal(result.stdout, ''); assert.match(result.stderr, /^S3 backup transfer failed;/);
  assert.ok(!result.stderr.includes('TypeError')); assert.ok(!result.stderr.includes('PRIVATE'));
});
