import { Client } from 'pg';
import { resolve, relative, isAbsolute } from 'node:path';
import { realpath } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { checkDatabase, assumeMigrationRole } from './roles.mjs';
import { exportRemovalManifest } from './removal-manifest.mjs';
import { readRemovalManifest } from '../../src/infrastructure/removal/manifest-files.ts';
import { removalManifest, extendsRemovalManifest } from '../../src/domain/catalog/removal-manifest.ts';
import { isRemovalSelector } from '../../src/domain/catalog/removal-selectors.ts';
import { bindMediaStore, verifyMediaStore, cleanMediaObject, reconcileMediaStore } from '../../src/infrastructure/removal/cleanup-files.ts';

const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
async function stores(database,directory,mediaRoot) {
  const manifest=await readRemovalManifest(directory);
  const current=removalManifest((await database.query('SELECT tingo_review.removal_manifest() AS manifest',[])).rows[0]?.manifest);
  if (manifest.datasetId!==current.datasetId) throw new Error('Foreign removal manifest');
  const root=await verifyMediaStore(mediaRoot,manifest.datasetId),ledger=await realpath(directory);
  for(const [parent,child] of [[root,ledger],[ledger,root]]) {
    const path=relative(parent,child);if(!path || !path.startsWith('..')&&!isAbsolute(path))throw new Error('Independent stores must not overlap');
  }
  return manifest;
}
async function prepareRemoval(database,directory,mediaRoot,requestId,operationId,reason,resource) {
  if(!uuid.test(requestId)||!uuid.test(operationId)||!['owner_request','privacy','rights','editorial'].includes(reason))throw new Error('Invalid removal intent');
  if(resource&&(!isRemovalSelector(resource.kind)||!uuid.test(resource.id)))throw new Error('Invalid resource removal intent');
  const manifest=await stores(database,directory,mediaRoot);
  const current=removalManifest((await database.query('SELECT tingo_review.removal_manifest() AS manifest',[])).rows[0]?.manifest);
  if(!extendsRemovalManifest(manifest,current))throw new Error('Restore replay required');
  await database.query('BEGIN',[]);
  try {
    await database.query('SELECT tingo_review.begin_removal_maintenance($1::jsonb,false)',[JSON.stringify(manifest)]);
    const result=(await database.query(resource?
      'SELECT tingo_review.prepare_resource_removal($1,$2,$3,$4,$5) AS result':
      'SELECT tingo_review.prepare_place_removal($1,$2,$3) AS result',
      resource?[operationId,requestId,reason,resource.kind,resource.id]:[operationId,requestId,reason])).rows[0]?.result;
    await database.query('COMMIT',[]);return result;
  } catch(error) {await database.query('ROLLBACK',[]);throw error;}
}
export const preparePlaceRemoval=(database,directory,mediaRoot,requestId,operationId,reason)=>
  prepareRemoval(database,directory,mediaRoot,requestId,operationId,reason);
export const prepareResourceRemoval=(database,directory,mediaRoot,requestId,operationId,reason,kind,id)=>
  prepareRemoval(database,directory,mediaRoot,requestId,operationId,reason,{kind,id});
export async function runRemovalCleanup(database,mediaRoot,datasetId,limit=100) {
  if(!Number.isInteger(limit)||limit<1||limit>1000)throw new Error('Invalid cleanup batch bound');
  await verifyMediaStore(mediaRoot,datasetId);
  const inventory=(await database.query('SELECT tingo_review.removal_media_inventory() AS inventory',[])).rows[0]?.inventory;
  if(!inventory||inventory.datasetId!==datasetId||!Array.isArray(inventory.keys)||inventory.keys.some(key=>typeof key!=='string'))throw new Error('Invalid retained media inventory');
  let done=0,failed=0,files=0;
  for(let i=0;i<limit;i++) {
    const task=(await database.query('SELECT tingo_review.claim_removal_cleanup() AS task',[])).rows[0]?.task;
    if(!task)break;
    let success=false;
    try {files+=await cleanMediaObject(mediaRoot,datasetId,task.objectId,task.key,inventory.keys);success=true;}
    catch {failed++;}
    await database.query('SELECT tingo_review.finish_removal_cleanup($1,$2,$3)',[task.id,task.lease,success]);
    if(success)done++;
  }
  const completed=(await database.query('SELECT tingo_review.complete_ready_removals() AS completed',[])).rows[0]?.completed;
  return {done,failed,files,completed};
}
async function executeRemoval(database,directory,mediaRoot,operationId,resource) {
  if(!uuid.test(operationId))throw new Error('Invalid removal identity');
  const prior=await stores(database,directory,mediaRoot);
  await database.query('SELECT tingo_review.begin_removal_maintenance($1::jsonb,false)',[JSON.stringify(prior)]);
  await exportRemovalManifest(database,directory);
  await database.query(resource?'SELECT tingo_review.execute_resource_removal($1)':'SELECT tingo_review.execute_place_removal($1)',[operationId]);
  const manifest=await readRemovalManifest(directory),result=await runRemovalCleanup(database,mediaRoot,manifest.datasetId);
  if(result.failed)throw new Error('Removal cleanup requires retry');
  await database.query('SELECT tingo_review.finish_removal_maintenance($1::jsonb,$2)',[JSON.stringify(manifest),result.files]);
  return result;
}
export const executePlaceRemoval=(database,directory,mediaRoot,operationId)=>executeRemoval(database,directory,mediaRoot,operationId,false);
export const executeResourceRemoval=(database,directory,mediaRoot,operationId)=>executeRemoval(database,directory,mediaRoot,operationId,true);
export async function replayRemovals(database,directory,mediaRoot) {
  const manifest=await stores(database,directory,mediaRoot);
  // This durable fence commits before replay. Any later failure keeps serving off.
  await database.query('SELECT tingo_review.begin_removal_maintenance($1::jsonb,true)',[JSON.stringify(manifest)]);
  await database.query('SELECT tingo_review.replay_removal_manifest($1::jsonb)',[JSON.stringify(manifest)]);
  const result=await runRemovalCleanup(database,mediaRoot,manifest.datasetId,1000);
  if(result.failed)throw new Error('Restore cleanup requires retry');
  const inventory=(await database.query('SELECT tingo_review.removal_media_inventory() AS inventory',[])).rows[0]?.inventory;
  if(!inventory||inventory.datasetId!==manifest.datasetId||!Array.isArray(inventory.keys)||inventory.keys.some(key=>typeof key!=='string'))throw new Error('Invalid media inventory');
  result.files+=await reconcileMediaStore(mediaRoot,manifest.datasetId,inventory.keys);
  await database.query('SELECT tingo_review.record_media_reconciliation($1::jsonb)',[JSON.stringify(manifest)]);
  await database.query('SELECT tingo_review.finish_removal_maintenance($1::jsonb,$2)',[JSON.stringify(manifest),result.files]);
  return result;
}

