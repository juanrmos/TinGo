import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { createAuthHttp } from '../../../src/server/auth.ts';
import { serverConfig } from '../../../src/config/server.ts';
import { IdentityError } from '../../../src/application/identity/contracts.ts';
import { createPostgresAuthThrottle } from '../../../src/infrastructure/postgres/auth-throttle.ts';

const origin='https://tingo.example',secret='A'.repeat(43),token='B'.repeat(42)+'A',nextToken='C'.repeat(42)+'A';
const principal={accountId:'11111111-1111-4111-8111-111111111111',role:'administrator',accountVersion:'1',restricted:false,reauthenticatedAt:'2026-10-23T00:00:00Z',expiresAt:'2030-01-01T00:00:00Z'};
function fixture(overrides={}) {
  const calls=[];
  const identity={
    async login(...args){calls.push(['login',...args]);return {principal,token};},
    async session(...args){calls.push(['session',...args]);return principal;},
    async logout(...args){calls.push(['logout',...args]);},
    async reauthenticate(...args){calls.push(['reauthenticate',...args]);return principal;},
    async changeOwnPassword(...args){calls.push(['password',...args]);return {principal,token:nextToken};},
    ...overrides.identity,
  };
  const throttle={async canonicalEmail(email){return email.toLowerCase();},
    async begin(...args){calls.push(['begin',...args]);return {id:'test-attempt',retryAfter:0};},
    async finish(...args){calls.push(['finish',...args]);},...overrides.throttle};
  const handler=createAuthHttp({origin,secret,identity,throttle,now:overrides.now});
  return {handler,calls};
}
const cookiePairs=(response)=>response.headers.getSetCookie().map((cookie)=>cookie.split(';')[0]).join('; ');
async function csrf(handler,session) {
  const response=await handler.handle(new Request(origin+'/api/v1/auth/csrf',{headers:session?{Cookie:'__Host-tingo_session='+session}:undefined}),'auth/csrf','127.0.0.1');
  assert.equal(response.status,200);
  return {Cookie:[session?'__Host-tingo_session='+session:'',cookiePairs(response)].filter(Boolean).join('; '),
    Origin:origin,'Content-Type':'application/json','X-CSRF-Token':(await response.json()).csrfToken};
}
const request=(path,headers,body={})=>new Request(origin+'/api/v1/'+path,{method:'POST',headers,body:JSON.stringify(body)});

test('HTTP authentication is opt-in and requires a canonical shared secret without echoing it',()=>{
  const base={TINGO_DATABASE_URL:'postgresql://test@localhost/test',TINGO_DATABASE_NAME:'test',TINGO_ORIGIN:origin};
  assert.equal(serverConfig(base).auth,undefined);
  for(const value of [undefined,'short','A'.repeat(42)+'B'])assert.throws(()=>serverConfig({...base,TINGO_AUTH_ENABLED:'1',TINGO_AUTH_SECRET:value}),/Invalid authentication secret/);
  assert.deepEqual(serverConfig({...base,TINGO_AUTH_ENABLED:'1',TINGO_AUTH_SECRET:secret}).auth,{secret});
});

test('login emits host-only secure cookies, safe account JSON and rotated session-bound CSRF',async()=>{
  const {handler,calls}=fixture(),headers=await csrf(handler);
  const result=await handler.handle(request('auth/login',headers,{email:'Test@example.invalid',password:'A sufficiently long password'}),'auth/login','127.0.0.1');
  assert.equal(result.status,200);assert.equal(result.headers.get('Cache-Control'),'no-store');assert.equal(result.headers.get('ETag'),null);
  for(const cookie of result.headers.getSetCookie()){assert.match(cookie,/Path=\/; Secure; HttpOnly; SameSite=Lax/);assert.doesNotMatch(cookie,/Domain=/);}
  const body=await result.json();assert.deepEqual(body.account,{id:principal.accountId,role:'administrator',passwordChangeRequired:false});
  assert.equal(JSON.stringify(body).includes(token),false);assert.equal(JSON.stringify(body).includes('passwordHash'),false);
  assert.notEqual(body.csrfToken,headers['X-CSRF-Token']);
  const rejected=await handler.handle(request('auth/logout',{...headers,Cookie:headers.Cookie+'; __Host-tingo_session='+token}),'auth/logout','127.0.0.1');
  assert.equal(rejected.status,403);
  assert.equal(calls.find((call)=>call[0]==='finish')[2],true);
});

