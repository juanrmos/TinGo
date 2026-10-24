import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { join, resolve, basename } from 'node:path';
import { exportRemovalManifest } from '../../tools/database/removal-manifest.mjs';
import { readRemovalManifest } from '../../src/infrastructure/removal/manifest-files.ts';
import { verifyRemovalRestore } from '../../src/infrastructure/postgres/removal-restore.ts';
import { createRemovalService } from '../../src/application/catalog/removal-service.ts';
import { createPostgresRemovalStore } from '../../src/infrastructure/postgres/removal-store.ts';
import { createRuntimeDatabase } from '../../src/infrastructure/postgres/runtime-database.ts';
import { identitySecurity } from '../../src/infrastructure/security/identity-security.mjs';

export async function removalManifestCases({ migration, runtime, tokens }) {
  const directory=await mkdtemp(join(resolve('.cache'),'removal-manifest-test-'));
  const id=randomUUID(),source=randomUUID(),task=randomUUID(),object=randomUUID();
  const status=createRemovalService(createPostgresRemovalStore(runtime),identitySecurity);
  const actor=(await migration.query('SELECT account_id FROM sessions WHERE token_digest=$1',[identitySecurity.sessionDigest(tokens.administrator)])).rows[0].account_id;
  const snapshot=async()=> (await migration.query('SELECT tingo_review.removal_manifest() AS value')).rows[0].value;
  const rejected=(query,values=[])=>assert.rejects(migration.query(query,values),e=>e.code==='23514');
  const runtimeConfig={connectionString:`postgresql://${encodeURIComponent(runtime.user)}:${encodeURIComponent(runtime.password)}@127.0.0.1:${runtime.port}/${runtime.database}`,
    databaseName:runtime.database,max:1,ssl:false,removalManifestDirectory:directory};
  let gated;
  try {
    await exportRemovalManifest(migration,directory,true);const initial=await readRemovalManifest(directory);
    await verifyRemovalRestore(runtime,directory);
    for(const table of ['removal_operations','removal_targets','cleanup_locators','tingo_review.removal_exports','tingo_review.removal_dataset'])
      await assert.rejects(runtime.query('SELECT * FROM '+table),e=>e.code==='42501');
    for(const sql of ['SELECT tingo_review.removal_manifest()','SELECT tingo_review.acknowledge_removal_manifest($1::jsonb)'])
      await assert.rejects(runtime.query(sql,sql.includes('$1')?[JSON.stringify(initial)]:[]),e=>e.code==='42501');
    await migration.query('INSERT INTO sources(id) VALUES($1)',[source]);
    await migration.query("INSERT INTO source_payloads(id,url,title) VALUES($1,'https://example.invalid/SECRET_ERASED_URL','SECRET_ERASED_TITLE')",[source]);
    await migration.query("INSERT INTO removal_operations(id,actor_id,reason_code) VALUES($1,$2,'privacy')",[id,actor]);
    await migration.query("INSERT INTO removal_targets(operation_id,resource_kind,resource_id,revision_id,field_code) VALUES($1,'source',$2,$2,'all_content')",[id,source]);
    const result=await status.status(tokens.administrator,id);assert.equal(result.targetCount,'1');assert.equal(result.manifestAcknowledgedAt,null);
    for(const role of ['operator','business_owner'])await assert.rejects(status.status(tokens[role],id),e=>e.code==='forbidden');
    await assert.rejects(status.status(tokens.administrator,randomUUID()),e=>e.code==='not_found');
    await rejected("UPDATE removal_operations SET state='complete',completed_at=clock_timestamp(),manifest_acknowledged_at=clock_timestamp() WHERE id=$1",[id]);
    await verifyRemovalRestore(runtime,directory).then(()=>assert.fail('Stale ledger accepted'),()=>{});
    await exportRemovalManifest(migration,directory);assert.ok((await status.status(tokens.administrator,id)).manifestAcknowledgedAt);
    assert.equal((await readFile(join(directory,'ledger.json'),'utf8')).includes('SECRET'),false);
    await assert.rejects(verifyRemovalRestore(runtime,directory),/verification required/);
    await rejected("UPDATE removal_operations SET state='complete',completed_at=clock_timestamp() WHERE id=$1",[id]);
    await migration.query('DELETE FROM source_payloads WHERE id=$1',[source]);await verifyRemovalRestore(runtime,directory);
    await migration.query("INSERT INTO cleanup_locators(object_id,backend_kind,private_locator) VALUES($1,'media','SECRET_PRIVATE_LOCATOR')",[object]);
    await migration.query("INSERT INTO cleanup_tasks(id,operation_id,object_id,backend_kind) VALUES($1,$2,$3,'media')",[task,id,object]);
    await rejected("UPDATE removal_operations SET state='complete',completed_at=clock_timestamp() WHERE id=$1",[id]);
    await migration.query("UPDATE cleanup_tasks SET state='complete',completed_at=clock_timestamp(),attempt_count=1 WHERE id=$1",[task]);
    await rejected("UPDATE removal_operations SET state='complete',completed_at=clock_timestamp() WHERE id=$1",[id]);
    await migration.query('DELETE FROM cleanup_locators WHERE object_id=$1',[object]);
    await migration.query("UPDATE removal_operations SET state='complete',completed_at=clock_timestamp() WHERE id=$1",[id]);
    assert.equal((await status.status(tokens.administrator,id)).state,'complete');
    await rejected('DELETE FROM removal_targets WHERE operation_id=$1',[id]);
    await rejected("UPDATE cleanup_tasks SET state='pending',completed_at=NULL WHERE id=$1",[task]);
    await rejected("UPDATE removal_operations SET state='failed',completed_at=NULL WHERE id=$1",[id]);
    await exportRemovalManifest(migration,directory);await verifyRemovalRestore(runtime,directory);
    gated=createRuntimeDatabase(runtimeConfig);assert.equal((await gated.database.query('SELECT 7 AS value',[])).rows[0].value,7);await gated.close();gated=null;
    // Simulate resurrected backup payload under unchanged metadata. No real data.
    await migration.query('ALTER TABLE source_payloads DISABLE TRIGGER removed_resource_guard');
    try { await migration.query("INSERT INTO source_payloads(id,url,title) VALUES($1,'https://example.invalid/RESTORED_SECRET','RESTORED_SECRET')",[source]); }
    finally { await migration.query('ALTER TABLE source_payloads ENABLE TRIGGER removed_resource_guard'); }
    gated=createRuntimeDatabase(runtimeConfig);
    await assert.rejects(gated.database.query('SELECT 7 AS value',[]),/restore verification required/);
    await migration.query('DELETE FROM source_payloads WHERE id=$1',[source]);
    assert.equal((await gated.database.query('SELECT 7 AS value',[])).rows[0].value,7);
    // A restored database missing newer coverage also fails against the ledger.
    await migration.query('BEGIN');
    try {
      await migration.query('ALTER TABLE removal_targets DISABLE TRIGGER removal_target_coverage');
      await migration.query('DELETE FROM removal_targets WHERE operation_id=$1',[id]);
      await assert.rejects(verifyRemovalRestore(migration,directory),/verification required/);
    } finally {await migration.query('ROLLBACK');}
    assert.equal((await runtime.query('SELECT tingo_review.removal_restore_matches($1::jsonb) AS safe',[JSON.stringify({...await snapshot(),datasetId:randomUUID()})])).rows[0].safe,false);
    const another=randomUUID();await migration.query("INSERT INTO removal_operations(id,actor_id,reason_code) VALUES($1,$2,'editorial')",[another,actor]);
    await migration.query("INSERT INTO removal_targets(operation_id,resource_kind,resource_id,revision_id,field_code) VALUES($1,'source',$2,$2,'all_content')",[another,source]);
    const previous=await snapshot();await exportRemovalManifest(migration,directory);
    await migration.query("INSERT INTO removal_targets(operation_id,resource_kind,resource_id,revision_id,field_code) VALUES($1,'source',$2,$2,'name')",[another,source]);
    assert.equal((await status.status(tokens.administrator,another)).manifestAcknowledgedAt,null);
    await assert.rejects(migration.query('SELECT tingo_review.acknowledge_removal_manifest($1::jsonb)',[JSON.stringify(previous)]),e=>e.message==='manifest_changed');
    await exportRemovalManifest(migration,directory);await assert.rejects(verifyRemovalRestore(runtime,directory),/verification required/);
    process.stdout.write('Removal PostgreSQL passed: admin metadata isolation, independent export/acknowledgement, no retained values, stale/foreign/unsupported coverage denial, completion/cleanup guards and actual runtime blocking/recovery for resurrected data.\n');
    return { id };
  } finally {
    await gated?.close();assert.match(basename(directory),/^removal-manifest-test-/);await rm(directory,{recursive:true,force:true});
  }
}
