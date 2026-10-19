import type { Place } from './places';

export function directionsUrl(place: Pick<Place, 'latitude' | 'longitude'>): string {
  if (!Number.isFinite(place.latitude) || Math.abs(place.latitude) > 90 ||
      !Number.isFinite(place.longitude) || Math.abs(place.longitude) > 180) {
    throw new TypeError('A valid WGS84 marker is required for directions.');
  }
  const url = new URL('https://www.google.com/maps/dir/');
  url.search = new URLSearchParams({
    api: '1', destination: `${place.latitude},${place.longitude}`
  }).toString();
  return url.toString();
}
