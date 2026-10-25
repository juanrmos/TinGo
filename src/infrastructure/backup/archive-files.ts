import { constants } from 'node:fs';
import { lstat, realpath, readdir, mkdir, open } from 'node:fs/promises';
import { isAbsolute, relative, resolve, join, dirname, extname, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { verifyMediaStore } from '../removal/cleanup-files.ts';

const maxFiles = 10000, maxMediaBytes = 128 * 1024 * 1024, maxArchiveBytes = 64 * 1024 ** 3;
const marker = '.tingo-media-store.json';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const digest = /^[0-9a-f]{64}$/;
interface Fingerprint { bytes: number; sha256: string }
export interface BackupReceipt {
  format: 1; id: string; datasetId: string; createdAt: string; ledgerSha256: string;
  database: Fingerprint; media: (Fingerprint & { key: string })[];
}
function contains(parent: string, child: string) {
  const path = relative(parent, child);
  return !path || path !== '..' && !path.startsWith('..' + sep) && !isAbsolute(path);
}
async function directory(path: string) {
  if (!isAbsolute(path)) throw new Error('Absolute backup storage required');
  const info = await lstat(path);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Unsafe backup directory');
  return realpath(path);
}
export async function privateBackupPaths(paths: string[]) {
  const roots = await Promise.all(paths.map(directory));
  for (let i = 0; i < roots.length; i++) {
    for (const other of roots.slice(i + 1)) if (contains(roots[i], other) || contains(other, roots[i])) throw new Error('Backup stores overlap');
    for (const name of ['public', 'dist', '.cache/connected-dist']) {
      const surface = await realpath(resolve(name)).catch(() => resolve(name));
      if (contains(surface, roots[i]) || contains(roots[i], surface)) throw new Error('Private backup storage required');
    }
  }
  return roots;
}
export async function backupStoragePaths(backup: string, media: string, ledger: string) {
  const roots = await privateBackupPaths([backup, media, ledger]);
  return { backup: roots[0], media: roots[1], ledger: roots[2] };
}
function mediaKey(key: string) {
  if (typeof key !== 'string' || !key || key.length > 1024 || isAbsolute(key) || key.includes('\\') || key.includes(':') ||
      /[\x00-\x1f\x7f]/.test(key) || key.split('/').some(part => !part || part === '.' || part === '..') ||
      key !== marker && !['.jpg', '.jpeg', '.png', '.webp'].includes(extname(key).toLowerCase())) throw new Error('Invalid backup media key');
  return key;
}
export async function mediaInventory(root: string) {
  const base = await directory(root), keys: string[] = []; let entries = 0, bytes = 0;
  async function visit(path: string, prefix: string, depth: number) {
    if (depth > 8) throw new Error('Backup media depth exceeded');
    for (const entry of await readdir(path, { withFileTypes: true })) {
      if (++entries > maxFiles) throw new Error('Backup inventory exceeded');
      const key = prefix + entry.name, target = join(path, entry.name), info = await lstat(target);
      if (info.isSymbolicLink()) throw new Error('Linked backup media refused');
      if (info.isDirectory()) { await visit(target, key + '/', depth + 1); continue; }
      mediaKey(key);
      if (!info.isFile() || info.nlink !== 1 || info.size > maxMediaBytes || (bytes += info.size) > maxArchiveBytes) throw new Error('Unsafe backup media');
      keys.push(key);
    }
  }
  await visit(base, '', 0); return keys.sort();
}
// Bounded memory; the offline writer assertion also excludes filesystem changes.
export async function fingerprintFile(path: string, maxBytes = maxArchiveBytes, copyTo?: string): Promise<Fingerprint> {
  const before = await lstat(path);
  if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || before.size > maxBytes) throw new Error('Unsafe backup file');
  const source = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const opened = await source.stat();
    if (opened.dev !== before.dev || opened.ino !== before.ino || opened.size !== before.size) throw new Error('Backup file changed');
    const output = copyTo ? await open(copyTo, 'wx', 0o600) : undefined;
    try {
      const hash = createHash('sha256'), buffer = Buffer.alloc(1024 * 1024); let bytes = 0;
      while (true) {
        const { bytesRead } = await source.read(buffer, 0, buffer.length, bytes);
        if (!bytesRead) break;
        bytes += bytesRead; if (bytes > maxBytes) throw new Error('Backup file exceeds bound');
        const chunk = buffer.subarray(0, bytesRead); hash.update(chunk);
        if (output) await output.writeFile(chunk);
      }
      const after = await source.stat(), current = await lstat(path);
      if (bytes !== before.size || after.size !== before.size || after.mtimeMs !== before.mtimeMs ||
          after.ctimeMs !== before.ctimeMs || current.dev !== before.dev || current.ino !== before.ino || current.isSymbolicLink()) throw new Error('Backup file changed');
      if (output) await output.sync();
      return { bytes, sha256: hash.digest('hex') };
    } finally { await output?.close(); }
  } finally { await source.close(); }
}
export async function copyBackupMedia(source: string, destination: string, requiredKeys: string[]) {
  const keys = await mediaInventory(source);
  if (requiredKeys.length > maxFiles || requiredKeys.some(key => !keys.includes(mediaKey(key)))) throw new Error('Retained backup media missing');
  await mkdir(destination, { mode: 0o700 });
  const media: BackupReceipt['media'] = [];
  for (const key of keys) {
    const target = join(destination, key);
    await mkdir(dirname(target), { recursive: true, mode: 0o700 });
    const copied = await fingerprintFile(join(source, key), maxMediaBytes, target);
    const stored = await fingerprintFile(target, maxMediaBytes);
    if (JSON.stringify(copied) !== JSON.stringify(stored)) throw new Error('Backup media copy mismatch');
    media.push({ key, ...stored });
  }
  const directories = new Set([destination]);
  for (const key of keys) {
    let parent = dirname(join(destination, key));
    while (parent !== destination) { directories.add(parent); parent = dirname(parent); }
  }
  for (const path of [...directories].sort((a, b) => b.length - a.length)) await syncDirectory(path);
  if (JSON.stringify(await mediaInventory(source)) !== JSON.stringify(keys)) throw new Error('Backup inventory changed');
  return media;
}
function exact(value: unknown, keys: string[]): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).sort().join(',') !== [...keys].sort().join(',')) throw new Error('Invalid backup receipt');
}
function fingerprint(value: unknown): Fingerprint {
  exact(value, ['bytes', 'sha256']);
  if (!Number.isSafeInteger(value.bytes) || (value.bytes as number) < 0 || (value.bytes as number) > maxArchiveBytes ||
      typeof value.sha256 !== 'string' || !digest.test(value.sha256)) throw new Error('Invalid backup fingerprint');
  return { bytes: value.bytes as number, sha256: value.sha256 };
}
function receipt(value: unknown): BackupReceipt {
  exact(value, ['format', 'id', 'datasetId', 'createdAt', 'ledgerSha256', 'database', 'media']);
  if (value.format !== 1 || typeof value.id !== 'string' || !uuid.test(value.id) || typeof value.datasetId !== 'string' || !uuid.test(value.datasetId) ||
      typeof value.createdAt !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value.createdAt) ||
      !Number.isFinite(Date.parse(value.createdAt)) || new Date(value.createdAt).toISOString() !== value.createdAt ||
      typeof value.ledgerSha256 !== 'string' || !digest.test(value.ledgerSha256) || !Array.isArray(value.media) || value.media.length > maxFiles) throw new Error('Invalid backup receipt');
  const media = value.media.map(entry => {
    exact(entry, ['key', 'bytes', 'sha256']);
    const file = fingerprint({ bytes: entry.bytes, sha256: entry.sha256 });
    if (typeof entry.key !== 'string' || file.bytes > maxMediaBytes) throw new Error('Invalid backup media receipt');
    return { key: mediaKey(entry.key), ...file };
  });
  if (new Set(media.map(file => file.key)).size !== media.length || media.reduce((sum, file) => sum + file.bytes, 0) > maxArchiveBytes ||
      media.some((file, index) => index > 0 && media[index - 1].key >= file.key)) throw new Error('Invalid backup inventory');
  return { format: 1, id: value.id, datasetId: value.datasetId, createdAt: value.createdAt,
    ledgerSha256: value.ledgerSha256, database: fingerprint(value.database), media };
}
export async function syncDirectory(path: string) {
  if (process.platform === 'win32') return;
  const handle = await open(path, 'r'); try { await handle.sync(); } finally { await handle.close(); }
}
export async function writeBackupReceipt(path: string, value: BackupReceipt) {
  const data = JSON.stringify(receipt(value)) + '\n';
  if (Buffer.byteLength(data) > 16 * 1024 * 1024) throw new Error('Backup receipt exceeds bound');
  const file = await open(join(path, 'receipt.json'), 'wx', 0o600);
  try { await file.writeFile(data); await file.sync(); } finally { await file.close(); }
  await syncDirectory(path);
}
export async function readBackupReceipt(path: string, datasetId: string): Promise<BackupReceipt> {
  await directory(path);
  const receiptPath = join(path, 'receipt.json'), before = await lstat(receiptPath);
  if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || before.size > 16 * 1024 * 1024) throw new Error('Invalid backup receipt file');
  const file = await open(receiptPath, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  let value: BackupReceipt;
  try {
    const info = await file.stat();
    if (!info.isFile() || info.nlink !== 1 || info.size > 16 * 1024 * 1024 || info.ino !== before.ino || info.dev !== before.dev) throw new Error('Invalid backup receipt file');
    const buffer = Buffer.alloc(16 * 1024 * 1024 + 1);
    let length = 0;
    while (length < buffer.length) {
      const { bytesRead } = await file.read(buffer, length, buffer.length - length, length);
      if (!bytesRead) break;
      length += bytesRead;
    }
    if (length !== info.size || length > 16 * 1024 * 1024) throw new Error('Changed backup receipt');
    value = parseBackupReceipt(buffer.subarray(0, length), datasetId);
  } finally { await file.close(); }
  return value;
}
export function parseBackupReceipt(data: Uint8Array, datasetId: string): BackupReceipt {
  if (data.byteLength > 16 * 1024 * 1024) throw new Error('Backup receipt exceeds bound');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(data);
  const value = receipt(JSON.parse(text));
  if (text !== JSON.stringify(value) + '\n' || value.datasetId !== datasetId) throw new Error('Foreign or noncanonical backup');
  return value;
}
export async function verifyBackup(path: string, datasetId: string): Promise<BackupReceipt> {
  const value = await readBackupReceipt(path, datasetId);
  if ((await readdir(path)).sort().join(',') !== 'database.dump,media,receipt.json') throw new Error('Unexpected backup contents');
  await verifyMediaStore(join(path, 'media'), datasetId);
  const keys = await mediaInventory(join(path, 'media'));
  if (JSON.stringify(keys) !== JSON.stringify(value.media.map(file => file.key))) throw new Error('Backup inventory mismatch');
  for (const entry of value.media) if (JSON.stringify(await fingerprintFile(join(path, 'media', entry.key), maxMediaBytes)) !==
      JSON.stringify({ bytes: entry.bytes, sha256: entry.sha256 })) throw new Error('Backup media damaged');
  const dump = await open(join(path, 'database.dump'), constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const header = Buffer.alloc(5); await dump.read(header, 0, 5, 0);
    if (header.toString() !== 'PGDMP') throw new Error('Custom PostgreSQL backup required');
  } finally { await dump.close(); }
  if (JSON.stringify(await fingerprintFile(join(path, 'database.dump'))) !== JSON.stringify(value.database)) throw new Error('Database backup damaged');
  return value;
}
