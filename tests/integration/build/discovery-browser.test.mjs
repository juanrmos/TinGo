import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
test('public discovery journeys pass against an owned provider-free local server', { timeout: 280000 }, async t => {
  const socket = createServer(); socket.listen(0, '127.0.0.1'); await once(socket, 'listening');
  const port = socket.address().port; await new Promise(resolve => socket.close(resolve));
  const origin = `http://127.0.0.1:${port}`;
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(TINGO_|PUBLIC_SITE_URL$|NODE_OPTIONS$)/i.test(key)));
  env.ASTRO_TELEMETRY_DISABLED = '1';
  const server = spawn(process.execPath, ['scripts/astro.mjs', 'dev', '--host', '127.0.0.1', '--port', String(port)], {
    cwd: root, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']
  });
  let output = '', browser;
  server.stdout.on('data', chunk => { output = (output + chunk).slice(-12000); });
  server.stderr.on('data', chunk => { output = (output + chunk).slice(-12000); });
  t.after(async () => {
    if (browser && browser.exitCode === null) browser.kill();
    if (server.exitCode === null) { const ended = once(server, 'exit'); server.kill(); await ended; }
  });
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    assert.equal(server.exitCode, null, output);
    try { if ((await fetch(origin + '/?tiles=off', { signal: AbortSignal.timeout(1000) })).ok) { ready = true; break; } } catch { /* Owned server startup only. */ }
    await delay(100);
  }
  assert.ok(ready, output);
  for (const scenario of ['province', 'geolocation', 'categories', 'category-presentation', 'place-card', 'map-panel', 'public-places', 'contacts', 'recovery', 'pwa']) {
    browser = spawn('python', [`tests/browser/${scenario}-browser.py`, '--origin', origin], { cwd: root, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let diagnostic = ''; const chunks = chunk => { diagnostic = (diagnostic + chunk).slice(-16000); };
    browser.stdout.on('data', chunks); browser.stderr.on('data', chunks);
    const timer = setTimeout(() => browser.kill(), 90000);
    const [code] = await once(browser, 'close'); clearTimeout(timer);
    assert.equal(code, 0, `${scenario}: ${diagnostic}`);
    console.log(`${scenario} public browser checks passed`);
  }
});
