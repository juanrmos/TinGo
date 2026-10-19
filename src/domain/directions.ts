import type { Place } from './places';

export function directionsUrl(place: Pick<Place, 'latitude' | 'longitude'>): string {
  if (!Number.isFinite(place.latitude) || Math.abs(place.latitude) > 90 ||
      !Number.isFinite(place.longitude) || Math.abs(place.longitude) > 180) {
    throw new TypeError('A valid WGS84 marker is required for directions.');
  }
  const url = new URL('https://www.google.com/maps/dir/');
  // Google Maps uses the current device location when origin is omitted in navigate mode.
  // Never substitute the camera, fallback center or a stale TinGO position.
  url.search = new URLSearchParams({
    api: '1', destination: `${place.latitude},${place.longitude}`, dir_action: 'navigate'
  }).toString();
  return url.toString();
}
