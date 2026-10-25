import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { request as httpsRequest } from 'node:https';
import sharp from 'sharp';
import { Client } from 'pg';
import { POSTGRES_IMAGE } from '../../scripts/development/config.mjs';
import { provisionRoles, grantRuntimeAccess } from '../../tools/database/roles.mjs';
import { applyMigrations } from '../../tools/database/migrate.mjs';
import { createIdentityService } from '../../src/application/identity/identity-service.ts';
import { createPostgresIdentityStore } from '../../src/infrastructure/postgres/identity-store.ts';
import { identitySecurity } from '../../src/infrastructure/security/identity-security.mjs';
import { exportRemovalManifest } from '../../tools/database/removal-manifest.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const context = process.env.TINGO_DOCKER_CONTEXT || 'desktop-linux';
function runDocker(args, input) {
  return new Promise((accept, reject) => {
    const child = spawn('docker', ['--context', context, ...args], { cwd: root, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    const output = [], errors = [];
    const timer = setTimeout(() => { child.kill(); reject(new Error('Owned Docker operation timed out')); }, 600000);
    child.stdout.on('data', (chunk) => output.push(chunk)); child.stderr.on('data', (chunk) => errors.push(chunk));
    child.on('error', (error) => { clearTimeout(timer); reject(error); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) reject(new Error(args[0] === 'build'
        ? Buffer.concat([...output, ...errors]).toString() : `Docker ${args[0]} failed; private output withheld`));
      else accept(Buffer.concat(output));
    });
    child.stdin.on('error', () => {}); child.stdin.end(input);
  });
}
const docker = async (...args) => (await runDocker(args)).toString().trim();

test('connected Linux image runs restricted PostgreSQL auth, TLS ingress and native media under runtime restrictions', { timeout: 720000 }, async (t) => {
  assert.match(JSON.parse(await docker('context', 'inspect', '--format', '{{json .Endpoints.docker.Host}}')), /^(npipe:\/\/|unix:\/\/)/);
  const evidence = join(root, '.cache', 'connected-container-review'); await mkdir(evidence, { recursive: true });
  const fixture = await mkdtemp(join(evidence, 'fixture-'));
  t.after(() => rm(fixture, { recursive: true, force: true }));
  const openssl = process.env.TINGO_TEST_OPENSSL || (existsSync('C:/Program Files/Git/usr/bin/openssl.exe') ? 'C:/Program Files/Git/usr/bin/openssl.exe' : 'openssl');
  const generated = spawnSync(openssl, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-subj', '/CN=localhost', '-addext', 'subjectAltName=IP:127.0.0.1', '-keyout', join(fixture, 'key.pem'), '-out', join(fixture, 'cert.pem')], { timeout: 15000 });
  assert.equal(generated.status, 0, 'Existing OpenSSL is required for the loopback TLS fixture');
  const wrongCa = spawnSync(openssl, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-subj', '/CN=unrelated-test-ca', '-keyout', join(fixture, 'wrong-key.pem'), '-out', join(fixture, 'wrong-ca.pem')], { timeout: 15000 });
  assert.equal(wrongCa.status, 0);
  await copyFile(join(root, 'tests/container/fixtures/https-proxy.mjs'), join(fixture, 'https-proxy.mjs'));
  await writeFile(join(fixture, 'postgres-tls.sh'),
    (await readFile(join(root, 'tests/container/fixtures/postgres-tls.sh'), 'utf8')).replaceAll('\r\n', '\n'));
  await copyFile(join(root, 'tests/container/fixtures/runtime-security.mjs'), join(fixture, 'runtime-security.mjs'));
  await copyFile(join(root, 'tests/container/fixtures/runtime-storage.mjs'), join(fixture, 'runtime-storage.mjs'));
  await writeFile(join(fixture, 'auth-secret'), 'A'.repeat(43) + '\n');
  const database = 'tingo_connected_test', password = randomUUID();
  await writeFile(join(fixture, 'database-url'), `postgresql://tingo_connected_runtime:disposable-local-only@127.0.0.1:5432/${database}\n`);
  const certificate = await readFile(join(fixture, 'cert.pem'), 'utf8');
  const db = await docker('create', '--pull', 'never', '--name', 'tingo-connected-db-' + randomUUID(),
    '--label', 'dev.tingo.purpose=connected-container-test', '--publish', '127.0.0.1::5432', '--publish', '127.0.0.1::8443',
    '--env', 'POSTGRES_DB=' + database, '--env', 'POSTGRES_PASSWORD=' + password, '--env', 'PGDATA=/tmp/pgdata',
    '--mount', `type=bind,source=${fixture},target=/run/tingo-test,readonly`,
    '--mount', `type=bind,source=${join(fixture, 'postgres-tls.sh')},target=/docker-entrypoint-initdb.d/01-test-tls.sh,readonly`,
    '--tmpfs', '/tmp:rw,size=192m', '--memory', '384m', POSTGRES_IMAGE);
  assert.match(db, /^[0-9a-f]{64}$/);
  let app, migration, runtime, proxy, mediaVolume, ledgerVolume;
  try {
    await docker('start', db);
    const ports = JSON.parse(await docker('inspect', db, '--format', '{{json .NetworkSettings.Ports}}'));
    const dbPort = Number(ports['5432/tcp'][0].HostPort), tlsPort = Number(ports['8443/tcp'][0].HostPort);
    for (const binding of Object.values(ports).flat()) assert.equal(binding.HostIp, '127.0.0.1');
    const origin = `https://127.0.0.1:${tlsPort}`;
    const connection = { host: '127.0.0.1', port: dbPort, database, user: 'postgres', password, connectionTimeoutMillis: 1000,
      ssl: { ca: certificate, rejectUnauthorized: true } };
    for (let attempt = 0; attempt < 60 && !migration; attempt++) {
      const client = new Client(connection);
      try { await client.connect(); migration = client; } catch { await client.end().catch(() => {}); await delay(200); }
    }
    assert.ok(migration);
    await provisionRoles(migration, database);
    await migration.query("CREATE ROLE tingo_connected_runtime LOGIN PASSWORD 'disposable-local-only' IN ROLE tingo_runtime");
    await migration.query('SET ROLE tingo_migrator'); await applyMigrations(migration); await grantRuntimeAccess(migration);
    await exportRemovalManifest(migration, join(fixture, 'independent'), true);
    const { datasetId } = JSON.parse(await readFile(join(fixture, 'independent/ledger.json'), 'utf8'));
    const initial = await createIdentityService(createPostgresIdentityStore(migration), identitySecurity).bootstrapAdministrator('admin@connected.example.invalid');
    runtime = new Client({ ...connection, user: 'tingo_connected_runtime', password: 'disposable-local-only' }); await runtime.connect();
    const identity = createIdentityService(createPostgresIdentityStore(runtime), identitySecurity);
    const signed = await identity.login('admin@connected.example.invalid', initial.temporaryPassword);
    const loginPassword = 'Synthetic connected container password 2026!';
    await identity.changeOwnPassword(signed.token, initial.temporaryPassword, loginPassword);
    await runtime.end(); runtime = undefined;
    const image = 'tingo-connected-test:' + Date.now();
    console.log('Building connected image with a reserved loopback origin.');
    await docker('build', '--platform', 'linux/amd64', '--file', 'Dockerfile.connected', '--build-arg', 'PUBLIC_SITE_URL=' + origin,
      '--build-arg', 'SOURCE_REVISION=local-working-tree', '-t', image, '.');
    mediaVolume = await docker('volume', 'create', '--label', 'dev.tingo.purpose=connected-container-test', 'tingo-test-media-' + randomUUID());
    ledgerVolume = await docker('volume', 'create', '--label', 'dev.tingo.purpose=connected-container-test', 'tingo-test-ledger-' + randomUUID());
    const storageMounts = (readonlyMedia = false) => [
      '--mount', `type=volume,source=${mediaVolume},target=/var/lib/tingo/media${readonlyMedia ? ',readonly' : ''}`,
      '--mount', `type=volume,source=${ledgerVolume},target=/var/lib/tingo/removals,readonly`];
    await docker('run', '--rm', '--user', '0:0', '--network', 'none', '--entrypoint', 'node',
      '--mount', `type=volume,source=${mediaVolume},target=/var/lib/tingo/media`,
      '--mount', `type=volume,source=${ledgerVolume},target=/var/lib/tingo/removals`,
      '--mount', `type=bind,source=${fixture},target=/run/tingo-test,readonly`,
      '--env', 'TINGO_STORAGE_DATASET_ID=' + datasetId, image, '/run/tingo-test/runtime-storage.mjs', 'provision');
    const appArgs = ['run', '--detach', '--read-only', '--network', 'container:' + db,
      '--tmpfs', '/tmp:rw,noexec,nosuid,size=64m', ...storageMounts(),
      '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges=true', '--memory', '512m', '--cpus', '1', '--pids-limit', '96',
      '--log-driver', 'local', '--log-opt', 'max-size=5m', '--log-opt', 'max-file=2', '--stop-timeout', '45',
      '--mount', `type=bind,source=${fixture},target=/run/tingo-test,readonly`,
      '--env', 'TINGO_ORIGIN=' + origin, '--env', 'TINGO_TRUSTED_PROXY_IP=127.0.0.1',
      '--env', 'TINGO_DATABASE_NAME=' + database,
      '--env', 'TINGO_DATABASE_URL_FILE=/run/tingo-test/database-url', '--env', 'TINGO_DATABASE_CA_FILE=/run/tingo-test/cert.pem',
      '--env', 'TINGO_STORAGE_DATASET_ID=' + datasetId, '--env', 'TINGO_REMOVAL_MANIFEST_DIR=/var/lib/tingo/removals',
      '--env', 'TINGO_AUTH_ENABLED=1', '--env', 'TINGO_AUTH_SECRET_FILE=/run/tingo-test/auth-secret', image];
    app = await docker(...appArgs);
    assert.match(app, /^[0-9a-f]{64}$/);
    for (let attempt = 0; attempt < 80; attempt++) {
      const state = JSON.parse(await docker('inspect', app, '--format', '{{json .State}}'));
      assert.equal(state.Running, true, 'Connected image exited before readiness');
      if (state.Health?.Status === 'healthy') break;
      assert.ok(attempt < 79, 'Connected process did not become live'); await delay(250);
    }
    await t.test('runtime inventory, non-root identity and read-only restrictions', async () => {
      assert.equal(await docker('exec', app, 'id', '-u'), '1000');
      const inventory = JSON.parse(await docker('exec', app, 'node', '--input-type=module', '-e',
        "import {existsSync,writeFileSync} from 'node:fs'; let readonly=false; try {writeFileSync('/app/forbidden','x')} catch(e){readonly=e.code==='EROFS'||e.code==='EACCES'}; writeFileSync('/var/lib/tingo/media/private-sentinel','private'); console.log(JSON.stringify({readonly,omitted:['.git','.env','public','tools','database','src/data','node_modules/@types/pg','.cache/connected-dist/client/images','.cache/connected-dist/client/node-transport.json'].every(p=>!existsSync(p)),worker:existsSync('scripts/media/process-image.mjs')}))"));
      assert.deepEqual(inventory, { readonly: true, omitted: true, worker: true });
      const config = JSON.parse(await docker('image', 'inspect', image, '--format', '{{json .Config}}'));
      assert.equal(config.User, '1000:1000'); assert.equal(config.StopSignal, 'SIGTERM');
      assert.ok(!config.Env.some((value) => /^(?:PUBLIC_SITE_URL|TINGO_DATABASE_URL|TINGO_AUTH_SECRET)=/.test(value)));
      const deployed = JSON.parse(await docker('inspect', app, '--format', '{{json .Config.Env}}'));
      assert.ok(!deployed.some((value) => /^(?:TINGO_DATABASE_URL|TINGO_AUTH_SECRET)=/.test(value)));
    });
    await t.test('Linux Sharp child decoder is packaged and strips synthetic metadata', async () => {
      const input = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#175e42' } })
        .withMetadata({ exif: { IFD0: { Artist: 'Synthetic private metadata' } } }).jpeg().toBuffer();
      const output = await runDocker(['exec', '-i', app, 'node', 'scripts/media/process-image.mjs', 'image/jpeg', 'jpg'], input);
      const separator = output.indexOf(10), dimensions = JSON.parse(output.subarray(0, separator));
      const metadata = await sharp(output.subarray(separator + 1)).metadata();
      assert.deepEqual(dimensions, { width: 800, height: 600 }); assert.equal(metadata.format, 'webp');
      assert.equal(metadata.exif, undefined); assert.equal(metadata.icc, undefined);
    });
    proxy = spawn('docker', ['--context', context, 'exec', app, 'node', '/run/tingo-test/https-proxy.mjs'], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let logs = ''; proxy.stdout.on('data', (chunk) => { logs += chunk; }); proxy.stderr.on('data', (chunk) => { logs += chunk; });
    await new Promise((accept, reject) => {
      const timer = setTimeout(() => reject(new Error('TLS fixture did not start')), 10000);
      proxy.once('exit', () => { clearTimeout(timer); reject(new Error('TLS fixture exited')); });
      proxy.stdout.on('data', () => { if (logs.includes('TLS fixture ready')) { clearTimeout(timer); accept(); } });
    });
    const cert = await readFile(join(fixture, 'cert.pem'));
    const get = (path) => new Promise((accept, reject) => {
      httpsRequest(origin + path, { ca: cert, agent: false }, (res) => {
        const chunks = []; res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => accept({ status: res.statusCode, text: Buffer.concat(chunks).toString() }));
      }).on('error', reject).end();
    });
    await t.test('checked TLS ingress reaches restricted database readiness and hides private files', async () => {
      assert.equal((await get('/health')).status, 308);
      const health = await get('/health/'); assert.equal(health.status, 200); assert.equal(JSON.parse(health.text).status, 'ready');
      assert.equal((await get('/api/v1/auth/session/')).status, 401);
      assert.equal((await get('/manifest.webmanifest')).status, 200);
      for (const path of ['/private-sentinel', '/.env', '/src/config/server.ts', '/node-transport.json']) assert.equal((await get(path)).status, 404);
    });
    await t.test('database TLS is verified and wrong CA/hostname and non-TLS connections are refused', async () => {
      await migration.query('RESET ROLE');
      const encrypted = await migration.query("SELECT ssl FROM pg_stat_ssl s JOIN pg_stat_activity a USING(pid) WHERE a.usename='tingo_connected_runtime'");
      assert.ok(encrypted.rows.length > 0); assert.ok(encrypted.rows.every((row) => row.ssl === true));
      const verification = await docker('exec', app, 'node', '/run/tingo-test/runtime-security.mjs');
      assert.match(verification, /checks pass/);
    });
    await t.test('actual Linux Argon2/PostgreSQL login works in Chromium over the TLS fixture', async () => {
      const browser = spawn('python', ['tests/browser/trusted-ingress-browser.py', '--origin', origin], { cwd: root,
        windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env,
          TINGO_TEST_LOGIN_EMAIL: 'admin@connected.example.invalid', TINGO_TEST_LOGIN_PASSWORD: loginPassword } });
      let output = ''; browser.stdout.on('data', (chunk) => { output += chunk; }); browser.stderr.on('data', (chunk) => { output += chunk; });
      const timer = setTimeout(() => browser.kill(), 45000);
      const [code] = await once(browser, 'exit'); clearTimeout(timer);
      assert.equal(code, 0, output); process.stdout.write(output);
      await copyFile(join(root, '.cache/ingress-review/browser-report.json'), join(evidence, 'browser-report.json'));
    });
    await t.test('database outage denies readiness while liveness remains true; availability recovers', async () => {
      await migration.query('RESET ROLE');
      await migration.query('ALTER ROLE tingo_connected_runtime NOLOGIN');
      await migration.query("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename='tingo_connected_runtime'");
      const unavailable = await get('/health/');
      assert.equal(unavailable.status, 503);
      assert.equal(JSON.parse(unavailable.text).error.code, 'temporarily_unavailable');
      assert.equal(await docker('exec', app, 'node', 'scripts/server-health.mjs'), '');
      await migration.query('ALTER ROLE tingo_connected_runtime LOGIN');
      assert.equal((await get('/health/')).status, 200);
    });
    await t.test('private named volumes survive application replacement; ledger is read-only and unsafe mounts fail preflight', async () => {
      await docker('exec', app, 'node', '/run/tingo-test/runtime-storage.mjs', 'write');
      for (const [action, readonly] of [['readonly-denial', true], ['symlink-denial', false]]) {
        await docker('run', '--rm', '--read-only', '--network', 'none', '--cap-drop', 'ALL',
          '--security-opt', 'no-new-privileges=true', '--tmpfs', '/tmp:rw,noexec,nosuid,size=16m',
          ...storageMounts(readonly), '--mount', `type=bind,source=${fixture},target=/run/tingo-test,readonly`,
          '--env', 'TINGO_STORAGE_DATASET_ID=' + datasetId, '--entrypoint', 'node', image,
          '/run/tingo-test/runtime-storage.mjs', action);
      }
      if (proxy && proxy.exitCode === null) proxy.kill();
      await docker('stop', '--time', '45', app); await docker('rm', app); app = undefined;
      app = await docker(...appArgs);
      for (let attempt = 0; attempt < 80; attempt++) {
        const state = JSON.parse(await docker('inspect', app, '--format', '{{json .State}}'));
        assert.equal(state.Running, true, 'Replacement failed storage preflight');
        if (state.Health?.Status === 'healthy') break;
        assert.ok(attempt < 79, 'Replacement did not become live'); await delay(250);
      }
      await docker('exec', app, 'node', '/run/tingo-test/runtime-storage.mjs', 'verify');
      assert.equal(await docker('exec', app, 'node', 'scripts/server-health.mjs'), '');
    });
    const imageId = await docker('image', 'inspect', image, '--format', '{{.Id}}');
    await writeFile(join(evidence, 'report.json'), JSON.stringify({ image, imageId, origin,
      user: '1000:1000', readOnlyRoot: true, privateMedia: 'owned disposable named volume',
      storagePreflight: true, replacementPersistence: true, independentReadOnlyLedger: true,
      database: 'disposable restricted runtime', authenticatedBrowser: true,
      nativeSharp: true, databaseOutageRecovery: true, runtimeSecretFiles: true, databaseTls: true,
      healthcheck: 'TCP liveness; readiness through checked /health/' }, null, 2));
    console.log(`Connected image retained: ${image}; ${imageId}`);
  } finally {
    if (proxy && proxy.exitCode === null) proxy.kill();
    if (app) { await docker('stop', '--time', '45', app); await docker('rm', app); }
    if (mediaVolume) await docker('volume', 'rm', mediaVolume);
    if (ledgerVolume) await docker('volume', 'rm', ledgerVolume);
    await runtime?.end(); await migration?.end();
    await docker('stop', '--time', '5', db); await docker('rm', db);
  }
});
