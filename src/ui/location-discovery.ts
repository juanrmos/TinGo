import { createLocationController, type LocationView, type LocationStatus } from '../location/location-controller';
import { createBrowserLocation } from '../location/browser-location';
import { provinceRegion } from '../domain/region';
import type { MapAdapter } from '../map/map-adapter';
import type { MessageKey, Translator } from '../i18n/messages';

const messages: Record<LocationStatus, MessageKey | null> = {
  idle: null, locating: 'locationPending', located: 'locationLocated', outside: 'locationOutside',
  denied: 'locationDenied', timeout: 'locationTimeout', unavailable: 'locationUnavailable',
  unsupported: 'locationUnsupported', interrupted: 'locationInterrupted', selection: 'locationSelection'
};

interface LocationBindingOptions {
  readonly root: HTMLElement;
  readonly adapter: MapAdapter;
  readonly hasSelection: () => boolean;
  readonly text: Translator;
}

export function bindLocationDiscovery({ root, adapter, hasSelection, text }: LocationBindingOptions) {
  const button = root.querySelector<HTMLButtonElement>('#locate-me')!;
  const status = root.querySelector<HTMLElement>('#location-status')!;
  const map = root.querySelector<HTMLElement>('#discovery-map')!;
  const events = new AbortController();
  const source = createBrowserLocation(navigator, window.isSecureContext);
  let view: LocationView = { status: 'idle', pending: false };

  function render(): void {
    const key = messages[view.status];
    status.textContent = key ? text(key) : '';
    button.textContent = text(view.pending ? 'locationPendingButton' : 'locate');
    // Keep keyboard focus during a request; the controller ignores repeated activations.
    button.disabled = !source.available;
    button.setAttribute('aria-disabled', String(!source.available || view.pending));
    button.setAttribute('aria-busy', String(view.pending));
  }

  const location = createLocationController({
    source, contains: provinceRegion.contains, hasSelection,
    eligibleMobile: () => window.matchMedia('(pointer: coarse)').matches && window.innerWidth < 768,
    // Two animation frames allow the already-rendered explanation to paint before prompting.
    afterExplanation: () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    onCenter: (point) => adapter.setCenter(point),
    onView(next) { view = next; render(); }
  });
  const interrupt = () => location.interrupt();
  button.addEventListener('click', () => location.locate(), { signal: events.signal });
  map.addEventListener('pointerdown', interrupt, { signal: events.signal, passive: true });
  map.addEventListener('wheel', interrupt, { signal: events.signal, passive: true });
  map.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', '+', '-', '='].includes(event.key)) interrupt();
  }, { signal: events.signal });
  root.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('#all-places, #widen-radius')) interrupt();
  }, { signal: events.signal });
  root.addEventListener('input', (event) => {
    if (event.target instanceof Element && event.target.matches('#radius-km')) interrupt();
  }, { signal: events.signal });
  root.addEventListener('submit', (event) => {
    if (event.target instanceof Element && event.target.matches('#radius-form')) interrupt();
  }, { signal: events.signal });
  render();
  void location.enter();
  return { interrupt, refreshLanguage: render, destroy() { events.abort(); location.destroy(); } };
}
