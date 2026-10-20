import { isLocale, type Locale } from '../i18n/locale';
import type { Translator } from '../i18n/messages';
import { placePath } from '../domain/place-links';
import { bindPlaceShare } from './share-place';
import { bindContactActions } from './place-contacts';

interface DetailsOptions {
  readonly locale: () => Locale;
  readonly chooseLocale: (locale: Locale) => void;
  readonly text: Translator;
  readonly onIntent: () => void;
  readonly onSelect: (id: string) => void;
}

export function bindPlaceDetails(options: DetailsOptions) {
  const dialog = document.querySelector<HTMLDialogElement>('#place-details')!;
  const events = new AbortController();
  const providerFree = new URLSearchParams(window.location.search).get('tiles') === 'off';
  let share: ReturnType<typeof bindPlaceShare> | undefined;
  let contacts: ReturnType<typeof bindContactActions> | undefined;
  let pending: AbortController | undefined;
  let returnFocus: HTMLElement | null = null;

  function article() { return dialog.querySelector<HTMLElement>('[data-place-details]'); }
  function currentId() { return dialog.open ? article()?.dataset.placeId : undefined; }
  function routeUrl(path: string): URL {
    const url = new URL(path, window.location.origin);
    if (providerFree) url.searchParams.set('tiles', 'off');
    return url;
  }
  function present(): void {
    const content = article();
    if (!content) return;
    const locale = content.dataset.locale;
    if (!isLocale(locale)) return;
    share?.destroy();
    contacts?.destroy();
    const contactsRoot = content.querySelector<HTMLElement>('[data-place-contacts]');
    contacts = contactsRoot ? bindContactActions(contactsRoot, options.text) : undefined;
    share = bindPlaceShare(content, () => ({
      url: new URL(placePath(content.dataset.placeId!, locale), window.location.origin).href,
      title: content.querySelector('h1')!.textContent!
    }), (key, parameters) => options.text(key, parameters));
    document.title = content.dataset.title!;
    // The server's open attribute keeps the entire article readable without scripts.
    if (!dialog.matches(':modal')) {
      dialog.removeAttribute('open');
      dialog.showModal();
    }
    dialog.scrollTop = 0;
    content.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  }
  function hide(): void {
    pending?.abort();
    share?.destroy();
    contacts?.destroy();
    dialog.close();
    document.title = options.text('pageTitle');
    const trigger = returnFocus?.isConnected ? returnFocus : document.querySelector<HTMLElement>('#view-place');
    trigger?.focus({ preventScroll: true });
  }
  async function open(url: URL, navigation: 'push' | 'replace' | 'none'): Promise<void> {
    options.onIntent();
    pending?.abort();
    const request = new AbortController();
    pending = request;
    try {
      const response = await fetch(url, { signal: request.signal });
      if (!response.ok) throw new Error('Place details unavailable.');
      const page = new DOMParser().parseFromString(await response.text(), 'text/html');
      const content = page.querySelector<HTMLElement>('[data-place-details]');
      if (!content || !isLocale(content.dataset.locale) || !content.dataset.placeId) throw new Error('Invalid place details.');
      if (request.signal.aborted) return;
      share?.destroy();
      contacts?.destroy();
      dialog.replaceChildren(document.importNode(content, true));
      options.chooseLocale(content.dataset.locale);
      options.onSelect(content.dataset.placeId);
      if (navigation === 'push') history.pushState({ tingoPlaceModal: true }, '', url);
      if (navigation === 'replace') history.replaceState(history.state, '', url);
      present();
    } catch {
      // The ordinary static link remains a recovery path if modal loading fails.
      if (!request.signal.aborted) window.location.assign(url);
    }
  }
  function close(): void {
    if (history.state?.tingoPlaceModal) history.back();
    else {
      const query = new URLSearchParams({ lang: options.locale() });
      const id = currentId();
      if (id) query.set('place', id);
      if (providerFree) query.set('tiles', 'off');
      history.replaceState(null, '', `/?${query}`);
      hide();
    }
  }
  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element) || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const closeLink = event.target.closest<HTMLAnchorElement>('[data-close-details]');
    if (closeLink) { event.preventDefault(); close(); return; }
    const link = event.target.closest<HTMLAnchorElement>('#view-place, [data-public-place-link]');
    if (!link?.href) return;
    event.preventDefault();
    returnFocus = link.id === 'view-place' ? link : returnFocus;
    void open(routeUrl(link.href), link.closest('#place-details') ? 'replace' : 'push');
  }, { signal: events.signal });
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); close(); }, { signal: events.signal });
  dialog.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    const controls = Array.from(dialog.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), summary'))
      .filter((element) => element.getClientRects().length > 0);
    const first = controls[0];
    const last = controls.at(-1);
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first.focus();
    }
  }, { signal: events.signal });
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close();
  }, { signal: events.signal });
  window.addEventListener('popstate', () => {
    if (/^\/(es|en)\/places\/[^/]+\/$/.test(window.location.pathname)) void open(routeUrl(window.location.href), 'none');
    else hide();
  }, { signal: events.signal });
  if (article()) present();
  return { currentId, destroy() { events.abort(); pending?.abort(); share?.destroy(); contacts?.destroy(); } };
}
