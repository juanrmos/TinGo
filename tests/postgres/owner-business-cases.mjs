import assert from 'node:assert/strict';
import { createOwnerBusinessService } from '../../src/application/catalog/owner-business-service.ts';
import { createPostgresOwnerBusinessStore } from '../../src/infrastructure/postgres/owner-business-store.ts';
import { createOwnershipService } from '../../src/application/catalog/ownership-service.ts';
import { createPostgresOwnershipStore } from '../../src/infrastructure/postgres/ownership-store.ts';
import { identitySecurity } from '../../src/infrastructure/security/identity-security.mjs';
import { randomUUID } from 'node:crypto';
import { priceReportCases } from './price-report-cases.mjs';

// Called only by the owned disposable PostgreSQL/browser harness.
export async function ownerBusinessCases({ migration, runtime, identity, tokens, browserCheck }) {
  const owner = tokens.business_owner, admin = tokens.administrator, operator = tokens.operator;
  const lookup = createOwnerBusinessService(createPostgresOwnerBusinessStore(runtime), identitySecurity);
  const assignments = createOwnershipService(createPostgresOwnershipStore(runtime), identitySecurity);
  const ownerId = (await identity.session(owner)).accountId;
  assert.deepEqual(await lookup.list(owner), { items: [], nextCursor: null });
  await assert.rejects(lookup.list(operator), (e) => e.code === 'forbidden');
  await assert.rejects(lookup.list('invalid'), (e) => e.code === 'session_required');
  await assert.rejects(runtime.query('SELECT * FROM business_owners'), (e) => e.code === '42501');
  const hotel = (await migration.query(`SELECT e.business_id AS id,b.version::text FROM tingo_public.eligible_places e
    JOIN businesses b ON b.id=e.business_id WHERE e.public_id='hotel-shushupe'`)).rows[0];
  const businesses = [hotel];
  for (let n = 0; n < 21; n++) businesses.push(await assignments.createBusiness(operator, `Synthetic assigned business ${n}`));
  const members = businesses.map((b) => ({ businessId: b.id, baseBusinessVersion: b.version, ownerAccountId: ownerId }));
  async function prepare(members) {
    let proposal = await assignments.createRequest(operator);
    proposal = await assignments.save(operator, proposal.id, proposal.version, members);
    return assignments.submit(operator, proposal.id, proposal.version);
  }
  const proposal = await prepare(members);
  assert.equal((await lookup.list(owner)).items.length, 0);
  await assignments.decide(admin, proposal.id, proposal.submittedVersion, 'approved');
  const idle = (await migration.query('SELECT last_seen_at FROM sessions WHERE token_digest=$1', [identitySecurity.sessionDigest(owner)])).rows[0];
  const first = await lookup.list(owner), second = await lookup.list(owner, first.nextCursor);
  assert.equal(first.items.length, 20); assert.equal(second.items.length, 2); assert.equal(second.nextCursor, null);
  const all = [...first.items, ...second.items]; assert.equal(new Set(all.map((b) => b.id)).size, 22);
  assert.equal(all.find((b) => b.id === hotel.id).places[0].publicId, 'hotel-shushupe');
  assert.ok(all.some((b) => b.places.length === 0));
  assert.deepEqual((await migration.query('SELECT last_seen_at FROM sessions WHERE token_digest=$1', [identitySecurity.sessionDigest(owner)])).rows[0], idle);
  assert.deepEqual((await lookup.list(admin)).items, []);
  const priceReports=await priceReportCases({migration,runtime,identity,tokens});
  await browserCheck();
  await priceReports.quota();
  await priceReports.advancePublication();
  // A new owner account sees nothing until an administrator activates reassignment.
  const { rows: [other] } = await migration.query("SELECT id FROM accounts WHERE email='other-owner@catalog.example.invalid'");
  const otherSession = await identity.login('other-owner@catalog.example.invalid', 'Synthetic catalog password 2026!');
  assert.equal((await lookup.list(otherSession.token)).items.length, 0);
  const reassignment = await prepare([{ businessId: hotel.id, baseBusinessVersion: String(BigInt(hotel.version) + 1n), ownerAccountId: other.id }]);
  const contains = async (token) => { const first = await lookup.list(token); return [...first.items, ...(first.nextCursor ? (await lookup.list(token, first.nextCursor)).items : [])].some((b) => b.id === hotel.id); };
  assert.equal(await contains(owner), true); assert.equal(await contains(otherSession.token), false);
  await assignments.decide(admin, reassignment.id, reassignment.submittedVersion, 'approved');
  assert.equal(await contains(owner), false); assert.equal(await contains(otherSession.token), true);
  assert.equal((await priceReports.reports.list(owner,false,null)).items.length,0);
  assert.equal((await priceReports.reports.list(otherSession.token,false,null)).items.length,0);
  await assert.rejects(priceReports.reports.create(owner,priceReports.intent),e=>e.code==='not_found');
  const priceContext=await priceReports.reports.context(otherSession.token,'hotel-shushupe');
  const newIntent={...priceReports.intent,id:randomUUID(),businessId:priceContext.businessId,placeId:priceContext.placeId,baseRevisionId:priceContext.baseRevisionId,baseHeadVersion:priceContext.baseHeadVersion};
  await assert.rejects(priceReports.reports.create(otherSession.token,{...newIntent,id:priceReports.intent.id}),e=>e.code==='not_found');
  for(let i=0;i<7;i++) await priceReports.reports.create(otherSession.token,{...newIntent,id:i===0?newIntent.id:randomUUID()});
  const inbox=await priceReports.reports.list(operator,true,'pending');
  assert.equal(inbox.items.length,20); assert.ok(inbox.nextCursor);
  assert.ok((await priceReports.reports.list(operator,true,'pending',inbox.nextCursor)).items.length>0);
  const revision = (await migration.query("SELECT live_revision_id FROM places p JOIN place_public_ids i ON i.place_id=p.id WHERE i.public_id='hotel-shushupe'")).rows[0].live_revision_id;
  const media = (await migration.query('SELECT media_id FROM place_media WHERE place_revision_id=$1 AND is_primary', [revision])).rows[0].media_id;
  await migration.query("UPDATE media_asset_payloads SET rights_status='rejected' WHERE id=$1", [media]);
  assert.equal((await lookup.list(otherSession.token)).items[0].places.length, 0);
  assert.equal((await priceReports.reports.list(otherSession.token,false,null)).items[0].staleReason,'unavailable');
  assert.equal((await priceReports.reports.create(otherSession.token,newIntent)).replayed,true);
  await assert.rejects(priceReports.reports.review(operator,newIntent.id,{id:randomUUID(),version:'1',outcome:'proposal_created',followupRequestId:priceReports.draftId}),e=>e.code==='stale_public_base');
  assert.equal((await priceReports.reports.review(operator,newIntent.id,{id:randomUUID(),version:'1',outcome:'dismissed',followupRequestId:null})).report.state,'closed');
  await identity.logout(otherSession.token);
  await assert.rejects(lookup.list(otherSession.token), (e) => e.code === 'session_required');
  await migration.query("UPDATE accounts SET password_change_required=true,temporary_password_expires_at=clock_timestamp()+interval '1 day' WHERE id=$1", [ownerId]);
  const restrictedOwner = await identity.login('business_owner@catalog.example.invalid', 'Synthetic catalog password 2026!');
  await assert.rejects(lookup.list(restrictedOwner.token), (e) => e.code === 'password_change_required');
  await migration.query('UPDATE accounts SET password_change_required=false,temporary_password_expires_at=null WHERE id=$1', [ownerId]);
  const activeOwner = await identity.login('business_owner@catalog.example.invalid', 'Synthetic catalog password 2026!');
  assert.equal((await lookup.list(activeOwner.token)).items.length, 20);
  await migration.query("UPDATE accounts SET status='disabled',version=version+1 WHERE id=$1", [ownerId]);
  await assert.rejects(lookup.list(activeOwner.token), (e) => e.code === 'session_required');
  process.stdout.write('Owner PostgreSQL checks passed: approved-only assignment, multiple businesses, stable pagination, no private table grants, passive reads, reassignment, rights withdrawal and disabled/revoked access.\n');
}
