import type { Locale } from '../../i18n/locale';

export function localizedText(spanish: string | undefined, english: string | undefined, locale: Locale) {
  if (locale === 'en' && english) return { text: english, lang: 'en' as const, fallback: false };
  if (spanish) return { text: spanish, lang: 'es' as const, fallback: locale !== 'es' };
  return undefined;
}
