import type { Place } from '../domain/places';
import { createSelection } from '../domain/selection';
import { directionsUrl } from '../domain/directions';

interface SelectionOptions {
  readonly places: readonly Place[];
  readonly list: HTMLElement;
  readonly card: HTMLElement;
  readonly onSelectionChange: (id: string | null) => void;
}

export function bindPlaceSelection(options: SelectionOptions) {
  const selection = createSelection(options.places);
  const heading = options.card.querySelector<HTMLElement>('#place-name');
  const directions = options.card.querySelector<HTMLAnchorElement>('#get-directions');
  const closeButton = options.card.querySelector<HTMLButtonElement>('#close-place');
  if (!heading || !directions || !closeButton) throw new Error('Place card controls are missing.');
  const controller = new AbortController();
  let returnFocus: HTMLElement | null = null;

  function select(id: string, trigger: HTMLElement): void {
    const place = selection.select(id);
    returnFocus = trigger;
    heading!.textContent = place.name;
    directions!.href = directionsUrl(place);
    directions!.setAttribute('aria-label', `Get directions to ${place.name} in Google Maps (opens a new tab)`);
    options.card.dataset.placeId = place.id;
    options.card.hidden = false;
    options.list.querySelectorAll<HTMLButtonElement>('button[data-place-id]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.placeId === id));
    });
    options.onSelectionChange(id);
    heading!.focus({ preventScroll: true });
  }

  function close(): void {
    const selected = selection.current();
    if (!selected) return;
    selection.clear();
    options.card.hidden = true;
    delete options.card.dataset.placeId;
    directions!.removeAttribute('href');
    options.list.querySelectorAll('button[data-place-id]').forEach((button) => button.setAttribute('aria-pressed', 'false'));
    options.onSelectionChange(null);

    const rect = returnFocus?.getBoundingClientRect();
    const triggerVisible = returnFocus?.isConnected && rect && rect.width > 0 && rect.height > 0 &&
      rect.right > 0 && rect.bottom > 0 && rect.left < window.innerWidth && rect.top < window.innerHeight;
    if (triggerVisible) {
      returnFocus!.focus({ preventScroll: true });
    } else {
      const details = options.list.closest('details');
      if (details) details.open = true;
      options.list.querySelector<HTMLButtonElement>(`button[data-place-id="${selected.id}"]`)?.focus({ preventScroll: true });
    }
    returnFocus = null;
  }

  options.list.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('button[data-place-id]');
    if (button?.dataset.placeId) select(button.dataset.placeId, button);
  }, { signal: controller.signal });
  closeButton.addEventListener('click', close, { signal: controller.signal });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && selection.current()) { event.preventDefault(); close(); }
  }, { signal: controller.signal });

  return { select, destroy: () => controller.abort() };
}
