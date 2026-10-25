import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { NodeApp } from 'astro/app/node';
import { nodeTransportConfig, createNodeTransport } from '../../../src/server/node-transport.ts';
import { createAuthHttp } from '../../../src/server/auth.ts';

const origin = 'https://tingo.example';
const proxyHeaders = { Host: 'tingo.example', 'X-Forwarded-For': '192.0.2.10', 'X-Forwarded-Proto': 'https' };
const astroRequest = (req) => NodeApp.createRequest(req, { allowedDomains: [{ protocol: 'https', hostname: 'tingo.example', port: '' }] });
async function fixture(t, config, handler) {
  const directory = await mkdtemp(join(tmpdir(), 'tingo-transport-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const calls = [];
  const server = createServer(createNodeTransport(handler ?? ((req, res, next, locals) => {
    calls.push(locals);
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ peer: locals.transportPeer, headers: req.headers, url: astroRequest(req).url }));
  }), directory, config));
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => new Promise((accept) => { server.close(accept); server.closeAllConnections(); }));
  const send = (headers = proxyHeaders, path = '/', method = 'GET', body) => new Promise((accept, reject) => {
    const req = request({ hostname: '127.0.0.1', port: server.address().port, headers, path, method, agent: false }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => accept({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString() }));
    });
    req.on('error', reject); req.end(body);
  });
  return { send, directory, calls };
}

test('transport configuration is explicit, single-hop and fails before listening for unsafe mode/origin/TLS inputs', () => {
  assert.equal(nodeTransportConfig({}).mode, 'standalone');
  const valid = { TINGO_NODE_MODE: 'middleware', TINGO_ORIGIN: origin, TINGO_TRUSTED_PROXY_IP: '127.0.0.1' };
  assert.equal(nodeTransportConfig(valid).trustedProxy, '127.0.0.1');
  for (const change of [{ TINGO_NODE_MODE: 'other' }, { TINGO_NODE_MODE: 'standalone' },
    { TINGO_TRUSTED_PROXY_IP: '' }, { TINGO_TRUSTED_PROXY_IP: '127.0.0.1,192.0.2.1' },
    { TINGO_TRUSTED_PROXY_IP: '127.0.0.0/8' }, { TINGO_TRUSTED_PROXY_IP: 'localhost' },
    { TINGO_ORIGIN: 'http://public.example' }, { TINGO_ORIGIN: 'http://127.0.0.1' },
    { TINGO_ORIGIN: 'https://[::1]' },
    { TINGO_ORIGIN: origin + '/' }, { TINGO_ORIGIN: origin + '/path' },
    { TINGO_ORIGIN: 'https://user:password@tingo.example' }, { SERVER_CERT_PATH: 'only-cert' }]) {
    assert.throws(() => nodeTransportConfig({ ...valid, ...change }));
  }
  assert.throws(() => nodeTransportConfig({ TINGO_NODE_MODE: 'middleware', TINGO_ORIGIN: origin }), /TLS/);
  assert.equal(nodeTransportConfig({ TINGO_NODE_MODE: 'middleware', TINGO_ORIGIN: origin,
    SERVER_CERT_PATH: 'synthetic-cert', SERVER_KEY_PATH: 'synthetic-key' }).origin, origin);
});

test('native entry refuses invalid runtime configuration without echoing a credential-like URL', () => {
  const sentinel = 'SYNTHETIC_PRIVATE_CREDENTIAL_SENTINEL';
  const env = { ...process.env, TINGO_NODE_MODE: 'standalone', TINGO_DATABASE_URL: sentinel,
    TINGO_DATABASE_NAME: 'synthetic', TINGO_ORIGIN: origin };
  delete env.TINGO_TRUSTED_PROXY_IP;
  const result = spawnSync(process.execPath, ['scripts/start-server.mjs'], {
    cwd: fileURLToPath(new URL('../../../', import.meta.url)), env, encoding: 'utf8', timeout: 10000 });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /Invalid connected runtime configuration/);
  assert.doesNotMatch(result.stdout + result.stderr, new RegExp(sentinel));
});

