import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { verifyRuntimeStorage } from '../../../src/infrastructure/removal/runtime-storage.ts';
import { bindMediaStore } from '../../../src/infrastructure/removal/cleanup-files.ts';
import { writeRemovalManifest } from '../../../src/infrastructure/removal/manifest-files.ts';
import { serverConfig } from '../../../src/config/server.ts';

const datasetId = '11111111-1111-4111-8111-111111111111';
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'tingo-storage-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const mediaRoot = join(root, 'media'), removalManifestDirectory = join(root, 'ledger');
  await mkdir(mediaRoot);
  await bindMediaStore(mediaRoot, datasetId);
  await writeRemovalManifest(removalManifestDirectory, { format: 1, datasetId, operations: [] }, true);
  return { storageDatasetId: datasetId, mediaRoot, removalManifestDirectory };
}

test('storage preflight is opt-in and pure configuration rejects incomplete or invalid opt-in settings', async () => {
  await verifyRuntimeStorage({});
  const base = { TINGO_DATABASE_URL: 'postgresql://synthetic@127.0.0.1/synthetic',
    TINGO_DATABASE_NAME: 'synthetic', TINGO_ORIGIN: 'https://tingo.example' };
  assert.equal(serverConfig(base).storageDatasetId, undefined);
  for (const settings of [
    { TINGO_STORAGE_DATASET_ID: '' }, { TINGO_STORAGE_DATASET_ID: 'invalid' },
    { TINGO_STORAGE_DATASET_ID: datasetId },
    { TINGO_STORAGE_DATASET_ID: datasetId, TINGO_MEDIA_ROOT: 'relative', TINGO_REMOVAL_MANIFEST_DIR: tmpdir() }
  ]) assert.throws(() => serverConfig({ ...base, ...settings }), /Invalid connected storage configuration/);
});

test('bound private stores pass actual write/read/sync preflight without changing media or ledger', async (t) => {
  const config = await fixture(t);
  await writeFile(join(config.mediaRoot, 'retained.webp'), 'retained synthetic bytes');
  const ledger = await readFile(join(config.removalManifestDirectory, 'ledger.json'));
  await verifyRuntimeStorage(config);
  await verifyRuntimeStorage(config);
  assert.deepEqual(await readFile(join(config.removalManifestDirectory, 'ledger.json')), ledger);
  assert.equal(await readFile(join(config.mediaRoot, 'retained.webp'), 'utf8'), 'retained synthetic bytes');
  assert.deepEqual((await readdir(config.mediaRoot)).sort(), ['.tingo-media-store.json', 'retained.webp']);
});

test('foreign dataset, lost media binding and missing/corrupt ledger deny startup privately', async (t) => {
  const config = await fixture(t);
  const denied = async (value) => assert.rejects(verifyRuntimeStorage(value),
    { message: 'Invalid connected storage configuration' });
  await denied({ ...config, storageDatasetId: '22222222-2222-4222-8222-222222222222' });
  await denied({ ...config, mediaRoot: config.mediaRoot + '-missing' });
  await denied({ ...config, removalManifestDirectory: config.removalManifestDirectory + '-missing' });
  await writeFile(join(config.removalManifestDirectory, 'ledger.json'), 'PRIVATE_SENTINEL invalid ledger');
  await denied(config);
  await writeFile(join(config.removalManifestDirectory, 'ledger.json'), JSON.stringify({ format: 1, datasetId, operations: [] }) + '\n');
  await rm(join(config.mediaRoot, '.tingo-media-store.json'));
  await denied(config);
});

test('equal or nested private stores are rejected before a media write', async (t) => {
  const config = await fixture(t);
  const nested = join(config.mediaRoot, 'ledger'); await mkdir(nested);
  for (const removalManifestDirectory of [config.mediaRoot, nested]) {
    await assert.rejects(verifyRuntimeStorage({ ...config, removalManifestDirectory }), /Invalid connected storage configuration/);
  }
  await assert.rejects(verifyRuntimeStorage({ ...config, mediaRoot: config.removalManifestDirectory,
    removalManifestDirectory: join(config.removalManifestDirectory, '..') }), /Invalid connected storage configuration/);
  assert.deepEqual((await readdir(config.mediaRoot)).sort(), ['.tingo-media-store.json', 'ledger']);
  for (const mediaRoot of [resolve('public'), resolve('.')]) {
    await assert.rejects(verifyRuntimeStorage({ ...config, mediaRoot }), /Invalid connected storage configuration/);
  }
});

test('normal startup refuses invalid storage before adapter import or listening and hides paths', async (t) => {
  const config = await fixture(t);
  const environment = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    !key.startsWith('TINGO_') && !['SERVER_CERT_PATH', 'SERVER_KEY_PATH'].includes(key)));
  const result = spawnSync(process.execPath, ['scripts/start-server.mjs'], { encoding: 'utf8', timeout: 10000,
    env: { ...environment, TINGO_NODE_MODE: 'standalone', TINGO_ORIGIN: 'http://127.0.0.1:4322',
      TINGO_DATABASE_URL: 'postgresql://synthetic@127.0.0.1/synthetic', TINGO_DATABASE_NAME: 'synthetic',
      TINGO_STORAGE_DATASET_ID: datasetId, TINGO_MEDIA_ROOT: config.mediaRoot,
      TINGO_REMOVAL_MANIFEST_DIR: config.removalManifestDirectory + '-PRIVATE_MISSING' } });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr.trim(), 'Invalid connected runtime configuration');
});
