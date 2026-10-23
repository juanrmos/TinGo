import type { Place } from './places';
import { validCoordinates } from '../discovery/radius.ts';
import type { Category } from './categories';
import { parseContacts } from './contacts.ts';

export function parseCatalog(value: unknown, categories: readonly Pick<Category, 'id'>[]): readonly Place[] {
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
    if (place.arrival!==undefined && (!place.arrival || !validCoordinates(place.arrival))) throw new TypeError('Invalid reviewed arrival');
    if ((place.nameEn !== undefined && (typeof place.nameEn !== 'string' || !place.nameEn.trim())) ||
        (place.categoryId !== undefined && !categories.some((category) => category.id === place.categoryId)) ||
        (place.status !== undefined && place.status !== 'draft' && place.status !== 'published')) {
      throw new TypeError('Invalid category, translation or publication status.');
    }
    for (const field of ['description', 'descriptionEn', 'visitNotes', 'visitNotesEn'] as const) {
      if (place[field] !== undefined && (typeof place[field] !== 'string' || !place[field].trim())) {
        throw new TypeError('Public place text must be a nonempty string when supplied.');
      }
    }
    if (place.sourceCheckedOn !== undefined && (typeof place.sourceCheckedOn !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(place.sourceCheckedOn) ||
        !Number.isFinite(Date.parse(place.sourceCheckedOn)) ||
        new Date(place.sourceCheckedOn).toISOString().slice(0, 10) !== place.sourceCheckedOn)) {
      throw new TypeError('Source review date must be a valid ISO calendar date.');
    }
    if (place.sources !== undefined && (!Array.isArray(place.sources) || place.sources.length === 0)) {
      throw new TypeError('Sources must be a nonempty array when supplied.');
    }
    const sources = place.sources?.map((source) => {
      if (!source || typeof source.title !== 'string' || !source.title.trim() || typeof source.url !== 'string') {
        throw new TypeError('Invalid public source.');
      }
      const url = new URL(source.url);
      if (url.protocol !== 'https:' || url.username || url.password) throw new TypeError('Source must be a public HTTPS URL.');
      return Object.freeze({ title: source.title, url: url.href });
    });
    const contacts = place.contacts === undefined ? undefined : parseContacts(place.contacts);
    return Object.freeze({ id: place.id, name: place.name, latitude: place.latitude, longitude: place.longitude,
      ...(place.arrival!==undefined?{ arrival:Object.freeze({ latitude:place.arrival.latitude,longitude:place.arrival.longitude }) }:{}),
      ...(contacts !== undefined ? { contacts } : {}),
      ...(place.nameEn !== undefined ? { nameEn: place.nameEn } : {}),
      ...(place.categoryId !== undefined ? { categoryId: place.categoryId } : {}),
      ...(place.status !== undefined ? { status: place.status } : {}),
      ...(place.description !== undefined ? { description: place.description } : {}),
      ...(place.descriptionEn !== undefined ? { descriptionEn: place.descriptionEn } : {}),
      ...(place.visitNotes !== undefined ? { visitNotes: place.visitNotes } : {}),
      ...(place.visitNotesEn !== undefined ? { visitNotesEn: place.visitNotesEn } : {}),
      ...(sources !== undefined ? { sources: Object.freeze(sources) } : {}),
      ...(place.sourceCheckedOn !== undefined ? { sourceCheckedOn: place.sourceCheckedOn } : {}) });
  }));
}
