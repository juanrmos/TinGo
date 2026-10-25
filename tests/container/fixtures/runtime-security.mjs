// Run only inside the owned connected-container fixture.
import assert from 'node:assert/strict';
import { readFileSync, symlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolveRuntimeFiles } from '/app/scripts/runtime-files.mjs';
import { serverConfig } from '/app/src/config/server.ts';

const { Client } = createRequire('/app/package.json')('pg');
const config = serverConfig(resolveRuntimeFiles(process.env));
const checks = [
  { ssl: { ...config.ssl, ca: readFileSync('/run/tingo-test/wrong-ca.pem', 'utf8') },
    codes: ['DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE'] },
  { ssl: { ...config.ssl, servername: 'foreign.example' }, codes: ['ERR_TLS_CERT_ALTNAME_INVALID'] },
  { ssl: false, codes: ['28000'] }
];
for (const check of checks) {
  const client = new Client({ connectionString: config.connectionString, ssl: check.ssl, connectionTimeoutMillis: 2000 });
  let code;
  try { await client.connect(); } catch (error) { code = error.code; }
  finally { await client.end().catch(() => {}); }
  assert.ok(check.codes.includes(code), 'Expected a specific database TLS rejection');
}

symlinkSync('/run/tingo-test/auth-secret', '/tmp/secret-link');
assert.throws(() => resolveRuntimeFiles({ TINGO_AUTH_SECRET_FILE: '/tmp/secret-link' }), /Invalid runtime file input/);
console.log('Database CA, hostname, encryption and linked-credential checks pass');
