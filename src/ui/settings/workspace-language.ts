import { isLocale, type Locale } from '../../i18n/locale.ts';
import { createWorkspaceLocaleController } from '../../i18n/workspace-locale.ts';
import { createWorkspaceTranslator, type WorkspaceMessageKey, type WorkspaceMessageParameters, type WorkspaceTranslator } from '../../i18n/workspace-messages.ts';

type AttributeBindings = Record<string, readonly [WorkspaceMessageKey, WorkspaceMessageParameters?]>;

// Translated elements carry their message key (and parameters) in data attributes, so a language
// change only rewrites presentation: values, focus and pending operations are never touched.
//   data-i18n / data-i18n-params   -> text content
//   data-i18n-attrs                -> JSON map of attribute name to [key, parameters]
// Translations are inserted as text and attributes only, never interpreted as HTML.
export interface WorkspaceLanguage {
  locale(): Locale;
  text: WorkspaceTranslator;
  set(element: HTMLElement, key: WorkspaceMessageKey, parameters?: WorkspaceMessageParameters): void;
  clear(element: HTMLElement): void;
  attribute(element: HTMLElement, name: string, key: WorkspaceMessageKey, parameters?: WorkspaceMessageParameters): void;
  choose(locale: Locale): void;
  subscribe(listener: () => void): () => void;
  destroy(): void;
}

const parse = <T>(value: string | undefined): T | undefined => {
  try { return value ? JSON.parse(value) as T : undefined; } catch { return undefined; }
};

export function createWorkspaceLanguage(scope: Document = document): WorkspaceLanguage {
  const controller = createWorkspaceLocaleController(() => localStorage);
  const events = new AbortController();
  let text = createWorkspaceTranslator(controller.current());
  function render(element: HTMLElement) {
    const key = element.dataset.i18n as WorkspaceMessageKey | undefined;
    if (key) element.textContent = text(key, parse<WorkspaceMessageParameters>(element.dataset.i18nParams));
    for (const [name, [attributeKey, parameters]] of Object.entries(parse<AttributeBindings>(element.dataset.i18nAttrs) ?? {})) {
      element.setAttribute(name, text(attributeKey, parameters));
    }
  }
  function apply() {
    scope.documentElement.lang = controller.current();
    scope.querySelectorAll<HTMLElement>('[data-i18n], [data-i18n-attrs]').forEach(render);
    scope.querySelectorAll<HTMLSelectElement>('[data-workspace-language]').forEach((select) => { select.value = controller.current(); });
  }
  const language: WorkspaceLanguage = {
    locale: () => controller.current(),
    text: (key, parameters) => text(key, parameters),
    set(element, key, parameters) {
      element.dataset.i18n = key;
      if (parameters) element.dataset.i18nParams = JSON.stringify(parameters); else delete element.dataset.i18nParams;
      element.textContent = text(key, parameters);
    },
    clear(element) {
      delete element.dataset.i18n; delete element.dataset.i18nParams;
      element.textContent = '';
    },
    attribute(element, name, key, parameters) {
      const bindings = parse<AttributeBindings>(element.dataset.i18nAttrs) ?? {};
      bindings[name] = [key, parameters];
      element.dataset.i18nAttrs = JSON.stringify(bindings);
      element.setAttribute(name, text(key, parameters));
    },
    choose: (locale) => controller.choose(locale),
    subscribe: (listener) => controller.subscribe(listener),
    destroy() { events.abort(); }
  };
  // Registered first, so static markup is current before any controller re-renders its own views.
  controller.subscribe(() => {
    text = createWorkspaceTranslator(controller.current());
    apply();
    const announcement = scope.querySelector<HTMLElement>('#workspace-language-status');
    if (announcement) language.set(announcement, 'workspaceSettingsLanguageChanged', { language: { message: controller.current() === 'es' ? 'workspaceSettingsLanguageSpanish' : 'workspaceSettingsLanguageEnglish' } });
  });
  scope.addEventListener('change', (event) => {
    const select = event.target;
    if (select instanceof HTMLSelectElement && select.hasAttribute('data-workspace-language') && isLocale(select.value)) controller.choose(select.value);
  }, { signal: events.signal });
  apply();
  return language;
}
