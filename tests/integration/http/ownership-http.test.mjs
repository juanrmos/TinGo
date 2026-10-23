import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthHttp } from '../../../src/server/auth.ts';
import { createOwnershipService, OwnershipError } from '../../../src/application/catalog/ownership-service.ts';

const origin = 'https://tingo.example', token = 'B'.repeat(42) + 'A';
const id = '11111111-1111-4111-8111-111111111111', business = '22222222-2222-4222-8222-222222222222';
const owner = '33333333-3333-4333-8333-333333333333';
const member = { businessId: business, baseBusinessVersion: '1', ownerAccountId: owner };
function fixture(options = {}) {
  const calls = [];
  const principal = { accountId: id, role: 'operator', restricted: false, accountVersion: '1',
    reauthenticatedAt: new Date().toISOString(), expiresAt: '2030-01-01T00:00:00Z', ...options.principal };
  let saved = { id, authorId: id, state: 'draft', version: '1', submittedVersion: null, submittedBy: null,
    decidedBy: null, rejectionReason: null, blockedByRemovalId: null, decisionCatalogRevision: null,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), submittedAt: null, decidedAt: null,
    members: [], privateSecret: 'must not escape' };
  function check() { if (options.failure) throw new OwnershipError(options.failure); }
  const store = {
    async createBusiness(...args) { calls.push(['business', ...args]); check(); return { id: business, name: args[2], version: '1', privateSecret: 'hidden' }; },
    async createRequest(...args) { calls.push(['create', ...args]); check(); return saved; },
    async request(...args) { calls.push(['read', ...args]); check(); return saved; },
    async save(digest, target, version, members) {
      calls.push(['save', digest, target, version, members]); check();
      if (version !== saved.version || saved.state !== 'draft') throw new OwnershipError('conflict');
      saved = { ...saved, version: String(BigInt(saved.version) + 1n), members: members.map((row) => ({ ...row,
        businessName: 'Synthetic business', currentBusinessVersion: '1', currentOwnerAccountId: null, privateSecret: 'hidden' })) };
      return saved;
    },
    async submit(digest, target, version) {
      calls.push(['submit', digest, target, version]); check();
      if (!saved.members.length) throw new OwnershipError('empty_request');
      saved = { ...saved, version: '3', submittedVersion: '3', state: 'submitted', submittedBy: id }; return saved;
    },
    async decide(digest, target, version, outcome, reason) {
      calls.push(['decide', digest, target, version, outcome, reason]); check();
      saved = { ...saved, version: '4', state: outcome, rejectionReason: reason, decidedBy: id }; return saved;
    }
  };
  const service = createOwnershipService(store, { sessionDigest: () => 'digest', randomId: () => id });
  const handler = createAuthHttp({ origin, secret: 'A'.repeat(43), ownership: service,
    identity: { async session(...args) { calls.push(['session', ...args]); return principal; } }, throttle: {} });
  async function send(path, method = 'GET', body, extra = {}) {
    const csrf = await handler.handle(new Request(origin + '/api/v1/auth/csrf/', { headers: { Cookie: '__Host-tingo_session=' + token } }), 'auth/csrf', '127.0.0.1');
    const headers = { Origin: origin, Cookie: '__Host-tingo_session=' + token + '; ' + csrf.headers.getSetCookie().map((v) => v.split(';')[0]).join('; '),
      'Content-Type': 'application/json', 'X-CSRF-Token': (await csrf.json()).csrfToken, ...extra };
    return handler.handle(new Request(origin + '/api/v1/' + path + '/', { method, headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), path, '127.0.0.1');
  }
  return { send, calls, principal };
}
const path = 'manage/ownership-requests/' + id;

test('ownership HTTP reserves a business and creates a private proposal with server IDs', async () => {
  const { send } = fixture();
  const reserved = await send('manage/businesses', 'POST', { name: 'Synthetic business' });
  assert.equal(reserved.status, 201);
  assert.deepEqual(await reserved.json(), { business: { id: business, name: 'Synthetic business', version: '1' } });
  const result = await send('manage/ownership-requests', 'POST', {});
  assert.equal(result.status, 201);
  assert.equal(result.headers.get('Location'), '/api/v1/' + path + '/');
  assert.equal(result.headers.get('Cache-Control'), 'no-store');
  assert.equal(JSON.stringify(await result.json()).includes('privateSecret'), false);
});

