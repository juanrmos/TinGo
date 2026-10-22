import fixture from '../data/places.json';
import { provinceRegion } from './region';
import { parseCatalog } from './catalog';
import type { Contact } from './contacts';

export interface Place {
  readonly id: string;
  readonly name: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly arrival?: { readonly latitude: number; readonly longitude: number };
  readonly nameEn?: string;
  readonly categoryId?: string;
  readonly contacts?: readonly Contact[];
  readonly status?: 'draft' | 'published';
  readonly description?: string;
  readonly descriptionEn?: string;
  readonly visitNotes?: string;
  readonly visitNotesEn?: string;
  readonly sources?: readonly { readonly title: string; readonly url: string }[];
  readonly sourceCheckedOn?: string;
}

// Owner-selected markers and names/categories with sourced public text for local review.
// Markers are not independently verified arrival/entrance destinations.
export const places: readonly Place[] = Object.freeze(parseCatalog(fixture)
  .filter((place) => place.status !== 'draft' && provinceRegion.contains(place)));
