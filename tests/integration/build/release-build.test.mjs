import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const restricted = ['gloriapata.jpg', 'honolulu.jpg', 'shushupe.jpg', 'villa-rosa.webp'];

test('container build origins reject missing, insecure and non-origin inputs', () => {
  for (const origin of ['', 'http://tingo.example', 'https://user:pass@tingo.example',
    'https://tingo.example/path', 'https://tingo.example/?token=x', 'https://tingo.example/#x']) {
    const result = spawnSync(process.execPath, ['scripts/validate-build-origin.mjs'], {
      cwd: root, env: { ...process.env, PUBLIC_SITE_URL: origin }
    });
    assert.equal(result.status, 1, 'Invalid origin must fail without printing its value');
    assert.doesNotMatch(result.stderr.toString(), /user:pass|token=x/);
  }
  const valid = spawnSync(process.execPath, ['scripts/validate-build-origin.mjs'], {
    cwd: root, env: { ...process.env, PUBLIC_SITE_URL: 'https://tingo.example' }
  });
  assert.equal(valid.status, 0);
});

test('release build excludes restricted bytes and image references, retains routes and canonical origin', { timeout: 120000 }, async () => {
  const result = spawnSync(process.execPath, ['scripts/astro.mjs', 'build'], {
    cwd: root, env: { ...process.env, PUBLIC_SITE_URL: 'https://tingo.example' },
    encoding: 'utf8', timeout: 110000
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const output = path.join(root, 'dist');
  assert.deepEqual((await readdir(path.join(output, 'images/places'))).sort(), ['cueva-lechuzas.jpg']);
  const catalog = JSON.parse(await readFile(path.join(output, 'catalog.json'), 'utf8'));
  assert.equal(catalog.length, 5);
  for (const locale of ['es', 'en']) {
    for (const place of catalog) {
      const html = await readFile(path.join(output, locale, 'places', place.id, 'index.html'), 'utf8');
      assert.ok(html.includes(`https://tingo.example/${locale}/places/${place.id}/`));
      for (const name of restricted) assert.ok(!html.includes(`/images/places/${name}`));
      assert.equal(html.includes('data-photo-unavailable'), place.id !== 'sample-01');
    }
  }
  await readFile(path.join(output, '404.html'));
  // A second build must remove retired output rather than accumulate old pages.
  const { writeFile } = await import('node:fs/promises');
  await writeFile(path.join(output, 'retired-release-sentinel.html'), 'retired');
  const rebuild = spawnSync(process.execPath, ['scripts/astro.mjs', 'build'], {
    cwd: root, env: { ...process.env, PUBLIC_SITE_URL: 'https://tingo.example' },
    encoding: 'utf8', timeout: 110000
  });
  assert.equal(rebuild.status, 0, rebuild.stdout + rebuild.stderr);
  assert.ok(!(await readdir(output)).includes('retired-release-sentinel.html'));
});
