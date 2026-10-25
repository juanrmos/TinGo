import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, rm, readFile, writeFile, copyFile, access, cp } from 'node:fs/promises';
import { resolve, join, basename } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createReadStream, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Client } from 'pg';
import { dockerClient } from '../../scripts/development/database.mjs';
import { POSTGRES_IMAGE } from '../../scripts/development/config.mjs';
import { developmentCatalog, importDevelopmentCatalog, prepareDevelopmentMedia } from '../../scripts/development/catalog.mjs';
import { applyMigrations } from '../../tools/database/migrate.mjs';
import { provisionRoles, grantRuntimeAccess, assumeMigrationRole } from '../../tools/database/roles.mjs';
import { createIdentityService } from '../../src/application/identity/identity-service.ts';
import { createPostgresIdentityStore } from '../../src/infrastructure/postgres/identity-store.ts';
import { identitySecurity } from '../../src/infrastructure/security/identity-security.mjs';
import { createOwnershipService } from '../../src/application/catalog/ownership-service.ts';
import { createPostgresOwnershipStore } from '../../src/infrastructure/postgres/ownership-store.ts';
import { createContentService } from '../../src/application/catalog/content-service.ts';
import { createPostgresContentStore } from '../../src/infrastructure/postgres/content-store.ts';
import { createCatalogWorkspaceService } from '../../src/application/catalog/workspace-service.ts';
import { createPostgresWorkspaceStore } from '../../src/infrastructure/postgres/workspace-store.ts';
import { createRuntimeDatabase } from '../../src/infrastructure/postgres/runtime-database.ts';
import { exportRemovalManifest } from '../../tools/database/removal-manifest.mjs';
import { preparePlaceRemoval, executePlaceRemoval, prepareResourceRemoval, executeResourceRemoval, runRemovalCleanup, replayRemovals } from '../../tools/database/removal-workflow.mjs';
import { readRemovalManifest } from '../../src/infrastructure/removal/manifest-files.ts';
import { bindMediaStore } from '../../src/infrastructure/removal/cleanup-files.ts';
import { verifyRemovalRestore } from '../../src/infrastructure/postgres/removal-restore.ts';
import { createCoordinatedBackup } from '../../tools/database/backup.mjs';
import { verifyBackup, copyBackupMedia } from '../../src/infrastructure/backup/archive-files.ts';
import { exportEncryptedBackup, verifyEncryptedBackup, recoverEncryptedBackup } from '../../src/infrastructure/backup/encrypted-files.ts';

async function streamDockerArchive(args,path,restore=false) {
  const context=process.env.TINGO_DEV_DOCKER_CONTEXT??(process.platform==='win32'?'desktop-linux':'default');
  const child=spawn('docker',['--context',context,...args],{windowsHide:true,stdio:['pipe','pipe','ignore']});
  const finished=once(child,'close'),timer=setTimeout(()=>child.kill(),30000);
  try {
    const transfer=restore?pipeline(createReadStream(path),child.stdin):pipeline(child.stdout,createWriteStream(path,{flags:'wx',mode:0o600}));
    if(restore)child.stdout.resume();else child.stdin.end();
    const [, [code]]=await Promise.all([transfer,finished]);assert.equal(code,0,'Disposable database archive command failed');
  } finally {clearTimeout(timer);if(child.exitCode===null)child.kill();}
}

