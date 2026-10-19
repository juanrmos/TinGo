import { places } from '../domain/places';

// Astro emits one static, read-only fixture file. No database or remote catalog.
export function GET() {
  return new Response(JSON.stringify(places), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
