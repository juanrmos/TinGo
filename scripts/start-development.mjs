import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { developmentOptions, DATABASE } from './development/config.mjs';
import { prepareLocalDatabase, stopLocalDatabase } from './development/database.mjs';
import { serverConfig } from '../src/config/server.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
async function main() {
  const options = developmentOptions(process.argv.slice(2));
  if (options.mode === 'stop') { await stopLocalDatabase(root, options.instance); console.log('Local PostgreSQL stopped; data is preserved.'); return; }
  const socket = createServer();
  socket.listen(options.port, '127.0.0.1');
  try { await once(socket, 'listening'); }
  catch { throw new Error(`Port ${options.port} is already in use. Stop that server or choose --port NUMBER.`); }
  await new Promise((resolve) => socket.close(resolve));
  const origin = `http://127.0.0.1:${options.port}`;
  const env = { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' };
  if (options.mode === 'public') {
    delete env.TINGO_BUILD_TARGET; env.TINGO_AUTH_ENABLED = '0';
    console.log('Public discovery mode; account access is not enabled.');
  } else {
    if (options.mode === 'configured') {
      if (process.env.TINGO_ORIGIN !== origin || process.env.TINGO_AUTH_ENABLED !== '1') throw new Error(`Configured development requires TINGO_ORIGIN=${origin} and TINGO_AUTH_ENABLED=1.`);
      serverConfig(env); // Explicit target only; never provision/migrate external configuration.
    } else {
      if (process.env.TINGO_DATABASE_URL || process.env.TINGO_MIGRATION_DATABASE_URL || process.env.TINGO_BOOTSTRAP_DATABASE_URL) throw new Error('External database configuration is present. Use npm run dev:connected explicitly; managed startup will not migrate that target.');
      console.log('Preparing persistent local PostgreSQL and the connected application…');
      const local = await prepareLocalDatabase(root, options.instance);
      Object.assign(env, { TINGO_DATABASE_URL: local.databaseUrl, TINGO_DATABASE_NAME: DATABASE,
        TINGO_AUTH_ENABLED: '1', TINGO_AUTH_SECRET: local.state.authSecret, TINGO_ORIGIN: origin, TINGO_POOL_MAX: '2', TINGO_MEDIA_ROOT: local.mediaRoot });
      console.log(`Local administrator access: ${local.accessFile}`);
      console.log(`Local reference catalog: ${local.catalogImport}. Existing catalog changes are preserved.`);
    }
    env.TINGO_BUILD_TARGET = 'server'; env.PUBLIC_SITE_URL = origin;
    console.log(`Connected app: ${origin}/ — login, accounts and business assignments.`);
  }
  const child = spawn(process.execPath, [fileURLToPath(new URL('../node_modules/astro/astro.js', import.meta.url)),
    'dev', '--host', '127.0.0.1', '--port', String(options.port)], { cwd: root, stdio: 'inherit', env, windowsHide: true });
  const stop = () => { if (child.exitCode === null && child.signalCode === null) child.kill(); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
  child.on('error', () => { console.error('Astro could not start. Install the locked application dependencies.'); process.exitCode = 1; });
  child.on('exit', (code, signal) => { process.exitCode = signal ? 0 : code ?? 1; });
}
main().catch((error) => {
  // Database driver errors may contain passwords/SQL: never print their detail.
  console.error(error.code || !error.message ? 'Local development setup failed. See docs/04-engineering/local-development.md; no data was reset.' : error.message);
  process.exitCode = 1;
});
