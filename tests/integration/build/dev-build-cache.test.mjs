import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const cli = fileURLToPath(new URL('../../../node_modules/astro/astro.js', import.meta.url));

function runAstro(args) {
  const child = spawn(process.execPath, [cli, ...args], {
    cwd: root, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' }
  });
  let output = '';
  const capture = (chunk) => { output = (output + chunk).slice(-12000); };
  child.stdout.on('data', capture);
  child.stderr.on('data', capture);
  return { child, output: () => output };
}

async function stop(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit');
  child.kill(); // Only the Astro process created by this test.
  await exited;
}

async function unusedPort() {
  const socket = createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise((resolve, reject) => socket.close((error) => error ? reject(error) : resolve()));
  return port;
}

test('building preserves the exact Leaflet dependency URL served by a running dev server', { timeout: 120000 }, async (t) => {
  const port = await unusedPort();
  const origin = `http://127.0.0.1:${port}`;
  const dev = runAstro(['dev', '--host', '127.0.0.1', '--port', String(port)]);
  t.after(() => stop(dev.child));

  // Only loopback source/dependency requests; no browser execution or tile requests.
  const request = (path) => {
    const url = new URL(path, origin);
    assert.equal(url.origin, origin);
    return fetch(url, { signal: AbortSignal.timeout(15000) });
  };
  let source;
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    assert.equal(dev.child.exitCode, null, dev.output());
    try { source = await request('/src/map/leaflet-adapter.ts'); }
    catch { await delay(200); continue; } // Expected while the owned server starts listening.
    break;
  }
  assert.ok(source, `Dev server did not start.\n${dev.output()}`);
  assert.equal(source.status, 200, dev.output());
  const dependencyPath = (await source.text()).match(/from\s+["']([^"']*\/leaflet\.js\?v=[^"']+)["']/)?.[1];
  assert.ok(dependencyPath, 'Transformed adapter must import the prebuilt Leaflet dependency.');
  const before = await request(dependencyPath);
  assert.equal(before.status, 200, dev.output());
  const contents = await before.text();

  const build = runAstro(['build']);
  t.after(() => stop(build.child));
  const [code] = await once(build.child, 'exit');
  assert.equal(code, 0, build.output());

  // Reuse the original URL exactly, without cache clearing or a cache-bypass option.
  const after = await request(dependencyPath);
  assert.equal(after.status, 200, `Build invalidated a live dependency.\n${dev.output()}`);
  assert.equal(await after.text(), contents);
  const page = await request('/?tiles=off');
  assert.equal(page.status, 200, dev.output());
  assert.match(await page.text(), /id="discovery-map"/);
});
