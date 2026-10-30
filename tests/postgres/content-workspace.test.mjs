// Disposable PostgreSQL + actual built Node server + native Chromium browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { mkdir, readdir } from 'node:fs/promises';
import sharp from 'sharp';
import { resolve } from 'node:path';
import { createServer } from 'node:net';
import { Client } from 'pg';
import { dockerClient } from '../../scripts/development/database.mjs';
import { POSTGRES_IMAGE } from '../../scripts/development/config.mjs';
import { developmentCatalog, importDevelopmentCatalog, prepareDevelopmentMedia } from '../../scripts/development/catalog.mjs';
import { applyMigrations } from '../../tools/database/migrate.mjs';
import { provisionRoles, grantRuntimeAccess } from '../../tools/database/roles.mjs';
import { createIdentityService } from '../../src/application/identity/identity-service.ts';
import { createPostgresIdentityStore } from '../../src/infrastructure/postgres/identity-store.ts';
import { createAccountService } from '../../src/application/identity/account-service.ts';
import { createPostgresAccountStore } from '../../src/infrastructure/postgres/account-store.ts';
import { createCatalogWorkspaceService } from '../../src/application/catalog/workspace-service.ts';
import { createPostgresWorkspaceStore } from '../../src/infrastructure/postgres/workspace-store.ts';
import { createPostgresMediaStore } from '../../src/infrastructure/postgres/media-store.ts';
import { identitySecurity } from '../../src/infrastructure/security/identity-security.mjs';
import { ownerBusinessCases } from './owner-business-cases.mjs';
import { dashboardCases } from './dashboard-cases.mjs';
import { removalManifestCases } from './removal-manifest-cases.mjs';
import { managementDirectoryCases } from './management-directory-cases.mjs';
import { publicSubtypeCases } from './public-subtypes-cases.mjs';

