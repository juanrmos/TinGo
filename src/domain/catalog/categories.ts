import type { Place } from './places';
import type { Locale } from '../../i18n/locale';

export interface Category {
  readonly id: string;
  readonly es: string;
  readonly en: string;
}

export interface PublishedCategory extends Category { readonly icon: string }

export function parsePublishedCategories(value: unknown): readonly PublishedCategory[] {
  if (!Array.isArray(value)) throw new TypeError('Invalid published categories');
  const seen=new Set<string>();
  return Object.freeze(value.map((item)=>{
    if (!item || typeof item.id!=='string' || !/^[a-z0-9][a-z0-9-]{0,127}$/.test(item.id) || seen.has(item.id) ||
        typeof item.es!=='string' || !item.es.trim() || typeof item.en!=='string' || !item.en.trim() ||
        typeof item.icon!=='string' || !/^[a-z][a-z0-9-]{0,63}$/.test(item.icon)) throw new TypeError('Invalid published category');
    seen.add(item.id);return Object.freeze({ id:item.id,es:item.es,en:item.en,icon:item.icon });
  }));
}

export function categoryPlaces(places: readonly Place[], categoryId?: string): readonly Place[] {
  return places.filter((place) => place.status !== 'draft' && (!categoryId || place.categoryId === categoryId));
}

export function visibleCategories(places: readonly Place[], categories: readonly Category[], minimum: number) {
  if (!Number.isInteger(minimum) || minimum < 1) throw new RangeError('Category minimum must be a positive integer.');
  return categories.map((category) => ({ ...category, count: categoryPlaces(places, category.id).length }))
    .filter((category) => category.count >= minimum);
}

export function placeName(place: Place, locale: Locale): string {
  return locale === 'en' ? place.nameEn ?? place.name : place.name;
}
