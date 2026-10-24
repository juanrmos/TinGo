// Explicit integration suite: cached Docker image only; disposable owned container.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from 'pg';
import { dockerClient } from '../../scripts/development/database.mjs';
import { POSTGRES_IMAGE } from '../../scripts/development/config.mjs';
import { developmentCatalog, importDevelopmentCatalog } from '../../scripts/development/catalog.mjs';
import { applyMigrations } from '../../tools/database/migrate.mjs';
import { provisionRoles, grantRuntimeAccess } from '../../tools/database/roles.mjs';
import { createPublicStore } from '../../src/infrastructure/postgres/public-store.ts';

test('local catalog bootstrap is atomic, repeatable, public through restricted grants and preserves accounts/edits', { timeout: 90000 }, async () => {
  const docker = dockerClient();
  const endpoint = JSON.parse(await docker(['context', 'inspect', '--format', '{{json .Endpoints.docker.Host}}']));
  assert.match(endpoint, /^(npipe:\/\/|unix:\/\/)/);
  const name = 'tingo-local-catalog-test-' + randomUUID(), password = randomUUID();
  const id = await docker(['create', '--pull', 'never', '--name', name,
    '--label', 'dev.tingo.purpose=local-catalog-test', '--publish', '127.0.0.1::5432',
    '--env', 'POSTGRES_DB=tingo_catalog_test', '--env', 'POSTGRES_PASSWORD=' + password,
    '--env', 'PGDATA=/tmp/pgdata', '--tmpfs', '/tmp:rw,size=192m', '--memory', '384m', POSTGRES_IMAGE]);
  assert.match(id, /^[0-9a-f]{64}$/);
  let migration, runtime;
  try {
    await docker(['start', id]);
    const inspect = JSON.parse(await docker(['inspect', id]))[0];
    const port = Number(inspect.NetworkSettings.Ports['5432/tcp'][0].HostPort);
    const connect = async () => {
      const client = new Client({ host: '127.0.0.1', port, database: 'tingo_catalog_test', user: 'postgres', password, connectionTimeoutMillis: 1500 });
      try { await client.connect(); return client; } catch { await client.end().catch(() => {}); return null; }
    };
    for (let attempt = 0; attempt < 60 && !migration; attempt++) { migration = await connect(); if (!migration) await delay(250); }
    assert.ok(migration, 'Disposable PostgreSQL became ready');
    await provisionRoles(migration, 'tingo_catalog_test');
    await migration.query('SET ROLE tingo_migrator');
    await applyMigrations(migration);
    await grantRuntimeAccess(migration);
    const admin = randomUUID();
    await migration.query("INSERT INTO accounts(id,email,password_hash,role_code,password_change_required) VALUES($1,'admin@example.invalid','synthetic-unchanged-hash','administrator',true)", [admin]);
    const before = (await migration.query('SELECT * FROM accounts')).rows;
    const catalog = await developmentCatalog(process.cwd());
    const invalid = structuredClone(catalog);
    invalid.places[1].snapshot.root.latitude = 91;
    await assert.rejects(importDevelopmentCatalog(migration, invalid, 'admin@example.invalid'));
    assert.equal((await migration.query('SELECT count(*)::int AS n FROM places')).rows[0].n, 0);
    assert.equal((await migration.query('SELECT count(*)::int AS n FROM categories')).rows[0].n, 0);
    assert.equal(await importDevelopmentCatalog(migration, catalog, 'admin@example.invalid'), 'imported');
    assert.deepEqual((await migration.query('SELECT * FROM accounts')).rows, before);
    runtime = await connect();
    await runtime.query('SET ROLE tingo_runtime');
    const store = createPublicStore(runtime), projection = await store.catalog();
    assert.equal(projection.places.length, 5);
    assert.equal(projection.categories.length, 2);
    assert.deepEqual(new Set(projection.places.map((p) => p.id)), new Set(catalog.places.map((p) => p.publicId)));
    assert.ok(projection.details.every((p) => p.arrivalLatitude === null && p.verifiedAt === null));
    for (const detail of projection.details) assert.ok(await store.media(detail.images[0].id));
    await assert.rejects(runtime.query('SELECT * FROM accounts'), (error) => error.code === '42501');
    await assert.rejects(importDevelopmentCatalog(runtime, catalog, 'admin@example.invalid'), (error) => error.code === '42501');
    await migration.query("UPDATE place_translations SET name='Preserved local edit' WHERE place_revision_id=(SELECT live_revision_id FROM places WHERE id=$1) AND locale='es'", [catalog.places[0].id]);
    assert.equal(await importDevelopmentCatalog(migration, catalog, 'admin@example.invalid'), 'already_imported');
    assert.equal((await store.catalog()).places.find((p) => p.id === 'sample-01').name, 'Preserved local edit');
    assert.equal((await migration.query('SELECT count(*)::int AS n FROM audit_events')).rows[0].n, 1);
    assert.equal((await migration.query('SELECT revision::text FROM catalog_state')).rows[0].revision, '1');
  } finally {
    await runtime?.end(); await migration?.end();
    const owned = JSON.parse(await docker(['inspect', id]))[0];
    assert.equal(owned.Config.Labels['dev.tingo.purpose'], 'local-catalog-test');
    assert.equal(owned.Name, '/' + name);
    await docker(['rm', '--force', id]);
  }
});
