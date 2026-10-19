import fixture from '../data/places.json';
import { provinceRegion } from './region';
import { parseCatalog } from './catalog';

export interface Place {
  readonly id: string;
  readonly name: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly nameEn?: string;
  readonly categoryId?: string;
  readonly status?: 'draft' | 'published';
}

// Owner-selected marker-only fixture with owner-confirmed localized names/categories.
// Markers are not independently verified arrival/entrance destinations.
export const places: readonly Place[] = Object.freeze(parseCatalog(fixture)
  .filter((place) => place.status !== 'draft' && provinceRegion.contains(place)));
