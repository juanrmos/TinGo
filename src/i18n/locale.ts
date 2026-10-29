export type Locale = 'es' | 'en';
export const LOCALE_STORAGE_KEY = 'tingo.locale';

export function isLocale(value: unknown): value is Locale { return value === 'es' || value === 'en'; }

export function resolveLocale(stored: unknown, languages: readonly string[]): Locale {
  if (isLocale(stored)) return stored;
  for (const language of languages) {
    const base = language.trim().toLowerCase().split('-')[0];
    if (isLocale(base)) return base;
  }
  return 'es';
}

interface LocaleStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function createLocaleController(languages: readonly string[], storage: () => LocaleStorage, explicit?: Locale, storageKey = LOCALE_STORAGE_KEY) {
  let stored: string | null = null;
  try { stored = storage().getItem(storageKey); } catch { /* Optional preference storage may be denied. */ }
  let locale = explicit ?? resolveLocale(stored, languages);
  const listeners = new Set<() => void>();
  return {
    current: () => locale,
    choose(next: Locale): void {
      if (!isLocale(next)) throw new RangeError('Unsupported interface locale.');
      try { storage().setItem(storageKey, next); } catch { /* Switching still works in memory. */ }
      if (next === locale) return;
      locale = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    }
  };
}
