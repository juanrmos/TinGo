import { lstat, realpath, readdir, unlink, rmdir, readFile, writeFile } from 'node:fs/promises';
import { isAbsolute, resolve, relative, join, dirname, extname } from 'node:path';

const marker = '.tingo-media-store.json';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
function mediaKey(value: string) {
  if (!value || value.length>1024 || value.includes('\\') || value.includes('\0') || isAbsolute(value) ||
    value.split('/').some((part)=>!part || part==='.' || part==='..') || !['.jpg','.jpeg','.png','.webp'].includes(extname(value).toLowerCase())) {
    throw new Error('Invalid cleanup media key');
  }
  return value;
}
function contained(root: string, path: string) {
  const child=relative(root,path);
  if (!child || child.startsWith('..') || isAbsolute(child)) throw new Error('Invalid cleanup containment');
}
async function directoryRoot(root: string) {
  if (!isAbsolute(root)) throw new Error('An absolute private media root is required');
  const actual=await realpath(root);
  for (const boundary of ['public','dist','.cache/connected-dist/client']) {
    const surface=await realpath(resolve(boundary)).catch(()=>resolve(boundary));
    const child=relative(surface,actual);
    if (!child || !child.startsWith('..') && !isAbsolute(child)) throw new Error('Public media roots cannot be cleaned');
  }
  return actual;
}
async function mediaPath(root: string, key: string) {
  mediaKey(key);const path=resolve(root,key);contained(root,path);
  let current=root;
  for (const part of key.split('/').slice(0,-1)) {
    current=join(current,part);const info=await lstat(current).catch((error)=>{if(error.code==='ENOENT')return null;throw error;});
    if (!info) return null;
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Unsafe cleanup directory');
    contained(root,await realpath(current));
  }
  const info=await lstat(path).catch((error)=>{if(error.code==='ENOENT')return null;throw error;});
  if (!info) return null;
  if (!info.isFile() || info.isSymbolicLink() || info.nlink!==1) throw new Error('Unsafe cleanup file');
  contained(root,await realpath(path));return path;
}
async function scan(root: string) {
  const files: string[]=[],directories: string[]=[];let entries=0;
  async function visit(directory: string, prefix: string, depth: number) {
    if (depth>8) throw new Error('Media inventory depth exceeded');
    for (const entry of await readdir(directory,{withFileTypes:true})) {
      if (++entries>10000) throw new Error('Media inventory bound exceeded');
      const key=prefix+entry.name,path=join(directory,entry.name),info=await lstat(path);
      if (info.isSymbolicLink()) throw new Error('Media inventory contains a symbolic link');
      if (info.isDirectory()) { directories.push(key);await visit(path,key+'/',depth+1);continue; }
      if (key===marker) continue;
      if (!info.isFile() || info.nlink!==1) throw new Error('Media inventory contains an unsafe entry');
      mediaKey(key);files.push(key);
    }
  }
  await visit(root,'',0);return {files,directories};
}
async function pruneEmptyParents(root: string, file: string) {
  let directory=dirname(file);
  while(directory!==root) {
    contained(root,directory);
    const info=await lstat(directory).catch((error)=>{if(error.code==='ENOENT')return null;throw error;});
    if(info&&(!info.isDirectory()||info.isSymbolicLink()))throw new Error('Unsafe cleanup parent');
    try {if(info)await rmdir(directory);}
    catch(error) {if(['ENOTEMPTY','EEXIST'].includes((error as NodeJS.ErrnoException).code??''))break;throw error;}
    directory=dirname(directory);
  }
}
export async function bindMediaStore(root: string, datasetId: string) {
  if (!uuid.test(datasetId)) throw new Error('Invalid media dataset');
  const base=await directoryRoot(root);await scan(base);
  const expected=JSON.stringify({format:1,datasetId})+'\n';
  try {await writeFile(join(base,marker),expected,{flag:'wx',mode:0o600});}
  catch(error) {if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
  await verifyMediaStore(base,datasetId);return base;
}
export async function verifyMediaStore(root: string, datasetId: string) {
  if (!uuid.test(datasetId)) throw new Error('Invalid media dataset');
  const base=await directoryRoot(root),info=await lstat(join(base,marker));
  if (!info.isFile() || info.isSymbolicLink() || info.size>256 || info.nlink!==1 ||
    await readFile(join(base,marker),'utf8')!==JSON.stringify({format:1,datasetId})+'\n') throw new Error('Private media store binding required');
  return base;
}
export async function cleanMediaObject(root: string, datasetId: string, objectId: string, key: string, retainedKeys: string[] = []) {
  if (!uuid.test(objectId)) throw new Error('Invalid cleanup object');
  const base=await verifyMediaStore(root,datasetId);mediaKey(key);
  const keys=[key];
  if (key.startsWith('uploads/')) {
    if (!new RegExp('^uploads/'+objectId+'/[0-9a-f]{64}\\.webp$').test(key)) throw new Error('Cleanup upload identity mismatch');
    const directory=dirname(resolve(base,key));
    // Validate the parent chain before enumerating an upload object directory.
    await mediaPath(base,key);
    const entries=await readdir(directory).catch((error)=>{if(error.code==='ENOENT')return [];throw error;});
    if (entries.length>100) throw new Error('Cleanup object bound exceeded');
    for (const entry of entries) {
      if (!/^[0-9a-f]{64}\.webp$/.test(entry)) throw new Error('Unexpected upload object entry');
      keys.push('uploads/'+objectId+'/'+entry);
    }
  }
  const paths: string[]=[];
  for (const value of new Set(keys)) {const path=await mediaPath(base,value);if(path)paths.push(path);}
  if(retainedKeys.length>10000)throw new Error('Retained media inventory bound exceeded');
  const retainedFiles=new Set<string>();
  for(const retained of retainedKeys) {
    const path=await mediaPath(base,retained);
    if(path){const info=await lstat(path);retainedFiles.add(`${info.dev}:${info.ino}`);}
  }
  for(const path of paths) {
    const info=await lstat(path);
    if(retainedFiles.has(`${info.dev}:${info.ino}`))throw new Error('Cleanup file remains in use');
  }
  for (const path of paths) {contained(base,path);await unlink(path).catch((error)=>{if(error.code!=='ENOENT')throw error;});}
  for (const key of new Set(keys)) await pruneEmptyParents(base,resolve(base,key));
  return paths.length;
}
// Offline restore only: remove image files absent from the restored, replayed
// database inventory. Never traverse links or delete an unrecognized file type.
export async function reconcileMediaStore(root: string, datasetId: string, retainedKeys: string[]) {
  const base=await verifyMediaStore(root,datasetId);
  if (retainedKeys.length>10000) throw new Error('Retained media inventory bound exceeded');
  const retained=new Set(retainedKeys.map(mediaKey)),{files,directories}=await scan(base),paths: string[]=[];
  for (const key of retained) if (!await mediaPath(base,key)) throw new Error('Retained media file is missing');
  for (const key of files) if (!retained.has(key)) {const path=await mediaPath(base,key);if(path)paths.push(path);}
  for (const path of paths) {contained(base,path);await unlink(path).catch((error)=>{if(error.code!=='ENOENT')throw error;});}
  for (const path of paths) await pruneEmptyParents(base,path);
  for (const directory of directories.sort((a,b)=>b.length-a.length)) await pruneEmptyParents(base,join(base,directory,'.cleanup-empty-parent'));
  return paths.length;
}
