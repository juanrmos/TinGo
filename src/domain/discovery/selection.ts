import type { Place } from '../catalog/places';

export function createSelection(catalog: readonly Place[]) {
  const records = new Map(catalog.map((place) => [place.id, place]));
  let selected: Place | null = null;
  return {
    select(id: string): Place {
      const place = records.get(id);
      if (!place) throw new RangeError(`Unknown place: ${id}`);
      selected = place;
      return place;
    },
    clear(): void { selected = null; },
    current(): Place | null { return selected; }
  };
}
