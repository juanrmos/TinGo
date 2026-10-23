import fixture from './places.json';
import type { Place } from '../domain/catalog/places';
import { provinceRegion } from './province-region';
import { parseCatalog } from '../domain/catalog/catalog';
import { categories } from '../config/categories';

// Owner-selected markers and names/categories with sourced public text for local review.
// Markers are not independently verified arrival/entrance destinations.
export const places: readonly Place[] = Object.freeze(parseCatalog(fixture, categories)
  .filter((place) => place.status !== 'draft' && provinceRegion.contains(place)));