test('real catalog workspace guards private reads and preserves approval through HTTP/browser editing', { timeout: process.env.TINGO_CATALOG_PERFORMANCE === '1' ? 300000 : 180000 }, async () => {
  const docker = dockerClient();
  assert.match(JSON.parse(await docker(['context', 'inspect', '--format', '{{json .Endpoints.docker.Host}}'])), /^(npipe:\/\/|unix:\/\/)/);
  const name = 'tingo-content-workspace-test-' + randomUUID(), password = randomUUID(), database = 'tingo_content_test';
  const id = await docker(['create', '--pull', 'never', '--name', name, '--label', 'dev.tingo.purpose=content-workspace-test',
    '--publish', '127.0.0.1::5432', '--env', 'POSTGRES_DB=' + database, '--env', 'POSTGRES_PASSWORD=' + password,
    '--env', 'PGDATA=/tmp/pgdata', '--tmpfs', '/tmp:rw,size=192m', '--memory', '384m', POSTGRES_IMAGE]);
  assert.match(id, /^[0-9a-f]{64}$/);
  let migration, runtime, server, browser;
  try {
    await docker(['start', id]);
    const info = JSON.parse(await docker(['inspect', id]))[0], port = Number(info.NetworkSettings.Ports['5432/tcp'][0].HostPort);
    const connection = { host: '127.0.0.1', port, database, user: 'postgres', password, connectionTimeoutMillis: 1500 };
    for (let attempt = 0; attempt < 60 && !migration; attempt++) {
      const client = new Client(connection);
      try { await client.connect(); migration = client; } catch { await client.end().catch(() => {}); await delay(250); }
    }
    assert.ok(migration);
    await provisionRoles(migration, database);
    await migration.query("CREATE ROLE tingo_content_runtime LOGIN PASSWORD 'disposable-local-only' IN ROLE tingo_runtime");
    await migration.query('SET ROLE tingo_migrator'); await applyMigrations(migration); await grantRuntimeAccess(migration);
    runtime = new Client({ ...connection, user: 'tingo_content_runtime', password: 'disposable-local-only' }); await runtime.connect();
    const bootstrap = createIdentityService(createPostgresIdentityStore(migration), identitySecurity);
    const initial = await bootstrap.bootstrapAdministrator('admin@catalog.example.invalid');
    const identity = createIdentityService(createPostgresIdentityStore(runtime), identitySecurity);
    const logged = await identity.login('admin@catalog.example.invalid', initial.temporaryPassword);
    const synthetic = 'Synthetic catalog password 2026!';
    const admin = await identity.changeOwnPassword(logged.token, initial.temporaryPassword, synthetic);
    const accounts = createAccountService(createPostgresAccountStore(runtime), identitySecurity);
    const tokens = { administrator: admin.token };
    for (const role of ['operator', 'business_owner']) {
      const email = `${role}@catalog.example.invalid`, created = await accounts.createAccount(admin.token, email, role);
      const login = await identity.login(email, created.temporaryPassword);
      tokens[role] = (await identity.changeOwnPassword(login.token, created.temporaryPassword, synthetic)).token;
    }
    const removalFixture = await removalManifestCases({ migration, runtime, tokens });
    await importDevelopmentCatalog(migration, await developmentCatalog(process.cwd()), 'admin@catalog.example.invalid');
    await dashboardCases({ migration, runtime, tokens });
    await managementDirectoryCases({ migration, runtime, tokens });
    const workspace = createCatalogWorkspaceService(createPostgresWorkspaceStore(runtime), identitySecurity);
    const before = await workspace.catalog(tokens.operator, '');
    assert.equal(before.places.length, 5); assert.equal(before.categories.length, 2);
    assert.equal((await workspace.catalog(tokens.operator, 'Shushupe')).places.length, 1);
    assert.equal((await workspace.catalog(tokens.operator, '%')).places.length, 0);
    const idleBefore = (await migration.query('SELECT last_seen_at FROM sessions WHERE token_digest=$1', [identitySecurity.sessionDigest(tokens.operator)])).rows[0];
    await workspace.catalog(tokens.operator, '');
    assert.deepEqual((await migration.query('SELECT last_seen_at FROM sessions WHERE token_digest=$1', [identitySecurity.sessionDigest(tokens.operator)])).rows[0], idleBefore);
    const shushupe = before.places.find((p) => p.publicId === 'hotel-shushupe');
    assert.equal(shushupe.kind, 'lodging'); assert.ok(shushupe.categoryName); assert.ok(!Number.isNaN(Date.parse(shushupe.updatedAt)));
    assert.ok(before.categories.every((c) => !Number.isNaN(Date.parse(c.updatedAt))));
    const live = await workspace.live(tokens.operator, 'place', shushupe.entityId);
    assert.equal(live.snapshot.price_items.length, 4); assert.equal(live.snapshot.price_quotes.length, 4);
    await assert.rejects(workspace.catalog(tokens.business_owner, ''), (e) => e.code === 'forbidden');
    await assert.rejects(runtime.query('SELECT * FROM media_asset_payloads'), (e) => e.code === '42501');
    await assert.rejects(runtime.query('SELECT tingo_review.catalog_reader($1)', [identitySecurity.sessionDigest(tokens.operator)]), (e) => e.code === '42501');
    const source = await workspace.source(tokens.operator, 'https://example.invalid/catalog-reference', 'Synthetic reference');
    assert.equal((await workspace.source(tokens.operator, source.url, source.title)).id, source.id);
    const encoded = JSON.stringify(await workspace.catalog(tokens.operator, ''));
    assert.equal(encoded.includes('storage_key'), false); assert.equal(encoded.includes('rights_evidence'), false);
    const directory = resolve('.cache/content-workspace-integration'); await mkdir(directory, { recursive: true });
    const mediaRoot = await prepareDevelopmentMedia(process.cwd(), directory);
    const socket = createServer(); socket.listen(0, '127.0.0.1'); await once(socket, 'listening');
    const webPort = socket.address().port; await new Promise((resolve) => socket.close(resolve));
    const origin = 'http://127.0.0.1:' + webPort;
    server = spawn(process.execPath, ['.cache/connected-dist/server/entry.mjs'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: {
      ...process.env, HOST: '127.0.0.1', PORT: String(webPort), TINGO_ORIGIN: origin, TINGO_AUTH_ENABLED: '1', TINGO_AUTH_SECRET: randomBytes(32).toString('base64url'),
      TINGO_DATABASE_URL: `postgresql://tingo_content_runtime:disposable-local-only@127.0.0.1:${port}/${database}`,
      TINGO_DATABASE_NAME: database, TINGO_MEDIA_ROOT: mediaRoot, TINGO_POOL_MAX: '2'
    } });
    let logs = ''; server.stdout.on('data', (v) => { logs += v; }); server.stderr.on('data', (v) => { logs += v; });
    for (let attempt = 0; attempt < 100; attempt++) {
      if (server.exitCode !== null) throw new Error('Disposable built server exited');
      try { if ((await fetch(origin + '/health')).ok) break; } catch { /* Wait for this owned server. */ }
      if (attempt === 99) throw new Error('Disposable built server readiness timed out'); await delay(100);
    }
    const removalStatus = await fetch(origin + '/api/v1/admin/removals/' + removalFixture.id + '/', { headers: { Cookie: '__Host-tingo_session=' + tokens.administrator } });
    assert.equal(removalStatus.status, 200); assert.equal(removalStatus.headers.get('Cache-Control'), 'no-store');
    const removalBody = await removalStatus.json(); assert.equal(removalBody.removal.state, 'complete'); assert.equal(JSON.stringify(removalBody).includes('SECRET'), false);
    assert.equal((await fetch(origin + '/api/v1/admin/removals/' + removalFixture.id + '/', { headers: { Cookie: '__Host-tingo_session=' + tokens.operator } })).status, 403);
    if (process.env.TINGO_CATALOG_PERFORMANCE === '1') {
      browser = spawn('python', ['tests/performance/catalog-workspace.py', '--origin', origin],
        { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      let measurements = ''; browser.stdout.on('data', (value) => { measurements += value; }); browser.stderr.on('data', (value) => { measurements += value; });
      const [measurementCode] = await once(browser, 'exit'); assert.equal(measurementCode, 0, measurements); process.stdout.write(measurements + '\n');
    }
    browser = spawn('python', ['tests/browser/admin-dashboard-browser.py', '--origin', origin], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let dashboardOutput = ''; browser.stdout.on('data', (v) => { dashboardOutput += v; }); browser.stderr.on('data', (v) => { dashboardOutput += v; });
    const [dashboardCode] = await once(browser, 'exit'); assert.equal(dashboardCode, 0, dashboardOutput); process.stdout.write(dashboardOutput);
    browser = spawn('python', ['tests/browser/management-directory-browser.py', '--origin', origin], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let directoryOutput = ''; browser.stdout.on('data', (v) => { directoryOutput += v; }); browser.stderr.on('data', (v) => { directoryOutput += v; });
    const [directoryCode] = await once(browser, 'exit'); assert.equal(directoryCode, 0, directoryOutput); process.stdout.write(directoryOutput);
    const moment = (await migration.query("SELECT to_char(clock_timestamp()-interval '1 minute','YYYY-MM-DD\"T\"HH24:MI') AS moment,current_date::text AS day")).rows[0];
    browser = spawn('python', ['tests/browser/content-management-browser.py', '--origin', origin, '--verified-at', moment.moment, '--checked-on', moment.day], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = ''; browser.stdout.on('data', (v) => { output += v; }); browser.stderr.on('data', (v) => { output += v; });
    const [code] = await once(browser, 'exit'); assert.equal(code, 0, output); process.stdout.write(output);
    const photo = resolve(directory, 'synthetic-upload.jpg');
    await sharp({ create: { width: 800, height: 1200, channels: 3, background: '#276543' } })
      .withMetadata({ orientation: 6, exif: { IFD0: { Artist: 'PRIVATE_CAMERA_AUTHOR', ImageDescription: 'PRIVATE_GPS_REFERENCE' } } }).jpeg().toFile(photo);
    browser = spawn('python', ['tests/browser/media-management-browser.py', '--origin', origin, '--verified-at', moment.moment, '--checked-on', moment.day, '--photo', photo],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    output = ''; browser.stdout.on('data', (v) => { output += v; }); browser.stderr.on('data', (v) => { output += v; });
    const [mediaCode] = await once(browser, 'exit'); assert.equal(mediaCode, 0, output); process.stdout.write(output);
    const upload = (await migration.query("SELECT u.media_id,u.credit,u.rights_evidence,p.storage_key,p.rights_status FROM tingo_review.media_uploads u JOIN public.media_asset_payloads p ON p.id=u.media_id WHERE p.credit='Synthetic uploaded photo'")).rows[0];
    assert.ok(upload); assert.equal(upload.credit, null); assert.equal(upload.rights_evidence, null); assert.equal(upload.rights_status, 'rejected');
    const derivative = await sharp(resolve(mediaRoot, upload.storage_key)).metadata(); assert.equal(derivative.exif, undefined); assert.equal(derivative.icc, undefined);
    assert.equal((await readdir(resolve(mediaRoot, 'uploads', upload.media_id))).length, 1);
    await assert.rejects(runtime.query('SELECT * FROM tingo_review.media_uploads'), (e) => e.code === '42501');
    await assert.rejects(runtime.query('SELECT tingo_review.media_upload_projection($1)', [upload.media_id]), (e) => e.code === '42501');
    const otherAccount = await accounts.createAccount(admin.token, 'other-operator@catalog.example.invalid', 'operator');
    const otherLogin = await identity.login('other-operator@catalog.example.invalid', otherAccount.temporaryPassword);
    const other = await identity.changeOwnPassword(otherLogin.token, otherAccount.temporaryPassword, synthetic);
    const media = createPostgresMediaStore(runtime), otherDigest = identitySecurity.sessionDigest(other.token);
    const operatorDigest = identitySecurity.sessionDigest(tokens.operator), adminDigest = identitySecurity.sessionDigest(admin.token);
    const privateId = randomUUID(), evidence = { credit: 'Private second operator image', sourceUrl: null, licenseUrl: null, rightsEvidence: 'Synthetic isolated evidence' };
    await media.reserve(otherDigest, privateId, evidence, randomUUID());
    await assert.rejects(media.read(operatorDigest, privateId), (e) => e.code === 'not_found');
    await assert.rejects(media.read(otherDigest, upload.media_id), (e) => e.code === 'not_found');
    assert.equal((await media.list(otherDigest, '')).uploads.length, 1);
    assert.equal((await media.read(adminDigest, privateId)).credit, evidence.credit);
    await assert.rejects(media.finish(operatorDigest, privateId, '1', 'uploads/' + privateId + '/' + 'a'.repeat(64) + '.webp', 800, 600, 'a'.repeat(64), randomUUID()), (e) => e.code === 'not_found');
    for (let index = 1; index < 100; index++) await media.reserve(otherDigest, randomUUID(), evidence, randomUUID());
    await assert.rejects(media.reserve(otherDigest, randomUUID(), evidence, randomUUID()), (e) => e.code === 'quota_exceeded');
    assert.equal((await media.list(otherDigest, '')).uploads.length, 100);
    assert.equal((await media.reserve(otherDigest, privateId, evidence, randomUUID())).id, privateId);
    process.stdout.write('PostgreSQL media checks passed: cross-operator privacy, administrator lookup, creator-only finalization, runtime grant isolation and 100-reservation quota with idempotent recovery.\n');
    const after = await workspace.catalog(tokens.administrator, '');
    assert.ok(after.requests.some((r) => r.state === 'approved'));
    const otherOwner = await accounts.createAccount(admin.token, 'other-owner@catalog.example.invalid', 'business_owner');
    const otherOwnerLogin = await identity.login('other-owner@catalog.example.invalid', otherOwner.temporaryPassword);
    await identity.changeOwnPassword(otherOwnerLogin.token, otherOwner.temporaryPassword, synthetic);
    await ownerBusinessCases({ migration, runtime, identity, tokens, browserCheck: async () => {
      browser = spawn('python', ['tests/browser/owner-businesses-browser.py', '--origin', origin],
        { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      let output = ''; browser.stdout.on('data', (v) => { output += v; }); browser.stderr.on('data', (v) => { output += v; });
      const [code] = await once(browser, 'exit'); assert.equal(code, 0, output); process.stdout.write(output);
      browser = spawn('python', ['tests/browser/price-reports-browser.py', '--origin', origin],
        { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      output = ''; browser.stdout.on('data', (v) => { output += v; }); browser.stderr.on('data', (v) => { output += v; });
      const [reportCode] = await once(browser, 'exit'); assert.equal(reportCode, 0, output); process.stdout.write(output);
    } });
    await publicSubtypeCases({ runtime, workspace, token: tokens.administrator, origin });
  } finally {
    if (browser && browser.exitCode === null) { browser.kill(); await once(browser, 'exit'); }
    if (server && server.exitCode === null) { server.kill(); await once(server, 'exit'); }
    await runtime?.end(); await migration?.end();
    const owned = JSON.parse(await docker(['inspect', id]))[0];
    assert.equal(owned.Config.Labels['dev.tingo.purpose'], 'content-workspace-test'); assert.equal(owned.Name, '/' + name);
    await docker(['rm', '--force', id]);
  }
});