test('direct native connections reject forwarded identity and preserve the socket peer', async (t) => {
  const f = await fixture(t, { origin: 'http://localhost' });
  const direct = await f.send({ Host: 'localhost' });
  assert.equal(direct.status, 200); assert.equal(JSON.parse(direct.text).peer, '127.0.0.1');
  for (const header of ['X-Forwarded-For', 'Forwarded', 'X-Real-IP', 'X-Forwarded-Proto', 'X-Forwarded-Host']) {
    assert.equal((await f.send({ Host: 'localhost', [header]: 'spoofed' })).status, 403);
  }
  assert.equal(f.calls.length, 1);
});

test('only the declared socket proxy can supply a single canonical visitor IP and HTTPS scheme', async (t) => {
  const f = await fixture(t, { origin, trustedProxy: '::ffff:127.0.0.1' });
  for (const [source, expected] of [['192.0.2.10', '192.0.2.10'], ['::ffff:c000:20a', '192.0.2.10'],
    ['2001:0DB8:0:0:0:0:0:1', '2001:db8::1']]) {
    const response = await f.send({ ...proxyHeaders, 'X-Forwarded-For': source });
    assert.equal(response.status, 200);
    const result = JSON.parse(response.text);
    assert.equal(result.peer, expected); assert.equal(result.headers['x-forwarded-for'], undefined);
    assert.equal(result.url, origin + '/');
  }
  const foreign = await fixture(t, { origin, trustedProxy: '192.0.2.50' });
  assert.equal((await foreign.send()).status, 403); assert.equal(foreign.calls.length, 0);
});

test('proxy chains, duplicate authority/identity headers and malformed targets never reach Astro', async (t) => {
  const f = await fixture(t, { origin, trustedProxy: '127.0.0.1' });
  for (const changes of [{ 'X-Forwarded-For': '192.0.2.1, 192.0.2.2' }, { 'X-Forwarded-For': 'unknown' },
    { 'X-Forwarded-For': '[2001:db8::1]' }, { 'X-Forwarded-For': 'fe80::1%eth0' },
    { 'X-Forwarded-Proto': 'http' }, { 'X-Forwarded-Proto': 'https,http' },
    { 'X-Forwarded-Host': 'evil.example' }, { Forwarded: 'for=192.0.2.1' }, { 'X-Real-IP': '192.0.2.1' }]) {
    assert.ok([400, 403].includes((await f.send({ ...proxyHeaders, ...changes })).status));
  }
  const missing = { ...proxyHeaders }; delete missing['X-Forwarded-For'];
  assert.equal((await f.send(missing)).status, 400);
  assert.equal((await f.send({ ...proxyHeaders, Host: 'evil.example' })).status, 421);
  for (const name of ['Host', 'X-Forwarded-For', 'X-Forwarded-Proto']) {
    const raw = Object.entries(proxyHeaders).flat(); raw.push(name.toLowerCase(), proxyHeaders[name]);
    assert.equal((await f.send(raw)).status, 400);
  }
  for (const path of ['https://evil.example/', '//evil.example/', '/\\evil', '/%ZZ', '/#fragment']) {
    assert.equal((await f.send(proxyHeaders, path)).status, 400);
  }
  assert.equal(f.calls.length, 0);
});

