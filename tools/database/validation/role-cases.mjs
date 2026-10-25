// Synthetic permission checks, invoked only by the disposable sidecar suite.
import assert from 'node:assert/strict';
import { Client } from 'pg';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve } from 'node:path';
import { root, verifyArtifacts } from '../verify.mjs';
import { applyMigrations } from '../migrate.mjs';
import { assumeMigrationRole, grantRuntimeAccess, provisionRoles } from '../roles.mjs';
import { runIdentityCases } from './identity-cases.mjs';

const execute = promisify(execFile);
const denied = (operation) => assert.rejects(operation, (error) => error.code === '42501');

export async function runRoleCases(admin) {
  if (process.env.TINGO_DISPOSABLE_TEST !== '1') throw new Error('Disposable sidecar marker required');
  const migrationCount=(await verifyArtifacts()).migrations.length;
  const suffix = randomUUID().replaceAll('-', '');
  const database = `tingo_permissions_${suffix}`;
  const migrationLogin = `tingo_migration_${suffix}`;
  const runtimeLogin = `tingo_runtime_${suffix}`;
  const outsiderLogin = `tingo_outsider_${suffix}`;
  const opened = [];
  const createdLogins = [];
  const passed = [];
  let groupsCreated = false;
  let identityCases;
  const connect = async (user) => {
    const client = new Client({ host: '127.0.0.1', port: 5432, user, database, connectionTimeoutMillis: 5000 });
    opened.push(client);
    await client.connect();
    await client.query("SET statement_timeout = '10s'; SET lock_timeout = '3s'");
    return client;
  };
  const cli = (user, action) => execute(process.execPath, [resolve(root, 'tools/database/migrate.mjs'), action], {
    env: { ...process.env, TINGO_MIGRATION_DATABASE: database,
      TINGO_MIGRATION_DATABASE_URL: `postgresql://${user}@127.0.0.1:5432/${database}` },
    timeout: 15000,
  });

  await admin.query(`CREATE DATABASE ${database}`);
  try {
    const bootstrap = await connect('postgres');
    await assert.rejects(provisionRoles(bootstrap, database + '_wrong'), /differs from/);
    assert.equal((await admin.query("SELECT count(*)::int AS n FROM pg_roles WHERE rolname IN ('tingo_migrator','tingo_runtime')")).rows[0].n, 0);
    passed.push('R01 wrong expected database refuses bootstrap before creating roles');

    await bootstrap.query('CREATE TABLE public.existing_content(id integer)');
    await assert.rejects(provisionRoles(bootstrap, database), /empty dedicated/);
    assert.equal((await bootstrap.query("SELECT count(*)::int AS n FROM pg_roles WHERE rolname='tingo_migrator'")).rows[0].n, 0);
    await bootstrap.query('DROP TABLE public.existing_content');
    passed.push('R02 nonempty database is refused without partial role creation');

    await provisionRoles(bootstrap, database);
    groupsCreated = true;
    const attributes = (await admin.query(`SELECT rolname, rolcanlogin, rolsuper, rolcreatedb,
      rolcreaterole, rolreplication, rolbypassrls FROM pg_roles
      WHERE rolname IN ('tingo_migrator','tingo_runtime') ORDER BY rolname`)).rows;
    assert.equal(attributes.length, 2);
    for (const { rolname, ...flags } of attributes) assert.ok(Object.values(flags).every((flag) => flag === false), rolname);
    assert.equal((await admin.query(`SELECT count(*)::int AS n FROM pg_auth_members
      WHERE member IN (SELECT oid FROM pg_roles WHERE rolname IN ('tingo_migrator','tingo_runtime'))`)).rows[0].n, 0);
    passed.push('R03 bootstrap creates separate NOLOGIN groups without cluster privileges or parent roles');

    await assert.rejects(provisionRoles(bootstrap, database), /unused TinGO role names/);
    passed.push('R04 existing role names refuse rebootstrap without adoption');
    await assert.rejects(assumeMigrationRole(bootstrap), /cluster administration/);
    passed.push('R05 superuser session is rejected by migration identity check');

    for (const login of [migrationLogin, runtimeLogin, outsiderLogin]) {
      // Generated identifiers and password-free trust exist only inside this
      // fresh networkless test container; no real credentials are provisioned.
      await admin.query(`CREATE ROLE ${login} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`);
      createdLogins.push(login);
    }
    await admin.query(`GRANT tingo_migrator TO ${migrationLogin}`);
    await admin.query(`GRANT tingo_runtime TO ${runtimeLogin}`);
    const migrator = await connect(migrationLogin);
    await assumeMigrationRole(migrator);
    assert.equal((await applyMigrations(migrator)).length, migrationCount);
    await grantRuntimeAccess(migrator);
    assert.deepEqual(await applyMigrations(migrator), []);
    const owned = (await migrator.query(`SELECT schemaname, tablename, tableowner FROM pg_tables
      WHERE schemaname IN ('public','tingo_meta')`)).rows;
    assert.equal(owned.length, 49);
    assert.ok(owned.every(({ tableowner }) => tableowner === 'tingo_migrator'));
    assert.equal((await migrator.query(`SELECT count(*)::int AS n FROM pg_proc
      WHERE pronamespace='public'::regnamespace AND proowner <> 'tingo_migrator'::regrole`)).rows[0].n, 0);
    passed.push('R06 non-superuser migration creates all 48 tables and history as migration group and repeats safely');

    const runtime = await connect(runtimeLogin);
    assert.equal((await runtime.query('SELECT count(*)::int AS n FROM public.locales')).rows[0].n, 2);
    assert.equal((await runtime.query('SELECT count(*)::int AS n FROM public.roles')).rows[0].n, 3);
    for (const { tablename } of owned.filter(({ schemaname, tablename }) => schemaname === 'public' && !['locales','roles'].includes(tablename))) {
      await denied(runtime.query(`SELECT * FROM public.${tablename} LIMIT 1`));
    }
    await denied(connect(outsiderLogin));
    passed.push('R07 runtime can read only reference tables and unrelated login cannot connect');

    for (const sql of [
      'CREATE TABLE public.permission_escape(id integer)',
      'CREATE SCHEMA permission_escape',
      'CREATE TEMP TABLE permission_escape(id integer)',
      'ALTER TABLE public.locales ADD COLUMN permission_escape text',
      'DROP TABLE public.audit_events',
      "CREATE FUNCTION public.permission_escape() RETURNS integer LANGUAGE sql AS 'SELECT 1'",
    ]) await denied(runtime.query(sql));
    passed.push('R08 runtime cannot create schema table temporary table or function or alter/drop tables');

    identityCases = await runIdentityCases({ bootstrap, migrator, runtime, database, migrationLogin, runtimeLogin });

    const [actor, request, category, revision, audit] = Array.from({ length: 5 }, () => randomUUID());
    await migrator.query(`INSERT INTO accounts(id,email,password_hash,role_code) VALUES($1,$2,'synthetic-only','administrator')`, [actor, `${actor}@example.invalid`]);
    await migrator.query(`INSERT INTO change_requests(id,author_id,state,submitted_version,submitted_by,submitted_at)
      VALUES($1,$2,'submitted',1,$2,now())`, [request, actor]);
    await migrator.query('INSERT INTO categories(id) VALUES($1)', [category]);
    await migrator.query(`INSERT INTO category_revisions(id,category_id,change_request_id,base_head_version,action)
      VALUES($1,$2,$3,0,'upsert')`, [revision, category, request]);
    await migrator.query("INSERT INTO category_revision_payloads(id,icon_key) VALUES($1,'synthetic')", [revision]);
    await migrator.query("INSERT INTO category_translations(category_revision_id,locale,name) VALUES($1,'en','Frozen synthetic category')", [revision]);
    await migrator.query(`INSERT INTO audit_events(id,actor_id,action,resource_type,resource_id)
      VALUES($1,$2,'catalog.edit','request',$3)`, [audit, actor, request]);
    for (const sql of [
      `INSERT INTO audit_events(id,action,resource_type,resource_id) VALUES('${randomUUID()}','account.bootstrap','account','${actor}')`,
      `UPDATE audit_events SET action='account.change' WHERE id='${audit}'`,
      `DELETE FROM audit_events WHERE id='${audit}'`, 'TRUNCATE audit_events',
    ]) await denied(runtime.query(sql));
    passed.push('R09 runtime cannot forge update delete or truncate audit events');

    for (const sql of [
      `UPDATE change_requests SET version=version+1 WHERE id='${request}'`,
      `UPDATE category_revisions SET action='withdraw',base_head_version=1 WHERE id='${revision}'`,
      `UPDATE category_revision_payloads SET icon_key='tampered' WHERE id='${revision}'`,
      `UPDATE category_translations SET name='tampered' WHERE category_revision_id='${revision}'`,
      `DELETE FROM category_revision_payloads WHERE id='${revision}'`,
      `INSERT INTO category_translations(category_revision_id,locale,name) VALUES('${revision}','es','Tampered')`,
    ]) await denied(runtime.query(sql));
    passed.push('R10 submitted request revision payload and translation writes are denied on populated frozen fixture');

    for (const { tablename } of owned.filter(({ schemaname }) => schemaname === 'public')) {
      const { rows: [rights] } = await runtime.query(`SELECT
        has_table_privilege(current_user,$1,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN') AS table_write,
        has_any_column_privilege(current_user,$1,'INSERT,UPDATE,REFERENCES') AS column_write`, [`public.${tablename}`]);
      assert.deepEqual(rights, { table_write: false, column_write: false }, tablename);
    }
    passed.push('R11 no table or column write privilege on any of the 48 tables');

    for (const sql of ['SELECT * FROM tingo_meta.pgmigrations',
      "UPDATE tingo_meta.pgmigrations SET name='tampered'", 'DELETE FROM tingo_meta.pgmigrations',
      'TRUNCATE tingo_meta.pgmigrations']) await denied(runtime.query(sql));
    passed.push('R12 runtime cannot read mutate or truncate migration history');

    for (const sql of ['SET ROLE tingo_migrator', 'CREATE ROLE tingo_permission_escape',
      `ALTER ROLE ${runtimeLogin} SUPERUSER`, 'ALTER TABLE category_revision_payloads DISABLE TRIGGER ALL',
      "SET session_replication_role='replica'", 'GRANT tingo_migrator TO tingo_runtime',
      'GRANT SELECT ON accounts TO tingo_runtime']) await denied(runtime.query(sql));
    await assert.rejects(assumeMigrationRole(runtime), (error) => error.code === '42501');
    passed.push('R13 runtime cannot escalate roles grant private access disable guards or assume migrator');

    await migrator.query(`CREATE TABLE public.future_table(id integer);
      CREATE SEQUENCE public.future_sequence;
      CREATE FUNCTION public.future_function() RETURNS integer LANGUAGE sql AS 'SELECT 1'`);
    await denied(runtime.query('SELECT * FROM public.future_table'));
    await denied(runtime.query("SELECT nextval('public.future_sequence')"));
    await denied(runtime.query('SELECT public.future_function()'));
    assert.equal((await runtime.query("SELECT has_function_privilege(current_user,'public.future_function()','EXECUTE') AS allowed")).rows[0].allowed, false);
    await denied(runtime.query('SELECT public.guard_revision_payload()'));
    passed.push('R14 future tables sequences functions and existing guard functions deny runtime access by default');

    assert.deepEqual(JSON.parse((await cli(migrationLogin, 'up')).stdout), { applied: [] });
    assert.equal(JSON.parse((await cli(migrationLogin, 'status')).stdout).applied.length, migrationCount);
    await assert.rejects(cli(runtimeLogin, 'up'), (error) => /Migration failed \(42501\)/.test(error.stderr));
    await assert.rejects(cli('postgres', 'up'), (error) => /must not have cluster administration/.test(error.stderr));
    passed.push('R15 actual CLI supports restricted migrator status/up and refuses runtime and superuser');

    assert.equal((await migrator.query('SELECT state FROM change_requests WHERE id=$1', [request])).rows[0].state, 'submitted');
    assert.equal((await migrator.query('SELECT icon_key FROM category_revision_payloads WHERE id=$1', [revision])).rows[0].icon_key, 'synthetic');
    assert.equal((await migrator.query('SELECT name FROM category_translations WHERE category_revision_id=$1', [revision])).rows[0].name, 'Frozen synthetic category');
    assert.equal((await migrator.query('SELECT action FROM audit_events WHERE id=$1', [audit])).rows[0].action, 'catalog.edit');
    assert.equal((await migrator.query('SELECT count(*)::int AS n FROM tingo_meta.pgmigrations')).rows[0].n, migrationCount);
    passed.push('R16 frozen data audit and migration history survive all denied operations unchanged');
  } finally {
    for (const client of opened.reverse()) await client.end();
    await admin.query(`DROP DATABASE ${database}`);
    for (const login of createdLogins.reverse()) await admin.query(`DROP ROLE ${login}`);
    if (groupsCreated) await admin.query('DROP ROLE tingo_runtime, tingo_migrator');
  }
  return { passed, identityCases, databaseRemoved: true, rolesRemoved: true };
}
