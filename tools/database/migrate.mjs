import { Client } from 'pg';
import { runner } from 'node-pg-migrate';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrationsDir, verifyArtifacts } from './verify.mjs';

const silentLogger = { info() {}, warn() {}, error() {}, debug() {} };

// Exported for the disposable suite. No database defaults or environment mutation.
export function runnerOptions(client, directory = migrationsDir) {
  return {
    dbClient: client,
    dir: directory,
    schema: 'public',
    migrationsSchema: 'tingo_meta',
    migrationsTable: 'pgmigrations',
    createMigrationsSchema: true,
    direction: 'up',
    checkOrder: true,
    singleTransaction: true,
    noLock: false,
    advisoryLockMode: 'fail',
    logger: silentLogger,
  };
}

export async function applyMigrations(client, { count } = {}) {
  const manifest = await verifyArtifacts();
  const { rows: [history] } = await client.query("SELECT to_regclass('tingo_meta.pgmigrations') AS name");
  if (history.name) {
    const { rows } = await client.query('SELECT name FROM tingo_meta.pgmigrations ORDER BY id');
    const expected = manifest.migrations.map(({ file }) => file.slice(0, -4));
    if (rows.some(({ name }, index) => name !== expected[index])) {
      throw new Error('Database migration history is not a prefix of this release manifest');
    }
  }
  return runner({ ...runnerOptions(client), ...(count === undefined ? {} : { count }) });
}

async function main() {
  const action = process.argv[2];
  if (!['up', 'status'].includes(action) || process.argv.length !== 3) {
    throw new Error('Usage: npm run migrate -- up|status');
  }
  const connectionString = process.env.TINGO_MIGRATION_DATABASE_URL;
  const expectedDatabase = process.env.TINGO_MIGRATION_DATABASE;
  if (!connectionString || !expectedDatabase) {
    throw new Error('Set TINGO_MIGRATION_DATABASE_URL and TINGO_MIGRATION_DATABASE explicitly');
  }
  await verifyArtifacts();
  const client = new Client({ connectionString, connectionTimeoutMillis: 5000, application_name: 'tingo_migrations' });
  try {
    await client.connect();
    const { rows: [identity] } = await client.query('SELECT current_database() AS name');
    if (identity.name !== expectedDatabase) throw new Error('Connected database differs from the explicit expected database');
    await client.query("SET lock_timeout = '5s'; SET statement_timeout = '30s'");
    if (action === 'up') {
      const applied = await applyMigrations(client);
      console.log(JSON.stringify({ applied: applied.map(({ name }) => name) }));
    } else {
      const { rows: [table] } = await client.query("SELECT to_regclass('tingo_meta.pgmigrations') AS name");
      const rows = table.name ? (await client.query('SELECT name, run_on FROM tingo_meta.pgmigrations ORDER BY id')).rows : [];
      console.log(JSON.stringify({ applied: rows }));
    }
  } finally {
    await client.end();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    // Avoid emitting connection credentials or SQL containing future private data.
    console.error(error.code ? `Migration failed (${error.code}); see database/README.md.` : error.message);
    process.exitCode = 1;
  });
}
