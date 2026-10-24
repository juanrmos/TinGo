import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createAccountService } from '../../src/application/identity/account-service.ts';
import { createPostgresAccountStore } from '../../src/infrastructure/postgres/account-store.ts';
import { createOwnershipService } from '../../src/application/catalog/ownership-service.ts';
import { createPostgresOwnershipStore } from '../../src/infrastructure/postgres/ownership-store.ts';
import { identitySecurity } from '../../src/infrastructure/security/identity-security.mjs';

export async function managementDirectoryCases({ migration, runtime, tokens }) {
  const accounts = createAccountService(createPostgresAccountStore(runtime), identitySecurity);
  const ownership = createOwnershipService(createPostgresOwnershipStore(runtime), identitySecurity);
  const accountIds = [], businessIds = [], requestIds = [];
  const operatorId = (await migration.query('SELECT account_id FROM sessions WHERE token_digest=$1',
    [identitySecurity.sessionDigest(tokens.operator)])).rows[0].account_id;
  for (let index = 0; index < 30; index++) {
    const accountId = randomUUID(), businessId = randomUUID(), requestId = randomUUID();
    accountIds.push(accountId); businessIds.push(businessId); requestIds.push(requestId);
    await migration.query(`INSERT INTO accounts(id,email,password_hash,role_code,status)
      VALUES($1,$2,'synthetic-directory-only','business_owner',$3)`, [accountId, `directory-${String(index).padStart(2,'0')}@example.invalid`, index === 29 ? 'disabled' : 'active']);
    await migration.query('INSERT INTO businesses(id) VALUES($1)', [businessId]);
    await migration.query('INSERT INTO business_payloads(business_id,name) VALUES($1,$2)', [businessId, `Directory fixture ${String(index).padStart(2,'0')}`]);
    await migration.query('INSERT INTO change_requests(id,author_id) VALUES($1,$2)', [requestId, operatorId]);
    await migration.query('INSERT INTO business_ownership_revisions(id,change_request_id,business_id,base_business_version,owner_account_id) VALUES($1,$2,$3,1,$4)',
      [randomUUID(), requestId, businessId, accountId]);
  }
  const allAccount = { q: 'directory-', role: 'business_owner', status: null, after: null };
  const first = await accounts.list(tokens.administrator, allAccount);
  assert.equal(first.items.length, 25); assert.equal(first.nextAfter, first.items.at(-1).accountId);
  const second = await accounts.list(tokens.administrator, { ...allAccount, after: first.nextAfter });
  assert.equal(second.items.length, 5); assert.equal(second.nextAfter, null);
  assert.deepEqual([...first.items,...second.items].map((a) => a.accountId), accountIds.sort());
  const disabled = await accounts.list(tokens.administrator, { ...allAccount, status: 'disabled' });
  assert.equal(disabled.items.length, 1);
  assert.equal((await accounts.list(tokens.administrator, { ...allAccount, q: 'DIRECTORY-00@EXAMPLE.INVALID' })).items.length, 1);
  for (const role of ['operator', 'business_owner']) await assert.rejects(accounts.list(tokens[role], allAccount), (e) => e.code === 'forbidden');
  const query = { q: 'Directory fixture', state: null, after: null };
  for (const kind of ['businesses','requests','owners']) {
    const q = { ...query, q: kind === 'owners' ? 'directory-' : query.q };
    const page = await ownership.list(tokens.operator, kind, q);
    assert.equal(page.items.length, 25);
    const last = await ownership.list(tokens.operator, kind, { ...q, after: page.nextAfter });
    assert.equal(last.items.length, kind === 'owners' ? 4 : 5); assert.equal(last.nextAfter, null);
    assert.equal(new Set([...page.items,...last.items].map((r) => r.id)).size, kind === 'owners' ? 29 : 30);
    assert.equal((await ownership.list(tokens.operator, kind, { ...q, q: '%' })).items.length, 0);
    await assert.rejects(ownership.list(tokens.business_owner, kind, q), (e) => e.code === 'forbidden');
  }
  const adminRequest = await ownership.createRequest(tokens.administrator);
  assert.equal((await ownership.list(tokens.operator, 'requests', { ...query, q: adminRequest.id })).items.length, 0);
  assert.equal((await ownership.list(tokens.administrator, 'requests', { ...query, q: adminRequest.id })).items.length, 1);
  assert.equal((await ownership.list(tokens.operator, 'requests', { ...query, state: 'submitted' })).items.length, 0);
  // A category request, even with an ownership member, is not an assignment-only proposal.
  const category = randomUUID();
  await migration.query('INSERT INTO categories(id) VALUES($1)', [category]);
  await migration.query("INSERT INTO category_revisions(id,category_id,change_request_id,base_head_version,action) VALUES($1,$2,$3,0,'upsert')", [randomUUID(), category, requestIds[0]]);
  assert.equal((await ownership.list(tokens.operator, 'requests', { ...query, q: requestIds[0] })).items.length, 0);
  const before = (await migration.query('SELECT last_seen_at FROM sessions WHERE token_digest=$1', [identitySecurity.sessionDigest(tokens.operator)])).rows[0];
  await ownership.list(tokens.operator, 'owners', { ...query, q: '' });
  assert.deepEqual((await migration.query('SELECT last_seen_at FROM sessions WHERE token_digest=$1', [identitySecurity.sessionDigest(tokens.operator)])).rows[0], before);
  await assert.rejects(runtime.query('SELECT * FROM accounts'), (e) => e.code === '42501');
  await assert.rejects(runtime.query('SELECT * FROM business_payloads'), (e) => e.code === '42501');
  await assert.rejects(runtime.query("SELECT tingo_review.ownership_directory($1,'owners','', 'draft',NULL)", [identitySecurity.sessionDigest(tokens.operator)]), (e) => e.message === 'invalid_input');
  await migration.query("UPDATE sessions SET created_at=created_at-interval '17 minutes', reauthenticated_at=clock_timestamp()-interval '16 minutes' WHERE token_digest=$1", [identitySecurity.sessionDigest(tokens.administrator)]);
  await assert.rejects(accounts.list(tokens.administrator, allAccount), (e) => e.code === 'reauthentication_required');
  await migration.query("UPDATE sessions SET created_at=created_at+interval '17 minutes', reauthenticated_at=clock_timestamp() WHERE token_digest=$1", [identitySecurity.sessionDigest(tokens.administrator)]);
  process.stdout.write('Directory PostgreSQL passed: exact 25/5 pages, literal search, role/status/state filters, active candidates, author isolation, mixed-request exclusion, passive sessions and private grants.\n');
}
