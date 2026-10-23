import { isLocale, type Locale, type createLocaleController } from '../../i18n/locale';
import type { MessageKey, Translator } from '../../i18n/messages';
import { MAX_RADIUS_KM } from '../../config/discovery';

export function renderPageLanguage(root: HTMLElement, locale: Locale, text: Translator): void {
  document.documentElement.lang = locale;
  document.title = text('pageTitle');
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((element) => {
    element.textContent = text(element.dataset.i18n as MessageKey, { maximum: MAX_RADIUS_KM });
  });
  [root, ...root.querySelectorAll<HTMLElement>('[data-i18n-label]')].forEach((element) => {
    if (element.dataset.i18nLabel) {
      const label = text(element.dataset.i18nLabel as MessageKey);
      element.setAttribute('aria-label', label);
      if (element.hasAttribute('title')) element.setAttribute('title', label);
    }
  });
  root.querySelector<HTMLSelectElement>('#language-select')!.value = locale;
}

export function bindLanguageSwitch(root: HTMLElement, language: ReturnType<typeof createLocaleController>, signal: AbortSignal): void {
  const select = root.querySelector<HTMLSelectElement>('#language-select')!;
  select.addEventListener('change', () => {
    if (isLocale(select.value)) language.choose(select.value);
  }, { signal });
}
