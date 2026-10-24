import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthHttp } from '../../../src/server/auth.ts';
import { createOwnerBusinessService } from '../../../src/application/catalog/owner-business-service.ts';
import { createOwnerBusinessClient } from '../../../src/infrastructure/http/owner-business-client.ts';
import { IdentityError } from '../../../src/application/identity/contracts.ts';

const origin = 'https://tingo.example', token = 'B'.repeat(42) + 'A', id = '11111111-1111-4111-8111-111111111111';
function fixture(role = 'business_owner', restricted = false) {
  const calls = [];
  const principal = { accountId: id, role, restricted, expiresAt: '2030-01-01T00:00:00Z', reauthenticatedAt: '' };
  let failure;
  const service = createOwnerBusinessService({ async list(digest, after) {
    calls.push([digest, after]); if (failure) throw new IdentityError(failure);
    return { items: [{ id, name: 'Assigned business', places: [{ publicId: 'public-place', name: 'Public place', private: 'SECRET' }],
      placesTruncated: false, private: 'SECRET' }], nextCursor: after ? null : id, private: 'SECRET' };
  } }, { sessionDigest: (value) => value === token ? 'digest' : null });
  const handler = createAuthHttp({ origin, secret: 'A'.repeat(43), ownerBusinesses: service, throttle: {},
    identity: { async session(value, activity) { calls.push(activity); return principal; } } });
  const send = (query = '', headers = {}, method = 'GET') => handler.handle(new Request(origin + '/api/v1/owner/businesses/' + query,
    { method, headers: { Cookie: '__Host-tingo_session=' + token, ...headers } }), 'owner/businesses', '127.0.0.1');
  return { send, calls, principal, service, fail(code) { failure = code; } };
}

test('assigned-business HTTP is passive, paginated, no-store and explicitly projected', async () => {
  const f = fixture(), result = await f.send();
  assert.equal(result.status, 200); assert.equal(result.headers.get('Cache-Control'), 'no-store');
  const body = await result.json(); assert.equal(body.nextCursor, id); assert.equal(JSON.stringify(body).includes('SECRET'), false);
  assert.deepEqual(f.calls, ['passive', ['digest', null]]);
  const next = await f.send('?after=' + id); assert.equal((await next.json()).nextCursor, null);
  assert.deepEqual(f.calls.at(-1), ['digest', id]);
  f.fail('session_required'); assert.equal((await f.send()).status, 401);
  f.fail('forbidden'); assert.equal((await f.send()).status, 403);
});

test('owner lookup denies anonymous, restricted, expired and operator access before reading assignments', async () => {
  for (const [role, restricted] of [['operator', false], ['business_owner', true], ['administrator', true]]) {
    const f = fixture(role, restricted); assert.equal((await f.send()).status, 403); assert.deepEqual(f.calls, ['passive']);
  }
  const f = fixture(); assert.equal((await f.send('', { Cookie: '' })).status, 401); assert.deepEqual(f.calls, []);
  f.principal.expiresAt = '2000-01-01T00:00:00Z'; assert.equal((await f.send()).status, 401);
  const admin = fixture('administrator'); assert.equal((await admin.send()).status, 200);
});

test('owner lookup rejects account selectors, duplicate cursors, unsafe origins and writes', async () => {
  const f = fixture();
  for (const query of ['?accountId=' + id, '?after=' + id + '&after=' + id, '?after=' + id + '&q=foo'])
    assert.equal((await f.send(query)).status, 400);
  for (const cursor of ['', 'invalid', id + '/']) assert.equal((await f.send('?after=' + cursor)).status, 422);
  for (const headers of [{ Origin: 'https://other.example' }, { 'Sec-Fetch-Site': 'cross-site' }, { 'X-Forwarded-For': '127.0.0.1' }])
    assert.equal((await f.send('', headers)).status, 403);
  const result = await f.send('', {}, 'POST'); assert.equal(result.status, 405); assert.equal(result.headers.get('Allow'), 'GET');
  assert.equal(f.calls.some((value) => Array.isArray(value)), false);
  await assert.rejects(f.service.list('invalid'), (error) => error.code === 'session_required');
});

test('owner browser transport validates responses and encodes cursors with private fetch settings', async () => {
  const f = fixture(), requests = [];
  const client = createOwnerBusinessClient(async (path, options) => {
    requests.push([path, options]); return f.send(new URL(origin + path).search);
  });
  assert.equal((await client.list()).items[0].places[0].publicId, 'public-place');
  await client.list(id); assert.equal(requests[1][0], '/api/v1/owner/businesses/?after=' + id);
  assert.equal(requests[0][1].cache, 'no-store'); assert.equal(requests[0][1].credentials, 'same-origin');
  const malformed = createOwnerBusinessClient(async () => Response.json({ items: [{ id }], nextCursor: null }));
  await assert.rejects(malformed.list(), (error) => error.code === 'temporarily_unavailable');
});