test('mutations reject missing/wrong origin, cross-site metadata, missing/tampered/expired CSRF and duplicate cookies',async()=>{
  let clock=Date.now();const {handler,calls}=fixture({now:()=>clock}),headers=await csrf(handler);
  const changes=[{Origin:'https://evil.invalid'},{Origin:'null'},{Origin:''},{'Sec-Fetch-Site':'same-site'},
    {'X-CSRF-Token':''},{'X-CSRF-Token':headers['X-CSRF-Token'].slice(0,-1)+'x'},
    {Cookie:headers.Cookie+'; '+headers.Cookie}];
  for(const change of changes){const result=await handler.handle(request('auth/login',{...headers,...change},{email:'test@example.invalid',password:'A sufficiently long password'}),'auth/login','127.0.0.1');assert.ok([400,403].includes(result.status));}
  clock+=900001;
  assert.equal((await handler.handle(request('auth/logout',headers),'auth/logout','127.0.0.1')).status,403);
  assert.equal(calls.length,0);
});

test('passive session reads expose no token and logout revokes then expires cookies',async()=>{
  const {handler,calls}=fixture();
  const read=await handler.handle(new Request(origin+'/api/v1/auth/session',{headers:{Cookie:'__Host-tingo_session='+token}}),'auth/session','127.0.0.1');
  assert.equal(read.status,200);assert.equal(JSON.stringify(await read.json()).includes(token),false);
  assert.deepEqual(calls[0],['session',token,'passive']);
  const headers=await csrf(handler,token),logout=await handler.handle(request('auth/logout',headers),'auth/logout','127.0.0.1');
  assert.equal(logout.status,204);assert.ok(calls.some((call)=>call[0]==='logout'&&call[1]===token));
  assert.equal(logout.headers.getSetCookie().filter((cookie)=>cookie.includes('Max-Age=0')).length,2);
  const absent=await handler.handle(request('auth/logout',await csrf(handler)),'auth/logout','127.0.0.1');assert.equal(absent.status,204);
});

test('restricted sessions may rotate their own password but cannot reauthenticate',async()=>{
  const {handler,calls}=fixture({identity:{async session(){return {...principal,restricted:true};}}});
  const headers=await csrf(handler,token);
  assert.equal((await handler.handle(request('auth/reauthenticate',headers,{password:'A sufficiently long password'}),'auth/reauthenticate','127.0.0.1')).status,403);
  const changed=await handler.handle(request('auth/password',headers,{currentPassword:'A sufficiently long password',newPassword:'Another sufficiently long password'}),'auth/password','127.0.0.1');
  assert.equal(changed.status,200);assert.ok(changed.headers.getSetCookie().some((cookie)=>cookie.startsWith('__Host-tingo_session='+nextToken)));
  assert.equal(calls.some((call)=>call[0]==='reauthenticate'),false);
});

test('malformed, extra-field, non-JSON and oversized bodies never start verification',async()=>{
  const {handler,calls}=fixture(),headers=await csrf(handler);
  const bodies=[['{',headers,400],[JSON.stringify({email:'x',password:'x',role:'administrator'}),headers,400],
    ['{}',{...headers,'Content-Type':'text/plain'},415],[' '.repeat(8193),headers,413],
    ['{}',{...headers,'Content-Encoding':'gzip'},415]];
  for(const [body,options,status] of bodies){const result=await handler.handle(new Request(origin+'/api/v1/auth/login',{method:'POST',headers:options,body}),'auth/login','127.0.0.1');assert.equal(result.status,status);}
  assert.equal(calls.length,0);
});

test('stalled body reading has a deadline and cancels the stream', {timeout:7000},async()=>{
  const {handler}=fixture(),headers=await csrf(handler);let cancelled=false;
  const body=new ReadableStream({cancel(){cancelled=true;}});
  const result=await handler.handle(new Request(origin+'/api/v1/auth/login',{method:'POST',headers,body,duplex:'half'}),'auth/login','127.0.0.1');
  assert.equal(result.status,408);assert.equal(cancelled,true);
});

