import type { WorkspaceMessageKey } from '../../i18n/workspace-messages';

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
  /** Services visitors commonly look for; checking one stores it as an ordinary feature in both languages. */
  suggestions: Suggestion[];
}
export interface Suggestion { id: string; es: string; en: string }

export const placeKinds: PlaceKind[] = ['attraction', 'lodging', 'restaurant', 'other'];

const parking: Suggestion = { id: 'parking', es: 'Estacionamiento', en: 'Parking' };
const profiles: Record<PlaceKind, KindProfile> = {
  attraction: { itemKinds: ['admission', 'other'], menu: false, lodging: false, suggestions: [
    { id: 'guide', es: 'Guía disponible', en: 'Guide available' }, { id: 'toilets', es: 'Servicios higiénicos', en: 'Toilets' }, parking,
    { id: 'children', es: 'Apto para niños', en: 'Suitable for children' }, { id: 'food', es: 'Comida y tienda cerca', en: 'Food and shop nearby' },
    { id: 'accessible', es: 'Camino accesible', en: 'Accessible path' }, { id: 'gear', es: 'Llevar repelente e impermeable', en: 'Bring repellent and rain gear' }] },
  lodging: { itemKinds: ['room', 'other'], menu: false, lodging: true, suggestions: [
    { id: 'wifi', es: 'Wifi', en: 'Wifi' }, { id: 'breakfast', es: 'Desayuno incluido', en: 'Breakfast included' }, parking,
    { id: 'cooling', es: 'Aire acondicionado o ventilador', en: 'Air conditioning or fan' }, { id: 'bathroom', es: 'Baño privado', en: 'Private bathroom' },
    { id: 'hot-water', es: 'Agua caliente', en: 'Hot water' }, { id: 'reception', es: 'Recepción las 24 horas', en: '24-hour reception' },
    { id: 'pets', es: 'Se admiten mascotas', en: 'Pets allowed' }] },
  restaurant: { itemKinds: ['dish', 'other'], menu: true, lodging: false, suggestions: [
    { id: 'delivery', es: 'Reparto a domicilio', en: 'Delivery' }, { id: 'terrace', es: 'Terraza o mesas al aire libre', en: 'Terrace or outdoor seating' },
    { id: 'cards', es: 'Pago con tarjeta', en: 'Card payments' }, { id: 'vegetarian', es: 'Opciones vegetarianas', en: 'Vegetarian options' },
    { id: 'kids-menu', es: 'Menú infantil', en: "Children's menu" }, parking, { id: 'reservations', es: 'Se aceptan reservas', en: 'Reservations accepted' }] },
  other: { itemKinds: ['other'], menu: false, lodging: false, suggestions: [] }
};

export const isPlaceKind = (value: unknown): value is PlaceKind => placeKinds.includes(value as PlaceKind);
export const kindProfile = (kind: unknown): KindProfile => profiles[isPlaceKind(kind) ? kind : 'other'];

export const kindSummaryMessage: Record<PlaceKind, WorkspaceMessageKey> = {
  attraction: 'workspaceEditorKindSummaryAttraction',
  lodging: 'workspaceEditorKindSummaryLodging',
  restaurant: 'workspaceEditorKindSummaryRestaurant',
  other: 'workspaceEditorKindSummaryOther'
};

const categoryHints: Record<PlaceKind, RegExp | null> = {
  attraction: /atractiv|attraction|natur/i,
  lodging: /hotel|alojam|hosped|lodg/i,
  restaurant: /restauran|gastronom|comida|food|caf/i,
  other: null
};

export function matchingCategoryForKind<T extends { entityId: string; publicId?: string; name?: string }>(
  categories: readonly T[], kind: PlaceKind
): string {
  const pattern = categoryHints[kind];
  if (!pattern) return '';
  const matches = categories.filter((category) => pattern.test(`${category.name ?? ''} ${category.publicId ?? ''}`));
  return matches.length === 1 ? matches[0].entityId : '';
}
