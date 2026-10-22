// The owner approved category discovery from the first real published place.
export const MINIMUM_CATEGORY_PLACES = 1;

export interface PublishedCategory { readonly id: string; readonly es: string; readonly en: string; readonly icon: string }
export let categories: readonly PublishedCategory[] = Object.freeze([
  { id: 'natural-attractions', es: 'Atractivos', en: 'Attractions', icon: 'nature' as const },
  { id: 'hotels', es: 'Hoteles', en: 'Hotels', icon: 'bed' as const }
]);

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
export function usePublishedCategories(value: readonly PublishedCategory[]) { categories=value; }
