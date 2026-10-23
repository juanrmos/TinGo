import type { PublishedCategory } from '../domain/catalog/categories';

// The owner approved category discovery from the first real published place.
export const MINIMUM_CATEGORY_PLACES = 1;

export let categories: readonly PublishedCategory[] = Object.freeze([
  { id: 'natural-attractions', es: 'Atractivos', en: 'Attractions', icon: 'nature' as const },
  { id: 'hotels', es: 'Hoteles', en: 'Hotels', icon: 'bed' as const }
]);

export function usePublishedCategories(value: readonly PublishedCategory[]) { categories=value; }
