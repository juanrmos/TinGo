import { createLocationController, LOCATION_FRESH_MS, type LocationView, type LocationStatus } from '../../location/location-controller';
import { createBrowserLocation } from '../../location/browser-location';
import { provinceRegion } from '../../data/province-region';
import type { MapAdapter } from '../../map/map-adapter';
import type { MessageKey, Translator } from '../../i18n/messages';
import type { Coordinates } from '../../domain/discovery/radius';

const messages: Record<LocationStatus, MessageKey | null> = {
  idle: null, locating: 'locationPending', located: 'locationLocated', outside: 'locationOutside',
  denied: 'locationDenied', timeout: 'locationTimeout', unavailable: 'locationUnavailable',
  unsupported: 'locationUnsupported', stale: 'locationStale', paused: 'locationPaused', suspended: 'locationSuspended'
};

interface LocationBindingOptions {
  readonly root: HTMLElement;
  readonly adapter: MapAdapter;
  readonly hasSelection: () => boolean;
  readonly text: Translator;
  readonly automaticEntry?: boolean;
  readonly onOrigin: (point: Coordinates | null) => void;
}

export function bindLocationDiscovery({ root, adapter, hasSelection, text, automaticEntry = true, onOrigin }: LocationBindingOptions) {
  const button = root.querySelector<HTMLButtonElement>('#locate-me')!;
  const status = root.querySelector<HTMLElement>('#location-status')!;
  const explanation = root.querySelector<HTMLElement>('#location-help')!;
  const map = root.querySelector<HTMLElement>('#discovery-map')!;
  const pause = root.querySelector<HTMLButtonElement>('#pause-location')!;
  const events = new AbortController();
  const source = createBrowserLocation(navigator, window.isSecureContext);
  let view: LocationView = { status: 'idle', pending: false, tracking: false, following: false, fresh: false, fix: null };
  let showExplanation = true;
  let manualRevision = 0;
  const afterExplanation = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

  function render(): void {
    const key = messages[view.status];
    const feedback = view.status === 'located' && !view.following ? text('locationBrowsing') : key ? text(key) : '';
    if (status.textContent !== feedback) status.textContent = feedback;
    explanation.hidden = !showExplanation;
    button.textContent = text(view.pending ? 'locationPendingButton' : 'locate');
    // Keep focus and allow follow intent to be restored without a duplicate watch.
    button.disabled = !source.available;
    button.setAttribute('aria-disabled', String(!source.available));
    button.setAttribute('aria-busy', String(view.pending));
    pause.hidden = !view.tracking && view.status !== 'paused' && view.status !== 'suspended';
    pause.textContent = text(view.status === 'paused' ? 'resumeLocation' : 'pauseLocation');
    const fresh = view.fresh && view.fix !== null && Date.now() - view.fix.timestamp < LOCATION_FRESH_MS;
    adapter.setUserLocation(view.fix, fresh, text(fresh ? 'yourLocation' : 'lastKnownLocation',
      { accuracy: view.fix ? Math.ceil(view.fix.accuracy) : 0 }));
    onOrigin(fresh && view.fix && provinceRegion.contains(view.fix) ? view.fix : null);
  }

  const location = createLocationController({
    source, contains: provinceRegion.contains, hasSelection,
    // Two animation frames allow the already-rendered explanation to paint before prompting.
    afterExplanation,
    onCenter: (point) => adapter.setCenter(point),
    onView(next) {
      view = next;
      if (next.status !== 'idle' && next.status !== 'locating') showExplanation = false;
      render();
    }
  });
  const interrupt = () => { manualRevision++; location.interrupt(); };
  button.addEventListener('click', async () => {
    const revision = ++manualRevision;
    showExplanation = true;
    render();
    await afterExplanation();
    if (revision === manualRevision && !events.signal.aborted) location.locate();
  }, { signal: events.signal });
  pause.addEventListener('click', () => {
    manualRevision++;
    if (view.status === 'paused') button.click();
    else location.pause();
  }, { signal: events.signal });
  const visibility = () => { manualRevision++; location.visibility(document.hidden); };
  document.addEventListener('visibilitychange', visibility, { signal: events.signal });
  // pagehide also runs for back/forward-cache navigation; pageshow resumes only an active session.
  window.addEventListener('pagehide', () => location.visibility(true), { signal: events.signal });
  window.addEventListener('pageshow', () => location.visibility(document.hidden), { signal: events.signal });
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
  location.visibility(document.hidden);
  if (automaticEntry) void location.enter();
  return { interrupt, pause() { manualRevision++; location.pause(); }, refreshLanguage: render, destroy() { events.abort(); location.destroy(); } };
}
