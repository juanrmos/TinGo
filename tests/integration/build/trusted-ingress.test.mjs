import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { request } from 'node:http';
import { createServer as createTlsServer } from 'node:https';
import { once } from 'node:events';
import { readFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const env = { ...process.env };
for (const name of Object.keys(env)) if (name.startsWith('TINGO_') || ['SERVER_CERT_PATH', 'SERVER_KEY_PATH'].includes(name)) delete env[name];
Object.assign(env, { TINGO_NODE_MODE: 'middleware', PUBLIC_SITE_URL: 'https://tingo.example',
  TINGO_ORIGIN: 'https://tingo.example', TINGO_TRUSTED_PROXY_IP: '127.0.0.1',
  TINGO_DATABASE_URL: 'postgresql://synthetic@127.0.0.1:1/synthetic', TINGO_DATABASE_NAME: 'synthetic',
  TINGO_AUTH_ENABLED: '1', TINGO_AUTH_SECRET: 'A'.repeat(43), HOST: '127.0.0.1', PORT: '0' });

test('actual middleware build and native entry preserve private/PWA behavior through the checked proxy boundary', { timeout: 120000 }, async (t) => {
  const evidence = join(root, '.cache', 'ingress-review'); await mkdir(evidence, { recursive: true });
  const directory = await mkdtemp(join(evidence, 'tls-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const openssl = process.env.TINGO_TEST_OPENSSL || (existsSync('C:/Program Files/Git/usr/bin/openssl.exe')
    ? 'C:/Program Files/Git/usr/bin/openssl.exe' : 'openssl');
  const certificate = spawnSync(openssl, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-subj', '/CN=localhost', '-addext', 'subjectAltName=IP:127.0.0.1',
    '-keyout', join(directory, 'key.pem'), '-out', join(directory, 'cert.pem')], { encoding: 'utf8', timeout: 15000 });
  assert.equal(certificate.status, 0, 'Existing OpenSSL is required for the local TLS fixture.');
  let backendPort;
  const proxy = createTlsServer({ cert: await readFile(join(directory, 'cert.pem')), key: await readFile(join(directory, 'key.pem')) }, (req, res) => {
    if (!backendPort) { res.writeHead(503); res.end(); return; }
    const headers = { ...req.headers };
    for (const name of Object.keys(headers)) if (name.startsWith('x-forwarded-') || ['forwarded', 'x-real-ip'].includes(name)) delete headers[name];
    headers['x-forwarded-for'] = req.socket.remoteAddress; headers['x-forwarded-proto'] = 'https';
    const upstream = request({ hostname: '127.0.0.1', port: backendPort, method: req.method, path: req.url, headers }, (response) => {
      res.writeHead(response.statusCode, response.headers); response.pipe(res);
    });
    upstream.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
    req.pipe(upstream);
  });
  proxy.listen(0, '127.0.0.1'); await once(proxy, 'listening');
  t.after(() => new Promise((accept) => { proxy.close(accept); proxy.closeAllConnections(); }));
  const origin = `https://127.0.0.1:${proxy.address().port}`;
  const builtEnv = { ...env, TINGO_ORIGIN: origin, PUBLIC_SITE_URL: origin };
  const build = spawnSync(process.execPath, ['scripts/build-server.mjs'], { cwd: root, env: builtEnv, encoding: 'utf8', timeout: 60000 });
  assert.equal(build.status, 0, build.stdout + build.stderr);
  assert.deepEqual(JSON.parse(await readFile(new URL('../../../.cache/connected-dist/node-transport.json', import.meta.url), 'utf8')),
    { origin });
  for (const changes of [{ TINGO_ORIGIN: 'https://other.example' }, { TINGO_NODE_MODE: 'standalone', TINGO_TRUSTED_PROXY_IP: undefined }]) {
    const refused = spawnSync(process.execPath, ['scripts/start-server.mjs'], { cwd: root, env: { ...builtEnv, ...changes }, encoding: 'utf8', timeout: 10000 });
    assert.equal(refused.status, 1, refused.stdout + refused.stderr);
    assert.doesNotMatch(refused.stdout, /listening/);
  }
  const child = spawn(process.execPath, ['scripts/start-server.mjs'], { cwd: root, env: builtEnv, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  t.after(async () => { if (child.exitCode === null) { child.kill(); await once(child, 'exit'); } });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  const port = await new Promise((accept, reject) => {
    const timer = setTimeout(() => reject(new Error('Native server did not start: ' + output)), 15000);
    child.once('exit', () => { clearTimeout(timer); reject(new Error('Native server exited: ' + output)); });
    child.stdout.on('data', () => {
      const match = /TinGO transport listening on port (\d+)/.exec(output);
      if (match) { clearTimeout(timer); accept(Number(match[1])); }
    });
  });
  backendPort = port;
  const send = (path, change = {}, method = 'GET') => new Promise((accept, reject) => {
    const req = request({ hostname: '127.0.0.1', port, path, method, agent: false, headers: {
      Host: new URL(origin).host, 'X-Forwarded-For': '192.0.2.10', 'X-Forwarded-Proto': 'https', ...change
    } }, (res) => {
      const chunks = []; res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => accept({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString() }));
    });
    req.on('error', reject); req.end();
  });
  await t.test('real SSR access and CSRF routes use validated locals while preserving secure-cookie/no-store rules', async () => {
    const csrf = await send('/api/v1/auth/csrf/');
    assert.equal(csrf.status, 200, csrf.text);
    assert.ok(JSON.parse(csrf.text).csrfToken); assert.equal(csrf.headers['cache-control'], 'no-store');
    assert.match(csrf.headers['set-cookie'][0], /__Host-tingo_csrf=.*; Path=\/; Secure; HttpOnly; SameSite=Lax/);
    assert.equal((await send('/api/v1/auth/session/')).status, 401);
    const workspace = await send('/workspace/');
    assert.equal(workspace.status, 303); assert.equal(workspace.headers.location, '/login/');
    assert.equal(workspace.headers['cache-control'], 'no-store');
    const login = await send('/login/'); assert.equal(login.status, 200); assert.match(login.text, /Iniciar sesión/);
    for (const changes of [{ Host: 'evil.example' }, { 'X-Forwarded-For': '192.0.2.1,192.0.2.2' },
      { 'X-Real-IP': '192.0.2.1' }, { 'X-Forwarded-Host': 'tingo.example' }, { 'X-Forwarded-Proto': 'http' }]) {
      assert.ok([400, 403, 421].includes((await send('/api/v1/auth/csrf/', changes)).status));
    }
  });
  await t.test('real built public assets retain their MIME/cache policy without exposing server metadata', async () => {
    const manifest = await send('/manifest.webmanifest'); assert.equal(manifest.status, 200);
    assert.match(manifest.headers['content-type'], /application\/manifest\+json/);
    assert.match(manifest.headers['cache-control'], /must-revalidate/);
    const data = JSON.parse(manifest.text);
    for (const icon of data.icons) assert.equal((await send(icon.src)).status, 200);
    assert.equal((await send('/manifest.webmanifest', { 'If-None-Match': manifest.headers.etag })).status, 304);
    assert.equal((await send('/app-icons/icon-180.png', {}, 'HEAD')).text, '');
    assert.equal((await send('/node-transport.json')).status, 404);
    assert.equal((await send('/.env')).status, 404);
  });
  await t.test('native Chromium accepts secure cookies through local TLS without weakening CSRF', async () => {
    // Keep the proxy event loop active while the separate browser drives requests.
    const browser = spawn('python', ['tests/browser/trusted-ingress-browser.py', '--origin', origin],
      { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let logs = ''; browser.stdout.on('data', (chunk) => { logs += chunk; }); browser.stderr.on('data', (chunk) => { logs += chunk; });
    const timer = setTimeout(() => browser.kill(), 30000);
    const [code] = await once(browser, 'exit'); clearTimeout(timer);
    assert.equal(code, 0, logs); process.stdout.write(logs);
  });
});