test('ownership save and submission freeze a reviewed set; only a fresh admin may decide', async () => {
  const { send, calls, principal } = fixture();
  const saved = await send(path + '/members', 'PUT', { version: '1', members: [member] });
  assert.equal(saved.status, 200);
  const body = await saved.json();
  assert.equal(body.request.version, '2');
  assert.equal('privateSecret' in body.request.members[0], false);
  assert.ok(calls.find(([name]) => name === 'save')[4][0].revisionId);
  assert.equal((await send(path + '/submission', 'POST', { version: '2' })).status, 200);
  const decision = { version: '3', submittedVersion: '3', outcome: 'approved', reasonCode: null };
  assert.equal((await send(path + '/decision', 'POST', decision)).status, 403);
  assert.equal(calls.some(([name]) => name === 'decide'), false);
  principal.role = 'administrator'; principal.reauthenticatedAt = '2020-01-01T00:00:00Z';
  assert.equal((await send(path + '/decision', 'POST', decision)).status, 403);
  principal.reauthenticatedAt = new Date().toISOString();
  const approved = await send(path + '/decision', 'POST', decision);
  assert.equal(approved.status, 200); assert.equal((await approved.json()).request.state, 'approved');
  assert.equal((await send(path + '/members', 'PUT', { version: '4', members: [] })).status, 409);
});

test('ownership reads are passive, owners/restricted sessions cannot enter, and SQL author failures propagate safely', async () => {
  const { send, calls } = fixture();
  assert.equal((await send(path)).status, 200);
  assert.equal(calls.some(([name, , activity]) => name === 'session' && activity === 'interaction'), false);
  for (const principal of [{ role: 'business_owner' }, { restricted: true }]) {
    const f = fixture({ principal });
    assert.equal((await f.send(path)).status, 403);
    assert.equal(f.calls.some(([name]) => name === 'read'), false);
  }
  assert.equal((await fixture({ failure: 'not_found' }).send(path)).status, 404);
});

test('ownership rejects client actors, unknown nested fields, duplicates, invalid members and excessive sets', async () => {
  const { send } = fixture();
  assert.equal((await send('manage/ownership-requests', 'POST', { authorId: id })).status, 400);
  for (const members of [null, [{ ...member, revisionId: id }], [member, member], Array.from({ length: 26 }, () => member)]) {
    assert.equal((await send(path + '/members', 'PUT', { version: '1', members })).status, 422);
  }
  assert.equal((await send(path + '/decision', 'POST', { version: '1', submittedVersion: '1', outcome: 'approved', reasonCode: 'other' })).status, 403);
  const admin = fixture({ principal: { role: 'administrator' } });
  assert.equal((await admin.send(path + '/decision', 'POST', { version: '1', submittedVersion: '1', outcome: 'approved', reasonCode: 'other' })).status, 422);
});

test('ownership shares origin/CSRF/proxy protections and exact method handling', async () => {
  const { send, calls } = fixture();
  for (const extra of [{ Origin: 'https://evil.invalid' }, { 'X-CSRF-Token': 'bad' }, { Forwarded: 'for=1.2.3.4' }]) {
    assert.equal((await send('manage/ownership-requests', 'POST', {}, extra)).status, 403);
  }
  assert.equal(calls.length, 0);
  const wrong = await send(path + '/members', 'POST', { version: '1', members: [] });
  assert.equal(wrong.status, 405); assert.equal(wrong.headers.get('Allow'), 'PUT');
  assert.equal((await send('manage/ownership-requests/invalid')).status, 404);
});

test('ownership lifecycle failures retain stable safe status codes', async () => {
  for (const [code, status] of [['stale_public_base', 409], ['blocked_request', 409], ['invalid_owner', 422], ['empty_request', 422], ['unsupported_request', 422]]) {
    const { send } = fixture({ failure: code });
    const response = await send(path + '/submission', 'POST', { version: '1' });
    assert.equal(response.status, status); assert.deepEqual(await response.json(), { error: { code } });
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
  }
});
