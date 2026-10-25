import { constants } from 'node:fs';
import { lstat, open, mkdir, readdir, rename, rmdir } from 'node:fs/promises';
import { dirname, isAbsolute, join } from 'node:path';
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes, randomUUID, type DecipherGCM } from 'node:crypto';
import { backupUuid } from '../../domain/backup/retention.ts';
import { privateBackupPaths, parseBackupReceipt, verifyBackup, syncDirectory, type BackupReceipt } from './archive-files.ts';

interface Options { encryptedRoot: string; keyFile: string; datasetId: string; id: string }
interface ExportOptions extends Options { backupRoot: string; mediaRoot: string; ledgerRoot: string; offline: boolean }
interface RecoveryOptions extends Options { recoveryRoot: string; offline: boolean }
interface Envelope { format: 1; algorithm: 'aes-256-gcm'; id: string; datasetId: string; salt: string }
interface Fingerprint { bytes: number; sha256: string }
// GCM permits at most 2^39 - 256 plaintext bits per invocation.
const maxFileBytes = 64 * 1024 ** 3 - 32, maxReceiptBytes = 16 * 1024 * 1024;
const canonical = (value: unknown) => Buffer.from(JSON.stringify(value) + '\n');
const digest = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');
const memberName = (index: number) => String(index).padStart(5, '0') + '.bin';

