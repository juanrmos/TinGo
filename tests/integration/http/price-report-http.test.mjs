import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthHttp } from '../../../src/server/auth.ts';
import { PriceReportError, createPriceReportService } from '../../../src/application/catalog/price-report-service.ts';
import { createPriceReportClient } from '../../../src/infrastructure/http/price-report-client.ts';

const origin='https://tingo.example',token='B'.repeat(42)+'A',id='11111111-1111-4111-8111-111111111111';
const intent={id,businessId:id,placeId:id,baseRevisionId:id,baseHeadVersion:'1',status:'changed'};
const report={...intent,version:'1',state:'pending',createdAt:'2026-10-24T00:00:00Z',followupRequestId:null,publicId:'synthetic',name:'Synthetic',currentHeadVersion:'1',staleReason:null};
const context={businessId:id,placeId:id,baseRevisionId:id,baseHeadVersion:'1',publicId:'synthetic',name:'Synthetic',items:[{id,texts:[{locale:'es',name:'Room',private:'SECRET'}],quotes:[{id,kind:'fixed',min:'120.00',max:null,currency:'PEN',unit:'night',checkedOn:null,validFrom:null,validUntil:null,audience:{es:'Adult'},private:'SECRET'}]}]};
function fixture(role='business_owner',restricted=false) {
  const calls=[]; let failure; let submitted=false;
  const service=createPriceReportService({
    async context(d,p) {calls.push(['context',d,p]); if(failure) throw new PriceReportError(failure);return {...context,private:'SECRET'};},
    async create(d,i) {calls.push(['create',d,i]);if(failure) throw new PriceReportError(failure);const replayed=submitted;submitted=true;return {report:{...report,private:'SECRET'},replayed};},
    async list(d,s,state,after) {calls.push(['list',d,s,state,after]);return {items:[{...report,private:'SECRET'}],nextCursor:null};},
    async review(d,r,i) {calls.push(['review',d,r,i]);if(failure) throw new PriceReportError(failure);return {report:{...report,version:'2',state:'closed'},replayed:false};}
  },{sessionDigest:()=> 'digest',randomId:()=>id});
  const principal={accountId:id,role,restricted,expiresAt:'2030-01-01T00:00:00Z',reauthenticatedAt:''};
  const handler=createAuthHttp({origin,secret:'A'.repeat(43),identity:{async session(t,activity){calls.push(activity);return principal;}},throttle:{},priceReports:service});
  async function send(path='owner/price-reports',method='GET',body,query='',extra={}) {
    const csrf=await handler.handle(new Request(origin+'/api/v1/auth/csrf/',{headers:{Cookie:'__Host-tingo_session='+token}}),'auth/csrf','127.0.0.1');
    const headers={Origin:origin,Cookie:'__Host-tingo_session='+token+'; '+csrf.headers.getSetCookie().map(s=>s.split(';')[0]).join('; '),'Content-Type':'application/json','X-CSRF-Token':(await csrf.json()).csrfToken,...extra};
    return handler.handle(new Request(origin+'/api/v1/'+path+'/'+query,{method,headers,...(body?{body:JSON.stringify(body)}:{})}),path,'127.0.0.1');
  }
  return {send,calls,principal,fail(code){failure=code;}};
}
test('owner reports expose bounded safe context/history and idempotent creation receipts',async()=>{
  const f=fixture();
  const c=await f.send('owner/price-reports/context/synthetic');assert.equal(c.status,200);assert.equal(JSON.stringify(await c.json()).includes('SECRET'),false);
  const history=await f.send();assert.equal(history.headers.get('Cache-Control'),'no-store');assert.deepEqual(f.calls.at(-1),['list','digest',false,null,null]);
  assert.equal(JSON.stringify(await history.json()).includes('SECRET'),false);
  const created=await f.send('owner/price-reports','POST',intent);assert.equal(created.status,201);assert.equal(JSON.stringify(await created.json()).includes('SECRET'),false);
  assert.equal((await f.send('owner/price-reports','POST',intent)).status,200);
});
test('owners cannot triage, staff cannot send owner intent, and restricted/expired/anonymous access is denied',async()=>{
  assert.equal((await fixture().send('manage/price-reports')).status,403);
  for(const role of ['administrator','operator']) {
    const f=fixture(role);assert.equal((await f.send('owner/price-reports','POST',intent)).status,403);
    assert.equal((await f.send('owner/price-reports/context/synthetic')).status,403);
    assert.equal((await f.send('manage/price-reports')).status,200);
    assert.equal((await f.send('manage/price-reports/'+id+'/reviews','POST',{id,version:'1',outcome:'dismissed',followupRequestId:null})).status,201);
  }
  assert.equal((await fixture('business_owner',true).send()).status,403);
  const f=fixture();assert.equal((await f.send(undefined,'GET',undefined,'',{Cookie:''})).status,401);
  f.principal.expiresAt='2000-01-01T00:00:00Z';assert.equal((await f.send()).status,401);
});
test('report writes share CSRF/proxy/origin boundaries and reject overposting and malformed bases',async()=>{
  const f=fixture();
  for(const extra of [{'X-CSRF-Token':'bad'},{Origin:'https://other.example'},{'X-Forwarded-For':'127.0.0.1'}])
    assert.equal((await f.send('owner/price-reports','POST',intent,'',extra)).status,403);
  assert.equal((await f.send('owner/price-reports','POST',{...intent,note:'No unapproved note'})).status,400);
  for(const change of [{id:'bad'},{status:'new'},{baseHeadVersion:'9223372036854775808'},{baseRevisionId:null}])
    assert.equal((await f.send('owner/price-reports','POST',{...intent,...change})).status,422);
  assert.equal(f.calls.some(c=>Array.isArray(c)&&c[0]==='create'),false);
  for(const [code,status] of [['stale_public_base',409],['conflict',409],['not_found',404],['quota_exceeded',429]]) {
    f.fail(code);assert.equal((await f.send('owner/price-reports','POST',intent)).status,status);
  }
});
test('report list cursors/filters and review drafts have exact private contracts',async()=>{
  const f=fixture('operator');
  const result=await f.send('manage/price-reports','GET',undefined,'?state=closed&after='+id);assert.equal(result.status,200);
  assert.deepEqual(f.calls.at(-1),['list','digest',true,'closed',id]);
  for(const query of ['?state=pending&state=closed','?ownerId='+id,'?limit=1000'])assert.equal((await f.send('manage/price-reports','GET',undefined,query)).status,400);
  assert.equal((await f.send('manage/price-reports','GET',undefined,'?after=bad')).status,422);
  assert.equal((await f.send('owner/price-reports/context/synthetic','GET',undefined,'?after='+id)).status,400);
  assert.equal((await f.send('manage/price-reports/'+id+'/reviews','POST',{id,version:'1',outcome:'proposal_created',followupRequestId:null})).status,422);
});
test('report transport retries with the same intent and rejects malformed receipts',async()=>{
  const calls=[];
  const client=createPriceReportClient(async(path,options)=>{
    if(path.includes('auth/csrf'))return Response.json({csrfToken:'csrf'});
    calls.push([path,options]);return Response.json({report,replayed:calls.length>1});
  });
  assert.equal((await client.create(intent)).id,id);assert.equal((await client.create(intent)).id,id);
  assert.equal(calls[0][1].body,calls[1][1].body);assert.equal(calls[0][1].cache,'no-store');
  const malformed=createPriceReportClient(async()=>Response.json({items:[{}],nextCursor:null}));
  await assert.rejects(malformed.list(false),e=>e.code==='temporarily_unavailable');
});