test('native static delivery exposes only approved paths with MIME, revalidation and HEAD semantics', async (t) => {
  const f = await fixture(t, { origin, trustedProxy: '127.0.0.1' });
  await writeFile(join(f.directory, 'manifest.webmanifest'), '{"name":"TinGO"}');
  await mkdir(join(f.directory, '_astro'));
  await writeFile(join(f.directory, '_astro/app.hash.js'), 'export {};');
  await writeFile(join(f.directory, 'secret.txt'), 'private-sentinel');
  const manifest = await f.send(proxyHeaders, '/manifest.webmanifest');
  assert.equal(manifest.status, 200); assert.match(manifest.headers['content-type'], /application\/manifest\+json/);
  assert.match(manifest.headers['cache-control'], /must-revalidate/);
  assert.equal(manifest.headers['x-content-type-options'], 'nosniff');
  assert.match(manifest.headers['content-security-policy'], /default-src 'self'/);
  const cached = await f.send({ ...proxyHeaders, 'If-None-Match': manifest.headers.etag }, '/manifest.webmanifest');
  assert.equal(cached.status, 304); assert.equal(cached.text, '');
  assert.equal((await f.send(proxyHeaders, '/manifest.webmanifest', 'HEAD')).text, '');
  assert.equal((await f.send(proxyHeaders, '/manifest.webmanifest', 'POST')).status, 405);
  const script = await f.send(proxyHeaders, '/_astro/app.hash.js');
  assert.equal(script.status, 200); assert.match(script.headers['cache-control'], /immutable/);
  assert.equal((await f.send(proxyHeaders, '/_astro/missing.js')).status, 404);
  for (const path of ['/secret.txt', '/_astro/../secret.txt', '/_astro/%2e%2e/secret.txt']) {
    assert.doesNotMatch((await f.send(proxyHeaders, path)).text, /private-sentinel/);
  }
});

test('known public/page health links normalize slashes with a relative uncacheable redirect', async (t) => {
  const f = await fixture(t, { origin, trustedProxy: '127.0.0.1' });
  for (const path of ['/health', '/login', '/workspace', '/es/places/sample-01?locale=es']) {
    const response = await f.send(proxyHeaders, path);
    assert.equal(response.status, 308);
    const [pathname, query] = path.split('?');
    assert.equal(response.headers.location, pathname + '/' + (query ? '?' + query : ''));
    assert.equal(response.headers['cache-control'], 'no-store');
    assert.equal(response.text, '');
  }
  assert.equal(f.calls.length, 0);
});

test('validated proxy identity reaches auth throttling without bypassing CSRF or cookie boundaries', async (t) => {
  const peers = [], secret = 'A'.repeat(43);
  const auth = createAuthHttp({ origin, secret, identity: {
    async login() { return { token: 'B'.repeat(42) + 'A', principal: { accountId: 'synthetic', role: 'administrator', restricted: false } }; }
  }, throttle: {
    async canonicalEmail(value) { return value; },
    async begin(account, peer) { peers.push(peer); return { id: 'synthetic-attempt' }; },
    async finish() {}
  } });
  const f = await fixture(t, { origin, trustedProxy: '127.0.0.1' }, async (req, res, next, locals) => {
    const request = astroRequest(req);
    await NodeApp.writeResponse(await auth.handle(request, new URL(request.url).pathname.split('/').filter(Boolean).slice(2).join('/'), locals.transportPeer), res);
  });
  const csrf = await f.send(proxyHeaders, '/api/v1/auth/csrf/');
  assert.equal(csrf.status, 200);
  const headers = { ...proxyHeaders, Cookie: csrf.headers['set-cookie'].map((cookie) => cookie.split(';')[0]).join('; '),
    Origin: origin, 'Content-Type': 'application/json', 'X-CSRF-Token': JSON.parse(csrf.text).csrfToken };
  const body = JSON.stringify({ email: 'synthetic@example.invalid', password: 'Synthetic example password' });
  const login = await f.send(headers, '/api/v1/auth/login/', 'POST', body);
  assert.equal(login.status, 200);
  for (const cookie of login.headers['set-cookie']) assert.match(cookie, /Path=\/; Secure; HttpOnly; SameSite=Lax/);
  assert.equal((await f.send({ ...headers, 'X-Forwarded-For': '::ffff:c000:20a' }, '/api/v1/auth/login/', 'POST', body)).status, 200);
  assert.equal(peers.length, 2); assert.equal(peers[0], peers[1]);
  assert.equal((await f.send({ ...headers, Origin: 'https://evil.example' }, '/api/v1/auth/login/', 'POST', body)).status, 403);
  assert.equal(peers.length, 2);
});
