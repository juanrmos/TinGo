import assert from 'node:assert/strict';
import { readFile, writeFile, chown, symlink } from 'node:fs/promises';
import { get } from 'node:http';
import { verifyRuntimeStorage } from '/app/src/infrastructure/removal/runtime-storage.ts';

const mediaRoot = '/var/lib/tingo/media', removalManifestDirectory = '/var/lib/tingo/removals';
const config = { mediaRoot, removalManifestDirectory, storageDatasetId: process.env.TINGO_STORAGE_DATASET_ID };
const [action] = process.argv.slice(2);
if (action === 'provision') {
  // Disposable test provisioning only; production startup never binds a store.
  const ledger = await readFile('/run/tingo-test/independent/ledger.json');
  await writeFile(removalManifestDirectory + '/ledger.json', ledger, { mode: 0o600 });
  await writeFile(mediaRoot + '/.tingo-media-store.json', JSON.stringify({ format: 1, datasetId: config.storageDatasetId }) + '\n', { mode: 0o600 });
  for (const path of [mediaRoot, removalManifestDirectory, removalManifestDirectory + '/ledger.json', mediaRoot + '/.tingo-media-store.json']) {
    await chown(path, 1000, 1000);
  }
} else if (action === 'readonly-denial') {
  await assert.rejects(verifyRuntimeStorage(config), { message: 'Invalid connected storage configuration' });
} else if (action === 'symlink-denial') {
  await symlink(removalManifestDirectory, '/tmp/linked-ledger');
  await assert.rejects(verifyRuntimeStorage({ ...config, removalManifestDirectory: '/tmp/linked-ledger' }),
    { message: 'Invalid connected storage configuration' });
} else if (action === 'write') {
  await verifyRuntimeStorage(config);
  await writeFile(mediaRoot + '/persistent.webp', 'Synthetic persistent media bytes');
  await assert.rejects(writeFile(removalManifestDirectory + '/forbidden', 'x'), (error) => error.code === 'EROFS');
} else if (action === 'verify') {
  await verifyRuntimeStorage(config);
  assert.equal(await readFile(mediaRoot + '/persistent.webp', 'utf8'), 'Synthetic persistent media bytes');
  await new Promise((accept, reject) => {
    get('http://127.0.0.1:8080/health/', { headers: { host: new URL(process.env.TINGO_ORIGIN).host,
      'x-forwarded-for': '127.0.0.1', 'x-forwarded-proto': 'https' }, timeout: 10000 }, (response) => {
      let body = ''; response.setEncoding('utf8'); response.on('data', (chunk) => { body += chunk; });
      response.on('error', reject);
      response.on('end', () => {
        try { assert.equal(response.statusCode, 200); assert.equal(JSON.parse(body).status, 'ready'); accept(); }
        catch (error) { reject(error); }
      });
    }).on('timeout', function () { this.destroy(new Error('Replacement readiness timed out')); }).on('error', reject);
  });
} else throw new Error('Unknown storage test action');
console.log('Storage fixture checks pass');
