import type { Place } from '../catalog/places';

export interface Coordinates { readonly latitude: number; readonly longitude: number; }

export function validCoordinates(point: Coordinates): boolean {
  return Number.isFinite(point.latitude) && Math.abs(point.latitude) <= 90 &&
    Number.isFinite(point.longitude) && Math.abs(point.longitude) <= 180;
}

// Mean-Earth great-circle distance; an approximation, never a road distance.
export function distanceKm(a: Coordinates, b: Coordinates): number {
  if (!validCoordinates(a) || !validCoordinates(b)) throw new TypeError('Valid coordinates are required.');
  const radians = Math.PI / 180;
  const latitude = (b.latitude - a.latitude) * radians;
  const longitude = (b.longitude - a.longitude) * radians;
  const haversine = Math.sin(latitude / 2) ** 2 +
    Math.cos(a.latitude * radians) * Math.cos(b.latitude * radians) * Math.sin(longitude / 2) ** 2;
  return 6371.0088 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, haversine))));
}

export function validRadius(radius: number, maximum: number): boolean {
  return Number.isFinite(maximum) && maximum >= 1 && Number.isFinite(radius) && radius > 0 && radius <= maximum;
}

export function withinRadius(places: readonly Place[], center: Coordinates, radius: number, maximum: number): readonly Place[] {
  if (!validRadius(radius, maximum)) throw new RangeError('Radius must be positive and within the configured limit.');
  if (!validCoordinates(center)) throw new TypeError('A valid map center is required.');
  return places.filter((place) => distanceKm(center, place) <= radius);
}
