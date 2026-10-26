import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, mkdir, open } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import { removalManifest, extendsRemovalManifest } from '../../../src/domain/catalog/removal-manifest.ts';
import { readRemovalManifest, writeRemovalManifest } from '../../../src/infrastructure/removal/manifest-files.ts';
import { verifyRemovalRestore } from '../../../src/infrastructure/postgres/removal-restore.ts';
import { exportRemovalManifest } from '../../../tools/database/removal-manifest.mjs';

const id='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const empty=()=>({format:1,datasetId:id,operations:[]});
const populated=()=>({...empty(),operations:[{id,actorId:other,reasonCode:'privacy',createdAt:'2026-10-24T00:00:00.000Z',
  targets:[{resourceKind:'source',resourceId:id,revisionId:other,fieldCode:'all_content'}]}]});
async function fixture(run) {
  const directory=await mkdtemp(join(tmpdir(),'tingo-removal-'));
  try {await run(directory);} finally {assert.match(basename(directory),/^tingo-removal-/);await rm(directory,{recursive:true,force:true});}
}

test('removal ledger accepts only bounded typed metadata and canonical unique identities',()=>{
  assert.deepEqual(removalManifest(populated()),populated());
  for(const change of [x=>({...x,url:'SECRET'}),x=>({...x,format:2}),x=>({...x,datasetId:'bad'}),
    x=>({...x,operations:[{...x.operations[0],name:'SECRET'}]}),x=>({...x,operations:[{...x.operations[0],targets:[{...x.operations[0].targets[0],storageKey:'SECRET'}]}]}),
    x=>({...x,operations:[x.operations[0],x.operations[0]]}),x=>({...x,operations:[{...x.operations[0],targets:[...x.operations[0].targets,...x.operations[0].targets]}]})])
    assert.throws(()=>removalManifest(change(populated())),/Invalid removal manifest/);
  assert.equal(extendsRemovalManifest(empty(),populated()),true);
  assert.equal(extendsRemovalManifest(populated(),empty()),false);
  assert.equal(extendsRemovalManifest(empty(),{...empty(),datasetId:other}),false);
});

test('independent ledger initialization is explicit, export is monotonic and competing/crashed locks are refused',async()=>fixture(async directory=>{
  await assert.rejects(writeRemovalManifest(directory,populated(),true),/no removal operations/);
  await writeRemovalManifest(directory,empty(),true);
  await assert.rejects(writeRemovalManifest(directory,empty(),true),/already exists/);
  await writeRemovalManifest(directory,populated());assert.deepEqual(await readRemovalManifest(directory),populated());
  await assert.rejects(writeRemovalManifest(directory,empty()),/lose prior targets/);
  await assert.rejects(writeRemovalManifest(directory,{...populated(),datasetId:other}),/lose prior targets/);
  await mkdir(join(directory,'.export-lock'));await assert.rejects(writeRemovalManifest(directory,populated()),e=>e.code==='EEXIST');
}));

test('scalar restore coverage stays opaque, canonical and append-only',async()=>fixture(async directory=>{
  const manifest=populated();
  manifest.operations[0].targets.push(
    {resourceKind:'place',resourceId:id,revisionId:other,fieldCode:'scalar_scope'},
    {resourceKind:'place',resourceId:id,revisionId:other,fieldCode:'coverage_revision'}
  );
  const canonical=removalManifest(manifest);
  await writeRemovalManifest(directory,empty(),true);await writeRemovalManifest(directory,canonical);
  assert.deepEqual(await readRemovalManifest(directory),canonical);
  assert.equal(extendsRemovalManifest(canonical,populated()),false);
  const leaking=structuredClone(manifest);leaking.operations[0].targets[1].value='SECRET';
  assert.throws(()=>removalManifest(leaking),/Invalid removal manifest/);
}));

test('missing, corrupt and oversized ledger files fail closed rather than resetting history',async()=>fixture(async directory=>{
  await assert.rejects(readRemovalManifest(directory));
  await writeFile(join(directory,'ledger.json'),'{broken');await assert.rejects(readRemovalManifest(directory));
  await assert.rejects(writeRemovalManifest(directory,empty()));
  await writeFile(join(directory,'ledger.json'),JSON.stringify(empty()).replace('"format":1','"format":"SECRET","format":1')+'\n');
  await assert.rejects(readRemovalManifest(directory),/not canonical/);
  const file=await open(join(directory,'ledger.json'),'w');try{await file.truncate(16*1024*1024+1);}finally{await file.close();}
  await assert.rejects(readRemovalManifest(directory),/Invalid removal manifest file/);
}));

test('export persists verified coverage before acknowledgement and recovers a lost acknowledgement',async()=>fixture(async directory=>{
  await writeRemovalManifest(directory,empty(),true);let acknowledgeFailure=true,calls=0;
  const database={async query(sql,args){
    if(sql.includes('removal_manifest()'))return{rows:[{manifest:populated()}]};
    assert.deepEqual(JSON.parse(args[0]),await readRemovalManifest(directory));calls++;
    if(acknowledgeFailure)throw new Error('Uncertain acknowledgement');return{rows:[]};
  }};
  await assert.rejects(exportRemovalManifest(database,directory),/Uncertain acknowledgement/);
  assert.deepEqual(await readRemovalManifest(directory),populated());
  acknowledgeFailure=false;assert.deepEqual(await exportRemovalManifest(database,directory),{operations:1,targets:1});assert.equal(calls,2);
  const oldDatabase={async query(){return{rows:[{manifest:empty()}]};}};
  await assert.rejects(exportRemovalManifest(oldDatabase,directory),/lose prior targets/);
  assert.deepEqual(await readRemovalManifest(directory),populated());
}));

test('restore verification requires a readable independent ledger and an exact positive SQL proof',async()=>fixture(async directory=>{
  let calls=0;const database={async query(){calls++;return{rows:[{safe:true}]};}};
  await assert.rejects(verifyRemovalRestore(database,directory));assert.equal(calls,0);
  await writeRemovalManifest(directory,empty(),true);await verifyRemovalRestore(database,directory);assert.equal(calls,1);
  for(const safe of [false,null,'true',1])await assert.rejects(verifyRemovalRestore({async query(){return{rows:[{safe}]};}},directory),/verification required/);
}));
