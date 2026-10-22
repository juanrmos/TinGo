import { createHash } from 'node:crypto';
export function publicHeaders() {
  return new Headers({ 'Cache-Control':'public, max-age=0, must-revalidate','X-Content-Type-Options':'nosniff',
    'X-Frame-Options':'DENY','Referrer-Policy':'strict-origin-when-cross-origin',
    'Permissions-Policy':'geolocation=(self), camera=(), microphone=()',
    'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'" });
}
export function jsonResponse(request: Request,value: unknown,status=200) {
  const body=JSON.stringify(value),headers=publicHeaders();headers.set('Content-Type','application/json; charset=utf-8');
  if (status!==200) { headers.set('Cache-Control','no-store');return new Response(request.method==='HEAD'?null:body,{ status,headers }); }
  const etag='"'+createHash('sha256').update(body).digest('hex')+'"';headers.set('ETag',etag);
  const matches=request.headers.get('If-None-Match')?.split(',').some((candidate)=>candidate.trim()==='*'||candidate.trim().replace(/^W\//,'')===etag);
  return new Response(request.method==='HEAD'||matches?null:body,{ status:matches?304:status,headers });
}
export function failure(request: Request,status: number,code: string) { return jsonResponse(request,{ error:{ code } },status); }
