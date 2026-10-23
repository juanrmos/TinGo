import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir,writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createPublicStore } from '../../../src/infrastructure/postgres/public-store.ts';
import { createOwnershipService } from '../../../src/application/catalog/ownership-service.ts';
import { createPostgresOwnershipStore } from '../../../src/infrastructure/postgres/ownership-store.ts';
import { createContentService } from '../../../src/application/catalog/content-service.ts';
import { createPostgresContentStore } from '../../../src/infrastructure/postgres/content-store.ts';
import { identitySecurity } from '../../../src/infrastructure/security/identity-security.mjs';
import { runHttpIdentityCases } from './http-identity-cases.mjs';

export async function runPublicCases({ migrator,runtime,secondRuntime,adminToken,database,runtimeLogin }) {
  if (process.env.TINGO_DISPOSABLE_TEST!=='1') throw new Error('Disposable sidecar marker required');
  const passed=[],store=createPublicStore(runtime);
  const ownership=createOwnershipService(createPostgresOwnershipStore(runtime),identitySecurity);
  const content=createContentService(createPostgresContentStore(runtime),identitySecurity);
  const [category,place,media,source]=Array.from({ length:4 },()=>randomUUID());
  const clock=(await migrator.query("SELECT current_date::text AS day,(clock_timestamp()-interval '1 minute')::text AS moment")).rows[0];
  await migrator.query('INSERT INTO media_assets(id) VALUES($1)',[media]);
  await migrator.query("INSERT INTO media_asset_payloads(id,storage_key,width,height,credit,rights_status,rights_evidence_ref,rights_checked_at) VALUES($1,$2,1000,640,'Synthetic public credit','approved','PRIVATE_RIGHTS_EVIDENCE',$3)",[media,`fixture/${media}.png`,clock.moment]);
  await migrator.query('INSERT INTO sources(id) VALUES($1)',[source]);
  await migrator.query("INSERT INTO source_payloads(id,url,title) VALUES($1,'https://example.invalid/review','Synthetic source')",[source]);
  const categoryMember={ entityId:category,publicId:`public-category-${category}`,baseHeadVersion:'0',action:'upsert',snapshot:{ icon_key:'pin',translations:[{ locale:'es',name:'Synthetic public category' }] } };
  const placeMember={ entityId:place,publicId:`public-place-${place}`,baseHeadVersion:'0',action:'upsert',snapshot:{
    root:{ category_id:category,kind:'attraction',admission_mode:'free',latitude:-9.295,longitude:-75.995,arrival_latitude:-9.295,arrival_longitude:-75.995,
      arrival_verified_at:clock.moment,verified_at:clock.moment,source_checked_on:clock.day },
    place_translations:[{ locale:'es',name:'Synthetic server publication',description:'Synthetic no-JavaScript content <script>unsafe</script>' }],
    place_contacts:[{ id:'phone',channel:'phone',number:'+51999999999' }],
    place_media:[{ media_id:media,is_primary:true }],place_media_translations:[{ media_id:media,locale:'es',alt_text:'Synthetic approved photo' }],
    place_sources:[{ source_id:source,checked_on:clock.day }],
  } };
  let request=await ownership.createRequest(adminToken);
  request=await content.save(adminToken,request.id,request.version,{ categories:[categoryMember],places:[placeMember] });
  assert.equal((await store.catalog()).places.some((p)=>p.id===placeMember.publicId),false);
  request=await content.submit(adminToken,request.id,request.version);
  assert.equal((await store.catalog()).places.some((p)=>p.id===placeMember.publicId),false);
  await content.decide(adminToken,request.id,request.version,'approved');
  let projection=await store.catalog();const detail=projection.details.find((p)=>p.id===placeMember.publicId);
  assert.ok(detail);assert.equal(detail.contacts[0].number,'+51999999999');
  for (const field of ['PRIVATE_RIGHTS_EVIDENCE','storage_key','password_hash','owner_account_id','authorId','baseHeadVersion']) assert.equal(JSON.stringify(projection).includes(field),false);
  for (const sql of ['SELECT * FROM tingo_public.eligible_places','SELECT * FROM media_asset_payloads']) await assert.rejects(runtime.query(sql),(e)=>e.code==='42501');
  passed.push('S01 separate runtime gets only approved allowlisted projections; pending data private fields and eligibility view stay private');

  const mediaRoot=resolve('/tmp/tingo-public-media');await mkdir(resolve(mediaRoot,'fixture'),{ recursive:true });
  await writeFile(resolve(mediaRoot,`fixture/${media}.png`),Buffer.from('89504e470d0a1a0a0000000049454e44ae426082','hex'));
  const origin='http://127.0.0.1:4399';
  // Preflight the built runtime in this synthetic process so any startup failure
  // is diagnosable without adding driver-error logging to public HTTP handlers.
  const startup=`import {readdir} from 'node:fs/promises';
    const directory='./.cache/connected-dist/server/chunks/';
    const file=(await readdir(directory)).find(name=>name.startsWith('runtime_'));
    const module=await import(directory+file);
    const getter=Object.values(module).find(value=>typeof value==='function'&&value.name==='getRuntime');
    await getter().store.catalog();
    await import('./.cache/connected-dist/server/entry.mjs');`;
  const server=spawn(process.execPath,['--input-type=module','-e',startup],{ env:{ ...process.env,
    HOST:'127.0.0.1',PORT:'4399',TINGO_ORIGIN:origin,TINGO_DATABASE_URL:`postgresql://${runtimeLogin}@127.0.0.1:5432/${database}`,
    TINGO_DATABASE_NAME:database,TINGO_POOL_MAX:'1',TINGO_MEDIA_ROOT:mediaRoot,TINGO_AUTH_ENABLED:'0' },stdio:['ignore','pipe','pipe'] });
  let logs='';server.stdout.on('data',(data)=>{ logs+=data; });server.stderr.on('data',(data)=>{ logs+=data; });
  const get=(path,options)=>fetch(origin+path,options);
  try {
    const deadline=Date.now()+20000;
    while (true) {
      if (server.exitCode!==null) throw new Error('Built public server exited: '+logs);
      try { const health=await get('/health');if (health.ok) break; }
      catch { /* Waiting for this test-created process only. */ }
      if (Date.now()>=deadline) throw new Error('Built public server readiness deadline exceeded: '+logs);
      await new Promise((done)=>setTimeout(done,25));
    }
    const api=await get('/api/v1/public/catalog'),body=await api.json(),tag=api.headers.get('ETag');
    assert.equal(api.status,200);assert.ok(body.places.some((p)=>p.id===placeMember.publicId));
    assert.ok(body.categories.some((c)=>c.id===categoryMember.publicId));
    assert.equal((await get('/api/v1/public/catalog',{ headers:{ 'If-None-Match':tag } })).status,304);
    const legacy=await get('/catalog.json');assert.equal((await legacy.json()).some((p)=>p.id===placeMember.publicId),true);
    passed.push('S02 built Node server uses real runtime pg pool and preserves anonymous legacy/catalog contracts with current validators');

    const json=await get(`/api/v1/public/places/${placeMember.publicId}?locale=en`),dto=(await json.json()).place;
    for (const locale of ['es','en']) {
      const page=await get(`/${locale}/places/${placeMember.publicId}/`),html=await page.text();
      assert.equal(page.status,200);assert.ok(html.includes(dto.texts[0].name));
      assert.ok(html.includes('&lt;script&gt;unsafe&lt;/script&gt;'));assert.equal(html.slice(html.indexOf('<body')).includes('<script>unsafe</script>'),false);
      assert.ok(html.includes(`href="${origin}/${locale}/places/${placeMember.publicId}/"`));
      assert.ok(html.includes('lang="es"'));assert.equal(html.includes('PRIVATE_RIGHTS_EVIDENCE'),false);
      assert.equal(page.headers.get('X-Content-Type-Options'),'nosniff');
    }
    assert.equal((await get('/es/places/unknown-public-id/')).status,404);
    assert.equal((await get('/fr/places/unknown-public-id/')).status,404);
    passed.push('S03 fresh localized HTML and JSON share approved content fallback and stable canonical URLs without JavaScript or private fields');

    const image=await get(`/media/${media}/`),imageTag=image.headers.get('ETag');assert.equal(image.status,200);assert.equal(image.headers.get('Content-Type'),'image/png');
    assert.equal((await get(`/media/${media}/`,{ method:'HEAD' })).status,200);
    await migrator.query("UPDATE media_asset_payloads SET rights_status='rejected' WHERE id=$1",[media]);
    assert.equal((await store.catalog()).places.some((p)=>p.id===placeMember.publicId),false);
    assert.equal((await get(`/media/${media}/`,{ headers:{ 'If-None-Match':imageTag } })).status,404);
    const changed=await get('/api/v1/public/catalog',{ headers:{ 'If-None-Match':tag } });assert.equal(changed.status,200);assert.equal((await changed.json()).places.some((p)=>p.id===placeMember.publicId),false);
    assert.equal((await get(`/es/places/${placeMember.publicId}/`)).status,404);
    await migrator.query("UPDATE media_asset_payloads SET rights_status='approved' WHERE id=$1",[media]);
    passed.push('S04 media and catalog check fresh rights before conditional responses; no stale 304 or direct media bypass');

    let withdraw=await ownership.createRequest(adminToken);
    withdraw=await content.save(adminToken,withdraw.id,withdraw.version,{ categories:[],places:[{ ...placeMember,baseHeadVersion:'1',action:'withdraw',snapshot:null }] });
    withdraw=await content.submit(adminToken,withdraw.id,withdraw.version);await content.decide(adminToken,withdraw.id,withdraw.version,'approved');
    assert.equal((await get(`/api/v1/public/places/${placeMember.publicId}`)).status,404);
    assert.equal((await get(`/media/${media}/`)).status,404);
    passed.push('S05 approved withdrawal removes public article detail and direct media without changing stable reserved identity');

    assert.equal((await get('/api/v1/auth/login/',{ method:'POST',headers:{ 'Content-Type':'application/json' },body:'{}' })).status,405);
    assert.equal((await get('/api/v1/manage/change-requests')).status,404);
    assert.equal((await get('/api/v1/public/catalog?latitude=0')).status,400);
    assert.equal((await get('/images/places/cueva-lechuzas.jpg')).status,404);
    assert.equal((await get('/_image?href=https://example.invalid')).status,404);
    passed.push('S06 authentication writes management routes fixture media and server-side image fetching remain unavailable');

    await migrator.query('REVOKE EXECUTE ON FUNCTION tingo_public.catalog() FROM tingo_runtime');
    try {
      const failure=await get('/api/v1/public/catalog',{ headers:{ 'If-None-Match':tag } });
      assert.equal(failure.status,503);assert.equal(failure.headers.get('Cache-Control'),'no-store');
      assert.deepEqual(await failure.json(),{ error:{ code:'temporarily_unavailable' } });
      const page=await get('/es/places/sample-01/');assert.equal(page.status,503);assert.equal((await page.text()).includes('Cueva'),false);
    } finally { await migrator.query('GRANT EXECUTE ON FUNCTION tingo_public.catalog() TO tingo_runtime'); }
    passed.push('S07 backend failure returns generic 503/no-store before cache matching with no fixture fallback');
  } finally {
    if (server.exitCode===null && server.signalCode===null) { server.kill('SIGTERM');await once(server,'close'); }
  }
  const authCases=await runHttpIdentityCases({migrator,runtime,secondRuntime,database,runtimeLogin});
  return { passed,serverStopped:true,authCases };
}
