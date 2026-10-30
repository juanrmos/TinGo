import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthHttp } from '../../../src/server/auth.ts';
import { createContentService, ContentError } from '../../../src/application/catalog/content-service.ts';
import { createCatalogWorkspaceService } from '../../../src/application/catalog/workspace-service.ts';
import { createContentClient } from '../../../src/infrastructure/http/content-client.ts';

const origin = 'https://tingo.example', token = 'B'.repeat(42) + 'A';
const id = '11111111-1111-4111-8111-111111111111';
const category = { entityId: id, publicId: 'synthetic', baseHeadVersion: '0', action: 'upsert', snapshot: { icon_key: 'pin', translations: [{ locale: 'es', name: 'Synthetic' }] } };
function fixture(role = 'operator', restricted = false) {
  const calls = [], seen = { titles: [], notes: [] };
  const principal = { accountId: id, role, restricted, expiresAt: '2030-01-01T00:00:00Z', reauthenticatedAt: new Date().toISOString() };
  let saved = { id, authorId: id, state: 'draft', version: '1', submittedVersion: null, submittedBy: null, decidedBy: null,
    rejectionReason: null, blockedByRemovalId: null, decisionCatalogRevision: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    submittedAt: null, decidedAt: null, members: [], categories: [], places: [], privateSecret: 'PRIVATE_STORE_FIELD' };
  const security = { sessionDigest: () => 'digest', randomId: () => id };
  const content = createContentService({
    async request() { calls.push('read'); return saved; },
    async save(d, target, version, set, title) {
      calls.push('save'); seen.titles.push(title); if (saved.state !== 'draft' || version !== saved.version) throw new ContentError('conflict');
      saved = { ...saved, version: '2', ...set, categories: set.categories.map((m) => ({ ...m, revisionId: id, currentHeadVersion: '0', redacted: false, privateSecret: 'PRIVATE_MEMBER' })) };
      return saved;
    },
    async submit(d, target, version) { calls.push('submit'); saved = { ...saved, version: '3', submittedVersion: '3', state: 'submitted' }; return saved; },
    async decide(d, target, version, outcome, reason, note) { calls.push(['decide', version]); seen.notes.push(note); saved = { ...saved, version: '4', state: outcome, reviewNote: note }; return saved; },
    async discard(d, target, version) {
      calls.push('discard'); if (saved.state !== 'draft' || version !== saved.version) throw new ContentError('conflict');
      saved = { ...saved, version: String(Number(version) + 1), state: 'discarded' }; return saved;
    }
  }, security);
  const workspace = createCatalogWorkspaceService({
    async catalog(d, query) { calls.push(['catalog', query]); return { categories: [{ entityId: id, publicId: 'nature', version: '1', status: 'published', name: 'Nature', updatedAt: '2026-01-02T03:04:05Z', draftNote: 'PRIVATE_CATEGORY' }],
      places: [{ entityId: id, publicId: 'falls', version: '1', status: 'published', name: 'Falls', kind: 'attraction', categoryName: 'Nature', updatedAt: '2026-01-02T03:04:05Z', draftNote: 'PRIVATE_PLACE' }],
      businesses: [], media: [{ id, credit: 'Approved', width: 800, height: 600, storage_key: 'PRIVATE_MEDIA' }], sources: [], requests: [], truncated: false }; },
    async live() { return category; },
    async source(d, target, url, title) { calls.push('source'); return { id, url, title, privateSecret: 'PRIVATE_SOURCE' }; }
  }, security);
  const handler = createAuthHttp({ origin, secret: 'A'.repeat(43), identity: { async session() { return principal; } }, throttle: {},
    content: { content, workspace, requests: { async createRequest() { calls.push('create'); return saved; } } } });
  async function send(path, method = 'GET', body, extra = {}, query = '') {
    const csrf = await handler.handle(new Request(origin + '/api/v1/auth/csrf/', { headers: { Cookie: '__Host-tingo_session=' + token } }), 'auth/csrf', '127.0.0.1');
    const headers = { Origin: origin, Cookie: '__Host-tingo_session=' + token + '; ' + csrf.headers.getSetCookie().map((v) => v.split(';')[0]).join('; '),
      'Content-Type': 'application/json', 'X-CSRF-Token': (await csrf.json()).csrfToken, ...extra };
    return handler.handle(new Request(origin + '/api/v1/' + path + '/' + query, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), path, '127.0.0.1');
  }
  return { send, calls, principal, seen };
}
const path = 'manage/content-requests/' + id;

