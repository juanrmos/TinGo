import { constants } from 'node:fs';
import { lstat, mkdir, readdir, open, rmdir, rename, unlink } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { backupUuid, backupTime, retentionPolicy, retentionCandidates, backupFreshness,
  type RetentionPolicy } from '../../domain/backup/retention.ts';
import { backupStoragePaths, fingerprintFile, readBackupReceipt, verifyBackup, mediaInventory, syncDirectory } from './archive-files.ts';

interface Options { backupRoot: string; mediaRoot: string; ledgerRoot: string; planRoot: string; datasetId: string; policy: RetentionPolicy }
interface Entry { id: string; createdAt: string; receiptSha256: string; expire: boolean }
interface Plan { format: 1; id: string; datasetId: string; rootIdentity: string; createdAt: string; policy: RetentionPolicy; entries: Entry[] }
const sha256 = /^[0-9a-f]{64}$/;
const canonical = (value: unknown) => JSON.stringify(value) + '\n';
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
async function exists(path: string) {
  return lstat(path).catch(error => { if (error.code === 'ENOENT') return null; throw error; });
}
function exact(value: unknown, keys: string[]): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).sort().join(',') !== [...keys].sort().join(',')) throw new Error('Invalid backup maintenance record');
}
async function readRecord(path: string) {
  const info = await lstat(path);
  if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1 || info.size > 1024 * 1024) throw new Error('Unsafe maintenance record');
  const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const before = await file.stat();
    if (before.dev !== info.dev || before.ino !== info.ino || before.size !== info.size) throw new Error('Changed maintenance record');
    const buffer = Buffer.alloc(1024 * 1024 + 1); let length = 0;
    while (length < buffer.length) {
      const { bytesRead } = await file.read(buffer, length, buffer.length - length, length);
      if (!bytesRead) break; length += bytesRead;
    }
    if (length !== info.size || length > 1024 * 1024) throw new Error('Changed maintenance record');
    const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, length));
    const value: unknown = JSON.parse(text);
    return { value, text };
  } finally { await file.close(); }
}
async function writeRecord(path: string, value: unknown) {
  const text = canonical(value);
  if (Buffer.byteLength(text) > 1024 * 1024) throw new Error('Maintenance record exceeds bound');
  const file = await open(path, 'wx', 0o600);
  try { await file.writeFile(text); await file.sync(); } finally { await file.close(); }
  await syncDirectory(dirname(path));
}
export async function readRetentionPolicy(path: string) {
  const { value, text } = await readRecord(path), policy = retentionPolicy(value);
  if (text !== canonical(policy)) throw new Error('Noncanonical backup policy');
  return policy;
}
async function locations(options: Options) {
  const policy = retentionPolicy(options.policy);
  if (policy.datasetId !== options.datasetId) throw new Error('Foreign backup policy');
  const roots = await backupStoragePaths(options.backupRoot, options.mediaRoot, options.ledgerRoot);
  const plans = await backupStoragePaths(options.planRoot, roots.backup, roots.ledger);
  await backupStoragePaths(plans.backup, roots.media, roots.ledger);
  const info = await lstat(roots.backup);
  return { ...roots, plans: plans.backup, policy,
    identity: hash(canonical({ path: roots.backup, dev: String(info.dev), ino: String(info.ino) })) };
}
async function locked<T>(root: string, work: () => Promise<T>) {
  const path = join(root, '.backup-lock'); await mkdir(path, { mode: 0o700 });
  try { return await work(); } finally { await rmdir(path); }
}
async function names(root: string, owningLock = false) {
  const entries = await readdir(root);
  if (entries.length > 1002) throw new Error('Backup root inventory exceeded');
  return entries.filter(name => !owningLock || name !== '.backup-lock').sort();
}
async function inventory(root: string, datasetId: string, owningLock = false) {
  const before = await names(root, owningLock), entries: Entry[] = [];
  if (before.some(name => !backupUuid.test(name))) throw new Error('Incomplete, busy or unknown backup root');
  for (const id of before) {
    const path = join(root, id), receipt = await verifyBackup(path, datasetId);
    if (receipt.id !== id) throw new Error('Backup identity mismatch');
    entries.push({ id, createdAt: receipt.createdAt, receiptSha256: (await fingerprintFile(join(path, 'receipt.json'), 16 * 1024 * 1024)).sha256, expire: false });
  }
  if (canonical(before) !== canonical(await names(root, owningLock))) throw new Error('Backup root changed');
  return entries;
}
export async function checkBackups(options: Options, now = Date.now()) {
  const roots = await locations(options), entries = await inventory(roots.backup, options.datasetId);
  return { ...backupFreshness(entries, roots.policy, now), expiryCandidates: retentionCandidates(entries, roots.policy, now).length };
}
export async function planBackupExpiry(options: Options, now = Date.now()) {
  const roots = await locations(options);
  return locked(roots.backup, async () => {
    const entries = await inventory(roots.backup, options.datasetId, true);
    const candidates = new Set(retentionCandidates(entries, roots.policy, now)), id = randomUUID();
    const plan: Plan = { format: 1, id, datasetId: options.datasetId, rootIdentity: roots.identity,
      createdAt: new Date(now).toISOString(), policy: roots.policy, entries: entries.map(entry => ({ ...entry, expire: candidates.has(entry.id) })) };
    await writeRecord(join(roots.plans, id + '.json'), plan);
    return { id, sha256: hash(canonical(plan)), expires: [...candidates].sort(), retained: entries.length - candidates.size };
  });
}
function parsePlan(value: unknown): Plan {
  exact(value, ['format', 'id', 'datasetId', 'rootIdentity', 'createdAt', 'policy', 'entries']);
  if (value.format !== 1 || typeof value.id !== 'string' || !backupUuid.test(value.id) || typeof value.datasetId !== 'string' || !backupUuid.test(value.datasetId) ||
      typeof value.rootIdentity !== 'string' || !sha256.test(value.rootIdentity) || typeof value.createdAt !== 'string' || !Array.isArray(value.entries) || value.entries.length > 1000) throw new Error('Invalid expiry plan');
  backupTime(value.createdAt);
  const entries = value.entries.map(item => {
    exact(item, ['id', 'createdAt', 'receiptSha256', 'expire']);
    if (typeof item.id !== 'string' || !backupUuid.test(item.id) || typeof item.createdAt !== 'string' ||
        typeof item.receiptSha256 !== 'string' || !sha256.test(item.receiptSha256) || typeof item.expire !== 'boolean') throw new Error('Invalid expiry member');
    backupTime(item.createdAt);
    return { id: item.id, createdAt: item.createdAt, receiptSha256: item.receiptSha256, expire: item.expire };
  });
  if (new Set(entries.map(entry => entry.id)).size !== entries.length || entries.some((entry, index) => index > 0 && entries[index - 1].id >= entry.id)) throw new Error('Invalid expiry inventory');
  const policy = retentionPolicy(value.policy), candidates = new Set(retentionCandidates(entries, policy, backupTime(value.createdAt)));
  if (policy.datasetId !== value.datasetId || entries.some(entry => entry.expire !== candidates.has(entry.id))) throw new Error('Expiry policy mismatch');
  return { format: 1, id: value.id, datasetId: value.datasetId, rootIdentity: value.rootIdentity, createdAt: value.createdAt, policy, entries };
}
async function verifyEntry(path: string, entry: Entry, datasetId: string, complete: boolean) {
  const receipt = complete ? await verifyBackup(path, datasetId) : await readBackupReceipt(path, datasetId);
  if (receipt.id !== entry.id || receipt.createdAt !== entry.createdAt ||
      (await fingerprintFile(join(path, 'receipt.json'), 16 * 1024 * 1024)).sha256 !== entry.receiptSha256) throw new Error('Expiry source changed');
  return receipt;
}
async function emptyDirectories(path: string, depth = 0, count = { value: 0 }) {
  if (depth > 8 || ++count.value > 10000) throw new Error('Expiry directory bound exceeded');
  const info = await lstat(path);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Unsafe expiry directory');
  for (const name of await readdir(path)) await emptyDirectories(join(path, name), depth + 1, count);
  await rmdir(path);
}
async function removeRetired(path: string, entry: Entry, datasetId: string) {
  const root = await lstat(path);
  if (!root.isDirectory() || root.isSymbolicLink()) throw new Error('Unsafe expiry root');
  if (!await exists(join(path, 'receipt.json'))) {
    if ((await readdir(path)).length) throw new Error('Missing expiry receipt');
    await rmdir(path); return;
  }
  const receipt = await verifyEntry(path, entry, datasetId, false);
  if ((await readdir(path)).some(name => !['receipt.json', 'database.dump', 'media'].includes(name))) throw new Error('Unknown expiry file');
  const media = join(path, 'media'), keys = await exists(media) ? await mediaInventory(media) : [];
  const expected = new Map(receipt.media.map(file => [file.key, file]));
  // Validate every surviving byte before deleting any in this pass. Missing known
  // files are safe only inside the journal-authorized retired directory.
  for (const key of keys) {
    const file = expected.get(key);
    if (!file || canonical(await fingerprintFile(join(media, key), 128 * 1024 * 1024)) !==
        canonical({ bytes: file.bytes, sha256: file.sha256 })) throw new Error('Changed retired media');
  }
  const dump = join(path, 'database.dump');
  if (await exists(dump) && canonical(await fingerprintFile(dump)) !== canonical(receipt.database)) throw new Error('Changed retired database');
  for (const key of keys) await unlink(join(media, key));
  if (await exists(media)) await emptyDirectories(media);
  if (await exists(dump)) await unlink(dump);
  await syncDirectory(path);
  await unlink(join(path, 'receipt.json')); await syncDirectory(path); await rmdir(path);
}
export async function expireBackups(options: Options, id: string, approvedSha256: string, offline: boolean, now = Date.now()) {
  if (!offline || !backupUuid.test(id) || !sha256.test(approvedSha256)) throw new Error('Explicit reviewed expiry required');
  const roots = await locations(options);
  return locked(roots.backup, async () => {
    const source = await readRecord(join(roots.plans, id + '.json')), plan = parsePlan(source.value);
    if (source.text !== canonical(plan) || hash(source.text) !== approvedSha256 || plan.id !== id || plan.datasetId !== options.datasetId ||
        plan.rootIdentity !== roots.identity || canonical(plan.policy) !== canonical(roots.policy)) throw new Error('Expiry authorization changed');
    const marker = join(roots.backup, '.expiry.json'), intent = { format: 1, id, sha256: approvedSha256 };
    const active = await exists(marker);
    if (active && (await readRecord(marker)).text !== canonical(intent)) throw new Error('Another expiry requires recovery');
    const done = join(roots.plans, id + '.done.json'), result = { id, sha256: approvedSha256, expired: plan.entries.filter(entry => entry.expire).length };
    if (await exists(done)) {
      if ((await readRecord(done)).text !== canonical(result)) throw new Error('Invalid expiry receipt');
      if (active) { await unlink(marker); await syncDirectory(roots.backup); }
      return result;
    }
    if (!active && (now < backupTime(plan.createdAt) || now - backupTime(plan.createdAt) > 86400000)) throw new Error('Expiry plan is stale');
    if (!active && plan.entries.some(entry => entry.expire) && !backupFreshness(plan.entries, roots.policy, now).healthy) throw new Error('Fresh recovery points required');
    const allowed = new Set(plan.entries.flatMap(entry => entry.expire ? [entry.id, '.expired-' + entry.id] : [entry.id]));
    allowed.add('.expiry.json');
    if ((await names(roots.backup, true)).some(name => !allowed.has(name))) throw new Error('Backup inventory changed');
    for (const entry of plan.entries) {
      const live = join(roots.backup, entry.id), retired = join(roots.backup, '.expired-' + entry.id);
      const hasLive = await exists(live), hasRetired = await exists(retired);
      if (hasLive && hasRetired || !entry.expire && !hasLive || !active && (!hasLive || hasRetired)) throw new Error('Expiry inventory conflict');
      if (hasLive) await verifyEntry(live, entry, options.datasetId, true);
      else if (hasRetired && !active) throw new Error('Unjournaled expiry');
    }
    if (!active) await writeRecord(marker, intent);
    for (const entry of plan.entries.filter(item => item.expire)) {
      const live = join(roots.backup, entry.id), retired = join(roots.backup, '.expired-' + entry.id);
      if (await exists(live)) { await rename(live, retired); await syncDirectory(roots.backup); }
      if (await exists(retired)) { await removeRetired(retired, entry, options.datasetId); await syncDirectory(roots.backup); }
    }
    await writeRecord(done, result);
    await unlink(marker); await syncDirectory(roots.backup); return result;
  });
}
