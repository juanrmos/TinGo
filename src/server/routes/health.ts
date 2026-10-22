import type { APIRoute } from 'astro';
import { getRuntime } from '../runtime.ts';
import { failure,jsonResponse } from '../http.ts';
export const GET: APIRoute=async({ request })=>{
  try { await getRuntime().store.catalog();return jsonResponse(request,{ status:'ready' }); }
  catch { return failure(request,503,'temporarily_unavailable'); }
};
