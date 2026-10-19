import { places } from '../domain/places';
import { categoryPlaces } from '../domain/categories';

// Astro emits one static, read-only fixture file. No database or remote catalog.
export function GET() {
  return new Response(JSON.stringify(categoryPlaces(places)), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
