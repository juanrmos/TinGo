import { parseCatalog } from '../domain/catalog.ts';
import { provinceRegion } from '../domain/region.ts';

export class CatalogError extends Error {
  readonly kind: 'network' | 'catalog';
  constructor(kind: 'network' | 'catalog') { super(`Catalog ${kind} error.`); this.kind = kind; }
}

export async function loadCatalog(signal: AbortSignal, fetcher: typeof fetch = fetch) {
  let response: Response;
  try { response = await fetcher('/catalog.json', { signal }); }
  catch { throw new CatalogError('network'); }
  if (!response.ok) throw new CatalogError('catalog');
  try { return Object.freeze(parseCatalog(await response.json()).filter((place) => place.status !== 'draft' && provinceRegion.contains(place))); }
  catch { throw new CatalogError('catalog'); }
}
