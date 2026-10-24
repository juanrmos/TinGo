import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile, readFile, access, symlink, link } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { bindMediaStore, cleanMediaObject, reconcileMediaStore, verifyMediaStore } from '../../../src/infrastructure/removal/cleanup-files.ts';

const dataset='11111111-1111-4111-8111-111111111111',object='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
async function fixture(run){const directory=await mkdtemp(join(tmpdir(),'tingo-cleanup-'));try{await run(directory);}finally{assert.match(basename(directory),/^tingo-cleanup-/);await rm(directory,{recursive:true,force:true});}}

test('media cleanup requires an explicitly bound private root and rejects unsafe paths without deleting neighbors',async()=>fixture(async directory=>{
  const root=join(directory,'media');await mkdir(root);await writeFile(join(directory,'outside.png'),'KEEP');await writeFile(join(root,'retain.png'),'KEEP');
  await assert.rejects(verifyMediaStore(root,dataset));await bindMediaStore(root,dataset);await assert.rejects(verifyMediaStore(root,other));
  for(const key of ['../outside.png','/outside.png','C:\\outside.png','a/../outside.png','a\\outside.png','bad\0.png','uploads/'+other+'/'+'a'.repeat(64)+'.webp'])
    await assert.rejects(cleanMediaObject(root,dataset,object,key));
  assert.equal(await readFile(join(directory,'outside.png'),'utf8'),'KEEP');assert.equal(await readFile(join(root,'retain.png'),'utf8'),'KEEP');
  await assert.rejects(cleanMediaObject(root,dataset,object,'retain.png',['retain.png']),/remains in use/);
  assert.equal(await readFile(join(root,'retain.png'),'utf8'),'KEEP');
}));
test('cleanup deletes every immutable derivative for one removed object, prunes empty names and safely retries missing files',async()=>fixture(async directory=>{
  const root=join(directory,'media'),path=join(root,'uploads',object);await mkdir(path,{recursive:true});
  for(const hash of ['a','b'])await writeFile(join(path,hash.repeat(64)+'.webp'),'SYNTHETIC');
  await writeFile(join(root,'retain.jpg'),'KEEP');await bindMediaStore(root,dataset);
  assert.equal(await cleanMediaObject(root,dataset,object,'uploads/'+object+'/'+'a'.repeat(64)+'.webp'),2);
  await assert.rejects(access(path));assert.equal(await cleanMediaObject(root,dataset,object,'uploads/'+object+'/'+'a'.repeat(64)+'.webp'),0);
  assert.equal(await readFile(join(root,'retain.jpg'),'utf8'),'KEEP');
  await mkdir(join(root,'old-title'),{recursive:true});
  assert.equal(await cleanMediaObject(root,dataset,object,'old-title/already-missing.png'),0);await assert.rejects(access(join(root,'old-title')));
}));
test('offline reconciliation preserves retained images and rejects unrecognized inventory before removing files',async()=>fixture(async directory=>{
  const root=join(directory,'media');await mkdir(join(root,'removed-title'),{recursive:true});await writeFile(join(root,'removed-title','old.png'),'OLD');await writeFile(join(root,'current.webp'),'KEEP');
  await bindMediaStore(root,dataset);await writeFile(join(root,'unrecognized.txt'),'KEEP');
  await assert.rejects(reconcileMediaStore(root,dataset,['current.webp']));await access(join(root,'removed-title','old.png'));
  await mkdir(join(root,'restored-empty-title'));await rm(join(root,'unrecognized.txt'));assert.equal(await reconcileMediaStore(root,dataset,['current.webp']),1);await assert.rejects(access(join(root,'removed-title')));await assert.rejects(access(join(root,'restored-empty-title')));
  assert.equal(await readFile(join(root,'current.webp'),'utf8'),'KEEP');
  await assert.rejects(reconcileMediaStore(root,dataset,['missing.png']),/missing/);
}));
test('cleanup never follows symbolic links or removes hard-linked bytes',async()=>fixture(async directory=>{
  const root=join(directory,'media'),outside=join(directory,'outside');await mkdir(root);await mkdir(outside);await writeFile(join(outside,'keep.png'),'KEEP');await bindMediaStore(root,dataset);
  await symlink(outside,join(root,'linked'),process.platform==='win32'?'junction':'dir');
  await assert.rejects(cleanMediaObject(root,dataset,object,'linked/keep.png'));await assert.rejects(reconcileMediaStore(root,dataset,[]));
  assert.equal(await readFile(join(outside,'keep.png'),'utf8'),'KEEP');await rm(join(root,'linked'));
  await link(join(outside,'keep.png'),join(root,'hard.png'));await assert.rejects(cleanMediaObject(root,dataset,object,'hard.png'));
  assert.equal(await readFile(join(outside,'keep.png'),'utf8'),'KEEP');
}));
