import test from 'node:test';
import assert from 'node:assert/strict';
import { compareContentSnapshots } from '../../../src/domain/catalog/content-comparison.ts';
import { createContentClient } from '../../../src/infrastructure/http/content-client.ts';

const entityId = '11111111-1111-4111-8111-111111111111', requestId = '22222222-2222-4222-8222-222222222222';
const oldSnapshot = { root: { category_id: entityId, kind: 'attraction', latitude: -9.295, longitude: -75.995 },
  place_translations: [{ locale: 'es', name: 'Previous name' }] };
const nextSnapshot = { ...oldSnapshot, place_translations: [{ locale: 'es', name: '<script>Proposed name</script>' }] };
const member = { entityId, publicId: 'synthetic-place', baseHeadVersion: '1', currentHeadVersion: '1',
  revisionId: requestId, redacted: false, action: 'upsert', snapshot: nextSnapshot };
const request = () => ({ id: requestId, state: 'submitted', blockedByRemovalId: null, members: [], categories: [], places: [structuredClone(member)] });

test('comparison preserves exact bilingual old/new strings without interpreting markup', () => {
  const before = structuredClone(oldSnapshot), after = structuredClone(nextSnapshot);
  assert.deepEqual(compareContentSnapshots(before, after), [{ path: ['place_translations', 'row:1:es', 'name'], before: 'Previous name', after: '<script>Proposed name</script>' }]);
  assert.deepEqual(before, oldSnapshot); assert.deepEqual(after, nextSnapshot);
});
test('row identity survives reordering and exact decimal prices remain distinct strings', () => {
  const left = { price_quotes: [{ id: 'quote-a', amount_min: '9999999999.99', display_order: 0 }, { id: 'quote-b', amount_min: '0.00', display_order: 1 }] };
  const reordered = { price_quotes: [...left.price_quotes].reverse() };
  assert.deepEqual(compareContentSnapshots(left, reordered), []);
  const after = structuredClone(reordered); after.price_quotes[1].amount_min = '9999999999.98';
  assert.deepEqual(compareContentSnapshots(left, after), [{ path: ['price_quotes', 'row:2', 'amount_min'], before: '9999999999.99', after: '9999999999.98' }]);
  after.price_quotes[1].display_order = 2;
  assert.ok(compareContentSnapshots(left, after).some(change => change.before === 0 && change.after === 2));
});
test('new entries, withdrawals and missing/null/false/zero values retain their meaning', () => {
  const value = { root: { address: null, latitude: 0, is_primary: false, name: '' } };
  const added = compareContentSnapshots(null, value), removed = compareContentSnapshots(value, null);
  assert.equal(added.length, 4); assert.ok(added.every(change => change.before === undefined));
  assert.deepEqual(removed, added.map(change => ({ path: change.path, before: change.after, after: undefined })));
  assert.deepEqual(compareContentSnapshots({ root: { address: null } }, { root: {} }), [{ path: ['root', 'address'], before: null, after: undefined }]);
});
test('foreign-key translations and related media use compound identities', () => {
  const rows = [{ media_id: 'a', locale: 'es', alt_text: 'Uno' }, { media_id: 'b', locale: 'es', alt_text: 'Dos' }, { media_id: 'a', locale: 'en', alt_text: 'One' }];
  const next = [rows[2], rows[1], { ...rows[0], alt_text: 'Nuevo' }];
  assert.deepEqual(compareContentSnapshots({ place_media_translations: rows }, { place_media_translations: next }), [
    { path: ['place_media_translations', 'row:3:es', 'alt_text'], before: 'Uno', after: 'Nuevo' }
  ]);
});
test('ambiguous identities, malformed scalars and excessive nesting cannot yield a reviewable comparison', () => {
  assert.throws(() => compareContentSnapshots({}, { rows: [{ id: 'a' }, { id: 'a' }] }), /Ambiguous/);
  assert.throws(() => compareContentSnapshots({}, { value: NaN }), /Invalid/);
  const nested = {}; nested.child = nested;
  assert.throws(() => compareContentSnapshots({}, nested), /bounds/);
});
test('review client reads only the exact current base and produces a ready comparison', async () => {
  const calls = [], client = createContentClient(async (path, options) => {
    calls.push({ path, options });
    return Response.json({ member: { entityId, publicId: member.publicId, baseHeadVersion: '1', action: 'upsert', snapshot: oldSnapshot } });
  });
  const result = await client.comparison(request());
  assert.equal(result.state, 'ready'); assert.equal(result.members[0].differences[0].before, 'Previous name');
  assert.equal(calls.length, 1); assert.equal(calls[0].path, `/api/v1/manage/catalog/place/${entityId}/`);
  assert.ok(!calls[0].options.method || calls[0].options.method === 'GET');
});
test('new entry review needs no previous values and withdrawal compares against removal from publication', async () => {
  const client = createContentClient(async () => { throw new Error('New entries have no prior public version'); });
  const fresh = request(); fresh.places[0].baseHeadVersion = fresh.places[0].currentHeadVersion = '0';
  const result = await client.comparison(fresh);
  assert.equal(result.state, 'ready'); assert.ok(result.members[0].differences.every(change => change.before === undefined));
  const withdrawal = request(); withdrawal.places[0].action = 'withdraw'; withdrawal.places[0].snapshot = oldSnapshot;
  const withdrawn = await createContentClient(async () => Response.json({ member: { ...member, snapshot: oldSnapshot } })).comparison(withdrawal);
  assert.ok(withdrawn.members[0].differences.every(change => change.after === undefined));
});
test('known stale versions and versions changed during comparison never produce ready old/new values', async () => {
  const stale = request(); stale.places[0].currentHeadVersion = '2';
  const client = createContentClient(async () => { throw new Error('Known stale versions need no read'); });
  assert.deepEqual(await client.comparison(stale), { state: 'stale', members: [] });
  const racing = createContentClient(async () => Response.json({ member: { ...member, baseHeadVersion: '2', snapshot: oldSnapshot } }));
  assert.deepEqual(await racing.comparison(request()), { state: 'stale', members: [] });
});
test('redacted/mixed proposals, foreign identities, revoked access and unavailable bases fail closed', async () => {
  const client = createContentClient(async () => { throw new Error('No read for blocked requests'); });
  for (const changes of [{ state: 'draft' }, { blockedByRemovalId: entityId }, { members: [{}] }, { places: [{ ...member, redacted: true }] }]) {
    await assert.rejects(client.comparison({ ...request(), ...changes }), error => error.code === 'blocked_request');
  }
  const foreign = createContentClient(async () => Response.json({ member: { ...member, entityId: requestId } }));
  await assert.rejects(foreign.comparison(request()), error => error.code === 'temporarily_unavailable');
  for (const [status, code] of [[401, 'session_required'], [403, 'forbidden'], [503, 'temporarily_unavailable']]) {
    const broken = createContentClient(async () => Response.json({ error: { code } }, { status }));
    await assert.rejects(broken.comparison(request()), error => error.code === code);
  }
});
