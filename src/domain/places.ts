import fixture from '../data/places.json';
import { provinceRegion } from './region';

export interface Place {
  readonly id: string;
  readonly name: string;
  readonly latitude: number;
  readonly longitude: number;
}

// Owner-selected marker-only fixture; names remain editorially unconfirmed.
// Markers are not independently verified arrival/entrance destinations.
export const places: readonly Place[] = Object.freeze(fixture.filter(provinceRegion.contains).map((place) => Object.freeze(place)));
