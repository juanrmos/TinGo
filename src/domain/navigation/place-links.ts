import type { Locale } from '../../i18n/locale';
import type { Place } from '../catalog/places';

export function placePath(id: string, locale: Locale): string {
  return `/${locale}/places/${encodeURIComponent(id)}/`;
}

export function discoveryPath(id: string, locale: Locale): string {
  return `/?${new URLSearchParams({ place: id, lang: locale })}`;
}

export function linkedPlace(places: readonly Place[], id: string | null): Place | undefined {
  return places.find((place) => place.id === id && place.status !== 'draft');
}
