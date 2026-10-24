import test from 'node:test';
import assert from 'node:assert/strict';
import { createDashboardService, metricRange } from '../../../src/application/catalog/dashboard-service.ts';
import { createPageViewsHttp } from '../../../src/server/catalog/page-views-http.ts';
import { createAuthHttp } from '../../../src/server/auth.ts';
import { signalPageView } from '../../../src/ui/discovery/page-views.ts';
import { IdentityError } from '../../../src/application/identity/contracts.ts';

const now=Date.parse('2026-10-24T10:00:00Z'),origin='https://tingo.example',token='B'.repeat(42)+'A';
const catalog={published:{attraction:'1',restaurant:'2',hotel:'3'},draftRequests:'4',pendingReviews:'5',updatedAt:new Date(now).toISOString()};
function fixture(role='administrator',restricted=false) {
  const calls=[];let failure=null;
  const dashboard=createDashboardService({async catalog(digest){calls.push(['catalog',digest]);return catalog;},
    async metrics(...args){calls.push(['metrics',...args]);if(failure)throw failure;return {status:'available',total:'0'};},async record(...args){calls.push(args);}},
    {sessionDigest:value=>value===token?'digest':null},()=>now);
  const principal={accountId:'id',role,restricted,expiresAt:'2030-01-01T00:00:00Z',reauthenticatedAt:''};
  const auth=createAuthHttp({origin,secret:'A'.repeat(43),dashboard,throttle:{},now:()=>now,identity:{async session(){calls.push('passive');return principal;}}});
  const send=(query='?from=2026-10-18&to=2026-10-24',headers={},method='GET')=>auth.handle(new Request(origin+'/api/v1/admin/dashboard/'+query,
    {method,headers:{Cookie:'__Host-tingo_session='+token,...headers}}),'admin/dashboard','127.0.0.1');
  return {dashboard,calls,send,principal,fail(value){failure=value;}};
}
test('dashboard reads are administrator-only, passive and no-store without reauthentication',async()=>{
  const f=fixture(),result=await f.send();assert.equal(result.status,200);assert.equal(result.headers.get('Cache-Control'),'no-store');
  assert.deepEqual((await result.json()).catalog,catalog);assert.deepEqual(f.calls,['passive',['catalog','digest'],['metrics','digest','2026-10-18','2026-10-24']]);
  for(const [role,restricted] of [['operator',false],['business_owner',false],['administrator',true]]) {
    const f=fixture(role,restricted);assert.equal((await f.send()).status,403);assert.deepEqual(f.calls,['passive']);
  }
  assert.equal((await fixture().send(undefined,{Cookie:''})).status,401);
  const expired=fixture();expired.principal.expiresAt='2000-01-01';assert.equal((await expired.send()).status,401);
});
test('dashboard distinguishes metrics outage and authorization loss from zero counts',async()=>{
  const f=fixture();f.fail(new Error('database failure'));const body=await (await f.send()).json();
  assert.deepEqual(body.metrics,{status:'unavailable'});assert.deepEqual(body.catalog,catalog);
  f.fail(new IdentityError('forbidden'));assert.equal((await f.send()).status,403);
});
test('dashboard validates bounded UTC ranges and rejects query selectors, origins and writes',async()=>{
  metricRange('2026-07-27','2026-10-24',now);
  for(const [from,to] of [['2026-07-26','2026-10-24'],['2026-10-25','2026-10-25'],['2026-10-24','2026-10-23'],['2026-02-30','2026-10-24'],['bad','bad']])
    assert.throws(()=>metricRange(from,to,now));
  const f=fixture();for(const query of ['', '?from=2026-10-24','?from=a&from=b&to=c','?from=a&to=b&secret=x']) assert.equal((await f.send(query)).status,400);
  for(const headers of [{Origin:'https://evil.example'},{'Sec-Fetch-Site':'cross-site'},{'X-Forwarded-For':'127.0.0.1'}]) assert.equal((await f.send(undefined,headers)).status,403);
  assert.equal((await f.send(undefined,{},'POST')).status,405);
});
test('public signals accept only typed public routes and contain no cookies or visitor metadata',async()=>{
  const f=fixture(),http=createPageViewsHttp(origin,f.dashboard);
  const send=(body,headers={},method='POST',query='')=>http(new Request(origin+'/api/v1/public/page-views/'+query,{method,
    headers:{Origin:origin,'Content-Type':'application/json',...headers},...(method==='POST'?{body:JSON.stringify(body)}:{})}));
  assert.equal((await send({routeKind:'discovery'})).status,204);
  assert.equal((await send({routeKind:'place',placeId:'public-place'})).status,204);
  assert.deepEqual(f.calls,[['discovery',null],['place','public-place']]);
  for(const body of [{routeKind:'login'},{routeKind:'place',placeId:'x?secret=y'},{routeKind:'discovery',placeId:'x'},{routeKind:'place',placeId:'ok',visitor:'secret'},null]) assert.equal((await send(body)).status,422);
  assert.equal((await send({routeKind:'discovery'},{Origin:'https://evil.example'})).status,403);
  assert.equal((await send({routeKind:'discovery'},{'Content-Length':'513'})).status,413);
  assert.equal((await send({routeKind:'discovery'},{},'GET')).status,405);
  assert.equal((await send({routeKind:'discovery'},{},'POST','?secret=x')).status,400);
  const requests=[];await signalPageView('place','public-place',async(...args)=>{requests.push(args);throw new Error('offline');});
  assert.equal(requests.length,1);const [path,options]=requests[0];assert.equal(path,'/api/v1/public/page-views/');
  assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');assert.deepEqual(JSON.parse(options.body),{routeKind:'place',placeId:'public-place'});
});

test('public signal bodies reject oversized streams and bound concurrent writes without queueing',async()=>{
  let release;const gate=new Promise(resolve=>{release=resolve;});
  let started=0;const http=createPageViewsHttp(origin,{async record(){started++;await gate;}});
  const request=(body)=>new Request(origin+'/api/v1/public/page-views/',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body});
  assert.equal((await http(request('x'.repeat(513)))).status,413);
  assert.equal((await http(request('{broken'))).status,400);
  const pending=Array.from({length:4},()=>http(request('{"routeKind":"discovery"}')));
  while(started<4) await new Promise(resolve=>setTimeout(resolve,1));
  assert.equal((await http(request('{"routeKind":"discovery"}'))).status,429);
  release();assert.deepEqual((await Promise.all(pending)).map(r=>r.status),[204,204,204,204]);
});
