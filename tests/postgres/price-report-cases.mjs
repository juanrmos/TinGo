import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { createPriceReportService } from '../../src/application/catalog/price-report-service.ts';
import { createPostgresPriceReportStore } from '../../src/infrastructure/postgres/price-report-store.ts';
import { createOwnershipService } from '../../src/application/catalog/ownership-service.ts';
import { createPostgresOwnershipStore } from '../../src/infrastructure/postgres/ownership-store.ts';
import { createContentService } from '../../src/application/catalog/content-service.ts';
import { createPostgresContentStore } from '../../src/infrastructure/postgres/content-store.ts';
import { createCatalogWorkspaceService } from '../../src/application/catalog/workspace-service.ts';
import { createPostgresWorkspaceStore } from '../../src/infrastructure/postgres/workspace-store.ts';
import { identitySecurity } from '../../src/infrastructure/security/identity-security.mjs';

export async function priceReportCases({ migration, runtime, identity, tokens }) {
  const reports = createPriceReportService(createPostgresPriceReportStore(runtime),identitySecurity);
  const owner=tokens.business_owner, operator=tokens.operator, admin=tokens.administrator;
  const context=await reports.context(owner,'hotel-shushupe');
  assert.equal(context.items.length,4);
  await assert.rejects(reports.context(operator,'hotel-shushupe'),e=>e.code==='forbidden');
  await assert.rejects(reports.context(owner,'hotel-grand-villa-rosa'),e=>e.code==='not_found');
  const stateBefore=(await migration.query('SELECT revision::text,updated_at FROM catalog_state')).rows[0];
  const intent={id:randomUUID(),businessId:context.businessId,placeId:context.placeId,baseRevisionId:context.baseRevisionId,baseHeadVersion:context.baseHeadVersion,status:'changed'};
  const contender=new Client({...runtime.connectionParameters,password:runtime.password}); await contender.connect();
  try {
    const concurrent=createPriceReportService(createPostgresPriceReportStore(contender),identitySecurity);
    const pair=await Promise.all([reports.create(owner,intent),concurrent.create(owner,intent)]);
    assert.deepEqual(pair.map(r=>r.replayed).sort(),[false,true]);
    const raced=await reports.create(owner,{...intent,id:randomUUID(),status:'unchanged'});
    const outcomes=await Promise.allSettled([
      reports.review(operator,raced.report.id,{id:randomUUID(),version:'1',outcome:'acknowledged',followupRequestId:null}),
      concurrent.review(admin,raced.report.id,{id:randomUUID(),version:'1',outcome:'dismissed',followupRequestId:null})]);
    assert.equal(outcomes.filter(r=>r.status==='fulfilled').length,1);
    assert.equal(outcomes.find(r=>r.status==='rejected').reason.code,'conflict');
  } finally { await contender.end(); }
  assert.equal((await reports.create(owner,intent)).replayed,true);
  await assert.rejects(reports.create(owner,{...intent,status:'unchanged'}),e=>e.code==='conflict');
  await assert.rejects(reports.create(owner,{...intent,id:randomUUID(),baseHeadVersion:String(BigInt(intent.baseHeadVersion)+1n)}),e=>e.code==='stale_public_base');
  const other=await identity.login('other-owner@catalog.example.invalid','Synthetic catalog password 2026!');
  assert.equal((await reports.list(other.token,false,null)).items.length,0);
  await assert.rejects(reports.create(other.token,intent),e=>e.code==='not_found');
  await assert.rejects(reports.list(other.token,false,null,intent.id),e=>e.code==='invalid_input');
  await assert.rejects(runtime.query('SELECT * FROM owner_price_reports'),e=>e.code==='42501');
  await assert.rejects(runtime.query('SELECT tingo_review.report_projection($1)',[intent.id]),e=>e.code==='42501');
  const ownership=createOwnershipService(createPostgresOwnershipStore(runtime),identitySecurity);
  const content=createContentService(createPostgresContentStore(runtime),identitySecurity);
  const workspace=createCatalogWorkspaceService(createPostgresWorkspaceStore(runtime),identitySecurity);
  let draft=await ownership.createRequest(operator);
  const member=await workspace.live(operator,'place',intent.placeId);
  await content.save(operator,draft.id,draft.version,{categories:[],places:[member]});
  const review={id:randomUUID(),version:'1',outcome:'proposal_created',followupRequestId:draft.id};
  const linked=await reports.review(operator,intent.id,review); assert.equal(linked.report.state,'pending'); assert.equal(linked.report.version,'2');
  assert.equal((await reports.review(operator,intent.id,review)).replayed,true);
  await assert.rejects(reports.review(admin,intent.id,{...review,id:randomUUID()}),e=>e.code==='conflict');
  const closed=await reports.review(admin,intent.id,{id:randomUUID(),version:'2',outcome:'acknowledged',followupRequestId:null});
  assert.equal(closed.report.state,'closed'); assert.equal(closed.report.followupRequestId,draft.id);
  assert.equal((await reports.list(operator,true,'closed')).items.some(r=>r.id===intent.id),true);
  assert.deepEqual((await migration.query('SELECT revision::text,updated_at FROM catalog_state')).rows[0],stateBefore);
  assert.equal((await content.request(operator,draft.id)).state,'draft');
  await identity.logout(other.token);
  process.stdout.write('Price-report PostgreSQL checks passed: scoped context, concurrent idempotent creation/competing review, stale-base denial, private grants, draft linkage, version conflicts and closure without publication.\n');
  return {reports,intent,draftId:draft.id,async advancePublication() {
    const live=await workspace.live(operator,'place',intent.placeId);
    const snapshot=live.snapshot,now=new Date(Date.now()-60000).toISOString(),day=now.slice(0,10);
    // Explicitly synthetic verification/rates in this disposable fixture only.
    Object.assign(snapshot.root,{arrival_latitude:snapshot.root.latitude,arrival_longitude:snapshot.root.longitude,
      arrival_verified_at:now,verified_at:now,source_checked_on:day});
    for(const quote of snapshot.price_quotes) Object.assign(quote,{price_kind:'exact',amount_min:'120.00',amount_max:null,
      currency_code:'PEN',charging_unit:'room_night',checked_on:day,source_id:snapshot.place_sources[0].source_id});
    let update=await ownership.createRequest(operator);
    update=await content.save(operator,update.id,update.version,{categories:[],places:[{...live,snapshot}]});
    update=await content.submit(operator,update.id,update.version);
    await content.decide(admin,update.id,update.submittedVersion,'approved');
    const stale=(await reports.list(owner,false,null)).items.find(r=>r.state==='pending');
    assert.equal(stale.staleReason,'new_revision');
    assert.equal((await reports.create(owner,intent)).replayed,true);
    await assert.rejects(reports.create(owner,{...intent,id:randomUUID()}),e=>e.code==='stale_public_base');
    await assert.rejects(reports.review(operator,stale.id,{id:randomUUID(),version:stale.version,outcome:'proposal_created',followupRequestId:draft.id}),e=>e.code==='stale_public_base');
    assert.equal((await reports.review(operator,stale.id,{id:randomUUID(),version:stale.version,outcome:'dismissed',followupRequestId:null})).report.state,'closed');
  },async quota() {
    const count=(await migration.query('SELECT count(*)::int AS n FROM owner_price_reports WHERE owner_account_id=$1',[(await identity.session(owner)).accountId])).rows[0].n;
    for(let i=count;i<20;i++) await reports.create(owner,{...intent,id:randomUUID(),status:'unchanged'});
    await assert.rejects(reports.create(owner,{...intent,id:randomUUID()}),e=>e.code==='quota_exceeded');
    assert.equal((await reports.create(owner,intent)).replayed,true);
  }};
}
