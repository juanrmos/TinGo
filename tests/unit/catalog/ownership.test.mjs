import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createOwnershipService } from '../../../src/application/catalog/ownership-service.ts';
import { createPostgresOwnershipStore } from '../../../src/infrastructure/postgres/ownership-store.ts';

const code = (expected) => (error) => error.code === expected;
const id = randomUUID();
const security = { sessionDigest: (token) => token === 'valid' ? 'digest' : null, randomId: randomUUID };

test('ownership input rejects invalid versions ids names and ambiguous member sets before persistence', async () => {
  const store = new Proxy({}, { get() { return () => { throw new Error('Unexpected persistence'); }; } });
  const service = createOwnershipService(store, security);
  await assert.rejects(service.createRequest('bad'), code('session_required'));
  for (const value of ['0','01','-1','1.0','9223372036854775808',1,null,undefined]) {
    await assert.rejects(service.save('valid', id, value, []), code('invalid_input'));
    await assert.rejects(service.submit('valid', id, value), code('invalid_input'));
    await assert.rejects(service.decide('valid', id, value, 'approved'), code('invalid_input'));
  }
  for (const name of ['', ' business', 'business ', 'x'.repeat(201), 'a\nb', '\ud800', null]) await assert.rejects(service.createBusiness('valid', name), code('invalid_input'));
  await assert.rejects(service.request('valid', 'bad'), code('invalid_input'));
  const member = { businessId: id, baseBusinessVersion: '1', ownerAccountId: null };
  for (const members of [null, [null], [member, { ...member, businessId: id.toUpperCase() }],
    [{ ...member, baseBusinessVersion: '0' }], [{ ...member, ownerAccountId: 'bad' }], Array(101).fill(member)]) {
    await assert.rejects(service.save('valid', id, '1', members), code('invalid_input'));
  }
  for (const args of [['approved','other'], ['rejected',null], ['rejected',''], ['invalid',null]]) {
    await assert.rejects(service.decide('valid', id, '2', ...args), code('invalid_input'));
  }
});

test('directory state filters are limited to the kind they describe', async () => {
  const calls = [];
  const service = createOwnershipService({ list: async (_digest, kind, query) => { calls.push([kind, query.state]); return { items: [], nextAfter: null }; } }, security);
  for (const [kind, state] of [['businesses', null], ['businesses', 'assigned'], ['businesses', 'unassigned'], ['requests', 'draft'], ['owners', null]]) {
    await service.list('valid', kind, { q: '', state, after: null });
  }
  assert.equal(calls.length, 5);
  for (const [kind, state] of [['businesses', 'draft'], ['requests', 'assigned'], ['owners', 'assigned'], ['businesses', 'ASSIGNED'], ['requests', '']]) {
    await assert.rejects(service.list('valid', kind, { q: '', state, after: null }), code('invalid_input'));
  }
});

test('ownership service generates revision ids without accepting caller revisions or mutating input', async () => {
  let saved;
  const service = createOwnershipService({ save: async (...args) => { saved = args; return 'saved'; } }, security);
  const member = Object.freeze({ businessId: id, baseBusinessVersion: '9007199254740993', ownerAccountId: null, revisionId: 'untrusted' });
  assert.equal(await service.save('valid', id, '2', [member]), 'saved');
  assert.deepEqual(saved.slice(0,3), ['digest',id,'2']);
  assert.match(saved[3][0].revisionId, /^[0-9a-f-]{36}$/);
  assert.notEqual(saved[3][0].revisionId, member.revisionId);
  assert.equal(saved[3][0].baseBusinessVersion, member.baseBusinessVersion);
});

test('ownership adapter binds member data and translates only known domain exceptions', async () => {
  let called;
  const expected = { id, version: '9223372036854775807', members: [] };
  const store = createPostgresOwnershipStore({ query: async (...args) => { called = args; return { rows: [{ result: expected }] }; } });
  const members = [{ revisionId: randomUUID(), businessId: id, baseBusinessVersion: '1', ownerAccountId: null }];
  assert.equal(await store.save('digest', id, '1', members, 'audit'), expected);
  assert.equal(called[0].includes('$4::jsonb'), true);
  assert.deepEqual(JSON.parse(called[1][3]), members);
  const domain = createPostgresOwnershipStore({ query: async () => { throw { code: 'P0001', message: 'stale_public_base' }; } });
  await assert.rejects(domain.request('digest', id), code('stale_public_base'));
  for (const failure of [{ code:'42501', message:'permission denied' }, { code:'P0001', message:'audit failure' }]) {
    const broken = createPostgresOwnershipStore({ query: async () => { throw failure; } });
    await assert.rejects(broken.request('digest', id), (error) => error === failure);
  }
  await assert.rejects(createPostgresOwnershipStore({ query: async () => ({ rows: [] }) }).request('digest', id), /returned no result/);
});
