import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { hashPassword, verifyPassword, createSessionToken, sessionDigest } from '../src/infrastructure/security/identity-security.mjs';
import { createIdentityService, requireIdentityCapability } from '../src/application/identity/identity-service.ts';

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
