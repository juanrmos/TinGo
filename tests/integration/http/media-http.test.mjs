import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthHttp } from '../../../src/server/auth.ts';
import { createMediaService, MediaError } from '../../../src/application/catalog/media-service.ts';
import { MAX_UPLOAD_BYTES } from '../../../src/domain/catalog/media-policy.ts';

const origin = 'https://tingo.example', token = 'B'.repeat(42) + 'A', id = '11111111-1111-4111-8111-111111111111';
function fixture(role = 'operator', restricted = false) {
  const calls = [], evidence = { credit: 'Synthetic credit', sourceUrl: 'https://example.invalid/photo', licenseUrl: null, rightsEvidence: 'PRIVATE_RIGHTS_PROOF' };
  let saved = { id, ...evidence, version: '1', state: 'pending', rightsStatus: 'pending', width: null, height: null, createdAt: new Date().toISOString(), reasonCode: null, storageKey: null };
  let held;
  const processor = {
    async process(bytes) { calls.push('process'); if (held) await held; return { bytes, width: 800, height: 600 }; },
    async write() { calls.push('write'); return { key: 'PRIVATE_STORAGE', hash: 'a'.repeat(64) }; },
    async read() { return { bytes: Buffer.from('synthetic-derivative'), type: 'image/webp' }; }
  };
  const store = {
    async reserve() { calls.push('reserve'); return saved; },
    async read() { calls.push('read'); return saved; },
    async list() { return { uploads: [saved], truncated: false }; },
    async finish() { calls.push('finish'); saved = { ...saved, state: 'ready', version: '2', width: 800, height: 600, storageKey: 'PRIVATE_STORAGE' }; return saved; },
    async decide(d, target, version, outcome) { calls.push('decide'); if (version !== saved.version) throw new MediaError('conflict'); saved = { ...saved, version: '3', rightsStatus: outcome }; return saved; }
  };
  const media = createMediaService(store, processor, { sessionDigest: () => 'digest', randomId: () => id });
  const principal = { accountId: id, role, restricted, reauthenticatedAt: new Date().toISOString(), expiresAt: '2030-01-01T00:00:00Z' };
  const handler = createAuthHttp({ origin, secret: 'A'.repeat(43), identity: { async session() { return principal; } }, throttle: {}, media });
  async function send(path, method = 'GET', body, extra = {}) {
    const csrf = await handler.handle(new Request(origin + '/api/v1/auth/csrf/', { headers: { Cookie: '__Host-tingo_session=' + token } }), 'auth/csrf', '127.0.0.1');
    const raw = body instanceof Uint8Array;
    const headers = { Origin: origin, Cookie: '__Host-tingo_session=' + token + '; ' + csrf.headers.getSetCookie().map((s) => s.split(';')[0]).join('; '),
      'Content-Type': raw ? 'image/png' : 'application/json', 'X-Image-Extension': 'png', 'X-CSRF-Token': (await csrf.json()).csrfToken, ...extra };
    return handler.handle(new Request(origin + '/api/v1/' + path + '/', { method, headers, ...(body === undefined ? {} : { body: raw ? body : JSON.stringify(body) }) }), path, '127.0.0.1');
  }
  return { send, calls, principal, evidence, hold(value) { held = value; } };
}
const path = 'manage/media-uploads/' + id;

test('uploads stay private/pending, sanitize transport projections and recover completed retries without decoding twice', async () => {
  const f = fixture();
  const reserved = await f.send('manage/media-uploads', 'POST', { id, ...f.evidence }); assert.equal(reserved.status, 201);
  assert.equal((await f.send(path + '/bytes', 'POST', Buffer.from('synthetic'))).status, 200);
  const listed = await f.send('manage/media-uploads'); assert.equal(listed.headers.get('Cache-Control'), 'no-store');
  const data = await listed.json(); assert.equal(data.uploads[0].rightsStatus, 'pending'); assert.equal(JSON.stringify(data).includes('PRIVATE_STORAGE'), false);
  await f.send(path + '/bytes', 'POST', Buffer.from('another input')); assert.equal(f.calls.filter((s) => s === 'process').length, 1);
  const preview = await f.send(path + '/preview'); assert.equal(preview.headers.get('Content-Type'), 'image/webp');
  assert.equal(preview.headers.get('Cache-Control'), 'no-store'); assert.match(preview.headers.get('Content-Security-Policy'), /^sandbox/);
});

