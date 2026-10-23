import type { APIRoute } from 'astro';
import { getRuntime } from '../runtime.ts';
import { readApprovedImage } from '../../infrastructure/media/approved-images.ts';
import { failure,publicHeaders } from '../http.ts';
import { createHash } from 'node:crypto';
export const ALL: APIRoute=async({ request,params })=>{
  if (!['GET','HEAD'].includes(request.method)) return failure(request,405,'method_not_allowed');
  try {
    const runtime=getRuntime(),asset=await runtime.store.media(params.id??'');
    if (!asset) return failure(request,404,'not_found');
    if (!runtime.config.mediaRoot) return failure(request,503,'temporarily_unavailable');
    const image=await readApprovedImage(runtime.config.mediaRoot,asset.storageKey);
    const headers=publicHeaders();headers.set('Content-Type',image.type);
    headers.set('Content-Security-Policy',"sandbox; default-src 'none'");
    const etag='"'+createHash('sha256').update(image.bytes).digest('hex')+'"';headers.set('ETag',etag);
    const matches=request.headers.get('If-None-Match')?.split(',').some((value)=>value.trim()==='*'||value.trim().replace(/^W\//,'')===etag);
    return new Response(request.method==='HEAD'||matches?null:new Uint8Array(image.bytes),{ status:matches?304:200,headers });
  } catch { return failure(request,503,'temporarily_unavailable'); }
};
