import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { hashPassword, verifyPassword, createSessionToken, sessionDigest } from '../../../src/infrastructure/security/identity-security.mjs';
import { createIdentityService, requireIdentityCapability } from '../../../src/application/identity/identity-service.ts';
import { createAccountService } from '../../../src/application/identity/account-service.ts';
import { createPostgresAccountStore } from '../../../src/infrastructure/postgres/account-store.ts';

test('Argon2id preserves Unicode and spaces, uses random salts and rejects a wrong secret', async () => {
  const password = '  A long password with ñ and 🌿  ';
  const one = await hashPassword(password);
  const two = await hashPassword(password);
  assert.notEqual(one, two);
  assert.match(one, /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  assert.equal(await verifyPassword(password, one), true);
  assert.equal(await verifyPassword(password.trim(), one), false);
  assert.equal(await verifyPassword('another sufficiently long password', one), false);
});

test('password length counts Unicode code points and rejects malformed or excessive-cost hashes', async () => {
  await assert.rejects(hashPassword('x'.repeat(14)), /invalid_password/);
  await assert.rejects(hashPassword('x'.repeat(129)), /invalid_password/);
  await assert.rejects(hashPassword('x'.repeat(15) + '\ud800'), /invalid_password/);
  assert.equal(await verifyPassword('🌿'.repeat(15), await hashPassword('🌿'.repeat(15))), true);
  assert.equal(await verifyPassword('x'.repeat(128), await hashPassword('x'.repeat(128))), true);
  assert.equal(await verifyPassword('long enough secret', '$argon2id$v=19$m=4294967295,t=999,p=1$bad$bad'), false);
  assert.equal(await verifyPassword('long enough secret', 'plaintext-or-unsupported-hash'), false);
});

test('opaque tokens contain 32 random bytes and only their SHA-256 digest is persisted', () => {
  const one = createSessionToken(), two = createSessionToken();
  assert.notEqual(one.token, two.token);
  assert.equal(Buffer.from(one.token, 'base64url').length, 32);
  assert.equal(one.digest, createHash('sha256').update(Buffer.from(one.token, 'base64url')).digest('hex'));
  assert.equal(sessionDigest(one.token), one.digest);
  for (const token of ['', 'a'.repeat(42), 'a'.repeat(44), 'a'.repeat(42) + '/', 'a'.repeat(42) + 'B', null]) {
    assert.equal(sessionDigest(token), null);
  }
});

test('capabilities enforce current role, forced password change and recent reauthentication boundaries', () => {
  const now = Date.parse('2026-10-22T16:00:00Z');
  const admin = { accountId: 'synthetic', accountVersion: '1', role: 'administrator', restricted: false,
    reauthenticatedAt: new Date(now - 15 * 60_000 + 1).toISOString(), expiresAt: new Date(now + 1000).toISOString() };
  requireIdentityCapability(admin, 'approval', now);
  const rejects = (principal, capability, code) => assert.throws(() => requireIdentityCapability(principal, capability, now), (error) => error.code === code);
  rejects({ ...admin, reauthenticatedAt: new Date(now - 15 * 60_000).toISOString() }, 'approval', 'reauthentication_required');
  rejects({ ...admin, reauthenticatedAt: new Date(now + 1).toISOString() }, 'accounts', 'reauthentication_required');
  rejects({ ...admin, restricted: true }, 'catalog', 'password_change_required');
  rejects({ ...admin, role: 'operator' }, 'approval', 'forbidden');
  rejects({ ...admin, role: 'business_owner' }, 'catalog', 'forbidden');
  rejects({ ...admin, expiresAt: new Date(now).toISOString() }, 'catalog', 'session_required');
  requireIdentityCapability({ ...admin, role: 'operator' }, 'catalog', now);
  requireIdentityCapability({ ...admin, role: 'business_owner' }, 'owner_pages', now);
});

test('known credential verification does not start an unused dummy-hash operation', async () => {
  const principal = { accountId: 'synthetic' };
  const service = createIdentityService({
    loginCredential: async () => ({ accountId: 'synthetic', passwordHash: 'stored-hash', accountVersion: '1' }),
    openSession: async () => principal,
  }, {
    hashPassword() { throw new Error('Unexpected dummy hash operation'); },
    verifyPassword: async (password, hash) => password === 'a supplied password' && hash === 'stored-hash',
    createSessionToken: () => ({ token: 'synthetic-token', digest: 'synthetic-digest' }),
  });
  assert.equal((await service.login('synthetic@example.invalid', 'a supplied password')).principal, principal);
});

test('account service rejects invalid targets versions roles and addresses before generating secrets or writing', async () => {
  const service = createAccountService({}, {
    sessionDigest: (token) => token === 'valid' ? 'digest' : null,
    generateTemporaryPassword() { throw new Error('Unexpected secret generation'); },
  });
  const id = '00000000-0000-4000-8000-000000000001';
  const invalid = (error) => error.code === 'invalid_input';
  await assert.rejects(service.account('bad', id), (error) => error.code === 'session_required');
  await assert.rejects(service.account('valid', 'bad'), invalid);
  for (const version of ['0', '-1', '1.0', '01', '9223372036854775808', 1, undefined, null]) {
    await assert.rejects(service.resetPassword('valid', id, version), invalid);
    await assert.rejects(service.changeAccess('valid', id, version, 'operator', 'active'), invalid);
  }
  for (const address of [' invalid@example.invalid', 'invalid', 'x@ y.invalid', null]) {
    await assert.rejects(service.createAccount('valid', address, 'operator'), invalid);
  }
  await assert.rejects(service.createAccount('valid', 'valid@example.invalid', 'superuser'), invalid);
  await assert.rejects(service.changeAccess('valid', id, '1', 'operator', 'unknown'), invalid);
});

test('account service never returns a generated reset secret when persistence fails', async () => {
  const failure = new Error('Transaction rolled back');
  const service = createAccountService({ resetPassword: async () => { throw failure; } }, {
    sessionDigest: () => 'digest', generateTemporaryPassword: () => 'synthetic temporary password',
    hashPassword: async () => 'synthetic hash', randomId: () => 'audit',
  });
  await assert.rejects(service.resetPassword('token', '00000000-0000-4000-8000-000000000001', '1'), (error) => error === failure);
});

test('account adapter translates only known transaction failures and never exposes driver rows or hashes', async () => {
  const store = createPostgresAccountStore({ query: async () => ({ rows: [{ account_id: 'id', email: 'test@example.invalid',
    role_code: 'operator', status: 'active', account_version: '4', password_change_required: true,
    temporary_password_expires_at: new Date('2026-10-23T00:00:00Z'), password_hash: 'must not escape' }] }) });
  const account = await store.account('digest', 'id');
  assert.equal(account.version, '4');
  assert.equal(account.temporaryPasswordExpiresAt, '2026-10-23T00:00:00.000Z');
  assert.equal(JSON.stringify(account).includes('must not escape'), false);
  for (const message of ['conflict', 'last_administrator', 'assignment_conflict', 'forbidden']) {
    const rejected = createPostgresAccountStore({ query: async () => { throw { code: 'P0001', message }; } });
    await assert.rejects(rejected.account('digest', 'id'), (error) => error.name === 'IdentityError' && error.code === message);
  }
  const auditFailure = { code: '23505', constraint: 'audit_events_pkey' };
  const rejected = createPostgresAccountStore({ query: async () => { throw auditFailure; } });
  await assert.rejects(rejected.account('digest', 'id'), (error) => error === auditFailure);
});