test('image upload/review reject unauthorized roles and invalid Origin/CSRF before reading or processing bytes', async () => {
  for (const [role, restricted] of [['business_owner', false], ['administrator', true]]) {
    const f = fixture(role, restricted);
    assert.equal((await f.send(path + '/bytes', 'POST', Buffer.from('x'))).status, 403); assert.deepEqual(f.calls, []);
  }
  const f = fixture();
  for (const extra of [{ 'X-CSRF-Token': 'wrong' }, { Origin: 'https://other.example' }, { 'X-Forwarded-For': '127.0.0.1' }])
    assert.equal((await f.send(path + '/bytes', 'POST', Buffer.from('x'), extra)).status, 403);
  assert.equal((await f.send(path + '/decision', 'POST', { version: '2', outcome: 'approved', rightsConfirmed: true, reasonCode: null })).status, 403);
  assert.deepEqual(f.calls, []);
});

test('upload bodies and declared types are bounded; metadata accepts neither credentials nor private fields', async () => {
  const f = fixture();
  assert.equal((await f.send(path + '/bytes', 'POST', Buffer.alloc(MAX_UPLOAD_BYTES + 1))).status, 413);
  assert.equal((await f.send(path + '/bytes', 'POST', Buffer.from('x'), { 'Content-Type': 'image/svg+xml' })).status, 415);
  assert.equal((await f.send(path + '/bytes', 'POST', Buffer.from('x'), { 'Content-Encoding': 'gzip' })).status, 415);
  assert.equal((await f.send('manage/media-uploads', 'POST', { id, ...f.evidence, sourceUrl: 'https://user:password@example.invalid/' })).status, 422);
  assert.equal((await f.send('manage/media-uploads', 'POST', { id, ...f.evidence, storageKey: 'outside' })).status, 400);
  assert.equal(f.calls.includes('process'), false);
});

test('admin decisions require an explicit rights confirmation, recent assurance and an exact version', async () => {
  const f = fixture('administrator'); await f.send(path + '/bytes', 'POST', Buffer.from('x'));
  assert.equal((await f.send(path + '/decision', 'POST', { version: '2', outcome: 'approved', rightsConfirmed: false, reasonCode: null })).status, 422);
  assert.equal((await f.send(path + '/decision', 'POST', { version: '1', outcome: 'approved', rightsConfirmed: true, reasonCode: null })).status, 409);
  f.principal.reauthenticatedAt = '2020-01-01T00:00:00Z';
  assert.equal((await f.send(path + '/decision', 'POST', { version: '2', outcome: 'approved', rightsConfirmed: true, reasonCode: null })).status, 403);
  f.principal.reauthenticatedAt = new Date().toISOString();
  assert.equal((await f.send(path + '/decision', 'POST', { version: '2', outcome: 'approved', rightsConfirmed: true, reasonCode: null })).status, 200);
});

test('concurrent upload work is bounded without an unbounded decoder queue', async () => {
  const f = fixture(); let release; f.hold(new Promise((resolve) => { release = resolve; }));
  const first = f.send(path + '/bytes', 'POST', Buffer.from('1')), second = f.send(path + '/bytes', 'POST', Buffer.from('2'));
  while (f.calls.filter((s) => s === 'process').length < 2) await new Promise((resolve) => setTimeout(resolve, 1));
  const third = await f.send(path + '/bytes', 'POST', Buffer.from('3')); assert.equal(third.status, 429); assert.equal(third.headers.get('Retry-After'), '2');
  release(); await Promise.all([first, second]);
});
