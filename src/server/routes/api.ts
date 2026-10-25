import type { APIRoute } from 'astro';
import { getRuntime } from '../runtime.ts';
import { failure,jsonResponse } from '../http.ts';

export const ALL: APIRoute=async(context)=>{
  const {request,params}=context;
  if (params.path==='public/page-views') {
    try { return await getRuntime().pageViews(request); }
    catch { return failure(request,503,'temporarily_unavailable'); }
  }
  if (['auth/','admin/','manage/','owner/'].some((prefix)=>(params.path??'').startsWith(prefix)) && process.env.TINGO_AUTH_ENABLED==='1') {
    try { return await getRuntime().auth!.handle(request,params.path!,context.locals.transportPeer ?? context.clientAddress); }
    catch { return failure(request,503,'temporarily_unavailable'); }
  }
  if (!['GET','HEAD'].includes(request.method)) { const response=failure(request,405,'method_not_allowed');response.headers.set('Allow','GET, HEAD');return response; }
  const path=params.path??'';
  if (path!=='public/catalog' && !/^public\/places\/[a-z0-9][a-z0-9-]{0,127}$/.test(path)) return failure(request,404,'not_found');
  const url=new URL(request.url);
  if ([...url.searchParams.keys()].some((key)=>key!=='locale') || (url.searchParams.has('locale') && !['es','en'].includes(url.searchParams.get('locale')!))) return failure(request,400,'invalid_input');
  try {
    const catalog=await getRuntime().store.catalog();
    if (path==='public/catalog') return jsonResponse(request,{ revision:catalog.revision,categories:catalog.categories,places:catalog.places });
    const detail=catalog.details.find((place)=>place.id===path.slice('public/places/'.length));
    return detail?jsonResponse(request,{ revision:catalog.revision,place:detail }):failure(request,404,'not_found');
  } catch { return failure(request,503,'temporarily_unavailable'); }
};
