import { validCoordinates, type Coordinates } from '../domain/radius.ts';
import { DISCOVERY_CENTER } from '../config/discovery.ts';

export type LocationStatus = 'idle' | 'locating' | 'located' | 'outside' | 'denied' |
  'timeout' | 'unavailable' | 'unsupported' | 'interrupted' | 'selection';
export interface LocationView { readonly status: LocationStatus; readonly pending: boolean; }
export interface LocationSource {
  readonly available: boolean;
  permission(): Promise<PermissionState | 'unknown'>;
  request(success: (point: Coordinates) => void, failure: (code: number) => void): void;
}
interface LocationOptions {
  readonly source: LocationSource;
  readonly eligibleMobile: () => boolean;
  readonly contains: (point: Coordinates) => boolean;
  readonly hasSelection: () => boolean;
  readonly afterExplanation: () => Promise<void>;
  readonly onCenter: (point: Coordinates) => void;
  readonly onView: (view: LocationView) => void;
}

export function createLocationController(options: LocationOptions) {
  let alive = true;
  let entryStarted = false;
  let denied = false;
  let interacted = false;
  let intent = 0;
  let requestId = 0;
  let active: { id: number; intent: number } | null = null;

  function show(status: LocationStatus): void {
    if (alive) options.onView({ status, pending: active !== null });
  }

  function request(): void {
    if (!alive || active) return;
    if (!options.source.available) { show('unsupported'); return; }
    if (options.hasSelection()) { show('selection'); return; }
    const id = ++requestId;
    active = { id, intent };
    show('locating');

    function finish(point: Coordinates | null, error?: number): void {
      if (!alive || active?.id !== id) return;
      const superseded = active.intent !== intent || options.hasSelection();
      active = null;
      if (error === 1) denied = true;
      if (superseded) { show('interrupted'); return; }
      if (!point) {
        show(error === 1 ? 'denied' : error === 3 ? 'timeout' : 'unavailable');
      } else if (!validCoordinates(point)) {
        show('unavailable');
      } else if (options.contains(point)) {
        options.onCenter(point);
        show('located');
      } else {
        options.onCenter(DISCOVERY_CENTER);
        show('outside');
      }
    }

    try { options.source.request((point) => finish(point), (code) => finish(null, code)); }
    catch { finish(null, 2); }
  }

  async function enter(): Promise<void> {
    if (!alive || entryStarted) return;
    entryStarted = true;
    if (!options.source.available) { show('unsupported'); return; }
    if (!options.eligibleMobile() || denied || options.hasSelection() || interacted) return;
    const entryIntent = intent;
    let permission: PermissionState | 'unknown';
    try { permission = await options.source.permission(); }
    catch { permission = 'unknown'; }
    if (!alive || entryIntent !== intent || interacted || options.hasSelection()) return;
    if (permission === 'denied') { denied = true; show('denied'); return; }
    if (permission !== 'prompt' && permission !== 'granted') return;
    await options.afterExplanation();
    if (alive && entryIntent === intent && !interacted && !denied &&
        options.eligibleMobile() && !options.hasSelection()) request();
  }

  return {
    enter,
    locate(): void {
      if (!alive || active) return;
      entryStarted = true;
      intent++;
      request();
    },
    interrupt(): void {
      interacted = true;
      intent++;
      show(active ? 'interrupted' : 'idle');
    },
    destroy(): void { alive = false; intent++; active = null; }
  };
}
