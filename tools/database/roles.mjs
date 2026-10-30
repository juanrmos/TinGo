import { Client } from 'pg';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const migrationRole = 'tingo_migrator';
export const runtimeRole = 'tingo_runtime';
const identifier = (value) => '"' + value.replaceAll('"', '""') + '"';

export async function checkDatabase(client, expectedDatabase) {
  if (!expectedDatabase) throw new Error('An explicit expected database is required');
  const { rows: [database] } = await client.query('SELECT current_database() AS name');
  if (database.name !== expectedDatabase) throw new Error('Connected database differs from the explicit expected database');
}

// Administrative, one-time bootstrap for a new dedicated database only. Cluster
// roles are deliberately not schema migrations and no login/password is created.
export async function provisionRoles(client, expectedDatabase) {
  await checkDatabase(client, expectedDatabase);
  await client.query('BEGIN');
  try {
    const { rows: [existing] } = await client.query(`
      SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ($1, $2)) AS roles,
        EXISTS(SELECT 1 FROM pg_namespace WHERE nspname NOT IN ('public', 'information_schema')
          AND nspname !~ '^pg_') OR
        EXISTS(SELECT 1 FROM pg_class WHERE relnamespace = 'public'::regnamespace) OR
        EXISTS(SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace) OR
        EXISTS(SELECT 1 FROM pg_type WHERE typnamespace = 'public'::regnamespace) AS objects
    `, [migrationRole, runtimeRole]);
    if (existing.roles || existing.objects) {
      throw new Error('Bootstrap requires an empty dedicated database and unused TinGO role names');
    }
    for (const role of [migrationRole, runtimeRole]) {
      await client.query(`CREATE ROLE ${role} NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`);
    }
    const database = identifier(expectedDatabase);
    await client.query(`REVOKE ALL ON DATABASE ${database} FROM PUBLIC`);
    await client.query(`GRANT CONNECT ON DATABASE ${database} TO ${migrationRole}, ${runtimeRole}`);
    await client.query(`GRANT CREATE ON DATABASE ${database} TO ${migrationRole}`);
    await client.query(`ALTER SCHEMA public OWNER TO ${migrationRole}`);
    await client.query('REVOKE ALL ON SCHEMA public FROM PUBLIC');
    await client.query(`GRANT USAGE ON SCHEMA public TO ${runtimeRole}`);
    // Function EXECUTE is public by default. A schema-scoped REVOKE cannot undo
    // that global default; set it for the actual object-creating role instead.
    await client.query(`ALTER DEFAULT PRIVILEGES FOR ROLE ${migrationRole} REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC`);
    await client.query(`ALTER DEFAULT PRIVILEGES FOR ROLE ${migrationRole} REVOKE ALL ON TABLES FROM PUBLIC`);
    await client.query(`ALTER DEFAULT PRIVILEGES FOR ROLE ${migrationRole} REVOKE ALL ON SEQUENCES FROM PUBLIC`);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

// Run before the CLI creates any objects: inherited membership alone would make
// the login (rather than the migration group) own them and use its own defaults.
export async function assumeMigrationRole(client) {
  const { rows: [login] } = await client.query(`
    SELECT rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls AS privileged
    FROM pg_roles WHERE rolname = session_user
  `);
  if (!login || login.privileged) throw new Error('Migration login must not have cluster administration privileges');
  await client.query(`SET ROLE ${migrationRole}`);
  const { rows: [role] } = await client.query(`
    SELECT rolcanlogin OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls AS unsafe,
      EXISTS(SELECT 1 FROM pg_auth_members WHERE member = pg_roles.oid) AS memberships
    FROM pg_roles WHERE rolname = current_user
  `);
  if (role.unsafe || role.memberships) throw new Error('Migration group must be unprivileged, NOLOGIN and have no parent roles');
}

export async function grantRuntimeAccess(client) {
  const { rows: [identity] } = await client.query('SELECT current_user AS name');
  if (identity.name !== migrationRole) throw new Error('Runtime grants require the effective migration role');
  // No broad DML or raw private reads. Grant only tested server entry points;
  // offline bootstrap and internal hash-bearing context helpers stay private.
  await client.query('GRANT USAGE ON SCHEMA public TO tingo_runtime');
  await client.query('GRANT SELECT ON public.locales, public.roles TO tingo_runtime');
  await client.query('GRANT USAGE ON SCHEMA tingo_identity TO tingo_runtime');
  await client.query(`GRANT EXECUTE ON FUNCTION
    tingo_identity.login_credential(text),
    tingo_identity.session_credential(text),
    tingo_identity.open_session(uuid,text,bigint,text,text),
    tingo_identity.session_principal(text,boolean),
    tingo_identity.revoke_session(text),
    tingo_identity.reauthenticate_session(text,text,bigint),
    tingo_identity.change_own_password(text,text,bigint,text,text,uuid),
    tingo_identity.managed_account(text,uuid),
    tingo_identity.create_account(text,uuid,text,text,text,uuid),
    tingo_identity.reset_account_password(text,uuid,bigint,text,uuid),
    tingo_identity.change_account_access(text,uuid,bigint,text,text,uuid)
    TO tingo_runtime`);
  await client.query('GRANT USAGE ON SCHEMA tingo_review TO tingo_runtime');
  await client.query(`GRANT EXECUTE ON FUNCTION
    tingo_review.create_business(text,uuid,text,uuid),
    tingo_review.create_request(text,uuid,uuid),
    tingo_review.read_request(text,uuid),
    tingo_review.save_ownership(text,uuid,bigint,jsonb,uuid),
    tingo_review.submit_ownership(text,uuid,bigint,uuid),
    tingo_review.decide_ownership(text,uuid,bigint,text,text,uuid)
    TO tingo_runtime`);
  await client.query(`GRANT EXECUTE ON FUNCTION
    tingo_review.read_content(text,uuid),
    tingo_review.save_content(text,uuid,bigint,jsonb,uuid),
    tingo_review.submit_content(text,uuid,bigint,uuid),
    tingo_review.decide_content(text,uuid,bigint,text,text,uuid),
    tingo_review.save_content_titled(text,uuid,bigint,jsonb,text,uuid),
    tingo_review.decide_content_noted(text,uuid,bigint,text,text,text,uuid),
    tingo_review.discard_content(text,uuid,bigint,uuid)
    TO tingo_runtime`);
  await client.query(`GRANT EXECUTE ON FUNCTION tingo_review.workspace_catalog(text,text),
    tingo_review.live_content(text,text,uuid),tingo_review.register_source(text,uuid,text,text,uuid) TO tingo_runtime`);
  await client.query(`GRANT EXECUTE ON FUNCTION tingo_review.reserve_media_upload(text,uuid,text,text,text,text,uuid),
    tingo_review.read_media_upload(text,uuid),tingo_review.list_media_uploads(text,text),
    tingo_review.finish_media_upload(text,uuid,bigint,text,integer,integer,text,uuid),
    tingo_review.decide_media_upload(text,uuid,bigint,text,boolean,text,uuid) TO tingo_runtime`);
  await client.query('GRANT USAGE ON SCHEMA tingo_public TO tingo_runtime');
  await client.query('GRANT EXECUTE ON FUNCTION tingo_review.owner_businesses(text,uuid) TO tingo_runtime');
  await client.query(`GRANT EXECUTE ON FUNCTION tingo_review.owner_price_context(text,text),
    tingo_review.create_price_report(text,uuid,uuid,uuid,uuid,bigint,text,uuid),
    tingo_review.list_price_reports(text,boolean,text,uuid),
    tingo_review.review_price_report(text,uuid,uuid,bigint,text,uuid,uuid) TO tingo_runtime`);
  await client.query('GRANT EXECUTE ON FUNCTION tingo_public.catalog(), tingo_public.media(uuid) TO tingo_runtime');
  await client.query(`GRANT EXECUTE ON FUNCTION tingo_public.record_page_view(text,text),
    tingo_review.dashboard_catalog(text),tingo_review.dashboard_metrics(text,date,date) TO tingo_runtime`);
  await client.query(`GRANT EXECUTE ON FUNCTION tingo_review.removal_status(text,uuid),
    tingo_review.removal_restore_matches(jsonb),tingo_review.removal_runtime_available() TO tingo_runtime`);
  await client.query('GRANT USAGE ON SCHEMA tingo_http TO tingo_runtime');
  await client.query('GRANT EXECUTE ON FUNCTION tingo_identity.list_accounts(text,text,text,text,uuid), tingo_review.ownership_directory(text,text,text,text,uuid) TO tingo_runtime');
  await client.query('GRANT EXECUTE ON FUNCTION tingo_http.begin_attempt(uuid,text,text), tingo_http.finish_attempt(uuid,boolean) TO tingo_runtime');
}

async function main() {
  if (process.argv.length !== 3 || process.argv[2] !== 'bootstrap') {
    throw new Error('Usage: node tools/database/roles.mjs bootstrap');
  }
  const connectionString = process.env.TINGO_BOOTSTRAP_DATABASE_URL;
  const expectedDatabase = process.env.TINGO_BOOTSTRAP_DATABASE;
  if (!connectionString || !expectedDatabase) throw new Error('Set TINGO_BOOTSTRAP_DATABASE_URL and TINGO_BOOTSTRAP_DATABASE explicitly');
  const client = new Client({ connectionString, connectionTimeoutMillis: 5000, application_name: 'tingo_role_bootstrap' });
  try {
    await client.connect();
    await client.query("SET lock_timeout = '5s'; SET statement_timeout = '30s'");
    await provisionRoles(client, expectedDatabase);
    console.log('Provisioned migration/runtime NOLOGIN groups; no login credentials or application accounts created.');
  } finally {
    await client.end();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.code ? `Role bootstrap failed (${error.code}); see database/README.md.` : error.message);
    process.exitCode = 1;
  });
}
