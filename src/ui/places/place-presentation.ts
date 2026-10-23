import { categories } from '../../config/categories';
import { visitorInfo } from '../../data/place-visitor-info';
import { placeName } from '../../domain/catalog/categories';
import type { Place } from '../../domain/catalog/places';
import type { Locale } from '../../i18n/locale';
import { message } from '../../i18n/messages';
import { categoryIcon } from '../discovery/category-icons';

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
