import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthHttp } from '../../../src/server/auth.ts';
import { createAccountService } from '../../../src/application/identity/account-service.ts';
import { IdentityError } from '../../../src/application/identity/contracts.ts';

const origin = 'https://tingo.example', token = 'B'.repeat(42) + 'A';
const id = '11111111-1111-4111-8111-111111111111';
const principal = { accountId: id, role: 'administrator', restricted: false, accountVersion: '1',
  reauthenticatedAt: new Date().toISOString(), expiresAt: '2030-01-01T00:00:00Z' };
const row = { accountId: id, email: 'synthetic@example.invalid', role: 'operator', status: 'active', version: '1',
  passwordChangeRequired: true, temporaryPasswordExpiresAt: '2030-01-01T00:00:00Z' };
function fixture(overrides = {}) {
  const calls = [];
  const store = Object.fromEntries(['account', 'create', 'resetPassword', 'changeAccess'].map((name) => [name, async (...args) => {
    calls.push([name, ...args]);
    if (overrides.failure) throw new IdentityError(overrides.failure);
    return { ...row, privateHash: 'must not serialize' };
  }]));
  const security = { sessionDigest: () => 'digest', randomId: () => id,
    generateTemporaryPassword() { calls.push(['generate']); return 'Synthetic temporary password'; },
    async hashPassword() { calls.push(['hash']); return 'private hash'; } };
  const identity = { async session(...args) { calls.push(['session', ...args]); return { ...principal, ...overrides.principal }; } };
  const throttle = { async canonicalEmail(x) { return x; }, async begin() { return { id: 'attempt', retryAfter: 0 }; }, async finish() {} };
  const handler = createAuthHttp({ origin, secret: 'A'.repeat(43), identity, throttle, accounts: createAccountService(store, security) });
  return { handler, calls };
}
async function headers(handler) {
  const response = await handler.handle(new Request(origin + '/api/v1/auth/csrf/', { headers: { Cookie: '__Host-tingo_session=' + token } }), 'auth/csrf', '127.0.0.1');
  return { Origin: origin, Cookie: '__Host-tingo_session=' + token + '; ' + response.headers.getSetCookie().map((x) => x.split(';')[0]).join('; '),
    'Content-Type': 'application/json', 'X-CSRF-Token': (await response.json()).csrfToken };
}
async function call(handler, path, method = 'GET', body, change = {}) {
  return handler.handle(new Request(origin + '/api/v1/' + path + '/', { method, headers: { ...await headers(handler), ...change },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), path, '127.0.0.1');
}

test('account HTTP creates a generated-ID account with a no-store one-time credential and safe DTO', async () => {
  const { handler, calls } = fixture();
  const result = await call(handler, 'admin/accounts', 'POST', { email: row.email, role: 'operator' });
  assert.equal(result.status, 201);
  assert.equal(result.headers.get('Location'), `/api/v1/admin/accounts/${id}/`);
  assert.equal(result.headers.get('Cache-Control'), 'no-store');
  assert.equal(result.headers.get('ETag'), null);
  const body = await result.json();
  assert.equal(body.account.id, id);
  assert.equal(body.temporaryPassword, 'Synthetic temporary password');
  assert.equal(JSON.stringify(body).includes('private'), false);
  assert.ok(calls.some(([name]) => name === 'create'));
  assert.ok(calls.some(([name, , activity]) => name === 'session' && activity === 'interaction'));
});

test('wrong roles, restricted, expired and stale assurance fail before generating or storing credentials', async () => {
  for (const value of [{ role: 'operator' }, { role: 'business_owner' }, { restricted: true },
    { reauthenticatedAt: '2020-01-01T00:00:00Z' }, { expiresAt: '2020-01-01T00:00:00Z' }]) {
    const { handler, calls } = fixture({ principal: value });
    const response = await call(handler, 'admin/accounts', 'POST', { email: row.email, role: 'operator' });
    assert.ok([401, 403].includes(response.status));
    assert.equal(calls.some(([name]) => name !== 'session'), false);
  }
});

test('account read is passive and access changes/reset pass exact expected versions', async () => {
  const { handler, calls } = fixture();
  const read = await call(handler, 'admin/accounts/' + id);
  assert.equal(read.status, 200);
  assert.equal((await read.json()).temporaryPassword, undefined);
  assert.equal(calls.some(([name, , activity]) => name === 'session' && activity === 'interaction'), false);
  assert.equal((await call(handler, 'admin/accounts/' + id, 'PATCH', { version: '7', role: 'business_owner', status: 'disabled' })).status, 200);
  assert.deepEqual(calls.find(([name]) => name === 'changeAccess').slice(1, 6), ['digest', id, '7', 'business_owner', 'disabled']);
  assert.equal((await call(handler, 'admin/accounts/' + id + '/password-reset', 'POST', { version: '8' })).status, 200);
  assert.equal(calls.find(([name]) => name === 'resetPassword')[3], '8');
});

test('management shares CSRF, origin, proxy, body and method protections', async () => {
  const { handler, calls } = fixture();
  for (const changes of [{ Origin: 'https://evil.invalid' }, { 'X-CSRF-Token': 'bad' }, { 'X-Forwarded-For': '127.0.0.2' }]) {
    assert.equal((await call(handler, 'admin/accounts', 'POST', { email: row.email, role: 'operator' }, changes)).status, 403);
  }
  assert.equal(calls.length, 0);
  assert.equal((await call(handler, 'admin/accounts', 'POST', { email: row.email, role: 'operator', id })).status, 400);
  assert.equal((await call(handler, 'admin/accounts', 'POST', { email: row.email, role: 'administrator' })).status, 422);
  const wrongMethod = await call(handler, 'admin/accounts/' + id, 'DELETE');
  assert.equal(wrongMethod.status, 405);
  assert.equal(wrongMethod.headers.get('Allow'), 'GET, PATCH');
  assert.equal((await call(handler, 'admin/accounts/not-a-uuid')).status, 404);
});

test('known lifecycle failures map to safe HTTP errors and never disclose a generated secret', async () => {
  for (const [failure, status] of [['conflict', 409], ['email_in_use', 409], ['last_administrator', 409],
    ['assignment_conflict', 409], ['not_found', 404], ['invalid_input', 422], ['reauthentication_required', 403]]) {
    const { handler } = fixture({ failure });
    const result = await call(handler, 'admin/accounts/' + id + '/password-reset', 'POST', { version: '1' });
    assert.equal(result.status, status);
    assert.deepEqual(await result.json(), { error: { code: failure } });
    assert.equal(result.headers.get('Cache-Control'), 'no-store');
  }
});

test('missing session and disabled account service cannot expose account data', async () => {
  const { handler } = fixture();
  const absent = await handler.handle(new Request(origin + '/api/v1/admin/accounts/' + id + '/'), 'admin/accounts/' + id, '127.0.0.1');
  assert.equal(absent.status, 401);
  const disabled = createAuthHttp({ origin, secret: 'A'.repeat(43), identity: {}, throttle: {} });
  assert.equal((await call(disabled, 'admin/accounts/' + id)).status, 404);
});