async function main() {
  const [action,...args]=process.argv.slice(2),directory=process.env.TINGO_REMOVAL_MANIFEST_DIR,mediaRoot=process.env.TINGO_MEDIA_ROOT;
  if(!['inspect','inspect-resource','bind-media','prepare','prepare-resource','execute','execute-resource','cleanup','replay'].includes(action)||!directory||!mediaRoot||
    !process.env.TINGO_MIGRATION_DATABASE_URL||!process.env.TINGO_MIGRATION_DATABASE ||
    !['inspect','inspect-resource'].includes(action)&&process.env.TINGO_REMOVAL_OFFLINE!=='1')throw new Error('Explicit offline removal configuration required');
  const client=new Client({connectionString:process.env.TINGO_MIGRATION_DATABASE_URL,connectionTimeoutMillis:5000,
    statement_timeout:15000,lock_timeout:3000,application_name:'tingo_removal_workflow',options:'-c timezone=UTC'});
  try {
    await client.connect();await checkDatabase(client,process.env.TINGO_MIGRATION_DATABASE);await assumeMigrationRole(client);
    if(action==='inspect') {
      if(args.length!==1||!uuid.test(args[0]))throw new Error('Invalid review request');
      const scope=(await client.query('SELECT tingo_review.place_removal_scope($1) AS scope',[args[0]])).rows[0].scope;
      return {placeId:scope.placeId,headVersion:scope.headVersion,targetCount:scope.targets.length};
    }
    if(action==='inspect-resource') {
      if(args.length!==3||!uuid.test(args[0])||!isRemovalSelector(args[1])||!uuid.test(args[2]))throw new Error('Invalid resource review request');
      const scope=(await client.query('SELECT tingo_review.resource_removal_scope($1,$2,$3) AS scope',args)).rows[0].scope;
      return {resourceKind:scope.resourceKind,resourceId:scope.resourceId,targetCount:scope.targets.length};
    }
    if(action==='bind-media') {if(args.length)throw new Error('Invalid arguments');const manifest=await readRemovalManifest(directory);await bindMediaStore(mediaRoot,manifest.datasetId);await stores(client,directory,mediaRoot);return{bound:true};}
    if(action==='prepare') {if(args.length!==3)throw new Error('Expected request, operation UUID and reason');return preparePlaceRemoval(client,directory,mediaRoot,...args);}
    if(action==='prepare-resource') {if(args.length!==5)throw new Error('Expected request, operation UUID, reason, kind and resource UUID');return prepareResourceRemoval(client,directory,mediaRoot,...args);}
    if(action==='execute') {if(args.length!==1)throw new Error('Expected operation UUID');return executePlaceRemoval(client,directory,mediaRoot,args[0]);}
    if(action==='execute-resource') {if(args.length!==1)throw new Error('Expected operation UUID');return executeResourceRemoval(client,directory,mediaRoot,args[0]);}
    if(args.length)throw new Error('Invalid arguments');
    if(action==='replay')return replayRemovals(client,directory,mediaRoot);
    const manifest=await stores(client,directory,mediaRoot),result=await runRemovalCleanup(client,mediaRoot,manifest.datasetId);
    if(result.failed)throw new Error('Cleanup retry required');
    await client.query('SELECT tingo_review.finish_removal_maintenance($1::jsonb,$2)',[JSON.stringify(manifest),result.files]);return result;
  } finally {await client.end();}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) main().then(result=>console.log(JSON.stringify(result))).catch(()=>{
  console.error('Removal workflow failed; maintenance remains closed when started. Review the operation, independent ledger, media binding and cleanup status.');process.exitCode=1;
});
