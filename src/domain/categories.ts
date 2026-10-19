import type { Place } from './places';
import type { Locale } from '../i18n/locale';

export interface Category {
  readonly id: string;
  readonly es: string;
  readonly en: string;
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
