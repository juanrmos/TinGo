import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile, chmod } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from 'pg';
import { developmentCatalog, importDevelopmentCatalog, prepareDevelopmentMedia } from './catalog.mjs';
import { POSTGRES_IMAGE, DATABASE, ADMIN_EMAIL, resourceNames, createDevelopmentState, validateDevelopmentState,
  assertOwnedResource, databaseUrl } from './config.mjs';

export function dockerClient(context = process.env.TINGO_DEV_DOCKER_CONTEXT ?? (process.platform === 'win32' ? 'desktop-linux' : 'default')) {
  return async function docker(args, { optional = false } = {}) {
    const result = await new Promise((resolve, reject) => {
      const command = args[0] === 'context' && args[1] === 'inspect' ? [...args.slice(0, 2), context, ...args.slice(2)] : args;
      const child = spawn('docker', ['--context', context, ...command], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      let output = '';
      const deadline = setTimeout(() => { child.kill(); reject(new Error('Docker did not respond within 30 seconds. Check Docker Desktop.')); }, 30000);
      child.stdout.on('data', (chunk) => { output += chunk; });
      // Docker inspect can contain credentials; never forward its output/errors to logs.
      child.stderr.resume();
      child.on('error', () => { clearTimeout(deadline); reject(new Error('Docker is required for npm start. Install/start Docker or use npm run dev:public.')); });
      child.on('close', (code) => { clearTimeout(deadline); resolve({ code, output }); });
    });
    if (result.code !== 0) {
      if (optional) return null;
      throw new Error(`Docker ${args[0]} failed. Check Docker Desktop and the local development runbook.`);
    }
    return result.output.trim();
  };
}
const labels = (names, state) => ['--label', 'dev.tingo.purpose=local-development', '--label', `dev.tingo.workspace=${names.workspace}`,
  '--label', `dev.tingo.instance=${state.instanceId}`];
async function privateWrite(path, value, exclusive = false) {
  await writeFile(path, value, { encoding: 'utf8', mode: 0o600, flag: exclusive ? 'wx' : 'w' });
  if (process.platform !== 'win32') await chmod(path, 0o600);
}
async function localState(root, instance) {
  const directory = join(root, '.cache', 'local-development', instance);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  if (process.platform === 'win32') {
    const run = promisify(execFile);
    const identity = await run('whoami', ['/user', '/fo', 'csv', '/nh'], { windowsHide: true, timeout: 5000 });
    const sid = identity.stdout.match(/S-1-(?:\d+-)*\d+/)?.[0];
    if (!sid) throw new Error('Unable to protect local credentials for the current Windows user.');
    await run('icacls', [directory, '/inheritance:r', '/grant:r', `*${sid}:(OI)(CI)F`], { windowsHide: true, timeout: 5000 });
  } else await chmod(directory, 0o700);
  const path = join(directory, 'state.json');
  let state;
  try { state = validateDevelopmentState(JSON.parse(await readFile(path, 'utf8'))); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    state = createDevelopmentState();
    await privateWrite(path, JSON.stringify(state, null, 2) + '\n', true);
  }
  return { directory, path, state };
}
async function ensureDatabaseContainer(root, instance, docker) {
  const local = await localState(root, instance), names = resourceNames(root, instance), { state } = local;
  const endpoint = await docker(['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}']);
  if (!/^(npipe|unix):\/\//.test(endpoint)) throw new Error('Managed development requires a local Docker endpoint. Remote Docker contexts are refused.');
  const image = await docker(['image', 'inspect', POSTGRES_IMAGE, '--format', '{{.Id}}'], { optional: true });
  if (!image) throw new Error(`Required local image is missing: ${POSTGRES_IMAGE}. No image was downloaded. Install it explicitly, then rerun npm start.`);
  let inspected = await docker(['container', 'inspect', names.container], { optional: true });
  if (!inspected) {
    const volume = await docker(['volume', 'inspect', names.volume], { optional: true });
    if (volume) assertOwnedResource(JSON.parse(volume)[0], names, state);
    else await docker(['volume', 'create', ...labels(names, state), names.volume]);
    const passwordFile = join(local.directory, 'postgres-password');
    await privateWrite(passwordFile, state.postgresPassword);
    await docker(['create', '--pull', 'never', '--name', names.container, ...labels(names, state),
      '--publish', '127.0.0.1::5432', '--read-only', '--tmpfs', '/tmp:rw,nosuid,size=32m',
      '--tmpfs', '/var/run/postgresql:rw,nosuid,size=16m', '--mount', `type=volume,source=${names.volume},target=/var/lib/postgresql`,
      '--mount', `type=bind,source=${passwordFile},target=/run/tingo-postgres-password,readonly`,
      '--env', `POSTGRES_DB=${DATABASE}`, '--env', 'POSTGRES_USER=tingo_local_bootstrap',
      '--env', 'POSTGRES_PASSWORD_FILE=/run/tingo-postgres-password', POSTGRES_IMAGE]);
    inspected = await docker(['container', 'inspect', names.container]);
  }
  let container = JSON.parse(inspected)[0];
  assertOwnedResource(container, names, state);
  const bindings = container.HostConfig.PortBindings;
  if (!bindings || Object.keys(bindings).length !== 1 || bindings['5432/tcp']?.length !== 1 || bindings['5432/tcp'][0].HostIp !== '127.0.0.1') {
    throw new Error('The managed database must expose only PostgreSQL on loopback. Refusing to start it.');
  }
  if (container.Image !== image || !container.Mounts.some((mount) => mount.Type === 'volume' && mount.Name === names.volume && mount.Destination === '/var/lib/postgresql')) {
    throw new Error('Local database image or data volume differs from this instance. Refusing to change it.');
  }
  if (!container.State.Running) {
    await docker(['start', names.container]); container = JSON.parse(await docker(['container', 'inspect', names.container]))[0];
  }
  const ports = container.NetworkSettings.Ports?.['5432/tcp'];
  if (!ports || ports.length !== 1 || ports[0].HostIp !== '127.0.0.1' || !/^\d+$/.test(ports[0].HostPort)) throw new Error('The local database must publish PostgreSQL only on loopback.');
  return { ...local, names, port: ports[0].HostPort };
}
async function connect(connectionString) {
  const client = new Client({ connectionString, connectionTimeoutMillis: 1000, application_name: 'tingo_local_development' });
  try { await client.connect(); return client; }
  catch { await client.end().catch(() => {}); return null; }
}
export async function prepareLocalDatabase(root, instance = 'default', docker = dockerClient()) {
  let tooling;
  try {
    tooling = await Promise.all([import('../../tools/database/roles.mjs'), import('../../tools/database/migrate.mjs'),
      import('../../src/application/identity/identity-service.ts'), import('../../src/infrastructure/postgres/identity-store.ts'),
      import('../../src/infrastructure/security/identity-security.mjs')]);
  } catch { throw new Error('Install the locked database tools first: npm ci --prefix tools/database --ignore-scripts.'); }
  const [{ provisionRoles, assumeMigrationRole, grantRuntimeAccess, checkDatabase }, { applyMigrations },
    { createIdentityService }, { createPostgresIdentityStore }, { identitySecurity }] = tooling;
  const local = await ensureDatabaseContainer(root, instance, docker), { state, port } = local;
  const administrativeUrl = databaseUrl('tingo_local_bootstrap', state.postgresPassword, port);
  let admin;
  for (let attempt = 0; attempt < 45 && !admin; attempt++) { admin = await connect(administrativeUrl); if (!admin) await delay(500); }
  if (!admin) throw new Error('Local PostgreSQL did not become ready. No existing data was reset.');
  try {
    await checkDatabase(admin, DATABASE);
    const groups = (await admin.query("SELECT rolname FROM pg_roles WHERE rolname IN ('tingo_migrator','tingo_runtime')")).rows;
    if (!groups.length) await provisionRoles(admin, DATABASE);
    else if (groups.length !== 2) throw new Error('Local database role bootstrap is incomplete. Refusing an automatic reset.');
    await admin.query('BEGIN');
    try {
      for (const [name, group, password] of [['tingo_local_migration', 'tingo_migrator', state.migrationPassword], ['tingo_local_runtime', 'tingo_runtime', state.runtimePassword]]) {
        if (!(await admin.query('SELECT 1 FROM pg_roles WHERE rolname=$1', [name])).rowCount) {
          // All identifiers are fixed; validated random base64url passwords contain no SQL metacharacters.
          await admin.query(`CREATE ROLE ${name} LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '${password}' IN ROLE ${group}`);
        }
      }
      await admin.query('COMMIT');
    } catch (error) { await admin.query('ROLLBACK'); throw error; }
  } finally { await admin.end(); }
  const migrator = await connect(databaseUrl('tingo_local_migration', state.migrationPassword, port));
  if (!migrator) throw new Error('Local migration login could not connect. Restore the instance state; credentials are never reset automatically.');
  try {
    await assumeMigrationRole(migrator);
    await migrator.query("SET statement_timeout='30s'; SET lock_timeout='5s'");
    await applyMigrations(migrator); await grantRuntimeAccess(migrator);
    if (Number((await migrator.query('SELECT count(*) AS count FROM accounts')).rows[0].count) === 0) {
      // Persist the generated credential before committing bootstrap, so a process
      // interruption cannot leave a newly created local administrator inaccessible.
      state.administratorTemporaryPassword ??= identitySecurity.generateTemporaryPassword();
      await privateWrite(local.path, JSON.stringify(state, null, 2) + '\n');
      const identity = createIdentityService(createPostgresIdentityStore(migrator), {
        ...identitySecurity, generateTemporaryPassword: () => state.administratorTemporaryPassword
      });
      const result = await identity.bootstrapAdministrator(ADMIN_EMAIL);
      state.administratorTemporaryPassword = result.temporaryPassword;
      await privateWrite(local.path, JSON.stringify(state, null, 2) + '\n');
    }
    const account = (await migrator.query('SELECT password_change_required FROM accounts WHERE email=$1', [ADMIN_EMAIL])).rows[0];
    if (account && !account.password_change_required && state.administratorTemporaryPassword) {
      delete state.administratorTemporaryPassword;
      await privateWrite(local.path, JSON.stringify(state, null, 2) + '\n');
    }
    const accessFile = join(local.directory, 'administrator.txt');
    await privateWrite(accessFile, `TinGO local development only\nEmail: ${ADMIN_EMAIL}\n` + (state.administratorTemporaryPassword
      ? `Initial temporary password: ${state.administratorTemporaryPassword}\nChange it on first sign-in. It expires after 24 hours.\n`
      : 'Use the password you previously chose. No password was reset.\n') + 'Never use these credentials for a deployed environment.\n');
    const mediaRoot = await prepareDevelopmentMedia(root, local.directory);
    const catalogImport = await importDevelopmentCatalog(migrator, await developmentCatalog(root), ADMIN_EMAIL);
    return { ...local, accessFile, mediaRoot, catalogImport, databaseUrl: databaseUrl('tingo_local_runtime', state.runtimePassword, port) };
  } finally { await migrator.end(); }
}
export async function stopLocalDatabase(root, instance = 'default', docker = dockerClient()) {
  let state;
  try { state = validateDevelopmentState(JSON.parse(await readFile(join(root, '.cache', 'local-development', instance, 'state.json'), 'utf8'))); }
  catch (error) { if (error.code === 'ENOENT') return; throw error; }
  const names = resourceNames(root, instance);
  const result = await docker(['container', 'inspect', names.container], { optional: true });
  if (result) { assertOwnedResource(JSON.parse(result)[0], names, state); await docker(['stop', names.container]); }
}