test('shared throttle is fail-closed and password failures are counted without identity/IP persistence',async()=>{
  const {handler,calls}=fixture({identity:{async login(){throw new IdentityError('invalid_credentials');}}}),headers=await csrf(handler);
  const response=await handler.handle(request('auth/login',headers,{email:'Test@example.invalid',password:'A sufficiently long password'}),'auth/login','127.0.0.1');
  assert.equal(response.status,401);assert.deepEqual(await response.json(),{error:{code:'invalid_credentials'}});
  const begin=calls.find((call)=>call[0]==='begin');assert.match(begin[1],/^[a-f0-9]{64}$/);assert.match(begin[2],/^[a-f0-9]{64}$/);
  assert.notEqual(begin[1],begin[2]);assert.deepEqual(calls.find((call)=>call[0]==='finish'),['finish','test-attempt',false]);
  const blocked=fixture({throttle:{async begin(){return {id:null,retryAfter:900};}}});
  const limited=await blocked.handler.handle(request('auth/login',await csrf(blocked.handler),{email:'test@example.invalid',password:'A sufficiently long password'}),'auth/login','127.0.0.1');
  assert.equal(limited.status,429);assert.equal(limited.headers.get('Retry-After'),'900');assert.equal(blocked.calls.some((call)=>call[0]==='login'),false);
  const failed=fixture({throttle:{async begin(){throw new Error('PRIVATE database detail');}}});
  const unavailable=await failed.handler.handle(request('auth/login',await csrf(failed.handler),{email:'test@example.invalid',password:'A sufficiently long password'}),'auth/login','127.0.0.1');
  assert.equal(unavailable.status,503);assert.equal((await unavailable.text()).includes('PRIVATE'),false);
});

test('forwarded IP headers are rejected before bucket or password work',async()=>{
  const {handler,calls}=fixture(),headers=await csrf(handler);
  for(const name of ['X-Forwarded-For','Forwarded','X-Real-IP'])assert.equal((await handler.handle(request('auth/login',{...headers,[name]:'1.2.3.4'},{email:'test@example.invalid',password:'A sufficiently long password'}),'auth/login','127.0.0.1')).status,403);
  assert.equal(calls.length,0);
  assert.equal((await handler.handle(request('auth/login',headers,{email:'x@y.invalid',password:'A sufficiently long password'}),'auth/login','not-an-ip')).status,503);
});

test('costly authentication concurrency is bounded without queueing extra password work',async()=>{
  const pending=[];const {handler}=fixture({identity:{login(){return new Promise((resolve)=>pending.push(resolve));}}});
  const headers=await csrf(handler),body={email:'test@example.invalid',password:'A sufficiently long password'};
  const requests=Array.from({length:4},()=>handler.handle(request('auth/login',headers,body),'auth/login','127.0.0.1'));
  while(pending.length<4)await setImmediate();
  assert.equal((await handler.handle(request('auth/login',headers,body),'auth/login','127.0.0.1')).status,429);
  pending.forEach((resolve)=>resolve({principal,token}));assert.ok((await Promise.all(requests)).every((response)=>response.status===200));
});

test('auth methods, query parameters and paths are allowlisted',async()=>{
  const {handler}=fixture();
  const wrong=await handler.handle(new Request(origin+'/api/v1/auth/login'),'auth/login','127.0.0.1');assert.equal(wrong.status,405);assert.equal(wrong.headers.get('Allow'),'POST');
  assert.equal((await handler.handle(new Request(origin+'/api/v1/auth/bootstrap'),'auth/bootstrap','127.0.0.1')).status,404);
  assert.equal((await handler.handle(new Request(origin+'/api/v1/auth/csrf?secret=x'),'auth/csrf','127.0.0.1')).status,400);
});

test('PostgreSQL throttle uses database email canonicalization and parameterized functions',async()=>{
  const calls=[];const store=createPostgresAuthThrottle({async query(sql,values){calls.push({sql,values});return {rows:sql.startsWith('SELECT lower')?[{identity:'canonical'}]:[{id:'test-attempt',retry_after:0,finished:true}]};}});
  assert.equal(await store.canonicalEmail('Original'),'canonical');await store.begin('account','ip');await store.finish('test-attempt',false);
  assert.deepEqual(calls[0].values,['Original']);assert.deepEqual(calls[1].values.slice(1),['account','ip']);assert.deepEqual(calls[2].values,['test-attempt',false]);
});
