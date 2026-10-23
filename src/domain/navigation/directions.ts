import type { Place } from '../catalog/places';

export function directionsUrl(place: Pick<Place, 'latitude' | 'longitude' | 'arrival'>): string {
  const destination=place.arrival??place;
  if (!Number.isFinite(destination.latitude) || Math.abs(destination.latitude) > 90 ||
      !Number.isFinite(destination.longitude) || Math.abs(destination.longitude) > 180) {
    throw new TypeError('A valid WGS84 marker is required for directions.');
  }
  const url = new URL('https://www.google.com/maps/dir/');
  // Google Maps uses the current device location when origin is omitted in navigate mode.
  // Never substitute the camera, fallback center or a stale TinGO position.
  url.search = new URLSearchParams({
    api: '1', destination: `${destination.latitude},${destination.longitude}`, dir_action: 'navigate'
  }).toString();
  return url.toString();
}
