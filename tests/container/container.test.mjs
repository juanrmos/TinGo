import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const root = fileURLToPath(new URL('../../', import.meta.url));
const context = process.env.TINGO_DOCKER_CONTEXT || 'desktop-linux';
function docker(...args) {
  const result = spawnSync('docker', ['--context', context, ...args], {
    cwd: root, encoding: 'utf8', timeout: 600000, maxBuffer: 16 * 1024 * 1024
  });
  assert.equal(result.status, 0, result.error?.message || result.stdout + result.stderr);
  return result.stdout.trim();
}

test('local Linux container serves the approved release under runtime restrictions', { timeout: 720000 }, async (t) => {
  const endpoint = JSON.parse(docker('context', 'inspect', context, '--format', '{{json .Endpoints.docker.Host}}'));
  assert.match(endpoint, /^(npipe:\/\/|unix:\/\/)/, 'Remote Docker endpoints are forbidden by this test');
  const image = `tingo-local-test:${Date.now()}`;
  docker('build', '--platform', 'linux/amd64', '--build-arg', 'PUBLIC_SITE_URL=https://tingo.example',
    '--build-arg', 'SOURCE_REVISION=local-working-tree', '-t', image, '.');
  const id = docker('run', '--detach', '--read-only', '--tmpfs', '/tmp:rw,noexec,nosuid,size=16m',
    '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges=true', '--memory', '256m',
    '--cpus', '0.25', '--pids-limit', '64', '--log-driver', 'local', '--log-opt', 'max-size=5m',
    '--log-opt', 'max-file=2', '--publish', '127.0.0.1::8080', image);
  t.after(() => { docker('stop', '--time', '10', id); docker('rm', id); });
  console.log(`Local test image retained: ${image}`);
  const ports = JSON.parse(docker('inspect', id, '--format', '{{json .NetworkSettings.Ports}}'));
  const binding = ports['8080/tcp'][0];
  assert.equal(binding.HostIp, '127.0.0.1');
  const origin = `http://127.0.0.1:${binding.HostPort}`;
  console.log(`Loopback origin: ${origin}`);
  for (let attempt = 0; attempt < 45; attempt++) {
    const health = docker('inspect', id, '--format', '{{.State.Health.Status}}');
    if (health === 'healthy') break;
    if (health === 'unhealthy') assert.fail(docker('logs', id));
    await delay(500);
  }
  assert.equal(docker('inspect', id, '--format', '{{.State.Health.Status}}'), 'healthy');
  assert.equal(docker('exec', id, 'id', '-u'), '101');
  docker('exec', id, 'nginx', '-t');
  const htmlRoot = '/usr/share/nginx/html';
  assert.equal(docker('exec', id, 'ls', `${htmlRoot}/images/places`), 'cueva-lechuzas.jpg');
  const request = (pathname, options) => fetch(origin + pathname, { signal: AbortSignal.timeout(10000), ...options });

  await t.test('health and security headers', async () => {
    const response = await request('/health');
    assert.equal(response.status, 200);
    assert.equal(await response.text(), 'ok\n');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('permissions-policy'), 'geolocation=(self), camera=(), microphone=()');
    assert.match(response.headers.get('content-security-policy'), /script-src 'self'/);
    const csp = response.headers.get('content-security-policy');
    assert.ok(csp.includes("img-src 'self' data: https://tile.openstreetmap.org;"));
    assert.ok(csp.includes("connect-src 'self';"));
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
  });
  await t.test('root, catalog and every bilingual direct route', async () => {
    assert.equal((await request('/')).status, 200);
    const response = await request('/catalog.json');
    assert.match(response.headers.get('content-type'), /application\/json/);
    assert.equal(response.headers.get('cache-control'), 'no-cache');
    const catalog = await response.json();
    assert.equal(catalog.length, 5);
    for (const locale of ['es', 'en']) for (const place of catalog) {
      const route = `/${locale}/places/${place.id}/`;
      const response = await request(route);
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.ok(html.includes(`https://tingo.example${route}`));
      assert.ok(html.includes(`data-place-id="${place.id}"`));
      for (const match of html.matchAll(/(?:src|href)="(\/[^"#?]+)"/g)) {
        assert.equal((await request(match[1])).status, 200, match[1]);
      }
    }
    const redirect = await request('/es/places/sample-01', { redirect: 'manual' });
    assert.equal(redirect.status, 301);
    assert.equal(redirect.headers.get('location'), '/es/places/sample-01/');
  });
  await t.test('asset MIME, immutable cache, gzip and HEAD', async () => {
    const html = await (await request('/')).text();
    const assets = [...html.matchAll(/(?:src|href)="(\/_astro\/[^"]+)"/g)].map((match) => match[1]);
    assert.ok(assets.some((asset) => asset.endsWith('.js')));
    assert.ok(assets.some((asset) => asset.endsWith('.css')));
    for (const asset of assets) {
      const response = await request(asset, { headers: { 'Accept-Encoding': 'gzip' } });
      assert.equal(response.status, 200);
      assert.match(response.headers.get('cache-control'), /immutable/);
      assert.match(response.headers.get('content-type'), asset.endsWith('.js') ? /javascript/ : /text\/css/);
      assert.equal(response.headers.get('content-encoding'), 'gzip');
      assert.equal((await request(asset, { method: 'HEAD' })).status, 200);
    }
    assert.match((await request('/images/places/cueva-lechuzas.jpg')).headers.get('content-type'), /image\/jpeg/);
  });
  await t.test('public PWA assets survive the Docker allowlist and revalidate under the production CSP', async () => {
    assert.deepEqual(docker('exec', id, 'ls', `${htmlRoot}/app-icons`).split(/\r?\n/).sort(),
      ['icon-180.png', 'icon-192.png', 'icon-512.png', 'icon.svg']);
    const response = await request('/manifest.webmanifest');
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^application\/manifest\+json(?:;|$)/);
    assert.equal(response.headers.get('cache-control'), 'no-cache');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.match(response.headers.get('content-security-policy'), /default-src 'self'/);
    const manifest = await response.json();
    assert.equal(manifest.id, '/');
    assert.equal(manifest.start_url, '/');
    assert.equal(manifest.scope, '/');
    assert.equal(manifest.display, 'standalone');
    assert.ok(manifest.icons.some((icon) => icon.sizes === '192x192'));
    assert.ok(manifest.icons.some((icon) => icon.sizes === '512x512' && icon.purpose.includes('maskable')));
    for (const asset of ['/manifest.webmanifest', '/app-icons/icon.svg', '/app-icons/icon-180.png',
      ...manifest.icons.map((icon) => icon.src)]) {
      const loaded = await request(asset);
      assert.equal(loaded.status, 200, asset);
      assert.equal(loaded.headers.get('cache-control'), 'no-cache');
      if (asset.endsWith('.png')) assert.match(loaded.headers.get('content-type'), /^image\/png/);
      if (asset.endsWith('.svg')) assert.match(loaded.headers.get('content-type'), /^image\/svg\+xml/);
      const head = await request(asset, { method: 'HEAD' });
      assert.equal(head.status, 200);
      assert.equal(head.headers.get('content-type'), loaded.headers.get('content-type'));
      assert.equal(await head.text(), '');
      const etag = loaded.headers.get('etag');
      assert.ok(etag);
      const revalidated = await request(asset, { headers: { 'If-None-Match': etag } });
      assert.equal(revalidated.status, 304);
      assert.equal(revalidated.headers.get('cache-control'), 'no-cache');
      assert.equal(await revalidated.text(), '');
    }
  });
  await t.test('unknown paths, restricted files and methods fail with real status codes', async () => {
    for (const pathname of ['/missing/', '/en/places/withdrawn/', '/_astro/missing.js', '/.env',
      '/package.json', '/app-icons/missing.png', '/images/places/gloriapata.jpg', '/images/places/honolulu.jpg',
      '/images/places/shushupe.jpg', '/images/places/villa-rosa.webp']) {
      const response = await request(pathname);
      assert.equal(response.status, 404, pathname);
      assert.match(await response.text(), /404/);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    }
    assert.equal((await request('/', { method: 'POST' })).status, 405);
    assert.equal((await request('/health', { method: 'POST' })).status, 405);
  });
  // Request logs must not retain query strings, credentials or coordinates.
  await request('/?audit_secret=DO_NOT_LOG_THIS');
  assert.doesNotMatch(docker('logs', id), /DO_NOT_LOG_THIS/);
  const config = JSON.parse(docker('image', 'inspect', image, '--format', '{{json .Config}}'));
  assert.equal(config.User, '101:101');
  assert.equal(config.StopSignal, 'SIGQUIT');
  assert.ok(!config.Env.some((value) => value.startsWith('PUBLIC_SITE_URL=')));
  if (process.env.TINGO_BROWSER_TESTS === '1') {
    for (const script of ['tests/browser/container-browser.py', 'tests/browser/staging-map-browser.py',
      'tests/browser/pwa-browser.py']) {
      const browser = spawnSync('python', [script, '--origin', origin], {
        cwd: root, encoding: 'utf8', timeout: 120000
      });
      assert.equal(browser.status, 0, browser.error?.message || browser.stdout + browser.stderr);
      console.log(browser.stdout.trim());
    }
  }
  console.log(`Image ID: ${docker('image', 'inspect', image, '--format', '{{.Id}}')}`);
});
