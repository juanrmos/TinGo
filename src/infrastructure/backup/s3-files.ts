import { mkdir, open, lstat, readdir, rename, rmdir, unlink } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { backupUuid, backupTime } from '../../domain/backup/retention.ts';
import { privateBackupPaths, fingerprintFile, syncDirectory } from './archive-files.ts';
import { verifyEncryptedBackup } from './encrypted-files.ts';
import { s3Configuration, s3Version, type S3Client } from './s3-client.ts';

interface Options { datasetId: string; id: string; encryptedRoot: string; keyFile: string; scratchRoot: string }
interface Member { name: string; bytes: number; sha256: string; versionId: string }
interface Receipt {
  format: 1; transferId: string; datasetId: string; id: string; bucket: string; accountId: string; prefix: string; region: string;
  createdAt: string; retainUntil: string; files: Member[];
}
export interface S3Checkpoint { transferId: string; versionId: string; sha256: string; retainUntil: string }
const maxObjectBytes = 5_000_000_000, maxReceiptBytes = 2 * 1024 * 1024;
const canonical = (value: unknown) => JSON.stringify(value) + '\n';
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const sha256 = /^[0-9a-f]{64}$/;
const memberName = (name: string) => name === 'envelope.json' || /^\d{5}\.bin$/.test(name);
async function absent(path: string) {
  try { await lstat(path); } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return; throw error; }
  throw new Error('Transfer destination already exists');
}
async function locked<T>(root: string, name: string, work: () => Promise<T>) {
  const lock = join(root, name); await mkdir(lock, { mode: 0o700 });
  try { return await work(); } finally { await rmdir(lock); }
}
async function locations(options: Options, client: S3Client) {
  if (!backupUuid.test(options.id) || !backupUuid.test(options.datasetId)) throw new Error('Explicit transfer identity required');
  s3Configuration(client.configuration);
  const [encrypted, scratch] = await privateBackupPaths([options.encryptedRoot, options.scratchRoot, dirname(options.keyFile)]);
  return { encrypted, scratch };
}
function keyPrefix(options: Options, client: S3Client, transferId: string) {
  if (!backupUuid.test(transferId)) throw new Error('Invalid transfer identity');
  return `${client.configuration.prefix}/${options.datasetId}/backups/${options.id}/${transferId}/`;
}
async function writeRecord(path: string, receipt: Receipt) {
  const file = await open(path, 'wx', 0o600);
  try { await file.writeFile(canonical(receipt)); await file.sync(); } finally { await file.close(); }
}
async function parseReceipt(path: string, options: Options, client: S3Client, checkpoint: S3Checkpoint): Promise<Receipt> {
  const fingerprint = await fingerprintFile(path, maxReceiptBytes);
  if (fingerprint.sha256 !== checkpoint.sha256) throw new Error('S3 receipt does not match trusted checkpoint');
  const file = await open(path, 'r'); let text: string;
  try { text = await file.readFile({ encoding: 'utf8' }); } finally { await file.close(); }
  const value = JSON.parse(text), config = client.configuration;
  if (!value || Object.keys(value).sort().join(',') !== 'accountId,bucket,createdAt,datasetId,files,format,id,prefix,region,retainUntil,transferId' ||
      value.format !== 1 || value.transferId !== checkpoint.transferId || value.datasetId !== options.datasetId || value.id !== options.id ||
      value.bucket !== config.bucket || value.accountId !== config.accountId || value.prefix !== config.prefix || value.region !== config.region || value.retainUntil !== checkpoint.retainUntil ||
      !Array.isArray(value.files) || value.files.length < 3 || value.files.length > 10003) throw new Error('Invalid S3 transfer receipt');
  backupTime(value.createdAt); backupTime(value.retainUntil);
  if (Date.parse(value.retainUntil) - Date.parse(value.createdAt) < 30 * 86400000) throw new Error('Invalid S3 retention interval');
  for (const [index, member] of value.files.entries()) {
    if (!member || Object.keys(member).sort().join(',') !== 'bytes,name,sha256,versionId' || typeof member.name !== 'string' || !memberName(member.name) ||
        !Number.isSafeInteger(member.bytes) || member.bytes < 1 || member.bytes > maxObjectBytes || !sha256.test(member.sha256) ||
        index > 0 && value.files[index - 1].name >= member.name) throw new Error('Invalid S3 transfer member');
    s3Version(member.versionId);
  }
  if (text !== canonical(value)) throw new Error('Noncanonical S3 transfer receipt');
  return value;
}
async function downloadMembers(path: string, prefix: string, receipt: Receipt, client: S3Client) {
  for (const member of receipt.files) {
    const target = join(path, member.name); await absent(target);
    await client.get(prefix + member.name, member.versionId, target, member.bytes, receipt.retainUntil);
    const actual = await fingerprintFile(target, member.bytes);
    if (actual.bytes !== member.bytes || actual.sha256 !== member.sha256) throw new Error('S3 downloaded ciphertext mismatch');
  }
  await syncDirectory(path);
}
async function cleanupReadback(attempt: string, id: string, names: string[]) {
  const path = join(attempt, id);
  if (JSON.stringify((await readdir(path)).sort()) !== JSON.stringify([...names].sort())) throw new Error('Unexpected transfer readback files');
  for (const name of names) await unlink(join(path, name));
  await rmdir(path); await unlink(join(attempt, 'receipt.json')); await rmdir(attempt); await syncDirectory(dirname(attempt));
}
export async function uploadS3Backup(options: Options, client: S3Client, now = Date.now()) {
  const roots = await locations(options, client);
  return locked(roots.encrypted, '.export-lock', () => locked(roots.scratch, '.transfer-lock', async () => {
    await verifyEncryptedBackup(options); await client.check();
    const transferId = randomUUID(), prefix = keyPrefix(options, client, transferId), source = join(roots.encrypted, options.id);
    const names = (await readdir(source)).sort(), files: Member[] = [];
    if (names.length > 10003 || names.some(name => !memberName(name))) throw new Error('Invalid encrypted transfer inventory');
    // Preflight every size before the first remote write. Multipart transfer is
    // deliberately unsupported until its interruption/retention contract exists.
    for (const name of names) files.push({ name, ...await fingerprintFile(join(source, name), maxObjectBytes), versionId: '' });
    const createdAt = new Date(now).toISOString();
    const retainUntil = new Date(Math.ceil((now + client.configuration.retentionDays * 86400000) / 1000) * 1000).toISOString();
    for (const member of files) member.versionId = s3Version(await client.put(prefix + member.name, join(source, member.name), member.sha256, retainUntil));
    const { bucket, accountId, region, prefix: rootPrefix } = client.configuration;
    const receipt: Receipt = { format: 1, transferId, datasetId: options.datasetId, id: options.id, bucket, accountId, prefix: rootPrefix, region, createdAt, retainUntil, files };
    if (Buffer.byteLength(canonical(receipt)) > maxReceiptBytes) throw new Error('S3 transfer receipt exceeds bound');
    const attempt = join(roots.scratch, '.incomplete-' + randomUUID()); await mkdir(attempt, { mode: 0o700 });
    const readback = join(attempt, options.id); await mkdir(readback, { mode: 0o700 });
    await downloadMembers(readback, prefix, receipt, client); await verifyEncryptedBackup({ ...options, encryptedRoot: attempt });
    await verifyEncryptedBackup(options);
    const receiptPath = join(attempt, 'receipt.json'); await writeRecord(receiptPath, receipt);
    const receiptSha256 = hash(canonical(receipt));
    const versionId = s3Version(await client.put(prefix + 'receipt.json', receiptPath, receiptSha256, retainUntil));
    // A checkpoint is emitted only after the exact committed receipt is read back.
    const acknowledged = join(attempt, 'acknowledged.json');
    await client.get(prefix + 'receipt.json', versionId, acknowledged, maxReceiptBytes, retainUntil);
    if ((await fingerprintFile(acknowledged, maxReceiptBytes)).sha256 !== receiptSha256) throw new Error('S3 commit receipt mismatch');
    await unlink(acknowledged); await cleanupReadback(attempt, options.id, names);
    return { id: options.id, datasetId: options.datasetId, transferId, versionId, sha256: receiptSha256, retainUntil, verified: true };
  }));
}
export async function downloadS3Backup(options: Options, client: S3Client, checkpoint: S3Checkpoint) {
  const roots = await locations(options, client);
  if (!sha256.test(checkpoint.sha256) || !backupUuid.test(checkpoint.transferId)) throw new Error('Trusted S3 checkpoint required');
  s3Version(checkpoint.versionId); backupTime(checkpoint.retainUntil);
  return locked(roots.encrypted, '.export-lock', () => locked(roots.scratch, '.transfer-lock', async () => {
    await absent(join(roots.encrypted, options.id));
    const prefix = keyPrefix(options, client, checkpoint.transferId), attempt = join(roots.scratch, '.incomplete-' + randomUUID());
    await mkdir(attempt, { mode: 0o700 });
    const receiptPath = join(attempt, 'receipt.json');
    await client.get(prefix + 'receipt.json', checkpoint.versionId, receiptPath, maxReceiptBytes, checkpoint.retainUntil);
    const receipt = await parseReceipt(receiptPath, options, client, checkpoint), staged = join(attempt, options.id);
    await mkdir(staged, { mode: 0o700 }); await downloadMembers(staged, prefix, receipt, client);
    await verifyEncryptedBackup({ ...options, encryptedRoot: attempt });
    await absent(join(roots.encrypted, options.id)); await rename(staged, join(roots.encrypted, options.id)); await syncDirectory(roots.encrypted);
    await unlink(receiptPath); await rmdir(attempt); await syncDirectory(roots.scratch);
    return { id: options.id, datasetId: options.datasetId, downloaded: true, verified: true };
  }));
}
