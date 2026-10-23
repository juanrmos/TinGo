import { provinceRegion } from '../data/province-region.ts';
import { distanceKm } from '../domain/discovery/radius.ts';

export const DEFAULT_RADIUS_KM = 15;
// Owner-approved central Tingo Maria reference, confirmed 2026-10-19.
export const DISCOVERY_CENTER = Object.freeze({ latitude: -9.29532, longitude: -75.99574 });
export const INITIAL_ZOOM = 14;
// At the owner-approved maximum, discovery shows the whole province. This numeric
// ceiling covers the navigation rectangle; catalog membership remains polygon-based.
const { south, west, north, east } = provinceRegion.bounds;
export const MAX_RADIUS_KM = Math.ceil(distanceKm(
  { latitude: south, longitude: west }, { latitude: north, longitude: east }
));
