import { realpath,open } from 'node:fs/promises';
import { constants } from 'node:fs';
import { resolve,relative,isAbsolute,extname } from 'node:path';

export async function readApprovedImage(root: string,key: string) {
  if (!key || key.includes('\\') || key.includes('\0') || isAbsolute(key) || key.split('/').some((part)=>!part || part==='.' || part==='..')) throw new Error('Invalid derivative path');
  const directory=await realpath(root),file=await realpath(resolve(directory,key));
  const child=relative(directory,file);
  if (!child || child.startsWith('..') || isAbsolute(child)) throw new Error('Invalid derivative containment');
  const handle=await open(file,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
  let bytes: Buffer;
  try {
    const info=await handle.stat();
    if (!info.isFile() || info.size>10*1024*1024) throw new Error('Invalid derivative size');
    const buffer=Buffer.alloc(info.size+1);let length=0;
    while (length<buffer.length) {
      const chunk=await handle.read(buffer,length,buffer.length-length,length);
      if (!chunk.bytesRead) break;
      length+=chunk.bytesRead;
    }
    if (length!==info.size) throw new Error('Derivative changed during read');
    bytes=buffer.subarray(0,length);
  } finally { await handle.close(); }
  const extension=extname(file).toLowerCase();
  const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const jpeg=bytes[0]===255 && bytes[1]===216 && bytes[2]===255;
  const webp=bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WEBP';
  const type=extension==='.png'&&png?'image/png':['.jpg','.jpeg'].includes(extension)&&jpeg?'image/jpeg':extension==='.webp'&&webp?'image/webp':null;
  if (!type) throw new Error('Unsupported derivative type');
  return { bytes,type };
}
