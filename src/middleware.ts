import { defineMiddleware } from 'astro:middleware';
import { publicHeaders } from './server/http.ts';
export const onRequest=defineMiddleware(async(context,next)=>{
  if (import.meta.env.TINGO_CONNECTED && context.url.pathname.startsWith('/_image')) return new Response(null,{ status:404,headers:{ 'Cache-Control':'no-store' } });
  const response=await next();
  if (import.meta.env.TINGO_CONNECTED) {
    for (const [key,value] of publicHeaders()) if (!response.headers.has(key)) response.headers.set(key,value);
    if (response.status>=400) response.headers.set('Cache-Control','no-store');
  }
  return response;
});
