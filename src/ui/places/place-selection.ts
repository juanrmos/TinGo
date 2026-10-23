import { placeName } from '../../domain/catalog/categories';
import type { Locale } from '../../i18n/locale';
import type { Place } from '../../domain/catalog/places';
import { createSelection } from '../../domain/discovery/selection';
import { directionsUrl } from '../../domain/navigation/directions';
import { placePath } from '../../domain/navigation/place-links';
import { bindPlaceShare } from './share-place';
import type { Translator } from '../../i18n/messages';
import { placeSummary } from './place-presentation';
import { categories } from '../../config/categories';
import { bindContactActions, renderPlaceContacts } from './place-contacts';

interface SelectionOptions {
  readonly places: readonly Place[];
  readonly list: HTMLElement;
  readonly card: HTMLElement;
  readonly onSelectionChange: (id: string | null) => void;
  readonly text: Translator;
  readonly locale: () => Locale;
}

export function bindPlaceSelection(options: SelectionOptions) {
  const selection = createSelection(options.places);
  const heading = options.card.querySelector<HTMLElement>('#place-name');
  const directions = options.card.querySelector<HTMLAnchorElement>('#get-directions');
  const closeButton = options.card.querySelector<HTMLButtonElement>('#close-place');
  if (!heading || !directions || !closeButton) throw new Error('Place card controls are missing.');
  const controller = new AbortController();
  let returnFocus: HTMLElement | null = null;
  const pageLink = options.card.querySelector<HTMLAnchorElement>('#view-place');
  const contactsRoot = options.card.querySelector<HTMLElement>('#place-contacts')!;
  const contacts = bindContactActions(contactsRoot, options.text);
  const share = bindPlaceShare(options.card, () => {
    const place = selection.current();
    return place ? { url: new URL(placePath(place.id, options.locale()), window.location.origin).href,
      title: placeName(place, options.locale()) } : null;
  }, options.text);
  function renderSummary(place: Place): void {
    const category = categories.find((item) => item.id === place.categoryId);
    options.card.querySelector('#place-category')!.textContent = category?.[options.locale()] ?? '';
    options.card.querySelector('#place-summary')!.textContent = placeSummary(place, options.locale());
    renderPlaceContacts(contactsRoot, place, placeName(place, options.locale()), options.text);
    contacts.refresh();
  }

  function select(id: string, trigger: HTMLElement): void {
    const place = selection.select(id);
    share.reset();
    if (pageLink) pageLink.href = placePath(place.id, options.locale());
    returnFocus = trigger;
    heading!.textContent = placeName(place, options.locale());
    renderSummary(place);
    directions!.href = directionsUrl(place);
    directions!.setAttribute('aria-label', options.text('directionsLabel', { name: placeName(place, options.locale()) }));
    options.card.dataset.placeId = place.id;
    options.card.hidden = false;
    options.list.querySelectorAll<HTMLButtonElement>('button[data-place-id]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.placeId === id));
    });
    options.onSelectionChange(id);
    const details = options.list.closest('details');
    if (details) details.open = false;
    heading!.focus({ preventScroll: true });
  }

  function close(restoreFocus = true): void {
    const selected = selection.current();
    if (!selected) return;
    selection.clear();
    renderPlaceContacts(contactsRoot, null, '', options.text);
    contacts.refresh();
    share.reset();
    options.card.hidden = true;
    delete options.card.dataset.placeId;
    directions!.removeAttribute('href');
    options.list.querySelectorAll('button[data-place-id]').forEach((button) => button.setAttribute('aria-pressed', 'false'));
    options.onSelectionChange(null);

    if (!restoreFocus) { returnFocus = null; return; }

    const rect = returnFocus?.getBoundingClientRect();
    const triggerDetails = returnFocus?.closest('details');
    const triggerVisible = returnFocus?.isConnected && rect && rect.width > 0 && rect.height > 0 &&
      (!triggerDetails || triggerDetails.open) &&
      rect.right > 0 && rect.bottom > 0 && rect.left < window.innerWidth && rect.top < window.innerHeight;
    if (triggerVisible) {
      returnFocus!.focus({ preventScroll: true });
    } else {
      const details = options.list.closest('details');
      if (details) details.open = true;
      const button = options.list.querySelector<HTMLButtonElement>(`button[data-place-id="${selected.id}"]`);
      const target = button && !button.closest('li')?.hidden ? button : details?.querySelector<HTMLElement>('summary');
      target?.focus({ preventScroll: true });
    }
    returnFocus = null;
  }

  options.list.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('button[data-place-id]');
    if (button?.dataset.placeId) select(button.dataset.placeId, button);
  }, { signal: controller.signal });
  closeButton.addEventListener('click', () => close(), { signal: controller.signal });
  document.addEventListener('keydown', (event) => {
    if (document.querySelector('#place-details[open]')) return;
    if (event.key === 'Escape' && selection.current()) { event.preventDefault(); close(); }
  }, { signal: controller.signal });

  function refreshLanguage(): void {
    const place = selection.current();
    share.reset();
    if (place && pageLink) pageLink.href = placePath(place.id, options.locale());
    if (place) heading!.textContent = placeName(place, options.locale());
    if (place) renderSummary(place);
    if (place) directions!.setAttribute('aria-label', options.text('directionsLabel', { name: placeName(place, options.locale()) }));
  }

  return { select, current: selection.current, clear: () => close(false), refreshLanguage,
    destroy: () => { controller.abort(); share.destroy(); contacts.destroy(); } };
}
