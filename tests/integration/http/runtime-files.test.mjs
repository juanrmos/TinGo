import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { resolveRuntimeFiles } from '../../../scripts/runtime-files.mjs';
import { serverConfig } from '../../../src/config/server.ts';

async function files(t) {
  const directory = await mkdtemp(join(tmpdir(), 'tingo-runtime-files-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return async (name, value) => { const path = join(directory, name); await writeFile(path, value); return path; };
}

test('runtime file resolution preserves direct configuration and loads bounded credentials without mutating its input', async (t) => {
  const file = await files(t);
  const original = { TINGO_DATABASE_URL_FILE: await file('database', 'postgresql://synthetic@127.0.0.1/synthetic\r\n'),
    TINGO_AUTH_SECRET_FILE: await file('auth', 'A'.repeat(43) + '\n'), OTHER_SETTING: 'preserved' };
  const resolved = resolveRuntimeFiles(original);
  assert.equal(resolved.TINGO_DATABASE_URL, 'postgresql://synthetic@127.0.0.1/synthetic');
  assert.equal(resolved.TINGO_AUTH_SECRET, 'A'.repeat(43));
  assert.equal(resolved.OTHER_SETTING, 'preserved'); assert.equal(original.TINGO_AUTH_SECRET, undefined);
  assert.deepEqual(resolveRuntimeFiles({ TINGO_AUTH_SECRET: 'existing' }), { TINGO_AUTH_SECRET: 'existing' });
});

test('ambiguous, empty, missing, relative and non-file inputs fail without exposing a value or path', async (t) => {
  const file = await files(t), secret = 'SYNTHETIC_PRIVATE_FILE_SENTINEL';
  const path = await file(secret, 'A'.repeat(43));
  for (const environment of [
    { TINGO_AUTH_SECRET: secret, TINGO_AUTH_SECRET_FILE: path },
    { TINGO_AUTH_SECRET: '', TINGO_AUTH_SECRET_FILE: path },
    { TINGO_AUTH_SECRET_FILE: path + '-missing' }, { TINGO_AUTH_SECRET_FILE: '' },
    { TINGO_AUTH_SECRET_FILE: 'relative-file' }, { TINGO_AUTH_SECRET_FILE: tmpdir() }
  ]) {
    assert.throws(() => resolveRuntimeFiles(environment), (error) => !error.message.includes(secret) && !error.message.includes(path));
  }
});

test('credential files reject truncation hazards, oversized bytes, malformed UTF-8 and embedded control/newline values', async (t) => {
  const file = await files(t);
  for (const [index, value] of ['', ' \n', 'A'.repeat(513), 'secret\nextra', 'secret\n\n', ' secret', 'secret ',
    'secret\0', 'secret\tvalue', 'secret\x7f', '\ufeffsecret', Buffer.from([0xff, 0xfe])].entries()) {
    const path = await file('invalid-' + index, value);
    assert.throws(() => resolveRuntimeFiles({ TINGO_AUTH_SECRET_FILE: path }), /Invalid runtime file input/);
  }
  const ca = '-----BEGIN CERTIFICATE-----\nsynthetic\n-----END CERTIFICATE-----\n';
  assert.equal(resolveRuntimeFiles({ TINGO_DATABASE_CA_FILE: await file('ca', ca) }).TINGO_DATABASE_CA, ca);
  assert.throws(() => resolveRuntimeFiles({ TINGO_DATABASE_CA_FILE: '' }), /Invalid runtime file input/);
});

test('CA configuration rejects malformed bundles and URL TLS overrides while retaining existing TLS defaults', () => {
  const base = { TINGO_DATABASE_URL: 'postgresql://synthetic@127.0.0.1/synthetic',
    TINGO_DATABASE_NAME: 'synthetic', TINGO_ORIGIN: 'https://tingo.example' };
  assert.equal(serverConfig(base).ssl, false);
  assert.deepEqual(serverConfig({ ...base, TINGO_DATABASE_URL: 'postgresql://synthetic@database.example/synthetic' }).ssl,
    { rejectUnauthorized: true });
  for (const ca of ['', 'not a certificate', 'x'.repeat(65537), '-----BEGIN CERTIFICATE-----\ninvalid\n-----END CERTIFICATE-----']) {
    assert.throws(() => serverConfig({ ...base, TINGO_DATABASE_CA: ca }), /Invalid database CA configuration/);
  }
  for (const query of ['sslmode=disable', 'sslmode=no-verify', 'sslrootcert=untrusted']) {
    assert.throws(() => serverConfig({ ...base, TINGO_DATABASE_URL: base.TINGO_DATABASE_URL + '?' + query }));
  }
});
