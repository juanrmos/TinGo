import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createOwnershipClient } from '../../../src/infrastructure/http/ownership-client.ts';

export async function runOwnershipHttpCases({ send, json, asAccount, asAdmin, migrator }) {
  const passed = [];
  const browserTransport = createOwnershipClient(async (url) => send(String(url).replace('/api/v1/', '').replace(/\/$/, '')));
  const provision = async (role) => {
    const response = await send('admin/accounts', { method: 'POST', body: { email: `${role}-${randomUUID()}@example.invalid`, role } });
    assert.equal(response.status, 201); return response.json();
  };
  const owner = await provision('business_owner'), operator = await provision('operator'), other = await provision('operator');
  const operatorPassword = 'Synthetic ownership operator password', otherPassword = 'Synthetic other operator password';
  try {
    await asAccount(operator.account.email, operator.temporaryPassword);
    assert.equal((await send('manage/businesses', { method: 'POST', body: { name: 'Synthetic HTTP business' } })).status, 403);
    const changed = await send('password', { method: 'POST', body: { currentPassword: operator.temporaryPassword, newPassword: operatorPassword } });
    assert.equal(changed.status, 200); await json(changed);
    const reserved = await send('manage/businesses', { method: 'POST', body: { name: 'Synthetic HTTP business' } });
    assert.equal(reserved.status, 201); const business = (await reserved.json()).business;
    const created = await send('manage/ownership-requests', { method: 'POST', body: {} });
    assert.equal(created.status, 201); let proposal = (await created.json()).request;
    const path = 'manage/ownership-requests/' + proposal.id;
    assert.equal(proposal.authorId, operator.account.id);
    assert.equal((await browserTransport.request(proposal.id)).state, 'draft');
    assert.equal(created.headers.get('Cache-Control'), 'no-store');
    passed.push('H19 an unrestricted operator reserves a business and an attributed ownership draft; temporary sessions are denied');

    const members = [{ businessId: business.id, baseBusinessVersion: business.version, ownerAccountId: owner.account.id }];
    const saved = await send(path + '/members', { method: 'PUT', body: { version: proposal.version, members } });
    assert.equal(saved.status, 200); proposal = (await saved.json()).request;
    assert.equal((await migrator.query('SELECT count(*)::int AS count FROM business_owners WHERE business_id=$1', [business.id])).rows[0].count, 0);
    const submitted = await send(path + '/submission', { method: 'POST', body: { version: proposal.version } });
    assert.equal(submitted.status, 200); proposal = (await submitted.json()).request;
    assert.equal((await migrator.query('SELECT count(*)::int AS count FROM business_owners WHERE business_id=$1', [business.id])).rows[0].count, 0);
    assert.equal((await send(path + '/members', { method: 'PUT', body: { version: proposal.version, members } })).status, 409);
    assert.equal((await send(path + '/decision', { method: 'POST', body: { version: proposal.version, submittedVersion: proposal.submittedVersion, outcome: 'approved', reasonCode: null } })).status, 403);
    passed.push('H20 draft/submitted assignments never activate ownership; frozen membership and operator approval are refused');

    await asAdmin();
    const review = await send(path); assert.equal(review.status, 200);
    const reviewBody = await review.json(); assert.equal(reviewBody.request.members[0].currentOwnerAccountId, null);
    await asAccount(other.account.email, other.temporaryPassword);
    await json(await send('password', { method: 'POST', body: { currentPassword: other.temporaryPassword, newPassword: otherPassword } }));
    assert.equal((await send(path)).status, 403);
    await asAdmin();
    const decision = { version: proposal.version, submittedVersion: proposal.submittedVersion, outcome: 'approved', reasonCode: null };
    const approved = await send(path + '/decision', { method: 'POST', body: decision });
    assert.equal(approved.status, 200); const final = (await approved.json()).request;
    assert.equal(final.state, 'approved'); assert.notEqual(final.decidedBy, operator.account.id);
    assert.equal((await browserTransport.request(proposal.id)).state, 'approved');
    const active = (await migrator.query('SELECT account_id FROM business_owners WHERE business_id=$1', [business.id])).rows[0];
    assert.equal(active.account_id, owner.account.id);
    assert.equal((await migrator.query('SELECT version::text FROM businesses WHERE id=$1', [business.id])).rows[0].version, '2');
    passed.push('H21 administrators review others’ drafts and activate ownership atomically; unrelated operators cannot read them');

    const rejectionCreated = await send('manage/ownership-requests', { method: 'POST', body: {} });
    let rejected = (await rejectionCreated.json()).request;
    const rejectPath = 'manage/ownership-requests/' + rejected.id;
    rejected = (await (await send(rejectPath + '/members', { method: 'PUT', body: { version: rejected.version, members: [{ businessId: business.id, baseBusinessVersion: '2', ownerAccountId: null }] } })).json()).request;
    rejected = (await (await send(rejectPath + '/submission', { method: 'POST', body: { version: rejected.version } })).json()).request;
    const rejection = await send(rejectPath + '/decision', { method: 'POST', body: { version: rejected.version, submittedVersion: rejected.submittedVersion, outcome: 'rejected', reasonCode: 'conflict' } });
    assert.equal(rejection.status, 200); assert.equal((await rejection.json()).request.rejectionReason, 'conflict');
    assert.equal((await migrator.query('SELECT account_id FROM business_owners WHERE business_id=$1', [business.id])).rows[0].account_id, owner.account.id);
    assert.equal((await migrator.query('SELECT version::text FROM businesses WHERE id=$1', [business.id])).rows[0].version, '2');
    passed.push('H22 controlled rejection preserves the previously approved owner and business version');

    const staleCreated = await send('manage/ownership-requests', { method: 'POST', body: {} });
    let stale = (await staleCreated.json()).request;
    const stalePath = 'manage/ownership-requests/' + stale.id;
    const staleSave = await send(stalePath + '/members', { method: 'PUT', body: { version: stale.version, members } });
    if (staleSave.status === 200) {
      stale = (await staleSave.json()).request;
      assert.equal((await send(stalePath + '/submission', { method: 'POST', body: { version: stale.version } })).status, 409);
    } else assert.equal(staleSave.status, 409);
    assert.equal((await send(path + '/decision', { method: 'POST', body: { ...decision, version: '1' } })).status, 409);
    passed.push('H23 stale business bases and stale reviewed proposal versions cannot replace current ownership');

    await asAccount(owner.account.email, owner.temporaryPassword);
    assert.equal((await send(path)).status, 403);
    await asAdmin();
    const malformed = await send(path + '/members', { method: 'PUT', body: { version: '1', members: [{ ...members[0], actorId: owner.account.id }] } });
    assert.equal(malformed.status, 422);
    assert.equal((await send(path, { headers: { Forwarded: 'for=1.2.3.4' } })).status, 403);
    passed.push('H24 owner-role access, injected member actors and forwarded-peer spoofing fail closed on ownership routes');
  } finally { await asAdmin(); }
  return passed;
}
