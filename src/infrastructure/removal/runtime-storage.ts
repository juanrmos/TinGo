import { lstat, realpath, mkdtemp, open, unlink, rmdir } from 'node:fs/promises';
import { isAbsolute, relative, resolve, join, sep } from 'node:path';
import { readRemovalManifest } from './manifest-files.ts';
import { verifyMediaStore } from './cleanup-files.ts';

function contains(parent: string, child: string) {
  const path = relative(parent, child);
  return path === '' || (!path.startsWith('..' + sep) && path !== '..' && !isAbsolute(path));
}

async function privateDirectory(path: string) {
  if (!isAbsolute(path)) throw new Error('Absolute storage directory required');
  const info = await lstat(path);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Storage directory required');
  const actual = await realpath(path);
  for (const boundary of ['public', 'dist', '.cache/connected-dist']) {
    const surface = await realpath(resolve(boundary)).catch(() => resolve(boundary));
    if (contains(surface, actual) || contains(actual, surface)) throw new Error('Private storage required');
  }
  return actual;
}

// Opt-in production preflight. Provisioning and ledger writes stay offline.
export async function verifyRuntimeStorage(config: {
  storageDatasetId?: string; mediaRoot?: string; removalManifestDirectory?: string;
}) {
  if (config.storageDatasetId === undefined) return;
  try {
    if (!config.mediaRoot || !config.removalManifestDirectory) throw new Error();
    const media = await privateDirectory(config.mediaRoot);
    const ledger = await privateDirectory(config.removalManifestDirectory);
    if (contains(media, ledger) || contains(ledger, media)) throw new Error();
    const manifest = await readRemovalManifest(ledger);
    if (manifest.datasetId !== config.storageDatasetId) throw new Error();
    await verifyMediaStore(media, config.storageDatasetId);

    // A unique bounded probe tests actual UID/mount writes without touching uploads.
    const directory = await mkdtemp(join(media, '.startup-'));
    const path = join(directory, 'probe');
    try {
      const file = await open(path, 'wx+', 0o600);
      try {
        await file.writeFile('tingo-storage-probe\n');
        await file.sync();
        const bytes = Buffer.alloc(20);
        const result = await file.read(bytes, 0, bytes.length, 0);
        if (bytes.subarray(0, result.bytesRead).toString() !== 'tingo-storage-probe\n') throw new Error();
      } finally { await file.close(); }
    } finally {
      await unlink(path).catch((error) => { if (error.code !== 'ENOENT') throw error; });
      await rmdir(directory);
    }
  } catch {
    throw new Error('Invalid connected storage configuration');
  }
}