test('reviewed erasure cleans private copies/files and replays an actual older database dump', {timeout:180000},async()=>{
  const docker=dockerClient(),name='tingo-removal-execution-'+randomUUID(),password=randomUUID(),database='tingo_removal_test';
  const id=await docker(['create','--pull','never','--name',name,'--label','dev.tingo.purpose=removal-execution-test',
    '--publish','127.0.0.1::5432','--env','POSTGRES_DB='+database,'--env','POSTGRES_PASSWORD='+password,
    '--env','PGDATA=/tmp/pgdata','--tmpfs','/tmp:rw,size=256m','--memory','512m',POSTGRES_IMAGE]);
  assert.match(id,/^[0-9a-f]{64}$/);await mkdir('.cache',{recursive:true});
  const directory=await mkdtemp(join(resolve('.cache'),'removal-execution-'));
  let admin,migration,runtime,restored,gated,backupClient;
  try {
    await docker(['start',id]);const port=Number(JSON.parse(await docker(['inspect',id]))[0].NetworkSettings.Ports['5432/tcp'][0].HostPort);
    const connection={host:'127.0.0.1',port,database,user:'postgres',password,connectionTimeoutMillis:1500};
    for(let i=0;i<60&&!admin;i++){const client=new Client(connection);try{await client.connect();admin=client;}catch{await client.end().catch(()=>{});await delay(200);}}
    assert.ok(admin);await provisionRoles(admin,database);
    await admin.query("CREATE ROLE tingo_erasure_runtime LOGIN PASSWORD 'synthetic-local-only' IN ROLE tingo_runtime");
    migration=new Client(connection);await migration.connect();await migration.query('SET ROLE tingo_migrator');await applyMigrations(migration);await grantRuntimeAccess(migration);
    runtime=new Client({...connection,user:'tingo_erasure_runtime',password:'synthetic-local-only'});await runtime.connect();
    const bootstrap=createIdentityService(createPostgresIdentityStore(migration),identitySecurity),initial=await bootstrap.bootstrapAdministrator('reviewer@removal.example.invalid');
    const identity=createIdentityService(createPostgresIdentityStore(runtime),identitySecurity),login=await identity.login('reviewer@removal.example.invalid',initial.temporaryPassword);
    const session=await identity.changeOwnPassword(login.token,initial.temporaryPassword,'Synthetic removal permanent password');
    const catalog=await developmentCatalog(process.cwd());catalog.places=catalog.places.filter(p=>['sample-01','hotel-shushupe'].includes(p.publicId));
    await importDevelopmentCatalog(migration,catalog,'reviewer@removal.example.invalid');
    const mediaRoot=await prepareDevelopmentMedia(process.cwd(),directory),ledger=join(directory,'independent-ledger');
    await exportRemovalManifest(migration,ledger,true);const datasetId=(await readRemovalManifest(ledger)).datasetId;await bindMediaStore(mediaRoot,datasetId);
    const hotel=catalog.places.find(p=>p.publicId==='hotel-shushupe'),survivor=catalog.places.find(p=>p.publicId==='sample-01');
    const ownership=createOwnershipService(createPostgresOwnershipStore(runtime),identitySecurity),content=createContentService(createPostgresContentStore(runtime),identitySecurity),workspace=createCatalogWorkspaceService(createPostgresWorkspaceStore(runtime),identitySecurity);
    let draft=await ownership.createRequest(session.token);const live=await workspace.live(session.token,'place',hotel.id);
    draft=await content.save(session.token,draft.id,draft.version,{categories:[],places:[live]});
    await migration.query("INSERT INTO request_review_notes(change_request_id,note) VALUES($1,'ERASED_PRIVATE_NOTE')",[draft.id]);
    await runtime.query("SELECT tingo_public.record_page_view('place','hotel-shushupe')");
    let withdrawal=await ownership.createRequest(session.token);
    withdrawal=await content.save(session.token,withdrawal.id,withdrawal.version,{categories:[],places:[{...live,action:'withdraw',snapshot:null}]});
    withdrawal=await content.submit(session.token,withdrawal.id,withdrawal.version);
    withdrawal=await content.decide(session.token,withdrawal.id,withdrawal.submittedVersion,'approved');
    // Export a real snapshot, custom PostgreSQL dump and coordinated media bundle.
    const backupRoot=join(directory,'backups');await mkdir(backupRoot);
    await admin.query("CREATE ROLE tingo_backup_operator LOGIN PASSWORD 'synthetic-backup-only' IN ROLE tingo_migrator");
    backupClient=new Client({...connection,user:'tingo_backup_operator',password:'synthetic-backup-only'});await backupClient.connect();await assumeMigrationRole(backupClient);
    const backup=await createCoordinatedBackup(backupClient,{offline:true,datasetId,backupRoot,mediaRoot,ledgerRoot:ledger},async(snapshot,destination)=>{
      await streamDockerArchive(['exec',id,'pg_dump','-U','tingo_backup_operator','-d',database,'--role=tingo_migrator','--format=custom','--no-owner','--no-privileges','--snapshot='+snapshot],destination);
    });
    const originalBundle=join(backupRoot,backup.id);await verifyBackup(originalBundle,datasetId);
    const encryptedRoot=join(directory,'encrypted'),recoveryRoot=join(directory,'recovered-bundles'),keyRoot=join(directory,'keys');
    for(const path of [encryptedRoot,recoveryRoot,keyRoot])await mkdir(path,{mode:0o700});
    const keyFile=join(keyRoot,'backup.key');await writeFile(keyFile,randomBytes(32),{mode:0o600});
    const encryption={id:backup.id,datasetId,backupRoot,mediaRoot,ledgerRoot:ledger,encryptedRoot,recoveryRoot,keyFile,offline:true};
    await exportEncryptedBackup(encryption);await verifyEncryptedBackup(encryption);await recoverEncryptedBackup(encryption);
    const bundle=join(recoveryRoot,backup.id);assert.deepEqual(await verifyBackup(bundle,datasetId),await verifyBackup(originalBundle,datasetId));
    const survivorRevision=(await migration.query('SELECT live_revision_id FROM places WHERE id=$1',[survivor.id])).rows[0].live_revision_id;
    await migration.query('BEGIN');
    try {
      await migration.query('INSERT INTO place_media(place_revision_id,media_id,display_order,is_primary) VALUES($1,$2,99,false)',[survivorRevision,hotel.media.id]);
      await assert.rejects(migration.query("SELECT tingo_review.prepare_place_removal($1,$2,'privacy')",[randomUUID(),withdrawal.id]),e=>e.message==='removal_plan_required');
    } finally {await migration.query('ROLLBACK');}
    const operation=randomUUID();
    gated=createRuntimeDatabase({connectionString:`postgresql://tingo_erasure_runtime:synthetic-local-only@127.0.0.1:${port}/${database}`,databaseName:database,max:1,ssl:false});
    await gated.database.query('SELECT 1',[]);
    await preparePlaceRemoval(migration,ledger,mediaRoot,withdrawal.id,operation,'privacy');
    await assert.rejects(gated.database.query('SELECT 1',[]),/maintenance/);
    await assert.rejects(runtime.query('SELECT tingo_review.execute_place_removal($1)',[operation]),e=>e.code==='42501');
    await assert.rejects(migration.query('SELECT tingo_review.execute_place_removal($1)',[operation]),e=>e.message==='manifest_export_required');
    await assert.rejects(content.save(session.token,draft.id,draft.version,{categories:[],places:[live]}),e=>['blocked_request','invalid_input'].includes(e.code));
    let lost=true;
    const uncertain={async query(sql,args){
      if(sql.includes('execute_place_removal'))assert.equal((await readRemovalManifest(ledger)).operations.some(o=>o.id===operation),true);
      if(sql.includes('finish_removal_cleanup')&&lost){lost=false;throw new Error('Synthetic lost worker receipt');}
      return migration.query(sql,args);
    }};
    await assert.rejects(executePlaceRemoval(uncertain,ledger,mediaRoot,operation),/Synthetic lost worker receipt/);
    await assert.rejects(access(join(mediaRoot,hotel.media.storageKey)));await access(join(mediaRoot,survivor.media.storageKey));
    assert.equal((await migration.query('SELECT tingo_review.claim_removal_cleanup() AS task')).rows[0].task,null);
    assert.equal((await runtime.query('SELECT * FROM tingo_public.media($1)',[hotel.media.id])).rows.length,0);
    assert.equal((await content.request(session.token,draft.id)).places[0].snapshot,null);
    assert.equal((await migration.query('SELECT count(*)::int AS n FROM business_payloads WHERE business_id=$1',[hotel.snapshot.root.business_id])).rows[0].n,0);
    const outside=join(directory,'outside.png');await writeFile(outside,'DO_NOT_DELETE');
    await migration.query("UPDATE tingo_review.cleanup_leases SET expires_at=clock_timestamp()-interval '1 second'");
    await migration.query("UPDATE cleanup_locators SET private_locator='../outside.png' WHERE object_id=$1",[hotel.media.id]);
    assert.equal((await runRemovalCleanup(migration,mediaRoot,datasetId)).failed,1);assert.equal(await readFile(outside,'utf8'),'DO_NOT_DELETE');
    await migration.query('UPDATE cleanup_locators SET private_locator=$2 WHERE object_id=$1',[hotel.media.id,hotel.media.storageKey]);
    await migration.query("UPDATE cleanup_tasks SET next_attempt_at=clock_timestamp()-interval '1 second'");
    await executePlaceRemoval(migration,ledger,mediaRoot,operation);await verifyRemovalRestore(runtime,ledger);
    await gated.database.query('SELECT 1',[]);await gated.close();gated=null;
    assert.equal((await migration.query('SELECT state FROM removal_operations WHERE id=$1',[operation])).rows[0].state,'complete');
    assert.equal((await migration.query("SELECT count(*)::int AS n FROM audit_events WHERE action='content.redact' AND resource_id=$1",[operation])).rows[0].n,1);
    assert.equal((await migration.query("SELECT sum(view_count)::text AS n FROM daily_page_views")).rows[0].n,'1');
    const stored=await readFile(join(ledger,'ledger.json'),'utf8');assert.equal(stored.includes('Shushupe'),false);assert.equal(stored.includes('ERASED_PRIVATE_NOTE'),false);assert.equal(stored.includes('storage'),false);
    // Restore the verified DB/media bundle into fresh destinations, keeping the current ledger.
    const restoredName='tingo_restored_test';await admin.query('CREATE DATABASE '+restoredName);await admin.query('GRANT CREATE ON DATABASE '+restoredName+' TO tingo_migrator');
    restored=new Client({...connection,database:restoredName});await restored.connect();await restored.query('ALTER SCHEMA public OWNER TO tingo_migrator');await restored.query('SET ROLE tingo_migrator');
    await streamDockerArchive(['exec','-i',id,'pg_restore','-U','postgres','--dbname='+restoredName,'--role=tingo_migrator','--no-owner','--no-privileges','--exit-on-error'],join(bundle,'database.dump'),true);
    await restored.query('SET search_path TO public');await grantRuntimeAccess(restored);
    await assert.rejects(verifyRemovalRestore(restored,ledger),/verification required/);
    const restoredMedia=join(directory,'restored-media');await copyBackupMedia(join(bundle,'media'),restoredMedia,[]);
    await access(join(restoredMedia,hotel.media.storageKey));
    await writeFile(join(restoredMedia,'restored-orphan.png'),'SYNTHETIC_ORPHAN');
    await writeFile(join(restoredMedia,'unexpected.txt'),'STOP_REPLAY');
    await assert.rejects(replayRemovals(restored,ledger,restoredMedia));
    assert.equal((await restored.query('SELECT tingo_review.removal_runtime_available() AS available')).rows[0].available,false);
    await assert.rejects(restored.query('SELECT tingo_review.finish_removal_maintenance($1::jsonb,0)',[JSON.stringify(await readRemovalManifest(ledger))]),e=>e.message==='removal_incomplete');
    await rm(join(restoredMedia,'unexpected.txt'));
    await replayRemovals(restored,ledger,restoredMedia);await verifyRemovalRestore(restored,ledger);
    await assert.rejects(access(join(restoredMedia,hotel.media.storageKey)));await assert.rejects(access(join(restoredMedia,'restored-orphan.png')));await access(join(restoredMedia,survivor.media.storageKey));
    assert.equal((await restored.query('SELECT count(*)::int AS n FROM place_revision_payloads WHERE place_id=$1',[hotel.id])).rows[0].n,0);
    assert.equal((await restored.query('SELECT count(*)::int AS n FROM place_public_ids WHERE place_id=$1',[hotel.id])).rows[0].n,0);
    await assert.rejects(restored.query('INSERT INTO business_payloads(business_id,name) VALUES($1,$2)',[hotel.snapshot.root.business_id,'SHOULD_NOT_RETURN']),e=>e.code==='23514');
    assert.equal((await replayRemovals(restored,ledger,restoredMedia)).files,0);
    assert.equal((await restored.query('SELECT count(*)::int AS n FROM removal_operations')).rows[0].n,1);
    assert.equal((await restored.query('SELECT sum(view_count)::text AS n FROM daily_page_views')).rows[0].n,'1');
    gated=createRuntimeDatabase({connectionString:`postgresql://tingo_erasure_runtime:synthetic-local-only@127.0.0.1:${port}/${restoredName}`,databaseName:restoredName,max:1,ssl:false,removalManifestDirectory:ledger});
    assert.equal((await gated.database.query('SELECT tingo_public.catalog() AS catalog',[])).rows[0].catalog.details.length,1);
  } finally {
    await gated?.close();await restored?.end();await backupClient?.end();await runtime?.end();await migration?.end();await admin?.end();
    const owned=JSON.parse(await docker(['inspect',id]))[0];assert.equal(owned.Name,'/'+name);assert.equal(owned.Config.Labels['dev.tingo.purpose'],'removal-execution-test');
    await docker(['rm','--force',id]);assert.match(basename(directory),/^removal-execution-/);await rm(directory,{recursive:true,force:true});
  }
});

