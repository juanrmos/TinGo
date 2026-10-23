import { places } from '../data/static-catalog';
import { categoryPlaces } from '../domain/catalog/categories';
import type { APIRoute } from 'astro';
import { getRuntime } from '../server/runtime.ts';
import { failure,jsonResponse } from '../server/http.ts';

export const GET: APIRoute = async ({ request }) => {
  if (import.meta.env.TINGO_CONNECTED) {
    try { return jsonResponse(request,(await getRuntime().store.catalog()).places); }
    catch { return failure(request,503,'temporarily_unavailable'); }
  }
  return new Response(JSON.stringify(categoryPlaces(places)), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
