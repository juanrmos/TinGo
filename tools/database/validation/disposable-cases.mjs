// Called only in the networkless Node sidecar created by tests/postgres/validate.py.
import assert from 'node:assert/strict';
import { Client } from 'pg';
import { runner, PG_MIGRATE_LOCK_ID } from 'node-pg-migrate';
import { cp, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { applyMigrations, runnerOptions } from '../migrate.mjs';
import { migrationsDir, normalize, root, verifyArtifacts } from '../verify.mjs';
import { runRoleCases } from './role-cases.mjs';

if (process.env.TINGO_DISPOSABLE_TEST !== '1') throw new Error('Disposable sidecar marker required');

const connect = async (database = 'tingo_schema_validation') => {
  const client = new Client({ host: '127.0.0.1', port: 5432, user: 'postgres', database, connectionTimeoutMillis: 5000 });
  await client.connect();
  await client.query("SET statement_timeout = '10s'; SET lock_timeout = '3s'");
  return client;
};
const sqlState = (state) => (error) => error.code === state || (error.cause && sqlState(state)(error.cause));
const history = async (client) => (await client.query('SELECT name FROM tingo_meta.pgmigrations ORDER BY id')).rows;
const signature = async (client) => (await client.query(`
  SELECT 'column' AS kind, c.relname || '.' || a.attname AS identity,
    format_type(a.atttypid,a.atttypmod) || ':' || a.attnotnull::text || ':' ||
    coalesce(pg_get_expr(d.adbin,d.adrelid),'') AS definition
  FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
  LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum
  WHERE n.nspname IN ('public','tingo_review') AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped
  UNION ALL SELECT 'constraint', c.relname || '.' || x.conname, pg_get_constraintdef(x.oid)
  FROM pg_constraint x JOIN pg_class c ON c.oid=x.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','tingo_review')
  UNION ALL SELECT 'index', indexname, indexdef FROM pg_indexes WHERE schemaname IN ('public','tingo_review')
  UNION ALL SELECT 'function', n.nspname || '.' || p.proname, pg_get_functiondef(p.oid)
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','tingo_identity','tingo_review','tingo_public')
  UNION ALL SELECT 'trigger', c.relname || '.' || t.tgname, pg_get_triggerdef(t.oid)
  FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname IN ('public','tingo_review') AND NOT t.tgisinternal
  ORDER BY kind, identity;
`)).rows.map((row) => ({ ...row, definition: normalize(row.definition) }));

const main = await connect();
const databases = [];
const opened = [];
const passed = [];
const scratch = async (label) => {
  const name = `tingo_${label}_${randomUUID().replaceAll('-', '')}`;
  // Identifier is generated locally, restricted to this disposable server.
  assert.match(name, /^tingo_[a-z]+_[0-9a-f]{32}$/);
  await main.query(`CREATE DATABASE "${name}"`);
  databases.push(name);
  const client = await connect(name);
  opened.push(client);
  return client;
};

try {
  const manifest = await verifyArtifacts();
  assert.equal((await main.query("SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='public'")).rows[0].n, 0);
  assert.equal((await applyMigrations(main)).length, manifest.migrations.length);
  assert.deepEqual((await history(main)).map(({ name }) => name), manifest.migrations.map(({ file }) => file.slice(0, -4)));
  passed.push('M01 clean install records all ordered migration versions');
  const before = await signature(main);
  assert.deepEqual(await applyMigrations(main), []);
  assert.equal((await main.query('SELECT count(*)::int AS n FROM roles')).rows[0].n, 3);
  passed.push('M02 repeated up is a no-op without duplicate seeds or history');

  const stage = await scratch('staged');
  assert.equal((await applyMigrations(stage, { count: 1 })).length, 1);
  const sentinel = randomUUID();
  await stage.query('INSERT INTO places(id) VALUES($1)', [sentinel]);
  const [legacyActor, legacyRequest, legacyCategory, legacyRevision, legacyItem] = Array.from({ length: 5 }, () => randomUUID());
  await stage.query("INSERT INTO accounts(id,email,password_hash,role_code) VALUES($1,$2,'synthetic-only','operator')", [legacyActor,`${legacyActor}@example.invalid`]);
  await stage.query('INSERT INTO change_requests(id,author_id) VALUES($1,$2)', [legacyRequest,legacyActor]);
  await stage.query('INSERT INTO categories(id) VALUES($1)', [legacyCategory]);
  await stage.query("INSERT INTO place_revisions(id,place_id,change_request_id,base_head_version,action) VALUES($1,$2,$3,0,'upsert')", [legacyRevision,sentinel,legacyRequest]);
  await stage.query("INSERT INTO place_revision_payloads(id,place_id,category_id,kind,latitude,longitude) VALUES($1,$2,$3,'lodging',-9.295,-75.995)", [legacyRevision,sentinel,legacyCategory]);
  await stage.query("INSERT INTO price_items(id,place_revision_id,kind) VALUES($1,$2,'room')", [legacyItem,legacyRevision]);
  assert.equal((await applyMigrations(stage)).length, manifest.migrations.length - 1);
  assert.deepEqual(await signature(stage), before);
  assert.equal((await stage.query('SELECT count(*)::int AS n FROM places WHERE id=$1', [sentinel])).rows[0].n, 1);
  assert.equal((await stage.query("SELECT place_id FROM tingo_review.logical_ids WHERE kind='price_items' AND id=$1", [legacyItem])).rows[0].place_id,sentinel);
  passed.push('M03 staged upgrade preserves an existing identity and reaches the clean-install schema');

  const snapshot = await scratch('snapshot');
  await snapshot.query(await readFile(resolve(root, 'docs/data-platform/schema.proposed.sql'), 'utf8'));
  assert.deepEqual(await signature(snapshot), before);
  passed.push('M04 migrated schema matches the review snapshot including constraints indexes functions and triggers');

  const injected = await mkdtemp('/tmp/tingo-migration-failure-');
  await cp(migrationsDir, injected, { recursive: true });
  const probeVersion=Number(manifest.migrations.at(-1).file.split('_')[0])+1;
  await writeFile(resolve(injected, `${probeVersion}_probe.sql`), '-- Up Migration\nCREATE TABLE migration_failure_probe(id integer);\n');
  await writeFile(resolve(injected, `${probeVersion+1}_failure.sql`), '-- Up Migration\nSELECT missing_column FROM migration_failure_probe;\n');
  await assert.rejects(runner(runnerOptions(main, injected)), sqlState('42703'));
  assert.equal((await main.query("SELECT to_regclass('public.migration_failure_probe') AS name")).rows[0].name, null);
  assert.equal((await history(main)).length, manifest.migrations.length);
  passed.push('M05 a later failure rolls back both pending migrations and their history entries');

  await assert.rejects(runner({ ...runnerOptions(main), direction: 'down', count: 1 }), sqlState('0A000'));
  assert.equal((await history(main)).length, manifest.migrations.length);
  assert.deepEqual(await signature(main), before);
  passed.push('M06 destructive down is refused without schema or history loss');

  const holder = await connect();
  opened.push(holder);
  await holder.query('SELECT pg_advisory_lock($1)', [PG_MIGRATE_LOCK_ID]);
  try {
    await assert.rejects(applyMigrations(main), /Another migration is already running/);
  } finally {
    await holder.query('SELECT pg_advisory_unlock($1)', [PG_MIGRATE_LOCK_ID]);
  }
  assert.deepEqual(await applyMigrations(main), []);
  passed.push('M07 concurrent migration lock is refused and a later retry succeeds');

  const original = (await history(main))[0].name;
  await main.query("UPDATE tingo_meta.pgmigrations SET name='unknown_release_version' WHERE name=$1", [original]);
  try {
    await assert.rejects(applyMigrations(main), /not a prefix/);
  } finally {
    await main.query("UPDATE tingo_meta.pgmigrations SET name=$1 WHERE name='unknown_release_version'", [original]);
  }
  passed.push('M08 unknown database history is rejected before applying SQL');
  const roleCases = await runRoleCases(main);
  console.log(JSON.stringify({ passed, roleCases, versions: (await history(main)).map(({ name }) => name), nodeVersion: process.version }));
} finally {
  for (const client of opened.reverse()) await client.end();
  for (const name of databases.reverse()) await main.query(`DROP DATABASE "${name}"`);
  await main.end();
}
