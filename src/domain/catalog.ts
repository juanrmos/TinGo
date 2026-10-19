import type { Place } from './places';
import { validCoordinates } from './radius.ts';

export function parseCatalog(value: unknown): readonly Place[] {
  if (!Array.isArray(value)) throw new TypeError('Catalog must be an array.');
  const ids = new Set<string>();
  return Object.freeze(value.map((record: unknown) => {
    if (!record || typeof record !== 'object') throw new TypeError('Invalid catalog record.');
    const place = record as Place;
    if (typeof place.id !== 'string' || !place.id.trim() || ids.has(place.id) ||
        typeof place.name !== 'string' || !place.name.trim() || !validCoordinates(place)) {
      throw new TypeError('Invalid or duplicate catalog record.');
    }
    ids.add(place.id);
    return Object.freeze({ id: place.id, name: place.name, latitude: place.latitude, longitude: place.longitude });
  }));
}
