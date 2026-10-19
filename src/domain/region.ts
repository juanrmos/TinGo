import geometry from '../data/leoncio-prado-boundary.json' with { type: 'json' };
import { validCoordinates, type Coordinates } from './radius.ts';

// GeoJSON uses longitude, latitude; application coordinates use named fields.
export type Position = readonly [longitude: number, latitude: number];
export interface GeographicBounds {
  readonly west: number;
  readonly south: number;
  readonly east: number;
  readonly north: number;
}

function onSegment(point: Coordinates, a: Position, b: Position): boolean {
  const cross = (b[0] - a[0]) * (point.latitude - a[1]) - (b[1] - a[1]) * (point.longitude - a[0]);
  return Math.abs(cross) <= Number.EPSILON * 8 &&
    point.longitude >= Math.min(a[0], b[0]) && point.longitude <= Math.max(a[0], b[0]) &&
    point.latitude >= Math.min(a[1], b[1]) && point.latitude <= Math.max(a[1], b[1]);
}

function withinBounds(point: Coordinates, bounds: GeographicBounds): boolean {
  return point.longitude >= bounds.west && point.longitude <= bounds.east &&
    point.latitude >= bounds.south && point.latitude <= bounds.north;
}

export function createRegion(ring: readonly Position[]) {
  if (ring.length < 4 || ring[0][0] !== ring.at(-1)![0] || ring[0][1] !== ring.at(-1)![1] ||
      !ring.every(([longitude, latitude]) => validCoordinates({ latitude, longitude }))) {
    throw new TypeError('A closed geographic ring is required.');
  }
  const bounds: GeographicBounds = Object.freeze({
    west: Math.min(...ring.map(([longitude]) => longitude)),
    east: Math.max(...ring.map(([longitude]) => longitude)),
    south: Math.min(...ring.map(([, latitude]) => latitude)),
    north: Math.max(...ring.map(([, latitude]) => latitude))
  });

  function contains(point: Coordinates): boolean {
    if (!validCoordinates(point) || !withinBounds(point, bounds)) return false;
    let inside = false;
    for (let index = 1; index < ring.length; index++) {
      const a = ring[index - 1];
      const b = ring[index];
      if (onSegment(point, a, b)) return true;
      if ((a[1] > point.latitude) !== (b[1] > point.latitude) &&
          point.longitude < (b[0] - a[0]) * (point.latitude - a[1]) / (b[1] - a[1]) + a[0]) {
        inside = !inside;
      }
    }
    return inside;
  }

  return Object.freeze({ ring, bounds, contains });
}

export const provinceRegion = createRegion(Object.freeze(geometry.coordinates[0].map(([longitude, latitude]): Position =>
  Object.freeze([longitude, latitude] as const))));
