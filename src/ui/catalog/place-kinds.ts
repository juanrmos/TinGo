export type PlaceKind = 'attraction' | 'lodging' | 'restaurant' | 'other';
export type ItemKind = 'room' | 'dish' | 'admission' | 'other';

// What the editor offers for each kind of place. It follows the publication rules in
// database/migrations/1792627200006_content_review.sql: rooms belong to lodging, dishes and menu sections to
// restaurants, admission to attractions, and a generic item may sit on any kind.
export interface KindProfile {
  /** Item kinds the place may hold; the first is the default for a new item. */
  itemKinds: ItemKind[];
  /** Whether the place has menu sections (restaurants only). */
  menu: boolean;
  /** Whether the place has booking and stay details (lodging only). */
  lodging: boolean;
}

export const placeKinds: PlaceKind[] = ['attraction', 'lodging', 'restaurant', 'other'];

const profiles: Record<PlaceKind, KindProfile> = {
  attraction: { itemKinds: ['admission', 'other'], menu: false, lodging: false },
  lodging: { itemKinds: ['room', 'other'], menu: false, lodging: true },
  restaurant: { itemKinds: ['dish', 'other'], menu: true, lodging: false },
  other: { itemKinds: ['other'], menu: false, lodging: false }
};

export const isPlaceKind = (value: unknown): value is PlaceKind => placeKinds.includes(value as PlaceKind);
export const kindProfile = (kind: unknown): KindProfile => profiles[isPlaceKind(kind) ? kind : 'other'];
