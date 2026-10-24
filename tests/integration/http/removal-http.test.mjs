import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthHttp } from '../../../src/server/auth.ts';
import { createRemovalService } from '../../../src/application/catalog/removal-service.ts';
import { IdentityError } from '../../../src/application/identity/contracts.ts';

const origin='https://tingo.example',id='11111111-1111-4111-8111-111111111111',token='B'.repeat(42)+'A';
function fixture(role='administrator',restricted=false){
  const calls=[];let failure;
  const principal={accountId:id,role,restricted,expiresAt:'2030-01-01T00:00:00Z',reauthenticatedAt:''};
  const removals=createRemovalService({async status(digest,operation){calls.push([digest,operation]);if(failure)throw failure;
    return{id,actorId:id,reasonCode:'privacy',state:'processing',version:'1',createdAt:'2026-10-24T00:00:00Z',completedAt:null,
      manifestAcknowledgedAt:null,targetCount:'2',cleanup:{pending:'1',failed:'0',complete:'0',locator:'SECRET'},deletedName:'SECRET',targets:['SECRET']};
  }},{sessionDigest:value=>value===token?'digest':null});
  const auth=createAuthHttp({origin,secret:'A'.repeat(43),removals,throttle:{},identity:{async session(){calls.push('passive');return principal;}}});
  return{calls,principal,fail(value){failure=value;},send(query='',headers={},method='GET',path='admin/removals/'+id){
    return auth.handle(new Request(origin+'/api/v1/'+path+'/'+query,{method,headers:{Cookie:'__Host-tingo_session='+token,...headers}}),path,'127.0.0.1');
  }};
}
test('removal status is passive, administrator-only, no-store and metadata-only',async()=>{
  const f=fixture(),result=await f.send();assert.equal(result.status,200);assert.equal(result.headers.get('Cache-Control'),'no-store');
  const body=await result.json();assert.equal(body.removal.targetCount,'2');assert.equal(JSON.stringify(body).includes('SECRET'),false);
  assert.deepEqual(f.calls,['passive',['digest',id]]);
  for(const [role,restricted] of [['operator',false],['business_owner',false],['administrator',true]]){
    const f=fixture(role,restricted);assert.equal((await f.send()).status,403);assert.deepEqual(f.calls,['passive']);
  }
  assert.equal((await fixture().send('',{Cookie:''})).status,401);
  f.principal.expiresAt='2000-01-01';assert.equal((await f.send()).status,401);
});
test('removal status rejects selectors, writes and unsafe origins and preserves unavailable versus absent',async()=>{
  const f=fixture();assert.equal((await f.send('?include=locators')).status,400);
  for(const method of ['POST','DELETE','PATCH'])assert.equal((await f.send('',{},method)).status,405);
  for(const headers of [{Origin:'https://evil.example'},{'Sec-Fetch-Site':'cross-site'},{'X-Forwarded-For':'127.0.0.1'}])assert.equal((await f.send('',headers)).status,403);
  assert.equal((await f.send('',{},'GET','admin/removals/not-a-uuid')).status,404);
  f.fail(new IdentityError('not_found'));assert.equal((await f.send()).status,404);
  f.fail(new Error('PRIVATE_DRIVER_ERROR'));const response=await f.send();assert.equal(response.status,503);assert.equal((await response.text()).includes('PRIVATE'),false);
});
