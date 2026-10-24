import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

test('Vite denies direct and raw-import access to the configured private media directory', { timeout: 45000 }, async () => {
  const directory = await mkdtemp(resolve('.cache/private-media-dev-')); assert.ok(directory.startsWith(resolve('.cache') + sep));
  await writeFile(resolve(directory, 'private-photo.png'), 'PRIVATE_IMAGE_MARKER');
  const socket = createServer(); socket.listen(0, '127.0.0.1'); await once(socket, 'listening');
  const port = socket.address().port; await new Promise((resolve) => socket.close(resolve));
  const env = { ...process.env, TINGO_MEDIA_ROOT: directory, TINGO_AUTH_ENABLED: '0', ASTRO_TELEMETRY_DISABLED: '1' }; delete env.TINGO_BUILD_TARGET;
  const server = spawn(process.execPath, ['node_modules/astro/astro.js', 'dev', '--host', '127.0.0.1', '--port', String(port)], { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.resume(); server.stderr.resume();
  try {
    const origin = 'http://127.0.0.1:' + port;
    for (let attempt = 0; attempt < 100; attempt++) {
      assert.equal(server.exitCode, null);
      try { if ((await fetch(origin)).ok) break; } catch { /* Owned dev server is starting. */ }
      if (attempt === 99) throw new Error('Private media dev test server did not start'); await delay(100);
    }
    const file = resolve(directory, 'private-photo.png').replaceAll('\\', '/');
    for (const suffix of ['', '?raw', '?raw&import', '?url&import']) {
      const response = await fetch(origin + '/@fs/' + file + suffix);
      assert.ok(response.status >= 400, `${suffix}: ${response.status}`); assert.equal((await response.text()).includes('PRIVATE_IMAGE_MARKER'), false);
    }
  } finally {
    if (server.exitCode === null) { server.kill(); await once(server, 'exit'); }
    await rm(directory, { recursive: true, force: true });
  }
});
