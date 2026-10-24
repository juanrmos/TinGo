import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthHttp } from '../../../src/server/auth.ts';
import { createAccountService } from '../../../src/application/identity/account-service.ts';
import { createOwnershipService } from '../../../src/application/catalog/ownership-service.ts';
import { createAccountClient } from '../../../src/infrastructure/http/account-client.ts';
import { createOwnershipClient } from '../../../src/infrastructure/http/ownership-client.ts';

const id = '11111111-1111-4111-8111-111111111111', token = 'B'.repeat(42) + 'A';
const origin = 'https://tingo.example';
function fixture(changes = {}) {
  const calls = [];
  const security = { sessionDigest: () => 'digest' };
  const accounts = createAccountService({ async list(...args) {
    calls.push(['accounts', ...args]);
    return { items: [{ accountId: id, email: 'private@example.invalid', role: 'operator', status: 'active',
      version: '1', passwordChangeRequired: false, temporaryPasswordExpiresAt: null, hash: 'SECRET' }], nextAfter: null };
  } }, security);
  const ownership = createOwnershipService({ async list(...args) {
    calls.push(['ownership', ...args]);
    const kind = args[1];
    const row = kind === 'owners' ? { id, email: 'owner@example.invalid' } : kind === 'businesses'
      ? { id, name: 'Synthetic business', version: '2', ownerAccountId: null }
      : { id, name: 'Synthetic business', state: 'draft', version: '1', authorId: id, updatedAt: '2026-10-24T12:00:00Z' };
    return { items: [{ ...row, hash: 'SECRET' }], nextAfter: id };
  } }, security);
  const handler = createAuthHttp({ origin, secret: 'A'.repeat(43), accounts, ownership, throttle: {},
    identity: { async session(...args) { calls.push(['session', ...args]); return { accountId: id, role: 'administrator',
      restricted: false, reauthenticatedAt: new Date().toISOString(), expiresAt: '2030-01-01T00:00:00Z', ...changes }; } } });
  const send = (path, query = '', headers = {}) => handler.handle(new Request(origin + '/api/v1/' + path + '/' + query,
    { headers: { Cookie: '__Host-tingo_session=' + token, ...headers } }), path, '127.0.0.1');
  return { calls, send };
}

test('directories are passive, no-store and project explicit DTOs with typed filters', async () => {
  const { calls, send } = fixture();
  for (const path of ['admin/accounts', 'manage/businesses', 'manage/owners', 'manage/ownership-requests']) {
    const result = await send(path, '?q=%25&after=' + id);
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('Cache-Control'), 'no-store');
    const body = await result.json(); assert.equal(body.items.length, 1);
    assert.equal(JSON.stringify(body).includes('SECRET'), false);
    assert.ok(body.items[0].id);
  }
  assert.ok(calls.filter(([name]) => name === 'session').every(([, , activity]) => activity === 'passive'));
  assert.deepEqual(calls.find(([name]) => name === 'accounts').slice(1), ['digest', { q: '%', after: id, role: null, status: null }]);
});

test('directory authority prevents reads before touching storage', async () => {
  for (const path of ['admin/accounts', 'manage/businesses', 'manage/owners', 'manage/ownership-requests']) {
    for (const changes of [{ restricted: true }, { expiresAt: '2020-01-01T00:00:00Z' }, { role: 'business_owner' },
      ...(path === 'admin/accounts' ? [{ role: 'operator' }, { reauthenticatedAt: '2020-01-01T00:00:00Z' }] : [])]) {
      const { calls, send } = fixture(changes);
      assert.ok([401,403].includes((await send(path)).status));
      assert.equal(calls.some(([name]) => name !== 'session'), false);
    }
    const { send } = fixture(); assert.equal((await send(path, '', { Cookie: '' })).status, 401);
  }
  for (const path of ['manage/businesses','manage/owners','manage/ownership-requests']) {
    assert.equal((await fixture({ role: 'operator', reauthenticatedAt: null }).send(path)).status, 200);
  }
});

test('directories reject duplicate/unknown parameters, unsafe origins, malformed filters and cursors', async () => {
  for (const path of ['admin/accounts', 'manage/businesses', 'manage/owners', 'manage/ownership-requests']) {
    for (const query of ['?q=a&q=b', '?after=' + id + '&after=' + id, '?accountId=' + id]) {
      assert.equal((await fixture().send(path, query)).status, 400);
    }
    for (const query of ['?after=', '?after=bad', '?q=' + 'a'.repeat(81), '?q=%00', '?q=%7F']) {
      assert.equal((await fixture().send(path, query)).status, 422);
    }
    for (const headers of [{ Origin: 'https://evil.invalid' }, { 'X-Forwarded-For': '127.0.0.2' }]) {
      const { send, calls } = fixture(); assert.equal((await send(path, '', headers)).status, 403); assert.equal(calls.length, 0);
    }
  }
  for (const query of ['?role=', '?role=root', '?status=deleted']) assert.equal((await fixture().send('admin/accounts', query)).status, 422);
  assert.equal((await fixture().send('manage/ownership-requests', '?state=unknown')).status, 422);
  assert.equal((await fixture().send('manage/owners', '?state=draft')).status, 400);
});

test('directory browser clients retain canonical URLs, encode searches and validate bounded projections', async () => {
  const { send } = fixture();
  const requests = [];
  const fetcher = async (url, options) => {
    requests.push([url, options]); const parsed = new URL(url, origin);
    return send(parsed.pathname.slice('/api/v1/'.length, -1), parsed.search);
  };
  const accounts = createAccountClient(fetcher), ownership = createOwnershipClient(fetcher);
  assert.equal((await accounts.list({ q: 'a+%&', role: 'operator', status: 'active', after: null })).items[0].id, id);
  for (const kind of ['businesses','owners','requests']) assert.equal((await ownership.list(kind, { q: '', state: '', after: id })).nextAfter, id);
  assert.match(requests[0][0], /admin\/accounts\/\?q=a%2B%25%26/);
  assert.ok(requests.every(([, options]) => options.method === 'GET' && options.cache === 'no-store'));
  for (const body of [{ items: [], nextAfter: 'bad' }, { items: Array(26).fill({}), nextAfter: null }, { items: [{}], nextAfter: null }, {}]) {
    const bad = async () => new Response(JSON.stringify(body));
    await assert.rejects(createAccountClient(bad).list({ q: '', role: '', status: '', after: null }), (e) => e.code === 'temporarily_unavailable');
    for (const kind of ['businesses','owners','requests']) await assert.rejects(createOwnershipClient(bad).list(kind, { q: '', state: '', after: null }), (e) => e.code === 'temporarily_unavailable');
  }
});
