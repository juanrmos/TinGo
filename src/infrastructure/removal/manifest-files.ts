import { lstat, mkdir, open, rename, unlink, rmdir } from 'node:fs/promises';
import { join, isAbsolute } from 'node:path';
import { randomUUID } from 'node:crypto';
import { removalManifest, extendsRemovalManifest, type RemovalManifest } from '../../domain/catalog/removal-manifest.ts';

// The independent ledger is deliberately bounded before parsing or allocation.
const limit = 16 * 1024 * 1024;
function ledgerPath(directory: string) {
  if (!isAbsolute(directory)) throw new Error('Removal manifest directory must be absolute');
  return join(directory, 'ledger.json');
}
export async function readRemovalManifest(directory: string): Promise<RemovalManifest> {
  const path = ledgerPath(directory), stat = await lstat(path);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > limit) throw new Error('Invalid removal manifest file');
  const handle = await open(path, 'r');
  try {
    const current = await handle.stat();
    if (current.dev !== stat.dev || current.ino !== stat.ino || !current.isFile() || current.size > limit) throw new Error('Removal manifest changed during open');
    // Bounded reads also reject growth after the metadata check.
    const buffer = Buffer.alloc(limit + 1); let size = 0;
    while (size < buffer.length) {
      const { bytesRead } = await handle.read(buffer, size, buffer.length - size, size);
      if (!bytesRead) break;
      size += bytesRead;
    }
    if (size > limit) throw new Error('Removal manifest is too large');
    const source = new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, size));
    const manifest = removalManifest(JSON.parse(source));
    // Reject duplicate JSON keys and ignored bytes as well as unknown properties.
    if (source !== JSON.stringify(manifest) + '\n') throw new Error('Removal manifest is not canonical');
    return manifest;
  } finally { await handle.close(); }
}

// Called by the offline migrator tool, never by browser requests. The directory
// must live on independently retained storage outside the database backup set.
export async function writeRemovalManifest(directory: string, value: unknown, initialize = false) {
  const path = ledgerPath(directory), next = removalManifest(value);
  if (initialize && next.operations.length) throw new Error('Manifest initialization requires no removal operations');
  await mkdir(directory, { recursive: true });
  const lock = join(directory, '.export-lock');
  await mkdir(lock); // Never steal a crashed or competing exporter's lock.
  const temporary = join(directory, '.ledger-' + randomUUID() + '.tmp');
  try {
    if (initialize) {
      try { await lstat(path); throw new Error('Removal manifest already exists'); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    } else {
      const previous = await readRemovalManifest(directory);
      if (!extendsRemovalManifest(previous, next)) throw new Error('Removal manifest would lose prior targets; restore verification required');
    }
    const data = JSON.stringify(next) + '\n';
    if (Buffer.byteLength(data) > limit) throw new Error('Removal manifest is too large');
    const file = await open(temporary, 'wx', 0o600);
    try { await file.writeFile(data); await file.sync(); } finally { await file.close(); }
    await rename(temporary, path);
    // POSIX can sync the directory entry. Windows does not expose directory
    // fsync through Node; its filesystem/power-loss durability needs host acceptance.
    if (process.platform !== 'win32') {
      const directoryHandle = await open(directory, 'r');
      try { await directoryHandle.sync(); } finally { await directoryHandle.close(); }
    }
    const stored = await readRemovalManifest(directory);
    if (JSON.stringify(stored) !== data.trim()) throw new Error('Removal manifest verification failed');
    return stored;
  } finally {
    await unlink(temporary).catch((error) => { if (error.code !== 'ENOENT') throw error; });
    await rmdir(lock);
  }
}