test('content HTTP creates, saves, freezes and explicitly decides a versioned proposal with safe projections', async () => {
  const f = fixture('administrator');
  const created = await f.send('manage/content-requests', 'POST', {});
  assert.equal(created.status, 201); assert.equal(created.headers.get('Cache-Control'), 'no-store');
  assert.equal(created.headers.get('Location'), '/api/v1/' + path + '/');
  assert.equal(JSON.stringify(await created.json()).includes('PRIVATE_STORE_FIELD'), false);
  const saved = await f.send(path + '/members', 'PUT', { version: '1', categories: [category], places: [], title: null });
  assert.equal(saved.status, 200); assert.equal(JSON.stringify(await saved.json()).includes('PRIVATE_'), false);
  assert.equal((await f.send(path + '/submission', 'POST', { version: '2' })).status, 200);
  assert.equal((await f.send(path + '/members', 'PUT', { version: '3', categories: [category], places: [], title: null })).status, 409);
  assert.equal((await f.send(path + '/decision', 'POST', { version: '2', submittedVersion: '3', outcome: 'approved', reasonCode: null, note: null })).status, 409);
  assert.equal((await f.send(path + '/decision', 'POST', { version: '3', submittedVersion: '3', outcome: 'approved', reasonCode: null, note: null })).status, 200);
  assert.deepEqual(f.calls.at(-1), ['decide', '3']);
});

test('owners, restricted accounts, anonymous sessions and operators cannot bypass content/review authority', async () => {
  for (const [role, restricted] of [['business_owner', false], ['administrator', true]]) {
    const f = fixture(role, restricted);
    assert.equal((await f.send('manage/catalog')).status, 403);
    assert.equal((await f.send('manage/content-requests', 'POST', {})).status, 403);
    assert.deepEqual(f.calls, []);
  }
  const f = fixture();
  assert.equal((await f.send('manage/catalog', 'GET', undefined, { Cookie: '' })).status, 401);
  assert.equal((await f.send(path + '/decision', 'POST', { version: '3', submittedVersion: '3', outcome: 'approved', reasonCode: null, note: null })).status, 403);
  assert.deepEqual(f.calls, []);
});

test('content routes retain CSRF/origin/proxy protections, exact fields and bounded structured requests', async () => {
  const f = fixture();
  for (const headers of [{ 'X-CSRF-Token': 'bad' }, { Origin: 'https://other.example' }, { 'X-Forwarded-For': '127.0.0.1' }])
    assert.equal((await f.send('manage/content-requests', 'POST', {}, headers)).status, 403);
  assert.equal((await f.send('manage/content-requests', 'POST', { actorId: id })).status, 400);
  assert.equal((await f.send(path + '/members', 'PUT', { version: '1', categories: [{ ...category, actorId: id }], places: [], title: null })).status, 422);
  assert.equal((await f.send(path + '/members', 'PUT', { version: '1', categories: [{ ...category, snapshot: { ...category.snapshot, storage_key: 'private' } }], places: [], title: null })).status, 422);
  const large = { ...category, snapshot: { ...category.snapshot, translations: [{ locale: 'es', name: 'x'.repeat(9000) }] } };
  assert.equal((await f.send(path + '/members', 'PUT', { version: '1', categories: [large], places: [], title: null })).status, 200);
  assert.equal((await f.send(path + '/members', 'PUT', { version: '2', categories: [], places: [], title: null, extra: 'x'.repeat(270000) })).status, 413);
});