async function locations(options: Options, otherPaths: string[] = []) {
  if (!backupUuid.test(options.id) || !backupUuid.test(options.datasetId) || !isAbsolute(options.keyFile)) throw new Error('Explicit encrypted backup identity required');
  const [encrypted, keys, ...others] = await privateBackupPaths([options.encryptedRoot, dirname(options.keyFile), ...otherPaths]);
  return { encrypted, keyFile: join(keys, options.keyFile.split(/[\\/]/).at(-1)!), others };
}
async function absent(path: string) {
  try { await lstat(path); } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return; throw error; }
  throw new Error('Backup destination already exists');
}
async function locked<T>(root: string, name: string, work: () => Promise<T>) {
  const lock = join(root, name); await mkdir(lock, { mode: 0o700 });
  try { return await work(); } finally { await rmdir(lock); }
}
// Reads fixed-size chunks and checks the opened inode plus the path after EOF.
async function scanFile(path: string, maxBytes: number, consume: (chunk: Buffer) => Promise<void>, privateKey = false) {
  const before = await lstat(path);
  if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || before.size > maxBytes ||
      privateKey && process.platform !== 'win32' && (before.mode & 0o077) !== 0) throw new Error('Unsafe encrypted backup input');
  const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const opened = await file.stat();
    if (opened.dev !== before.dev || opened.ino !== before.ino || opened.size !== before.size || opened.nlink !== 1) throw new Error('Changed encrypted backup input');
    const buffer = Buffer.alloc(1024 * 1024); let bytes = 0;
    while (true) {
      const { bytesRead } = await file.read(buffer, 0, buffer.length, bytes);
      if (!bytesRead) break;
      bytes += bytesRead; if (bytes > maxBytes) throw new Error('Encrypted backup size exceeded');
      await consume(buffer.subarray(0, bytesRead));
    }
    const after = await file.stat(), current = await lstat(path);
    if (bytes !== before.size || after.size !== before.size || after.mtimeMs !== before.mtimeMs || after.ctimeMs !== before.ctimeMs ||
        current.dev !== before.dev || current.ino !== before.ino || current.isSymbolicLink() || current.nlink !== 1) throw new Error('Changed encrypted backup input');
  } finally { await file.close(); }
}
async function readSmall(path: string, limit: number, privateKey = false) {
  const chunks: Buffer[] = [];
  await scanFile(path, limit, async chunk => { chunks.push(Buffer.from(chunk)); }, privateKey);
  return Buffer.concat(chunks);
}
async function masterKey(path: string) {
  const key = await readSmall(path, 32, true);
  if (key.length !== 32) { key.fill(0); throw new Error('A raw 32-byte backup key is required'); }
  return key;
}
function packageKey(key: Buffer, envelope: Envelope) {
  return Buffer.from(hkdfSync('sha256', key, Buffer.from(envelope.salt, 'hex'), Buffer.from('tingo-encrypted-backup-v1'), 32));
}
function aad(envelope: Envelope, index: number) {
  return Buffer.concat([canonical(envelope), Buffer.from(String(index))]);
}
function members(receipt: BackupReceipt) {
  return [{ key: 'receipt.json', bytes: canonical(receipt).length, sha256: digest(canonical(receipt)) },
    { key: 'database.dump', ...receipt.database }, ...receipt.media.map(file => ({ ...file, key: 'media/' + file.key }))];
}
function equalFingerprint(actual: Fingerprint, expected: Fingerprint) {
  if (actual.bytes !== expected.bytes || actual.sha256 !== expected.sha256) throw new Error('Encrypted backup payload mismatch');
}
async function encryptFile(source: string, target: string, expected: Fingerprint, key: Buffer, envelope: Envelope, index: number) {
  if (expected.bytes > maxFileBytes) throw new Error('Backup member exceeds GCM bound');
  const nonce = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key, nonce, { authTagLength: 16 });
  cipher.setAAD(aad(envelope, index));
  const output = await open(target, 'wx', 0o600), hash = createHash('sha256'); let bytes = 0;
  try {
    await output.writeFile(nonce);
    await scanFile(source, expected.bytes, async chunk => {
      bytes += chunk.length; hash.update(chunk); await output.writeFile(cipher.update(chunk));
    });
    equalFingerprint({ bytes, sha256: hash.digest('hex') }, expected);
    await output.writeFile(cipher.final()); await output.writeFile(cipher.getAuthTag()); await output.sync();
  } finally { await output.close(); }
}
// The consumer receives provisional plaintext. Only final() authenticates it;
// recovery consumers write exclusively into a new private incomplete directory.
async function decryptFile(source: string, maxBytes: number, key: Buffer, envelope: Envelope, index: number,
  consume: (chunk: Buffer) => Promise<void>): Promise<Fingerprint> {
  let prefix = Buffer.alloc(0), tail = Buffer.alloc(0), bytes = 0;
  let decipher: DecipherGCM | undefined;
  const hash = createHash('sha256');
  async function plaintext(chunk: Buffer) {
    bytes += chunk.length; if (bytes > maxBytes) throw new Error('Decrypted backup size exceeded');
    hash.update(chunk); await consume(chunk);
  }
  await scanFile(source, maxBytes + 28, async chunk => {
    if (!decipher) {
      const needed = 12 - prefix.length;
      prefix = Buffer.concat([prefix, chunk.subarray(0, needed)]); chunk = chunk.subarray(needed);
      if (prefix.length !== 12) return;
      decipher = createDecipheriv('aes-256-gcm', key, prefix, { authTagLength: 16 }); decipher.setAAD(aad(envelope, index));
    }
    const pending = Buffer.concat([tail, chunk]);
    if (pending.length > 16) await plaintext(decipher.update(pending.subarray(0, pending.length - 16)));
    tail = Buffer.from(pending.subarray(Math.max(0, pending.length - 16)));
  });
  if (!decipher || tail.length !== 16) throw new Error('Truncated encrypted backup');
  decipher.setAuthTag(tail); await plaintext(decipher.final());
  return { bytes, sha256: hash.digest('hex') };
}
async function readEnvelope(path: string, options: Options): Promise<Envelope> {
  const data = await readSmall(join(path, 'envelope.json'), 512), value = JSON.parse(data.toString('utf8'));
  if (!value || Object.keys(value).sort().join(',') !== 'algorithm,datasetId,format,id,salt' || value.format !== 1 ||
      value.algorithm !== 'aes-256-gcm' || value.id !== options.id || value.datasetId !== options.datasetId ||
      typeof value.salt !== 'string' || !/^[0-9a-f]{64}$/.test(value.salt) || !data.equals(canonical(value))) throw new Error('Invalid encrypted backup envelope');
  return value;
}
async function packageReceipt(path: string, options: Options, master: Buffer) {
  await privateBackupPaths([path]);
  const envelope = await readEnvelope(path, options), key = packageKey(master, envelope);
  try {
    const chunks: Buffer[] = [];
    await decryptFile(join(path, memberName(0)), maxReceiptBytes, key, envelope, 0, async chunk => { chunks.push(Buffer.from(chunk)); });
    const receipt = parseBackupReceipt(Buffer.concat(chunks), options.datasetId);
    if (receipt.id !== options.id) throw new Error('Encrypted backup identity mismatch');
    await inventory(path, receipt);
    return { envelope, key, receipt };
  } catch (error) { key.fill(0); throw error; }
}
async function inventory(path: string, receipt: BackupReceipt) {
  const expected = ['envelope.json', ...members(receipt).map((_file, index) => memberName(index))].sort();
  if (JSON.stringify((await readdir(path)).sort()) !== JSON.stringify(expected)) throw new Error('Unexpected encrypted backup inventory');
}
async function checkPackage(path: string, options: Options, master: Buffer) {
  const { envelope, key, receipt } = await packageReceipt(path, options, master);
  try {
    const files = members(receipt);
    for (let index = 1; index < files.length; index++) {
      const file = files[index];
      equalFingerprint(await decryptFile(join(path, memberName(index)), Math.min(file.bytes, maxFileBytes), key, envelope, index, async () => {}), file);
    }
    await inventory(path, receipt);
    return { id: receipt.id, datasetId: receipt.datasetId, verified: true, files: files.length };
  } finally { key.fill(0); }
}
export async function verifyEncryptedBackup(options: Options) {
  const paths = await locations(options), key = await masterKey(paths.keyFile);
  try { return await checkPackage(join(paths.encrypted, options.id), options, key); } finally { key.fill(0); }
}
export async function exportEncryptedBackup(options: ExportOptions) {
  if (options.offline !== true) throw new Error('Stopped backup writers are required');
  const paths = await locations(options, [options.backupRoot, options.mediaRoot, options.ledgerRoot]);
  const sourceRoot = paths.others[0], key = await masterKey(paths.keyFile);
  try {
    return await locked(sourceRoot, '.backup-lock', () => locked(paths.encrypted, '.export-lock', async () => {
      if ((await readdir(sourceRoot)).some(name => name === '.expiry.json' || name.startsWith('.expired-'))) throw new Error('Backup expiry recovery required');
      const source = join(sourceRoot, options.id), receipt = await verifyBackup(source, options.datasetId);
      if (receipt.id !== options.id) throw new Error('Backup identity mismatch');
      await absent(join(paths.encrypted, options.id));
      const staging = join(paths.encrypted, '.incomplete-' + randomUUID()); await mkdir(staging, { mode: 0o700 });
      const envelope: Envelope = { format: 1, algorithm: 'aes-256-gcm', id: options.id, datasetId: options.datasetId, salt: randomBytes(32).toString('hex') };
      const derived = packageKey(key, envelope);
      try {
        const output = await open(join(staging, 'envelope.json'), 'wx', 0o600);
        try { await output.writeFile(canonical(envelope)); await output.sync(); } finally { await output.close(); }
        const files = members(receipt);
        for (let index = 0; index < files.length; index++) await encryptFile(join(source, files[index].key), join(staging, memberName(index)), files[index], derived, envelope, index);
      } finally { derived.fill(0); }
      await verifyBackup(source, options.datasetId); await checkPackage(staging, options, key); await syncDirectory(staging);
      await rename(staging, join(paths.encrypted, options.id)); await syncDirectory(paths.encrypted);
      return { id: options.id, datasetId: options.datasetId, encrypted: true, files: members(receipt).length };
    }));
  } finally { key.fill(0); }
}
export async function recoverEncryptedBackup(options: RecoveryOptions) {
  if (options.offline !== true) throw new Error('Isolated offline recovery is required');
  const paths = await locations(options, [options.recoveryRoot]), recovery = paths.others[0], master = await masterKey(paths.keyFile);
  try {
    return await locked(recovery, '.backup-lock', async () => {
      if ((await readdir(recovery)).some(name => name !== '.backup-lock')) throw new Error('An empty isolated recovery root is required');
      const source = join(paths.encrypted, options.id), { envelope, key, receipt } = await packageReceipt(source, options, master);
      try {
        const staging = join(recovery, '.incomplete-' + randomUUID()); await mkdir(staging, { mode: 0o700 });
        const files = members(receipt), directories = new Set([staging]);
        for (let index = 0; index < files.length; index++) {
          const file = files[index], target = join(staging, file.key);
          let parent = dirname(target);
          while (parent !== staging) { directories.add(parent); parent = dirname(parent); }
          await mkdir(dirname(target), { recursive: true, mode: 0o700 });
          const output = await open(target, 'wx', 0o600);
          try {
            equalFingerprint(await decryptFile(join(source, memberName(index)), Math.min(file.bytes, maxFileBytes), key, envelope, index,
              async chunk => { await output.writeFile(chunk); }), file);
            await output.sync();
          } finally { await output.close(); }
        }
        await inventory(source, receipt); await verifyBackup(staging, options.datasetId);
        for (const directory of [...directories].sort((a, b) => b.length - a.length)) await syncDirectory(directory);
        await absent(join(recovery, options.id)); await rename(staging, join(recovery, options.id)); await syncDirectory(recovery);
        return { id: options.id, datasetId: options.datasetId, recovered: true, databaseRestored: false };
      } finally { key.fill(0); }
    });
  } finally { master.fill(0); }
}
