import geometry from './leoncio-prado-boundary.json' with { type: 'json' };
import { createRegion, type Position } from '../domain/discovery/region.ts';

export const provinceRegion = createRegion(Object.freeze(geometry.coordinates[0].map(([longitude, latitude]): Position =>
  Object.freeze([longitude, latitude] as const))));
