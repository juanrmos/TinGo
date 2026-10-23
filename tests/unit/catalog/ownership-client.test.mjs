import test from 'node:test';
import assert from 'node:assert/strict';
import { createOwnershipClient } from '../../../src/infrastructure/http/ownership-client.ts';

const id = '11111111-1111-4111-8111-111111111111';
const member = { businessId: id, baseBusinessVersion: '1', ownerAccountId: null, revisionId: id,
  businessName: 'Synthetic business', currentBusinessVersion: '1', currentOwnerAccountId: null };
const request = { id, authorId: id, state: 'submitted', version: '3', submittedVersion: '3', submittedBy: id,
  decidedBy: null, rejectionReason: null, blockedByRemovalId: null, decisionCatalogRevision: null,
  createdAt: '2026-10-23T00:00:00Z', updatedAt: '2026-10-23T00:00:00Z', submittedAt: '2026-10-23T00:00:00Z', decidedAt: null, members: [member] };
const json = (value, status = 200) => new Response(JSON.stringify(value), { status });

test('ownership client sends exact saved versions/members with PUT and fresh CSRF', async () => {
  const calls = [];
  const client = createOwnershipClient(async (url, options) => {
    calls.push([url, options]);
    return url.endsWith('/csrf/') ? json({ csrfToken: 'fresh' }) : json({ request });
  });
  const saved = await client.save(request, [{ ...member, injectedActor: 'must not send' }]);
  assert.deepEqual(saved, request);
  const [url, options] = calls.at(-1);
  assert.equal(url, `/api/v1/manage/ownership-requests/${id}/members/`);
  assert.equal(options.method, 'PUT');
  assert.equal(options.headers['X-CSRF-Token'], 'fresh');
  assert.deepEqual(JSON.parse(options.body), { version: '3', members: [{ businessId: id, baseBusinessVersion: '1', ownerAccountId: null }] });
  await client.decide(request, 'rejected', 'conflict');
  assert.deepEqual(JSON.parse(calls.at(-1)[1].body), { version: '3', submittedVersion: '3', outcome: 'rejected', reasonCode: 'conflict' });
});

test('ownership client validates private projections and rejects unsafe paths before a request', async () => {
  let count = 0;
  const client = createOwnershipClient(async () => { count++; return json({ request: { ...request, privateSecret: 'hidden' } }); });
  await assert.rejects(client.request('../auth/session'), { code: 'invalid_input' });
  assert.equal(count, 0);
  assert.equal('privateSecret' in await client.request(id), false);
  for (const malformed of [{ ...request, createdAt: null }, { ...request, state: 'published' },
    { ...request, members: [{ ...member, baseBusinessVersion: '0' }] }]) {
    await assert.rejects(createOwnershipClient(async () => json({ request: malformed })).request(id), { code: 'temporarily_unavailable' });
  }
});

test('ownership writes never replay conflicts or unavailable decisions', async () => {
  let writes = 0;
  const client = createOwnershipClient(async (url) => {
    if (url.endsWith('/csrf/')) return json({ csrfToken: 'fresh' });
    writes++;
    return json({ error: { code: 'conflict' } }, 409);
  });
  await assert.rejects(client.decide(request, 'approved', null), { code: 'conflict' });
  assert.equal(writes, 1);
});
