import { categories } from '../config/categories';
import { visitorInfo } from '../data/place-visitor-info';
import { placeName } from '../domain/categories';
import type { Place } from '../domain/places';
import type { Locale } from '../i18n/locale';
import { message } from '../i18n/messages';

export const iconPaths = {
  nature: 'M3 20 10 6l4 8 3-5 4 11H3Zm4-8 3 3 3-3',
  bed: 'M3 18v-7h18v7M3 15h18M5 11V6h14v5M7 11V8h4v3m2 0V8h4v3',
  pin: 'M12 21s7-7 7-12a7 7 0 0 0-14 0c0 5 7 12 7 12Zm0-9a3 3 0 1 0 0-6 3 3 0 0 0 0 6'
} as const;

export function categoryIconPath(icon?: string) { return icon && Object.hasOwn(iconPaths,icon) ? iconPaths[icon as keyof typeof iconPaths] : iconPaths.pin; }

export function categoryIcon(categoryId?: string): SVGSVGElement {
  const category = categories.find((item) => item.id === categoryId);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [name, value] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(name, value);
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', categoryIconPath(category?.icon));
  svg.append(path);
  return svg;
}

export function placeSummary(place: Place, locale: Locale): string {
  const info = visitorInfo[place.id];
  if (!info) return '';
  if (info.kind !== 'hotel') return `${message(locale, 'visitingHours')}: ${info.hours}`;
  const rates = info.rooms.flatMap((room) => room.fromPEN === undefined ? [] : [room.fromPEN]);
  return rates.length ? `${message(locale, 'priceFrom')} S/${Math.min(...rates)} · ${message(locale, 'perNight')}` : message(locale, 'askRate');
}

export function renderPlaceButton(button: HTMLButtonElement, place: Place, locale: Locale): void {
  const icon = document.createElement('span');
  icon.className = `place-row-icon category-${place.categoryId ?? 'other'}`;
  icon.append(categoryIcon(place.categoryId));
  const content = document.createElement('span');
  content.className = 'place-row-content';
  const name = document.createElement('span');
  name.className = 'place-row-name';
  name.textContent = placeName(place, locale);
  const category = categories.find((item) => item.id === place.categoryId);
  const meta = document.createElement('span');
  meta.className = 'place-row-meta';
  meta.textContent = [category?.[locale], placeSummary(place, locale)].filter(Boolean).join(' · ');
  content.append(name, meta);
  button.classList.add('place-row');
  button.replaceChildren(icon, content);
}
