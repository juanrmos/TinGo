import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createContentService } from '../../../src/application/catalog/content-service.ts';
import { createPostgresContentStore } from '../../../src/infrastructure/postgres/content-store.ts';
import { createOwnershipService } from '../../../src/application/catalog/ownership-service.ts';
import { createPostgresOwnershipStore } from '../../../src/infrastructure/postgres/ownership-store.ts';
import { createAccountService } from '../../../src/application/identity/account-service.ts';
import { createPostgresAccountStore } from '../../../src/infrastructure/postgres/account-store.ts';
import { createIdentityService } from '../../../src/application/identity/identity-service.ts';
import { createPostgresIdentityStore } from '../../../src/infrastructure/postgres/identity-store.ts';
import { identitySecurity } from '../../../src/infrastructure/security/identity-security.mjs';
import { provinceRegion } from '../../../src/data/province-region.ts';

const code=(expected)=>(error)=>error.code===expected;
export async function runContentCases({ bootstrap,migrator,runtime,secondRuntime,adminToken,adminId,failAudit,clearAuditFailure }) {
  if (process.env.TINGO_DISPOSABLE_TEST!=='1') throw new Error('Disposable sidecar marker required');
  const passed=[];
  const service=createContentService(createPostgresContentStore(runtime),identitySecurity);
  const second=createContentService(createPostgresContentStore(secondRuntime),identitySecurity);
  const ownership=createOwnershipService(createPostgresOwnershipStore(runtime),identitySecurity);
  const accounts=createAccountService(createPostgresAccountStore(runtime),identitySecurity);
  const identity=createIdentityService(createPostgresIdentityStore(runtime),identitySecurity);
  const provision=async(role)=>{
    const created=await accounts.createAccount(adminToken,`${randomUUID()}@example.invalid`,role);
    const login=await identity.login(created.account.email,created.temporaryPassword);
    const session=await identity.changeOwnPassword(login.token,created.temporaryPassword,'Synthetic content permanent password');
    return { id:created.account.accountId,token:session.token };
  };
  const operator=await provision('operator'),other=await provision('operator'),owner=await provision('business_owner');
  const clock=(await migrator.query("SELECT current_date::text AS day,(clock_timestamp()-interval '1 minute')::text AS moment")).rows[0];
  const newAsset=async()=>{
    const id=randomUUID();
    await migrator.query('INSERT INTO media_assets(id) VALUES($1)',[id]);
    await migrator.query("INSERT INTO media_asset_payloads(id,storage_key,width,height,credit,rights_status,rights_evidence_ref,rights_checked_at) VALUES($1,$2,1000,640,'Synthetic fixture','approved','synthetic offline review',$3)",[id,`synthetic/${id}.webp`,clock.moment]);
    return id;
  };
  const newSource=async()=>{
    const id=randomUUID();await migrator.query('INSERT INTO sources(id) VALUES($1)',[id]);
    await migrator.query("INSERT INTO source_payloads(id,url,title) VALUES($1,'https://example.invalid/fixture','Synthetic evidence')",[id]);return id;
  };
  const asset=await newAsset(),source=await newSource();
  const category=()=>({ entityId:randomUUID(),publicId:`category-${randomUUID()}`,baseHeadVersion:'0',action:'upsert',snapshot:{ icon_key:'landmark',translations:[{ locale:'es',name:'Synthetic category' }] } });
  const cat=category();
  const place=(kind='attraction',categoryId=cat.entityId)=>{
    const id=randomUUID(),item=randomUUID(),quote=randomUUID(),section=randomUUID();
    const snapshot={ root:{ category_id:categoryId,kind,admission_mode:kind==='attraction'?'free':null,
      latitude:-9.295,longitude:-75.995,arrival_latitude:-9.295,arrival_longitude:-75.995,arrival_verified_at:clock.moment,
      address:'Synthetic verified address',source_checked_on:clock.day,verified_at:clock.moment },
      place_translations:[{ locale:'es',name:'Synthetic place',description:'Synthetic reviewed summary' }],
      place_media:[{ media_id:asset,is_primary:true }],place_media_translations:[{ media_id:asset,locale:'es',alt_text:'Synthetic actual-place fixture' }],
      place_sources:[{ source_id:source,checked_on:clock.day }],place_contacts:[{ id:'telephone',channel:'phone',number:'+51999999999' }],
      place_features:[{ id:randomUUID() }],place_feature_translations:[] };
    snapshot.place_feature_translations=[{ feature_id:snapshot.place_features[0].id,locale:'es',description:'Synthetic feature' }];
    if (kind==='lodging'||kind==='restaurant') {
      snapshot.price_items=[{ id:item,kind:kind==='lodging'?'room':'dish',menu_section_id:kind==='restaurant'?section:null,is_featured:kind==='restaurant',guests:kind==='lodging'?2:null }];
      snapshot.price_item_translations=[{ item_id:item,locale:'es',name:'Synthetic priced item',features_text:'Synthetic item description' }];
      snapshot.price_quotes=[{ id:quote,item_id:item,audience_code:'all',price_kind:'exact',amount_min:'125.50',currency_code:'PEN',charging_unit:kind==='lodging'?'room_night':'dish',checked_on:clock.day,source_id:source }];
      snapshot.price_quote_translations=[{ quote_id:quote,locale:'es',audience_label:'All visitors' }];
      if (kind==='restaurant') { snapshot.menu_sections=[{ id:section }];snapshot.menu_section_translations=[{ section_id:section,locale:'es',name:'Synthetic menu' }]; }
      if (kind==='lodging') { snapshot.lodging_details=[{ booking_url:'https://example.invalid/book' }];snapshot.lodging_translations=[{ locale:'es',stay_note:'Synthetic stay note' }]; }
    }
    return { entityId:id,publicId:`place-${id}`,baseHeadVersion:'0',action:'upsert',snapshot };
  };
  const revision=async()=>String((await migrator.query('SELECT revision FROM catalog_state')).rows[0].revision);
  const head=async(id)=>(await migrator.query('SELECT head_version::text,status,live_revision_id FROM places WHERE id=$1',[id])).rows[0];
  const publicPlace=async(id)=>(await migrator.query(`SELECT r.id,t.name,p.category_id FROM places h JOIN place_revisions r ON r.id=h.live_revision_id
    JOIN change_requests req ON req.id=r.change_request_id JOIN place_revision_payloads p ON p.id=r.id
    JOIN place_translations t ON t.place_revision_id=r.id AND t.locale='es' WHERE h.id=$1 AND h.status='published' AND req.state='approved' AND r.redacted_at IS NULL`,[id])).rows[0];
  const draft=async(set,token=operator.token)=>{ const request=await ownership.createRequest(token);return service.save(token,request.id,request.version,set); };
  const proposal=async(set,token=operator.token)=>{ const request=await draft(set,token);return service.submit(token,request.id,request.version); };
  const change=async(member)=>({ ...structuredClone(member),baseHeadVersion:(await head(member.entityId)).head_version });
  const barrier=async(operations)=>{
    await bootstrap.query('BEGIN');await bootstrap.query('SELECT pg_advisory_xact_lock(846207,1)');
    const pending=Promise.allSettled(operations.map((operation)=>operation()));
    try {
      const deadline=Date.now()+2000;
      while (true) {
        const n=(await bootstrap.query("SELECT count(*)::int AS n FROM pg_locks WHERE locktype='advisory' AND classid=846207 AND objid=1 AND NOT granted")).rows[0].n;
        if (n===operations.length) break;
        if (Date.now()>=deadline) throw new Error('Content waiters did not reach observed barrier');
        await new Promise((resolve)=>setTimeout(resolve,10));
      }
    } finally { await bootstrap.query('COMMIT'); }
    return pending;
  };

  for (const sql of ['SELECT * FROM tingo_review.logical_ids','SELECT tingo_review.content_projection(NULL)',
    'SELECT tingo_review.write_place(NULL,NULL,NULL)','SELECT tingo_review.validate_content(NULL)',
    'SELECT tingo_review.check_fields(NULL,NULL,NULL)','SELECT tingo_review.province_ring()']) await assert.rejects(runtime.query(sql),code('42501'));
  await assert.rejects(service.request(owner.token,randomUUID()),code('forbidden'));
  await assert.rejects(service.request('invalid',randomUUID()),code('session_required'));
  passed.push('P01 runtime denies content helpers registry raw reads owner management and missing sessions');

  const attraction=place(),hotel=place('lodging'),restaurant=place('restaurant'),misc=place('other');
  const business=await ownership.createBusiness(operator.token,'Synthetic grouped business');
  attraction.snapshot.root.business_id=business.id;
  const baseline=await revision();
  let request=await ownership.createRequest(operator.token);
  request=await ownership.save(operator.token,request.id,request.version,[{ businessId:business.id,baseBusinessVersion:business.version,ownerAccountId:owner.id }]);
  request=await service.save(operator.token,request.id,request.version,{ categories:[cat],places:[{ ...attraction,snapshot:{ root:attraction.snapshot.root } }] });
  assert.equal(request.members.length,1);assert.equal(await publicPlace(attraction.entityId),undefined);
  assert.equal(await revision(),baseline);
  await assert.rejects(service.request(other.token,request.id),code('forbidden'));
  await assert.rejects(service.save(other.token,request.id,request.version,{ categories:[],places:[] }),code('forbidden'));
  await assert.rejects(service.submit(operator.token,request.id,request.version),code('invalid_publication'));
  passed.push('P02 incomplete typed drafts retain ownership and stay private; cross-author access and incomplete submission fail');

  request=await service.save(adminToken,request.id,request.version,{ categories:[cat],places:[attraction,hotel,restaurant,misc] });
  assert.equal(request.authorId,operator.id);
  const hotelSnapshot=request.places.find((p)=>p.entityId===hotel.entityId).snapshot;
  assert.equal(hotelSnapshot.price_quotes[0].amount_min,'125.50');
  assert.equal(hotelSnapshot.lodging_translations[0].stay_note,'Synthetic stay note');
  const restaurantSnapshot=request.places.find((p)=>p.entityId===restaurant.entityId).snapshot;
  assert.equal(restaurantSnapshot.menu_section_translations.length,1);
  assert.equal(restaurantSnapshot.place_contacts[0].number,'+51999999999');
  assert.equal((await migrator.query("SELECT actor_id FROM audit_events WHERE change_request_id=$1 ORDER BY resource_version DESC LIMIT 1",[request.id])).rows[0].actor_id,adminId);
  passed.push('P03 normalized subtype/menu/room/contact/media snapshots round-trip exact money with separate administrator edit attribution');

  request=await service.submit(operator.token,request.id,request.version);
  await assert.rejects(service.save(adminToken,request.id,request.version,{ categories:[],places:[] }),code('conflict'));
  await assert.rejects(service.decide(operator.token,request.id,request.version,'approved'),code('forbidden'));
  await assert.rejects(ownership.decide(adminToken,request.id,request.version,'approved'),code('unsupported_request'));
  const approved=await service.decide(adminToken,request.id,request.version,'approved');
  assert.equal(approved.state,'approved');assert.equal(BigInt(await revision()),BigInt(baseline)+1n);
  for (const p of [attraction,hotel,restaurant,misc]) { assert.equal((await head(p.entityId)).head_version,'1');assert.ok(await publicPlace(p.entityId)); }
  assert.equal((await migrator.query('SELECT account_id FROM business_owners WHERE business_id=$1',[business.id])).rows[0].account_id,owner.id);
  assert.equal((await service.decide(adminToken,request.id,request.version,'approved')).version,approved.version);
  await assert.rejects(service.decide(adminToken,request.id,request.version,'rejected','other'),code('conflict'));
  passed.push('P04 frozen combined content/ownership activates once only through administrator whole-graph review');

  const edited=await change(hotel);edited.snapshot.place_translations[0].name='Synthetic pending name';
  let rejected=await proposal({ categories:[],places:[edited] });
  assert.equal((await publicPlace(hotel.entityId)).name,'Synthetic place');
  const beforeReject=await revision();
  rejected=await service.decide(adminToken,rejected.id,rejected.version,'rejected','content_invalid');
  assert.equal((await publicPlace(hotel.entityId)).name,'Synthetic place');assert.equal(await revision(),beforeReject);
  passed.push('P05 pending and rejected edits leave approved public heads and catalog untouched');

  let competing=await draft({ categories:[],places:[await change(hotel)] });
  const saves=await barrier([
    ()=>service.save(operator.token,competing.id,competing.version,{ categories:[],places:[edited] }),
    ()=>second.save(adminToken,competing.id,competing.version,{ categories:[],places:[edited] }),
  ]);
  assert.equal(saves.filter((r)=>r.status==='fulfilled').length,1);assert.equal(saves.find((r)=>r.status==='rejected').reason.code,'conflict');
  passed.push('P06 observed competing draft saves commit exactly one expected version');

  const oldCategory={ ...cat,baseHeadVersion:'1',action:'withdraw',snapshot:null },newCategory=category();
  let reassign=await draft({ categories:[oldCategory,newCategory],places:[] });
  await assert.rejects(service.submit(operator.token,reassign.id,reassign.version),code('category_in_use'));
  const moved=[];for (const p of [attraction,hotel,restaurant,misc]) { const next=await change(p);next.snapshot.root.category_id=newCategory.entityId;moved.push(next); }
  reassign=await service.save(operator.token,reassign.id,reassign.version,{ categories:[oldCategory,newCategory],places:moved });
  reassign=await service.submit(operator.token,reassign.id,reassign.version);
  await service.decide(adminToken,reassign.id,reassign.version,'approved');
  assert.equal((await migrator.query('SELECT status FROM categories WHERE id=$1',[cat.entityId])).rows[0].status,'withdrawn');
  for (const p of moved) assert.equal((await publicPlace(p.entityId)).category_id,newCategory.entityId);
  passed.push('P07 category withdrawal checks unaffected places and grouped reassignment commits the complete graph');

  const current=moved.find((p)=>p.entityId===attraction.entityId);
  const stale=await proposal({ categories:[],places:[await change(current)] });
  const withdrawal=await proposal({ categories:[],places:[{ ...await change(current),action:'withdraw',snapshot:null }] });
  const copied=withdrawal.places[0].snapshot;
  assert.equal(copied.place_translations[0].name,'Synthetic place');
  await service.decide(adminToken,withdrawal.id,withdrawal.version,'approved');
  assert.equal(await publicPlace(current.entityId),undefined);
  const republish=await proposal({ categories:[],places:[await change(current)] });
  await service.decide(adminToken,republish.id,republish.version,'approved');
  assert.ok(await publicPlace(current.entityId));
  assert.equal((await head(current.entityId)).head_version,'4');
  await assert.rejects(service.decide(adminToken,stale.id,stale.version,'approved'),code('stale_public_base'));
  passed.push('P08 withdrawal copies the reviewed snapshot; republication retains URL and monotonic bases prevent ABA approval');

  const changedRights=await change(current),privateAsset=await newAsset();
  changedRights.snapshot.place_media=[{ media_id:privateAsset,is_primary:true }];
  changedRights.snapshot.place_media_translations=[{ media_id:privateAsset,locale:'es',alt_text:'Synthetic reviewed photo' }];
  const rightsProposal=await proposal({ categories:[],places:[changedRights] });
  const beforeRights=await head(current.entityId),beforeRightsRevision=await revision();
  await migrator.query("UPDATE media_asset_payloads SET rights_status='rejected' WHERE id=$1",[privateAsset]);
  await assert.rejects(service.decide(adminToken,rightsProposal.id,rightsProposal.version,'approved'),code('invalid_publication'));
  assert.deepEqual(await head(current.entityId),beforeRights);assert.equal(await revision(),beforeRightsRevision);
  passed.push('P09 approval revalidates media rights after submission and leaves all heads unchanged on failure');

  const erasedSource=await newSource(),sourceChange=await change(current);
  sourceChange.snapshot.place_sources=[{ source_id:erasedSource,checked_on:clock.day }];
  const sourceProposal=await proposal({ categories:[],places:[sourceChange] });
  await migrator.query('DELETE FROM source_payloads WHERE id=$1',[erasedSource]);
  await assert.rejects(service.decide(adminToken,sourceProposal.id,sourceProposal.version,'approved'),code('invalid_publication'));
  passed.push('P10 erased source evidence vetoes approval without reviving removed payloads');

  const reused=place('lodging',newCategory.entityId);
  reused.snapshot.price_items[0].id=hotel.snapshot.price_items[0].id;
  await assert.rejects(draft({ categories:[],places:[reused] }),code('logical_id_conflict'));
  const reserved=place('lodging',newCategory.entityId),reservedId=reserved.snapshot.price_items[0].id;
  let reserveRequest=await draft({ categories:[],places:[reserved] });
  reserveRequest=await service.save(operator.token,reserveRequest.id,reserveRequest.version,{ categories:[],places:[] });
  const reuseRemoved=place('lodging',newCategory.entityId);reuseRemoved.snapshot.price_items[0].id=reservedId;
  await assert.rejects(draft({ categories:[],places:[reuseRemoved] }),code('logical_id_conflict'));
  passed.push('P11 logical IDs cannot migrate between places even after a draft member is removed');

  const invalidBase=place('lodging',newCategory.entityId);
  for (const mutate of [p=>{ p.snapshot.price_quotes=[]; p.snapshot.price_quote_translations=[]; },p=>{ p.snapshot.place_media=[]; p.snapshot.place_media_translations=[]; },
    p=>{ p.snapshot.root.latitude=0; },p=>{ p.snapshot.root.arrival_latitude=null;p.snapshot.root.arrival_longitude=null;p.snapshot.root.arrival_verified_at=null; },
    p=>{ p.snapshot.price_quotes[0].source_id=null; },p=>{ p.snapshot.price_quotes[0].charging_unit='dish'; },
    p=>{ p.snapshot.place_translations[0].description=null; }]) {
    const invalid=structuredClone(invalidBase);mutate(invalid);
    const bad=await draft({ categories:[],places:[invalid] });
    await assert.rejects(service.submit(operator.token,bad.id,bad.version),code('invalid_publication'));
  }
  const rounded=structuredClone(invalidBase);rounded.snapshot.price_quotes[0].amount_min='125.501';
  await assert.rejects(draft({ categories:[],places:[rounded] }),code('invalid_input'));
  const crossSection=place('restaurant',newCategory.entityId);crossSection.snapshot.price_items[0].menu_section_id=randomUUID();
  await assert.rejects(draft({ categories:[],places:[crossSection] }),code('invalid_input'));
  const coerced=structuredClone(invalidBase);coerced.snapshot.place_translations[0].name={ unexpected:'object' };
  await assert.rejects(draft({ categories:[],places:[coerced] }),code('invalid_input'));
  const injected=structuredClone(invalidBase);injected.snapshot.price_quotes[0].place_revision_id=randomUUID();
  await assert.rejects(draft({ categories:[],places:[injected] }),code('invalid_input'));
  passed.push('P12 publication rejects missing tariffs images geography arrival source summary and invalid subtype units; malformed money/child links cannot save');

  const auditBusiness=await ownership.createBusiness(adminToken,'Synthetic content audit business'),auditPlace=place('other',newCategory.entityId);
  auditPlace.snapshot.root.business_id=auditBusiness.id;
  let auditRequest=await ownership.createRequest(adminToken);
  auditRequest=await ownership.save(adminToken,auditRequest.id,auditRequest.version,[{ businessId:auditBusiness.id,baseBusinessVersion:'1',ownerAccountId:owner.id }]);
  await failAudit('catalog.edit');
  try { await assert.rejects(service.save(adminToken,auditRequest.id,auditRequest.version,{ categories:[],places:[auditPlace] })); }
  finally { await clearAuditFailure(); }
  assert.equal((await service.request(adminToken,auditRequest.id)).places.length,0);
  assert.equal((await migrator.query('SELECT count(*)::int AS n FROM places WHERE id=$1',[auditPlace.entityId])).rows[0].n,0);
  auditRequest=await service.save(adminToken,auditRequest.id,auditRequest.version,{ categories:[],places:[auditPlace] });
  await failAudit('catalog.edit');
  try { await assert.rejects(service.submit(adminToken,auditRequest.id,auditRequest.version)); }
  finally { await clearAuditFailure(); }
  assert.equal((await service.request(adminToken,auditRequest.id)).state,'draft');
  auditRequest=await service.submit(adminToken,auditRequest.id,auditRequest.version);
  const beforeAudit=await revision();
  await failAudit('review.decision');
  try { await assert.rejects(service.decide(adminToken,auditRequest.id,auditRequest.version,'approved')); }
  finally { await clearAuditFailure(); }
  assert.equal((await head(auditPlace.entityId)).head_version,'0');assert.equal(await revision(),beforeAudit);
  assert.equal((await migrator.query('SELECT count(*)::int AS n FROM business_owners WHERE business_id=$1',[auditBusiness.id])).rows[0].n,0);
  assert.equal((await service.request(adminToken,auditRequest.id)).state,'submitted');
  passed.push('P13 audit failures roll back identity reservations child snapshots submission and combined public/ownership activation');

  const decisionRace=await barrier([
    ()=>service.decide(adminToken,auditRequest.id,auditRequest.version,'approved'),
    ()=>second.decide(adminToken,auditRequest.id,auditRequest.version,'rejected','other'),
  ]);
  assert.equal(decisionRace.filter(r=>r.status==='fulfilled').length,1);assert.equal(decisionRace.find(r=>r.status==='rejected').reason.code,'conflict');
  const firstBase=await proposal({ categories:[],places:[await change(current)] });
  const secondBase=await proposal({ categories:[],places:[await change(current)] });
  const baseRace=await barrier([
    ()=>service.decide(adminToken,firstBase.id,firstBase.version,'approved'),
    ()=>second.decide(adminToken,secondBase.id,secondBase.version,'approved'),
  ]);
  assert.equal(baseRace.filter(r=>r.status==='fulfilled').length,1);assert.equal(baseRace.find(r=>r.status==='rejected').reason.code,'stale_public_base');
  const originalRetry=await service.decide(adminToken,request.id,request.version,'approved');
  assert.equal(originalRetry.decisionCatalogRevision,approved.decisionCatalogRevision);assert.notEqual(originalRetry.decisionCatalogRevision,await revision());
  passed.push('P14 observed competing decisions/bases commit one outcome and preserve historical retry revision');

  const redacted=await proposal({ categories:[],places:[await change(current)] }),removal=randomUUID();
  await migrator.query("INSERT INTO removal_operations(id,actor_id,reason_code) VALUES($1,$2,'privacy')",[removal,adminId]);
  await migrator.query('DELETE FROM place_revision_payloads WHERE id=$1',[redacted.places[0].revisionId]);
  await migrator.query('UPDATE place_revisions SET redacted_at=clock_timestamp(),removal_operation_id=$1 WHERE id=$2',[removal,redacted.places[0].revisionId]);
  await assert.rejects(service.decide(adminToken,redacted.id,redacted.version,'approved'),code('blocked_request'));
  assert.equal((await service.request(adminToken,redacted.id)).places[0].snapshot,null);
  await service.decide(adminToken,redacted.id,redacted.version,'rejected','other');
  const blocked=await proposal({ categories:[],places:[await change(current)] });
  await migrator.query('UPDATE change_requests SET blocked_by_removal_id=$1 WHERE id=$2',[removal,blocked.id]);
  await assert.rejects(service.decide(adminToken,blocked.id,blocked.version,'approved'),code('blocked_request'));
  await service.decide(adminToken,blocked.id,blocked.version,'rejected','other');
  passed.push('P15 redacted or removal-blocked submitted content cannot activate and can still be rejected');

  const duplicate=place('other',newCategory.entityId);duplicate.publicId=current.publicId;
  await assert.rejects(draft({ categories:[],places:[duplicate] }),code('public_id_conflict'));
  const rename=await change(current);rename.publicId='unauthorized-new-public-id';
  await assert.rejects(draft({ categories:[],places:[rename] }),code('public_id_conflict'));
  passed.push('P16 reserved public IDs cannot be renamed or reused by another identity');

  const points=[{ latitude:-9.295,longitude:-75.995 },{ latitude:0,longitude:0 },{ latitude:-9.295,longitude:-76.5 }];
  for (const [longitude,latitude] of provinceRegion.ring.filter((_,i)=>i%499===0)) points.push({ latitude,longitude });
  for (const point of points) assert.equal((await migrator.query('SELECT tingo_review.in_province($1,$2) AS inside',[point.latitude,point.longitude])).rows[0].inside,provinceRegion.contains(point));
  assert.equal((await migrator.query('SELECT tingo_review.in_province(NULL,NULL) AS inside')).rows[0].inside,false);
  passed.push('P17 SQL provincial eligibility matches the existing browser algorithm on interior exterior and exact boundary vertices');

  const paid=place('attraction',newCategory.entityId);paid.snapshot.root.admission_mode='paid';
  let paidDraft=await draft({ categories:[],places:[paid] });
  await assert.rejects(service.submit(operator.token,paidDraft.id,paidDraft.version),code('invalid_publication'));
  const admission=randomUUID(),pen=randomUUID(),usd=randomUUID();
  paid.snapshot.price_items=[{ id:admission,kind:'admission' }];
  paid.snapshot.price_item_translations=[{ item_id:admission,locale:'es',name:'Synthetic admission' }];
  paid.snapshot.price_quotes=[{ id:pen,item_id:admission,audience_code:'all',price_kind:'exact',amount_min:'10.00',currency_code:'PEN',charging_unit:'person',source_id:source,checked_on:clock.day },
    { id:usd,item_id:admission,audience_code:'all',price_kind:'exact',amount_min:'3.00',currency_code:'USD',charging_unit:'person',source_id:source,checked_on:clock.day }];
  paid.snapshot.price_quote_translations=[{ quote_id:pen,locale:'es',audience_label:'All visitors' },{ quote_id:usd,locale:'es',audience_label:'All visitors' }];
  paidDraft=await service.save(operator.token,paidDraft.id,paidDraft.version,{ categories:[],places:[paid] });
  const paidProposal=await service.submit(operator.token,paidDraft.id,paidDraft.version);
  const paidResult=await service.decide(adminToken,paidProposal.id,paidProposal.version,'approved');
  const quotes=paidResult.places[0].snapshot.price_quotes;
  assert.deepEqual(quotes.map(q=>[q.currency_code,q.amount_min]).sort(),[['PEN','10.00'],['USD','3.00']]);
  passed.push('P18 paid admission requires numeric sourced quotes and preserves independently reviewed PEN/USD values');

  const emailOf=async(id)=>(await migrator.query('SELECT email FROM accounts WHERE id=$1',[id])).rows[0].email;
  const operatorEmail=await emailOf(operator.id),adminEmail=await emailOf(adminId);
  const mine=await draft({ categories:[category()],places:[] });
  await assert.rejects(service.discard(other.token,mine.id,mine.version),code('forbidden'));
  await assert.rejects(service.discard(owner.token,mine.id,mine.version),code('forbidden'));
  await assert.rejects(service.discard(operator.token,mine.id,'99'),code('conflict'));
  const gone=await service.discard(operator.token,mine.id,mine.version);
  assert.equal(gone.state,'discarded');assert.equal(gone.version,String(Number(mine.version)+1));
  assert.equal((await service.discard(operator.token,mine.id,mine.version)).state,'discarded');
  await assert.rejects(service.save(operator.token,mine.id,gone.version,{ categories:[],places:[] }),code('conflict'));
  await assert.rejects(service.submit(operator.token,mine.id,gone.version),code('conflict'));
  const sent=await proposal({ categories:[category()],places:[] });
  await assert.rejects(service.discard(operator.token,sent.id,sent.version),code('conflict'));
  const turnedDown=await service.decide(adminToken,sent.id,sent.version,'rejected','other');
  await assert.rejects(service.discard(operator.token,sent.id,turnedDown.version),code('conflict'));
  await assert.rejects(migrator.query("UPDATE change_requests SET state='discarded' WHERE id=$1",[sent.id]),code('23514'));
  const theirs=await ownership.createRequest(other.token);
  assert.equal((await service.discard(adminToken,theirs.id,theirs.version)).state,'discarded');
  assert.equal((await migrator.query("SELECT count(*)::int AS n FROM audit_events WHERE change_request_id=$1 AND action='catalog.edit'",[mine.id])).rows[0].n,3);
  const dashboard=(await runtime.query('SELECT tingo_review.dashboard_catalog($1) AS result',[identitySecurity.sessionDigest(adminToken)])).rows[0].result;
  assert.equal(dashboard.draftRequests,String((await migrator.query("SELECT count(*)::int AS n FROM change_requests WHERE state='draft' AND blocked_by_removal_id IS NULL")).rows[0].n));
  passed.push('P19 only the author or an administrator discards a current draft once; sent proposals and the state check refuse it and summaries ignore discarded drafts');

  const titled=await ownership.createRequest(operator.token),member=category();
  let saved=await service.save(operator.token,titled.id,titled.version,{ categories:[member],places:[] },'Waterfalls route');
  assert.equal(saved.title,'Waterfalls route');assert.equal(saved.authorEmail,operatorEmail);assert.equal(saved.reviewNote,null);
  saved=await service.save(operator.token,titled.id,saved.version,{ categories:[member],places:[] });
  assert.equal(saved.title,'Waterfalls route');
  for (const bad of ['',' padded ','x'.repeat(121),'line\nbreak']) await assert.rejects(service.save(operator.token,titled.id,saved.version,{ categories:[member],places:[] },bad),code('invalid_input'));
  await assert.rejects(runtime.query('SELECT tingo_review.save_content_titled($1,$2,$3,$4::jsonb,$5,$6)',
    [identitySecurity.sessionDigest(operator.token),titled.id,saved.version,'{"categories":[],"places":[]}','x'.repeat(121),randomUUID()]),(error)=>error.message==='invalid_input');
  await assert.rejects(migrator.query("UPDATE request_review_notes SET title=' padded ' WHERE change_request_id=$1",[titled.id]),code('23514'));
  saved=await service.save(operator.token,titled.id,saved.version,{ categories:[member],places:[] },null);
  assert.equal(saved.title,null);
  assert.equal((await migrator.query('SELECT count(*)::int AS n FROM request_review_notes WHERE change_request_id=$1',[titled.id])).rows[0].n,0);
  saved=await service.save(operator.token,titled.id,saved.version,{ categories:[member],places:[] },'Listed route');
  const sentTitled=await service.submit(operator.token,titled.id,saved.version);
  for (const bad of ['',' padded ','x'.repeat(501),'bell\u0007']) await assert.rejects(service.decide(adminToken,titled.id,sentTitled.version,'rejected','other',bad),code('invalid_input'));
  const decided=await service.decide(adminToken,titled.id,sentTitled.version,'rejected','other','Add a second source.\nThen resubmit.');
  assert.equal(decided.state,'rejected');assert.equal(decided.reviewNote,'Add a second source.\nThen resubmit.');
  assert.equal(decided.title,'Listed route');assert.equal(decided.decidedByEmail,adminEmail);assert.equal(decided.submittedByEmail,operatorEmail);
  assert.equal((await service.request(operator.token,titled.id)).reviewNote,'Add a second source.\nThen resubmit.');
  assert.equal((await service.decide(adminToken,titled.id,sentTitled.version,'rejected','other','A different note.')).reviewNote,'Add a second source.\nThen resubmit.');
  await assert.rejects(service.request(other.token,titled.id),code('forbidden'));
  passed.push('P20 a proposal title and the reviewer note are bounded, stored with the erasable review text and visible only to the author and administrators');

  const adminDigest=identitySecurity.sessionDigest(adminToken),operatorDigest=identitySecurity.sessionDigest(operator.token);
  const listing=async(digest,query='')=>(await runtime.query('SELECT tingo_review.workspace_catalog($1,$2) AS result',[digest,query])).rows[0].result.requests;
  const blank=await ownership.createRequest(operator.token),named=await draft({ categories:[category()],places:[] });
  const rows=await listing(adminDigest),row=(id)=>rows.find((item)=>item.id===id);
  assert.equal(row(blank.id).name,null);assert.equal(row(blank.id).memberCount,0);assert.equal(row(blank.id).authorEmail,operatorEmail);
  assert.equal(row(named.id).name,'Synthetic category');assert.equal(row(named.id).title,null);assert.equal(row(named.id).memberCount,1);
  assert.equal(row(titled.id).name,'Listed route');assert.equal(row(titled.id).title,'Listed route');
  assert.equal(row(titled.id).state,'rejected');assert.equal(row(titled.id).rejectionReason,'other');assert.ok(row(titled.id).submittedAt&&row(titled.id).decidedAt);
  assert.equal(row(mine.id).state,'discarded');assert.equal(row(named.id).submittedAt,null);
  const lastActive=rows.map((item)=>item.state==='discarded').lastIndexOf(false),firstDiscarded=rows.findIndex((item)=>item.state==='discarded');
  assert.ok(firstDiscarded>lastActive,'discarded drafts sort after every other proposal');
  assert.deepEqual((await listing(adminDigest,'Listed')).map((item)=>item.id),[titled.id]);
  const own=await listing(operatorDigest);
  assert.ok(own.length>0&&own.every((item)=>item.authorEmail===operatorEmail)&&!own.some((item)=>item.id===theirs.id));
  passed.push('P21 the catalog list titles proposals, reports author and decision context, leaves unnamed ones null, sorts discarded last and keeps operator isolation');
  return { passed };
}