for(const kind of ['media','source','business']) test(`reviewed shared ${kind} removal preserves replacements and replays older heads`,{timeout:180000},async()=>{
  const docker=dockerClient(),name='tingo-shared-removal-'+randomUUID(),password=randomUUID(),database='tingo_shared_test';
  const id=await docker(['create','--pull','never','--name',name,'--label','dev.tingo.purpose=shared-removal-test',
    '--publish','127.0.0.1::5432','--env','POSTGRES_DB='+database,'--env','POSTGRES_PASSWORD='+password,
    '--env','PGDATA=/tmp/pgdata','--tmpfs','/tmp:rw,size=256m','--memory','512m',POSTGRES_IMAGE]);
  await mkdir('.cache',{recursive:true});const directory=await mkdtemp(join(resolve('.cache'),'shared-removal-'));
  let admin,migration,runtime,restored;
  try {
    await docker(['start',id]);const port=Number(JSON.parse(await docker(['inspect',id]))[0].NetworkSettings.Ports['5432/tcp'][0].HostPort);
    const connection={host:'127.0.0.1',port,database,user:'postgres',password,connectionTimeoutMillis:1500};
    for(let i=0;i<60&&!admin;i++){const client=new Client(connection);try{await client.connect();admin=client;}catch{await client.end().catch(()=>{});await delay(200);}}
    assert.ok(admin);await provisionRoles(admin,database);
    await admin.query("CREATE ROLE tingo_shared_runtime LOGIN PASSWORD 'synthetic-local-only' IN ROLE tingo_runtime");
    migration=new Client(connection);await migration.connect();await migration.query('SET ROLE tingo_migrator');await applyMigrations(migration);await grantRuntimeAccess(migration);
    runtime=new Client({...connection,user:'tingo_shared_runtime',password:'synthetic-local-only'});await runtime.connect();
    const bootstrap=createIdentityService(createPostgresIdentityStore(migration),identitySecurity),initial=await bootstrap.bootstrapAdministrator('reviewer@shared.example.invalid');
    const identity=createIdentityService(createPostgresIdentityStore(runtime),identitySecurity),login=await identity.login('reviewer@shared.example.invalid',initial.temporaryPassword);
    const session=await identity.changeOwnPassword(login.token,initial.temporaryPassword,'Synthetic shared removal permanent password');
    const catalog=await developmentCatalog(process.cwd());catalog.places=catalog.places.filter(p=>['sample-01','sample-02','hotel-shushupe'].includes(p.publicId));
    const unaffected=catalog.places.find(p=>p.publicId==='sample-02'),affected=catalog.places.filter(p=>p!==unaffected);
    // Synthetic acceptance facts belong only to this disposable fixture.
    for(const place of catalog.places) {
      Object.assign(place.snapshot.root,{verified_at:'2026-10-01T00:00:00Z',arrival_verified_at:'2026-10-01T00:00:00Z',
        arrival_latitude:place.snapshot.root.latitude,arrival_longitude:place.snapshot.root.longitude});
      if(place.snapshot.root.kind==='attraction')place.snapshot.root.admission_mode='free';
      for(const quote of place.snapshot.price_quotes??[])Object.assign(quote,{price_kind:'exact',amount_min:'100',currency_code:'PEN'});
    }
    await importDevelopmentCatalog(migration,catalog,'reviewer@shared.example.invalid');
    const mediaRoot=await prepareDevelopmentMedia(process.cwd(),directory),ledger=join(directory,'ledger');
    await exportRemovalManifest(migration,ledger,true);const datasetId=(await readRemovalManifest(ledger)).datasetId;await bindMediaStore(mediaRoot,datasetId);
    const resource=randomUUID(),sharedKey='synthetic/shared.png';
    if(kind==='media') {
      await migration.query('INSERT INTO media_assets(id) VALUES($1)',[resource]);
      await migration.query("INSERT INTO media_asset_payloads(id,storage_key,width,height,credit,rights_status,rights_evidence_ref,rights_checked_at) VALUES($1,$2,960,640,'SYNTHETIC_REMOVED','approved','SYNTHETIC_REMOVED',now())",[resource,sharedKey]);
      await mkdir(join(mediaRoot,'synthetic'));await copyFile(join(mediaRoot,catalog.places[0].media.storageKey),join(mediaRoot,sharedKey));
      await migration.query('INSERT INTO place_media(place_revision_id,media_id,display_order,is_primary) SELECT live_revision_id,$1,99,false FROM places WHERE id<>$2',[resource,unaffected.id]);
      await migration.query("INSERT INTO place_media_translations(place_revision_id,media_id,locale,alt_text) SELECT live_revision_id,$1,'es','SYNTHETIC_REMOVED' FROM places WHERE id<>$2",[resource,unaffected.id]);
    } else if(kind==='source') {
      await migration.query('INSERT INTO sources(id) VALUES($1)',[resource]);
      await migration.query("INSERT INTO source_payloads(id,url,title) VALUES($1,'https://shared.example.invalid/removed','SYNTHETIC_REMOVED')",[resource]);
      await migration.query('INSERT INTO place_sources(place_revision_id,source_id,checked_on,display_order) SELECT live_revision_id,$1,current_date,99 FROM places WHERE id<>$2',[resource,unaffected.id]);
      await migration.query('UPDATE price_quotes SET source_id=$1',[resource]);
    } else {
      await migration.query('INSERT INTO businesses(id) VALUES($1)',[resource]);
      await migration.query("INSERT INTO business_payloads(business_id,name) VALUES($1,'SYNTHETIC_REMOVED')",[resource]);
      await migration.query("UPDATE place_revision_payloads SET business_id=$1,address='Synthetic shared address' WHERE place_id<>$2",[resource,unaffected.id]);
    }
    const ownership=createOwnershipService(createPostgresOwnershipStore(runtime),identitySecurity),content=createContentService(createPostgresContentStore(runtime),identitySecurity),workspace=createCatalogWorkspaceService(createPostgresWorkspaceStore(runtime),identitySecurity);
    const old=await Promise.all(affected.map(p=>workspace.live(session.token,'place',p.id)));
    let draft=await ownership.createRequest(session.token);draft=await content.save(session.token,draft.id,draft.version,{categories:[],places:old});
    await migration.query("INSERT INTO request_review_notes(change_request_id,note) VALUES($1,'SYNTHETIC_REMOVED_NOTE')",[draft.id]);
    for(const place of affected)await runtime.query("SELECT tingo_public.record_page_view('place',$1)",[place.publicId]);
    // Capture both the old published heads and a private draft, before replacement review.
    const dump=join(directory,'before.dump'),restoredMedia=join(directory,'restored-media');
    await streamDockerArchive(['exec',id,'pg_dump','-U','postgres','-d',database,'--format=custom','--no-owner','--no-privileges'],dump);
    await cp(mediaRoot,restoredMedia,{recursive:true});
    const replacement=old.map((member,index)=>({...member,snapshot:structuredClone(affected[index].snapshot)}));
    // Withdrawal retains a private snapshot too; its reviewed head must be erased.
    if(kind==='source')replacement[1]={...replacement[1],action:'withdraw',snapshot:null};
    let review=await ownership.createRequest(session.token);
    review=await content.save(session.token,review.id,review.version,{categories:[],places:replacement});
    review=await content.submit(session.token,review.id,review.version);
    await assert.rejects(prepareResourceRemoval(migration,ledger,mediaRoot,review.id,randomUUID(),'rights',kind,resource),e=>e.message==='reviewed_replacement_required');
    assert.equal((await migration.query('SELECT tingo_review.removal_runtime_available() AS available')).rows[0].available,true);
    review=await content.decide(session.token,review.id,review.submittedVersion,'approved');
    const reviewedDump=join(directory,'reviewed.dump'),reviewedMedia=join(directory,'reviewed-media');
    await streamDockerArchive(['exec',id,'pg_dump','-U','postgres','-d',database,'--format=custom','--no-owner','--no-privileges'],reviewedDump);
    await cp(mediaRoot,reviewedMedia,{recursive:true});
    // An incomplete group cannot authorize erasure while another identity has old usage.
    await migration.query('BEGIN');
    try {
      const oldRevision=(await migration.query('SELECT id FROM place_revisions WHERE place_id=$1 AND base_head_version=0',[affected[1].id])).rows[0].id;
      await migration.query('UPDATE places SET live_revision_id=$2 WHERE id=$1',[affected[1].id,oldRevision]);
      await assert.rejects(migration.query('SELECT tingo_review.resource_removal_scope($1,$2,$3)',[review.id,kind,resource]),e=>e.message==='reviewed_replacement_required');
    } finally {await migration.query('ROLLBACK');}
    const operation=randomUUID();
    await assert.rejects(runtime.query("SELECT tingo_review.prepare_resource_removal($1,$2,'rights',$3,$4)",[operation,review.id,kind,resource]),e=>e.code==='42501');
    if(kind==='media') {
      // Distinct metadata pointing to the same bytes must be explicitly covered.
      await migration.query('BEGIN');
      try {
        const alias=randomUUID();await migration.query('INSERT INTO media_assets(id) VALUES($1)',[alias]);
        await migration.query("INSERT INTO media_asset_payloads(id,storage_key,width,height,credit,rights_status) VALUES($1,$2,960,640,'alias','pending')",[alias,sharedKey]);
        await assert.rejects(migration.query("SELECT tingo_review.prepare_resource_removal($1,$2,'rights',$3,$4)",[operation,review.id,kind,resource]),e=>e.message==='removal_plan_required');
      } finally {await migration.query('ROLLBACK');}
    }
    await prepareResourceRemoval(migration,ledger,mediaRoot,review.id,operation,'rights',kind,resource);
    await prepareResourceRemoval(migration,ledger,mediaRoot,review.id,operation,'rights',kind,resource);
    await assert.rejects(prepareResourceRemoval(migration,ledger,mediaRoot,review.id,operation,'privacy',kind,resource),e=>e.message==='conflict');
    await assert.rejects(migration.query('SELECT tingo_review.execute_resource_removal($1)',[operation]),e=>e.message==='manifest_export_required');
    await executeResourceRemoval(migration,ledger,mediaRoot,operation);await executeResourceRemoval(migration,ledger,mediaRoot,operation);await verifyRemovalRestore(runtime,ledger);
    const resourceTable={media:'media_asset_payloads',source:'source_payloads',business:'business_payloads'}[kind],resourceColumn=kind==='business'?'business_id':'id';
    assert.equal((await migration.query(`SELECT count(*)::int AS n FROM ${resourceTable} WHERE ${resourceColumn}=$1`,[resource])).rows[0].n,0);
    const publishedCount=kind==='source'?2:3,retainedViews=kind==='source'?'1':'2';
    assert.equal((await migration.query("SELECT count(*)::int AS n FROM places WHERE status='published'")).rows[0].n,publishedCount);
    assert.equal((await migration.query('SELECT count(*)::int AS n FROM place_public_ids')).rows[0].n,3);
    assert.equal((await migration.query("SELECT sum(view_count)::text AS n FROM daily_page_views v JOIN metric_routes r ON r.id=v.route_id WHERE r.route_kind='place'")).rows[0].n,retainedViews);
    assert.equal((await migration.query('SELECT sum(view_count)::text AS n FROM daily_page_views')).rows[0].n,'2');
    assert.ok((await content.request(session.token,draft.id)).places.every(p=>p.snapshot===null));
    if(kind==='source')assert.equal((await content.request(session.token,review.id)).places.find(p=>p.entityId===affected[1].id).snapshot,null);
    assert.equal((await migration.query('SELECT count(*)::int AS n FROM request_review_notes')).rows[0].n,0);
    assert.equal((await readFile(join(ledger,'ledger.json'),'utf8')).includes('SYNTHETIC_REMOVED'),false);
    if(kind==='media')await assert.rejects(access(join(mediaRoot,sharedKey)));
    for(const place of catalog.places)await access(join(mediaRoot,place.media.storageKey));
    const forbidden=structuredClone(await workspace.live(session.token,'place',affected[0].id));
    if(kind==='business')forbidden.snapshot.root.business_id=resource;
    if(kind==='media')forbidden.snapshot.place_media.push({media_id:resource,is_primary:false,display_order:99});
    if(kind==='source')forbidden.snapshot.place_sources.push({source_id:resource,checked_on:'2026-10-01',display_order:99});
    const forbiddenDraft=await ownership.createRequest(session.token);
    await assert.rejects(content.save(session.token,forbiddenDraft.id,forbiddenDraft.version,{categories:[],places:[forbidden]}),e=>e.code==='invalid_input');
    await assert.rejects(migration.query("INSERT INTO request_review_notes(change_request_id,note) VALUES($1,'SHOULD_NOT_RETURN')",[draft.id]),e=>e.code==='23514');
    // A backup containing reviewed replacements preserves those publications.
    const reviewedName='tingo_reviewed_restored';await admin.query('CREATE DATABASE '+reviewedName);await admin.query('GRANT CREATE ON DATABASE '+reviewedName+' TO tingo_migrator');
    restored=new Client({...connection,database:reviewedName});await restored.connect();await restored.query('ALTER SCHEMA public OWNER TO tingo_migrator');await restored.query('SET ROLE tingo_migrator');
    await streamDockerArchive(['exec','-i',id,'pg_restore','-U','postgres','--dbname='+reviewedName,'--role=tingo_migrator','--no-owner','--no-privileges','--exit-on-error'],reviewedDump,true);
    await restored.query('SET search_path TO public');await grantRuntimeAccess(restored);
    await replayRemovals(restored,ledger,reviewedMedia);await verifyRemovalRestore(restored,ledger);
    assert.equal((await restored.query("SELECT count(*)::int AS n FROM places WHERE status='published'")).rows[0].n,publishedCount);
    assert.equal((await restored.query(`SELECT count(*)::int AS n FROM ${resourceTable} WHERE ${resourceColumn}=$1`,[resource])).rows[0].n,0);
    assert.equal((await restored.query("SELECT sum(view_count)::text AS n FROM daily_page_views v JOIN metric_routes r ON r.id=v.route_id WHERE r.route_kind='place'")).rows[0].n,retainedViews);
    for(const place of catalog.places)await access(join(reviewedMedia,place.media.storageKey));
    await restored.end();restored=null;
    // A fresh edit and approval after partial erasure must remain possible.
    let followup=await ownership.createRequest(session.token);
    followup=await content.save(session.token,followup.id,followup.version,{categories:[],places:[await workspace.live(session.token,'place',catalog.places[0].id)]});
    followup=await content.submit(session.token,followup.id,followup.version);await content.decide(session.token,followup.id,followup.submittedVersion,'approved');
    // A later whole-place erasure composes with the previous partial operation.
    const removed=affected.find(p=>p.publicId==='sample-01');
    let withdrawal=await ownership.createRequest(session.token);
    withdrawal=await content.save(session.token,withdrawal.id,withdrawal.version,{categories:[],places:[{
      ...await workspace.live(session.token,'place',removed.id),action:'withdraw',snapshot:null}]});
    withdrawal=await content.submit(session.token,withdrawal.id,withdrawal.version);
    withdrawal=await content.decide(session.token,withdrawal.id,withdrawal.submittedVersion,'approved');
    const wholeOperation=randomUUID();await preparePlaceRemoval(migration,ledger,mediaRoot,withdrawal.id,wholeOperation,'privacy');
    await executePlaceRemoval(migration,ledger,mediaRoot,wholeOperation);await verifyRemovalRestore(runtime,ledger);
    // Replay withdraws old affected heads without inventing absent replacements.
    const restoredName='tingo_shared_restored';await admin.query('CREATE DATABASE '+restoredName);await admin.query('GRANT CREATE ON DATABASE '+restoredName+' TO tingo_migrator');
    restored=new Client({...connection,database:restoredName});await restored.connect();await restored.query('ALTER SCHEMA public OWNER TO tingo_migrator');await restored.query('SET ROLE tingo_migrator');
    await streamDockerArchive(['exec','-i',id,'pg_restore','-U','postgres','--dbname='+restoredName,'--role=tingo_migrator','--no-owner','--no-privileges','--exit-on-error'],dump,true);
    await restored.query('SET search_path TO public');await grantRuntimeAccess(restored);
    await replayRemovals(restored,ledger,restoredMedia);await verifyRemovalRestore(restored,ledger);
    assert.equal((await restored.query('SELECT count(*)::int AS n FROM place_revision_payloads')).rows[0].n,1);
    assert.equal((await restored.query("SELECT count(*)::int AS n FROM places WHERE status='withdrawn'")).rows[0].n,2);
    assert.equal((await restored.query('SELECT count(*)::int AS n FROM place_public_ids')).rows[0].n,2);
    assert.equal((await restored.query("SELECT id FROM places WHERE status='published'")).rows[0].id,unaffected.id);
    assert.equal((await restored.query('SELECT sum(view_count)::text AS n FROM daily_page_views')).rows[0].n,'2');
    assert.equal((await replayRemovals(restored,ledger,restoredMedia)).files,0);
    if(kind==='media')await assert.rejects(access(join(restoredMedia,sharedKey)));
    for(const place of catalog.places.filter(p=>p!==removed))await access(join(restoredMedia,place.media.storageKey));
    await assert.rejects(access(join(restoredMedia,removed.media.storageKey)));
  } finally {
    await restored?.end();await runtime?.end();await migration?.end();await admin?.end();
    const owned=JSON.parse(await docker(['inspect',id]))[0];assert.equal(owned.Name,'/'+name);assert.equal(owned.Config.Labels['dev.tingo.purpose'],'shared-removal-test');
    await docker(['rm','--force',id]);assert.match(basename(directory),/^shared-removal-/);await rm(directory,{recursive:true,force:true});
  }
});
