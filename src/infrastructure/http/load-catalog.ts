import { parseCatalog } from '../../domain/catalog/catalog.ts';
import { provinceRegion } from '../../data/province-region.ts';
import { parsePublishedCategories } from '../../domain/catalog/categories.ts';
import { categories,usePublishedCategories } from '../../config/categories.ts';

export class CatalogError extends Error {
  readonly kind: 'network' | 'catalog';
  constructor(kind: 'network' | 'catalog') { super(`Catalog ${kind} error.`); this.kind = kind; }
}

export async function loadCatalog(signal: AbortSignal, fetcher: typeof fetch = fetch, connected = false) {
  let response: Response;
  try { response = await fetcher(connected ? '/api/v1/public/catalog/' : '/catalog.json', { signal }); }
  catch { throw new CatalogError('network'); }
  if (!response.ok) throw new CatalogError('catalog');
  try {
    const value=await response.json();
    if (connected) usePublishedCategories(parsePublishedCategories(value.categories));
    return Object.freeze(parseCatalog(connected ? value.places : value, categories).filter((place) => place.status !== 'draft' && provinceRegion.contains(place)));
  }
  catch { throw new CatalogError('catalog'); }
}
