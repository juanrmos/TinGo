import { Client } from 'pg';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { createIdentityService } from '../../src/application/identity/identity-service.ts';
import { createPostgresIdentityStore } from '../../src/infrastructure/postgres/identity-store.ts';
import { identitySecurity } from '../../src/infrastructure/security/identity-security.mjs';
import { assumeMigrationRole, checkDatabase } from './roles.mjs';
import { verifyArtifacts } from './verify.mjs';

async function main() {
  if (process.argv.length !== 2 || !stdin.isTTY || !stdout.isTTY) {
    throw new Error('Administrator bootstrap requires a private interactive terminal and no command arguments');
  }
  const connectionString = process.env.TINGO_MIGRATION_DATABASE_URL;
  const expectedDatabase = process.env.TINGO_MIGRATION_DATABASE;
  if (!connectionString || !expectedDatabase) throw new Error('Set the explicit migration database secret and expected name');
  await verifyArtifacts();
  const prompts = createInterface({ input: stdin, output: stdout });
  let email;
  try { email = await prompts.question('First administrator email: '); }
  finally { prompts.close(); }
  const client = new Client({ connectionString, connectionTimeoutMillis: 5000, application_name: 'tingo_administrator_bootstrap' });
  try {
    await client.connect();
    await checkDatabase(client, expectedDatabase);
    await assumeMigrationRole(client);
    await client.query("SET statement_timeout='30s'; SET lock_timeout='5s'");
    const identity = createIdentityService(createPostgresIdentityStore(client), identitySecurity);
    const result = await identity.bootstrapAdministrator(email);
    stdout.write(`Administrator created; password change required within 24 hours.\nTemporary password (shown once; deliver privately): ${result.temporaryPassword}\n`);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  // Do not print driver detail/SQL, hashes, credentials or input values.
  console.error(error.code ? `Administrator bootstrap failed (${error.code}).` : 'Administrator bootstrap refused; see database/README.md.');
  process.exitCode = 1;
});