test('catalog queries are allowlisted, passive and private; source registration rejects credential URLs', async () => {
  const f = fixture();
  const catalog = await f.send('manage/catalog', 'GET', undefined, {}, '?q=waterfall');
  assert.equal(catalog.status, 200); assert.deepEqual(f.calls[0], ['catalog', 'waterfall']);
  assert.equal(JSON.stringify(await catalog.json()).includes('PRIVATE_MEDIA'), false);
  for (const query of ['?q=a&q=b', '?role=administrator', '?q=' + 'a'.repeat(81)])
    assert.ok([400, 422].includes((await f.send('manage/catalog', 'GET', undefined, {}, query)).status));
  for (const url of ['javascript:alert(1)', 'https://user:secret@example.invalid/'])
    assert.equal((await f.send('manage/content-sources', 'POST', { url, title: 'Source' })).status, 422);
  const source = await f.send('manage/content-sources', 'POST', { url: 'https://example.invalid/reference', title: 'Source' });
  assert.equal(source.status, 201); assert.equal(JSON.stringify(await source.json()).includes('PRIVATE_SOURCE'), false);
});

test('catalog rows expose the kind, category name and update time but no other stored fields', async () => {
  const { catalog } = await (await fixture().send('manage/catalog')).json();
  assert.deepEqual(catalog.places[0], { entityId: id, publicId: 'falls', version: '1', status: 'published', name: 'Falls', kind: 'attraction', categoryName: 'Nature', updatedAt: '2026-01-02T03:04:05Z' });
  assert.deepEqual(catalog.categories[0], { entityId: id, publicId: 'nature', version: '1', status: 'published', name: 'Nature', updatedAt: '2026-01-02T03:04:05Z' });
});

test('private browser catalog queries keep the canonical slash and uncertain mutations are never replayed', async () => {
  const calls = [], seen = { titles: [], notes: [] };
  const client = createContentClient(async (url, options) => {
    calls.push([url, options]);
    if (url.includes('csrf')) return Response.json({ csrfToken: 'synthetic' });
    if (options.method === 'POST') throw new Error('Lost response');
    return Response.json({ catalog: { categories: [], places: [], businesses: [], media: [], sources: [], requests: [], truncated: false } });
  });
  await client.catalog('a & b'); assert.equal(calls[0][0], '/api/v1/manage/catalog/?q=a%20%26%20b');
  await assert.rejects(client.create(), (e) => e.code === 'temporarily_unavailable');
  assert.equal(calls.filter(([url]) => url === '/api/v1/manage/content-requests/').length, 1);
});

test('a draft can be discarded once, with exact fields and the same authority as saving', async () => {
  const f = fixture();
  assert.equal((await f.send(path + '/discard', 'POST', { version: '1', actorId: id })).status, 400);
  assert.equal((await f.send(path + '/discard', 'POST', {})).status, 400);
  const discarded = await f.send(path + '/discard', 'POST', { version: '1' });
  assert.equal(discarded.status, 200); assert.equal((await discarded.json()).request.state, 'discarded');
  assert.equal((await f.send(path + '/discard', 'POST', { version: '1' })).status, 409);
  assert.equal((await f.send(path + '/members', 'PUT', { version: '2', categories: [category], places: [], title: null })).status, 409);
  assert.equal((await fixture('business_owner').send(path + '/discard', 'POST', { version: '1' })).status, 403);
});

test('a proposal title and a reviewer note travel with the save and the decision and are bounded', async () => {
  const f = fixture('administrator');
  const body = (title, version = '1') => ({ version, categories: [category], places: [], title });
  assert.equal((await f.send(path + '/members', 'PUT', body('Waterfalls route'))).status, 200);
  assert.equal((await f.send(path + '/members', 'PUT', body(null, '2'))).status, 200);
  assert.deepEqual(f.seen.titles, ['Waterfalls route', null]);
  for (const title of ['', ' padded ', 'x'.repeat(121), 'line\nbreak', 7])
    assert.equal((await f.send(path + '/members', 'PUT', body(title))).status, 422, String(title));
  assert.equal((await f.send(path + '/members', 'PUT', { version: '1', categories: [category], places: [] })).status, 400);
  assert.equal((await f.send(path + '/submission', 'POST', { version: '2' })).status, 200);
  const decide = (note) => f.send(path + '/decision', 'POST', { version: '3', submittedVersion: '3', outcome: 'rejected', reasonCode: 'other', note });
  for (const note of ['', ' padded ', 'x'.repeat(501), 'bell', 4]) assert.equal((await decide(note)).status, 422, String(note));
  assert.equal((await decide('Please add a source.\nThen resubmit.')).status, 200);
  assert.deepEqual(f.seen.notes, ['Please add a source.\nThen resubmit.']);
});
