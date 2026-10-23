import assert from 'node:assert/strict';
import { randomBytes,randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createPostgresAuthThrottle } from '../../../src/infrastructure/postgres/auth-throttle.ts';
import { identitySecurity } from '../../../src/infrastructure/security/identity-security.mjs';
import { runOwnershipHttpCases } from './ownership-http-cases.mjs';

export async function runHttpIdentityCases({migrator,runtime,secondRuntime,database,runtimeLogin}) {
  if(process.env.TINGO_DISPOSABLE_TEST!=='1')throw new Error('Disposable sidecar marker required');
  const passed=[],one=createPostgresAuthThrottle(runtime),two=createPostgresAuthThrottle(secondRuntime);
  const key=()=>randomBytes(32).toString('hex');
  const clear=()=>migrator.query('TRUNCATE tingo_http.auth_attempts,tingo_http.auth_cooldowns');
  await clear();
  for(const sql of ['SELECT * FROM tingo_http.auth_attempts','DELETE FROM tingo_http.auth_attempts','SELECT * FROM tingo_http.auth_cooldowns'])await assert.rejects(runtime.query(sql),(error)=>error.code==='42501');
  await assert.rejects(runtime.query('SELECT * FROM tingo_http.begin_attempt($1,$2,$3)',[randomUUID(),'raw@example.invalid','127.0.0.1']),(error)=>error.code==='22023');
  assert.equal(await one.canonicalEmail('Mixed.Case+tag@EXAMPLE.INVALID'),'mixed.case+tag@example.invalid');
  passed.push('H01 runtime cannot read/write throttle tables; only valid opaque keys and database canonicalization are accepted');

  const account=key(),ip=key();
  const lanes=await Promise.all([one,two].map(async(store)=>{
    const results=[];for(let index=0;index<10;index++)results.push(await store.begin(account,ip));return results;
  }));
  const racing=lanes.flat();
  const admitted=racing.filter((result)=>result.id);
  assert.equal(admitted.length,5);assert.ok(racing.filter((result)=>!result.id).every((result)=>result.retryAfter>0));
  assert.equal((await two.begin(account,key())).id,null);assert.equal((await one.begin(key(),ip)).id,null);
  passed.push('H02 two actual runtime connections atomically admit five reservations across account and IP buckets');

  for(const result of admitted)await one.finish(result.id,false);
  const blocked=await one.begin(account,ip);assert.equal(blocked.id,null);assert.ok(blocked.retryAfter>=895&&blocked.retryAfter<=900);
  const before=(await migrator.query('SELECT max(expires_at)::text AS expiry FROM tingo_http.auth_cooldowns')).rows[0].expiry;
  await one.finish(admitted[0].id,false);
  assert.equal((await migrator.query('SELECT max(expires_at)::text AS expiry FROM tingo_http.auth_cooldowns')).rows[0].expiry,before);
  passed.push('H03 five failures create the shared fifteen-minute cooldown; replay does not extend it');

  await migrator.query("UPDATE tingo_http.auth_attempts SET expires_at=clock_timestamp()-interval '1 second'; UPDATE tingo_http.auth_cooldowns SET expires_at=clock_timestamp()-interval '1 second'");
  const released=await one.begin(account,ip);assert.ok(released.id);await one.finish(released.id,true);
  assert.equal((await migrator.query('SELECT count(*)::int AS count FROM tingo_http.auth_attempts')).rows[0].count,0);
  const abandoned=await one.begin(account,ip);await migrator.query("UPDATE tingo_http.auth_attempts SET expires_at=clock_timestamp()-interval '1 second'");
  await assert.rejects(one.finish(abandoned.id,false),/reservation expired/);assert.ok((await one.begin(account,ip)).id);
  await clear();
  await migrator.query("INSERT INTO tingo_http.auth_attempts(id,account_key,ip_key,expires_at) SELECT md5(n::text)::uuid,repeat(md5('account'||n),2),repeat(md5('ip'||n),2),clock_timestamp()+interval '1 minute' FROM generate_series(1,10000) n");
  assert.equal((await one.begin(key(),key())).id,null);await clear();
  passed.push('H04 successful/expired reservations release capacity, cooldown expires and storage capacity fails closed');

  const id=randomUUID(),email=`http-${id}@example.invalid`,temporary='Synthetic HTTP temporary password',replacement='Synthetic HTTP replacement password';
  await migrator.query("INSERT INTO accounts(id,email,password_hash,role_code,password_change_required,temporary_password_expires_at) VALUES($1,$2,$3,'operator',true,clock_timestamp()+interval '1 day')",[id,email,await identitySecurity.hashPassword(temporary)]);
  const origin='http://127.0.0.1:4400';
  const server=spawn(process.execPath,['.cache/connected-dist/server/entry.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'4400',
    TINGO_DATABASE_URL:`postgresql://${runtimeLogin}@127.0.0.1:5432/${database}`,TINGO_DATABASE_NAME:database,TINGO_POOL_MAX:'1',
    TINGO_ORIGIN:origin,TINGO_AUTH_ENABLED:'1',TINGO_AUTH_SECRET:randomBytes(32).toString('base64url')},stdio:['ignore','pipe','pipe']});
  let logs='';server.stdout.on('data',(chunk)=>{logs=(logs+chunk).slice(-4000);});server.stderr.on('data',(chunk)=>{logs=(logs+chunk).slice(-4000);});
  const jar=new Map();let csrf;
  const cookie=()=>[...jar].map(([name,value])=>name+'='+value).join('; ');
  async function send(path,{method='GET',body,headers={}}={}) {
    const result=await fetch(origin+'/api/v1/'+(/^(admin|manage)\//.test(path)?path:'auth/'+path)+'/',{method,headers:{Cookie:cookie(),...(method!=='GET'?{Origin:origin,'Content-Type':'application/json','X-CSRF-Token':csrf??''}:{}),...headers},...(body!==undefined?{body:typeof body==='string'?body:JSON.stringify(body)}:{})});
    for(const value of result.headers.getSetCookie()){
      const [pair]=value.split(';'),separator=pair.indexOf('='),name=pair.slice(0,separator);
      if(value.includes('Max-Age=0'))jar.delete(name);else jar.set(name,pair.slice(separator+1));
    }
    return result;
  }
  async function json(result){const value=await result.json();if(value.csrfToken)csrf=value.csrfToken;return value;}
  try {
    const deadline=Date.now()+20000;
    while(true){
      if(server.exitCode!==null)throw new Error('Enabled identity server exited: '+logs);
      try{if((await fetch(origin+'/health')).ok)break;}catch{}
      if(Date.now()>deadline)throw new Error('Enabled identity readiness deadline exceeded');
      await new Promise((resolve)=>setTimeout(resolve,25));
    }
    const bootstrap=await send('csrf');assert.equal(bootstrap.status,200);assert.equal(bootstrap.headers.get('Cache-Control'),'no-store');await json(bootstrap);
    for(const headers of [{Origin:'https://evil.invalid'},{'X-CSRF-Token':''},{'Sec-Fetch-Site':'cross-site'}]){
      assert.equal((await send('login',{method:'POST',body:{email,password:temporary},headers})).status,403);
    }
    assert.equal((await send('login',{method:'POST',body:'x'.repeat(8193)})).status,413);
    assert.equal((await migrator.query('SELECT count(*)::int AS count FROM sessions WHERE account_id=$1',[id])).rows[0].count,0);
    passed.push('H05 built opt-in HTTP validates origin CSRF metadata and body before creating any session');

    const login=await send('login',{method:'POST',body:{email,password:temporary}});assert.equal(login.status,200);
    for(const value of login.headers.getSetCookie()){assert.match(value,/Secure; HttpOnly; SameSite=Lax/);assert.doesNotMatch(value,/Domain=/);}
    const loginBody=await json(login);assert.deepEqual(loginBody.account,{id,role:'operator',passwordChangeRequired:true});
    const old=jar.get('__Host-tingo_session'),oldCsrf=csrf;
    assert.equal(JSON.stringify(loginBody).includes(old),false);assert.equal(login.headers.get('ETag'),null);
    passed.push('H06 temporary login uses secure host cookies and an allowlisted restricted account DTO without raw session tokens');

    const activity=(await migrator.query('SELECT last_seen_at::text AS value FROM sessions WHERE account_id=$1 ORDER BY created_at DESC LIMIT 1',[id])).rows[0].value;
    assert.equal((await send('session')).status,200);
    assert.equal((await migrator.query('SELECT last_seen_at::text AS value FROM sessions WHERE account_id=$1 ORDER BY created_at DESC LIMIT 1',[id])).rows[0].value,activity);
    assert.equal((await send('reauthenticate',{method:'POST',body:{password:temporary}})).status,403);
    passed.push('H07 passive HTTP session reads do not renew activity and restricted sessions cannot reauthenticate');

    const change=await send('password',{method:'POST',body:{currentPassword:temporary,newPassword:replacement}});assert.equal(change.status,200);
    assert.equal((await json(change)).account.passwordChangeRequired,false);assert.notEqual(jar.get('__Host-tingo_session'),old);
    assert.equal((await send('session',{headers:{Cookie:'__Host-tingo_session='+old}})).status,401);
    assert.equal((await send('logout',{method:'POST',body:{},headers:{'X-CSRF-Token':oldCsrf}})).status,403);
    passed.push('H08 own password change revokes old sessions rotates the cookie and invalidates its prior CSRF binding');

    const expiry=(await migrator.query('SELECT expires_at::text AS value FROM sessions WHERE account_id=$1 AND revoked_at IS NULL',[id])).rows[0].value;
    assert.equal((await send('reauthenticate',{method:'POST',body:{password:replacement}})).status,204);
    assert.equal((await migrator.query('SELECT expires_at::text AS value FROM sessions WHERE account_id=$1 AND revoked_at IS NULL',[id])).rows[0].value,expiry);
    assert.equal((await send('logout',{method:'POST',body:{}})).status,204);assert.equal(jar.size,0);
    assert.equal((await send('session')).status,401);await json(await send('csrf'));
    assert.equal((await send('logout',{method:'POST',body:{}})).status,204);
    passed.push('H09 reauthentication preserves absolute expiry; logout revokes expires cookies and tolerates an absent session');

    await clear();await json(await send('csrf'));
    const unknown=await send('login',{method:'POST',body:{email:'absent@example.invalid',password:replacement}});
    const wrong=await send('login',{method:'POST',body:{email,password:'Synthetic wrong password'}});
    assert.equal(unknown.status,401);assert.equal(wrong.status,401);assert.deepEqual(await unknown.json(),await wrong.json());
    for(let index=0;index<3;index++)assert.equal((await send('login',{method:'POST',body:{email,password:'Synthetic wrong password'}})).status,401);
    assert.equal((await send('login',{method:'POST',body:{email,password:replacement},headers:{'X-Forwarded-For':'1.2.3.4'}})).status,403);
    const limited=await send('login',{method:'POST',body:{email,password:replacement}});
    assert.equal(limited.status,429);assert.ok(Number(limited.headers.get('Retry-After'))>0);
    passed.push('H10 unknown and known credential failures are generic; five shared peer failures block retries and forwarded-IP spoofing');

    await migrator.query("UPDATE tingo_http.auth_attempts SET expires_at=clock_timestamp()-interval '1 second'; UPDATE tingo_http.auth_cooldowns SET expires_at=clock_timestamp()-interval '1 second'");
    const recovered=await send('login',{method:'POST',body:{email,password:replacement}});assert.equal(recovered.status,200);await json(recovered);
    assert.equal((await fetch(origin+'/api/v1/manage/change-requests/')).status,404);
    passed.push('H11 expiry permits successful login again and catalog management operations remain unavailable');

    await migrator.query('REVOKE EXECUTE ON FUNCTION tingo_http.begin_attempt(uuid,text,text) FROM tingo_runtime');
    try {
      const failure=await send('login',{method:'POST',body:{email,password:replacement}});
      assert.equal(failure.status,503);assert.deepEqual(await failure.json(),{error:{code:'temporarily_unavailable'}});assert.equal(failure.headers.getSetCookie().length,0);
    }finally{await migrator.query('GRANT EXECUTE ON FUNCTION tingo_http.begin_attempt(uuid,text,text) TO tingo_runtime');}
    passed.push('H12 unavailable shared throttle fails closed without a cookie or process-local fallback');

    const managedEmail=`managed-${randomUUID()}@example.invalid`;
    assert.equal((await send('admin/accounts',{method:'POST',body:{email:managedEmail,role:'operator'}})).status,403);
    // Promote only this disposable fixture to exercise the actual administrator HTTP path.
    await migrator.query("UPDATE accounts SET role_code='administrator' WHERE id=$1",[id]);
    await migrator.query("UPDATE sessions SET created_at=clock_timestamp()-interval '17 minutes',reauthenticated_at=clock_timestamp()-interval '16 minutes' WHERE account_id=$1 AND revoked_at IS NULL",[id]);
    assert.equal((await send('admin/accounts',{method:'POST',body:{email:managedEmail,role:'operator'}})).status,403);
    assert.equal((await send('reauthenticate',{method:'POST',body:{password:replacement}})).status,204);
    passed.push('H13 account management rejects operators and stale administrator assurance before provisioning');

    const created=await send('admin/accounts',{method:'POST',body:{email:managedEmail,role:'operator'}});
    assert.equal(created.status,201);assert.equal(created.headers.get('Cache-Control'),'no-store');
    const provisioned=await created.json(),managedId=provisioned.account.id;
    assert.equal(provisioned.account.passwordChangeRequired,true);
    assert.equal(created.headers.get('Location'),`/api/v1/admin/accounts/${managedId}/`);
    assert.ok(await identitySecurity.verifyPassword(provisioned.temporaryPassword,(await migrator.query('SELECT password_hash FROM accounts WHERE id=$1',[managedId])).rows[0].password_hash));
    const privateRead=await send('admin/accounts/'+managedId);assert.equal(privateRead.status,200);
    const readBody=await privateRead.json();assert.equal(readBody.account.version,'1');assert.equal(readBody.temporaryPassword,undefined);
    assert.equal(JSON.stringify(readBody).includes('password_hash'),false);
    passed.push('H14 administrator creates a real account with an allowlisted DTO and a committed temporary credential');

    const duplicate=await send('admin/accounts',{method:'POST',body:{email:managedEmail,role:'operator'}});
    assert.equal(duplicate.status,409);assert.deepEqual(await duplicate.json(),{error:{code:'email_in_use'}});
    const adminJar=new Map(jar),adminCsrf=csrf;
    jar.clear();await json(await send('csrf'));
    await json(await send('login',{method:'POST',body:{email:managedEmail,password:provisioned.temporaryPassword}}));
    const rotated=await send('password',{method:'POST',body:{currentPassword:provisioned.temporaryPassword,newPassword:'Synthetic managed replacement password'}});
    assert.equal(rotated.status,200);await json(rotated);
    const targetCookie=cookie();jar.clear();for(const [name,value]of adminJar)jar.set(name,value);csrf=adminCsrf;
    passed.push('H15 duplicate provisioning returns a conflict without a credential; a new account can change its temporary password');

    const fresh=await send('admin/accounts/'+managedId);const freshAccount=(await fresh.json()).account;
    const reset=await send('admin/accounts/'+managedId+'/password-reset',{method:'POST',body:{version:freshAccount.version}});
    assert.equal(reset.status,200);const resetBody=await reset.json();
    assert.equal((await send('session',{headers:{Cookie:targetCookie}})).status,401);
    assert.ok(await identitySecurity.verifyPassword(resetBody.temporaryPassword,(await migrator.query('SELECT password_hash FROM accounts WHERE id=$1',[managedId])).rows[0].password_hash));
    assert.equal(resetBody.account.passwordChangeRequired,true);
    passed.push('H16 HTTP reset persists a new temporary password and revokes the target session');

    const stale=await send('admin/accounts/'+managedId,{method:'PATCH',body:{version:freshAccount.version,role:'business_owner',status:'disabled'}});
    assert.equal(stale.status,409);assert.deepEqual(await stale.json(),{error:{code:'conflict'}});
    const changed=await send('admin/accounts/'+managedId,{method:'PATCH',body:{version:resetBody.account.version,role:'business_owner',status:'disabled'}});
    assert.equal(changed.status,200);assert.equal((await changed.json()).account.status,'disabled');
    passed.push('H17 account access changes enforce optimistic versions before the SQL transition');

    assert.equal((await send('admin/accounts/'+managedId,{headers:{'X-Forwarded-For':'1.2.3.4'}})).status,403);
    assert.equal((await send('admin/accounts/'+managedId,{method:'PATCH',body:{version:'1',role:'operator',status:'active'},headers:{'X-CSRF-Token':'invalid'}})).status,403);
    assert.equal((await send('admin/accounts/not-a-uuid')).status,404);
    const sessionAfter=await send('session');assert.equal(sessionAfter.status,200);
    passed.push('H18 private account routes reject proxy spoofing CSRF failure and invalid IDs without destroying the administrator session');
    const ownershipAdminJar=new Map(jar),ownershipAdminCsrf=csrf;
    passed.push(...await runOwnershipHttpCases({ send,json,migrator,
      async asAccount(address,password) {
        jar.clear();await json(await send('csrf'));
        const result=await send('login',{method:'POST',body:{email:address,password}});assert.equal(result.status,200);await json(result);
      },
      async asAdmin() { jar.clear();for(const [name,value]of ownershipAdminJar)jar.set(name,value);csrf=ownershipAdminCsrf; }
    }));
  } finally {
    if(server.exitCode===null&&server.signalCode===null){server.kill('SIGTERM');await once(server,'close');}
    // The enclosing account suite expects its bootstrap account to remain the
    // only active administrator. Do not leak this disposable promotion into it.
    await migrator.query("UPDATE accounts SET role_code='operator' WHERE id=$1",[id]);
    await clear();
  }
  return {passed,serverStopped:true};
}
