import { isLocale, type Locale } from '../../i18n/locale';
import type { Translator } from '../../i18n/messages';
import { placePath } from '../../domain/navigation/place-links';
import { bindPlaceShare } from './share-place';
import { bindContactActions } from './place-contacts';
import { bindPlacePhoto } from './place-photo';
import { RESOURCE_TIMEOUT_MS } from '../../config/recovery';
import { signalPageView } from '../discovery/page-views';

type Navigation = 'push' | 'replace' | 'none';
interface DetailRequest { readonly url: URL; readonly navigation: Navigation; readonly id: string; }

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
  let photo: ReturnType<typeof bindPlacePhoto> | undefined;
  let pending: AbortController | undefined;
  let target: DetailRequest | undefined;
  let failed: DetailRequest | undefined;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  let returnFocus: HTMLElement | null = null;
  const feedback = document.createElement('section');
  feedback.className = 'details-recovery';
  feedback.id = 'details-recovery';
  feedback.hidden = true;
  const feedbackText = document.createElement('p');
  feedbackText.setAttribute('role', 'status');
  const retry = document.createElement('button');
  retry.type = 'button'; retry.dataset.retryDetails = '';
  const dismiss = document.createElement('button');
  dismiss.type = 'button'; dismiss.dataset.dismissDetails = '';
  feedback.append(feedbackText, retry, dismiss);

  function renderRequest(): void {
    const hadFocus = feedback.contains(document.activeElement);
    feedback.hidden = !pending && !failed;
    feedback.setAttribute('aria-label', options.text('detailRecovery'));
    feedbackText.textContent = options.text(pending ? 'detailLoading' : 'detailUnavailable');
    retry.textContent = options.text('retryDetails');
    retry.hidden = Boolean(pending);
    dismiss.textContent = options.text(pending ? 'cancelDetails' : 'dismissDetails');
    if (!feedback.hidden) {
      if (dialog.open) dialog.prepend(feedback);
      else {
        const actions = document.querySelector('#place-card:not([hidden]) .card-actions');
        if (actions) actions.after(feedback);
        else document.body.append(feedback);
      }
      if (hadFocus && pending) dismiss.focus({ preventScroll: true });
    }
  }
  function cancelRequest(): void {
    pending?.abort(); pending = undefined; target = undefined; failed = undefined;
    clearTimeout(deadline); deadline = undefined;
    feedback.hidden = true;
  }
  retry.addEventListener('click', () => { if (failed) void open(failed.url, failed.navigation); }, { signal: events.signal });
  dismiss.addEventListener('click', () => {
    const requested = target ?? failed;
    cancelRequest();
    // A failed history navigation must not leave old content under a different place URL.
    if (requested?.navigation === 'none') {
      const content = article();
      const path = dialog.open && content ? placePath(content.dataset.placeId!, options.locale()) : '/';
      history.replaceState(dialog.open ? history.state : null, '', routeUrl(path));
    }
    const heading = dialog.open ? article()?.querySelector<HTMLElement>('h1') : returnFocus;
    heading?.focus({ preventScroll: true });
  }, { signal: events.signal });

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
    photo?.destroy();
    photo = bindPlacePhoto(content, options.text);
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
    if (dialog.open && window.location.pathname === '/' && document.querySelector('[data-page-view]')) void signalPageView('discovery');
    cancelRequest();
    share?.destroy();
    contacts?.destroy();
    photo?.destroy();
    dialog.close();
    document.title = options.text('pageTitle');
    const trigger = returnFocus?.isConnected ? returnFocus : document.querySelector<HTMLElement>('#view-place');
    trigger?.focus({ preventScroll: true });
  }
  async function open(url: URL, navigation: Navigation): Promise<void> {
    const match = url.pathname.match(/^\/(es|en)\/places\/([^/]+)\/$/);
    if (url.origin !== window.location.origin || !match) return;
    let id: string;
    try { id = decodeURIComponent(match[2]); } catch { return; }
    if (pending && target?.url.href === url.href) return;
    options.onIntent();
    cancelRequest();
    const request = new AbortController();
    pending = request;
    target = { url, navigation, id };
    renderRequest();
    deadline = setTimeout(() => {
      if (pending !== request) return;
      failed = target; pending = undefined; target = undefined;
      request.abort(); renderRequest();
    }, RESOURCE_TIMEOUT_MS);
    try {
      const response = await fetch(url, { signal: request.signal });
      if (!response.ok) throw new Error('Place details unavailable.');
      const page = new DOMParser().parseFromString(await response.text(), 'text/html');
      const content = page.querySelector<HTMLElement>('[data-place-details]');
      const required = ['h1', '[data-share-place]', '[data-share-fallback]', '[data-share-url]', '[data-share-status]'];
      if (!content || !isLocale(content.dataset.locale) || content.dataset.locale !== match[1] ||
          content.dataset.placeId !== id || !content.dataset.title?.trim() ||
          required.some((selector) => !content.querySelector(selector))) throw new Error('Invalid place details.');
      if (request.signal.aborted || pending !== request) return;
      cancelRequest();
      share?.destroy();
      contacts?.destroy();
      photo?.destroy();
      dialog.replaceChildren(document.importNode(content, true));
      options.chooseLocale(content.dataset.locale);
      options.onSelect(content.dataset.placeId);
      if (navigation === 'push') history.pushState({ tingoPlaceModal: true }, '', url);
      if (navigation === 'replace') history.replaceState(history.state, '', url);
      present();
      if (page.querySelector('[data-page-view]')) void signalPageView('place', id);
    } catch {
      if (request.signal.aborted || pending !== request) return;
      clearTimeout(deadline); deadline = undefined;
      failed = target; target = undefined; pending = undefined;
      renderRequest();
    }
  }
  function close(): void {
    cancelRequest();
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
  return { currentId,
    selectionChanged(id: string | null) {
      const requested = target ?? failed;
      if (requested && requested.id !== id) cancelRequest();
    },
    refreshLanguage() {
      const requested = target ?? failed;
      if (requested?.navigation === 'push') {
        const url = routeUrl(placePath(requested.id, options.locale()));
        if (pending && url.href !== requested.url.href) { void open(url, 'push'); return; }
        if (failed) failed = { url, navigation: 'push', id: requested.id };
      }
      renderRequest();
    },
    destroy() { events.abort(); cancelRequest(); share?.destroy(); contacts?.destroy(); photo?.destroy(); feedback.remove(); } };
}
