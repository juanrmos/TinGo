import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createContentService } from '../../../src/application/catalog/content-service.ts';
import { createPostgresContentStore } from '../../../src/infrastructure/postgres/content-store.ts';

const code=(value)=>(error)=>error.code===value;
const id=randomUUID();
const security={ sessionDigest:(token)=>token==='valid'?'digest':null,randomId:randomUUID };
const member=()=>({ entityId:randomUUID(),publicId:'synthetic-place',baseHeadVersion:'0',action:'upsert',snapshot:{ root:{ category_id:id,kind:'attraction',latitude:-9.295,longitude:-75.995 } } });
test('content transport rejects invalid envelopes versions bounds and mutation decisions',async()=>{
  const service=createContentService(new Proxy({}, { get:()=>()=>{ throw new Error('Unexpected persistence'); } }),security);
  await assert.rejects(service.request('bad',id),code('session_required'));
  await assert.rejects(service.request('valid','invalid'),code('invalid_input'));
  for (const version of ['0','01','-1','9223372036854775808',undefined,null,1]) {
    await assert.rejects(service.save('valid',id,version,{ categories:[],places:[] }),code('invalid_input'));
    await assert.rejects(service.submit('valid',id,version),code('invalid_input'));
  }
  const place=member();
  for (const places of [[place,{ ...place,entityId:place.entityId.toUpperCase() }],[{ ...place,publicId:'../escape' }],
    [{ ...place,baseHeadVersion:'-1' }],[{ ...place,action:'withdraw',snapshot:null }],
    [{ ...place,snapshot:{ root:{ ...place.snapshot.root,latitude:NaN } } }],Array(101).fill(place),
    [{ ...place,snapshot:{ root:{ ...place.snapshot.root,address:'\ud800' } } }]]) {
    await assert.rejects(service.save('valid',id,'1',{ categories:[],places }),code('invalid_input'));
  }
  await assert.rejects(service.decide('valid',id,'2','approved','other'),code('invalid_input'));
  await assert.rejects(service.decide('valid',id,'2','rejected'),code('invalid_input'));
});
test('content service generates new envelope IDs and preserves exact decimal strings',async()=>{
  let saved;
  const service=createContentService({ save:async(...args)=>{ saved=args;return 'saved'; } },security);
  const place=member();
  place.snapshot.price_quotes=[{ id:randomUUID(),item_id:randomUUID(),audience_code:'all',price_kind:'exact',amount_min:'9999999999.99',currency_code:'PEN',charging_unit:'visit' }];
  assert.equal(await service.save('valid',id,'1',{ categories:[],places:[place] }),'saved');
  assert.equal(saved[3].places[0].snapshot.price_quotes[0].amount_min,'9999999999.99');
  assert.match(saved[3].places[0].revisionId,/^[0-9a-f-]{36}$/);
  assert.equal('revisionId' in place,false);
});
test('content adapter binds snapshots and safely maps database domain and shape failures',async()=>{
  let called;
  const expected={ id,version:'9223372036854775807' };
  const store=createPostgresContentStore({ query:async(...args)=>{ called=args;return { rows:[{ result:expected }] }; } });
  const set={ categories:[],places:[member()] };
  assert.equal(await store.save('digest',id,'1',set,'audit'),expected);
  assert.deepEqual(JSON.parse(called[1][3]),set);
  assert.match(called[0],/\$4::jsonb/);
  for (const failure of [{ code:'P0001',message:'category_in_use' },{ code:'23503',message:'private foreign key details' }]) {
    const broken=createPostgresContentStore({ query:async()=>{ throw failure; } });
    await assert.rejects(broken.request('digest',id),code(failure.code==='P0001'?'category_in_use':'invalid_input'));
  }
  const failure={ code:'P0001',message:'synthetic_audit_failure' };
  await assert.rejects(createPostgresContentStore({ query:async()=>{ throw failure; } }).request('digest',id),(error)=>error===failure);
});
