import { distanceKm, validCoordinates, type Coordinates } from '../domain/discovery/radius.ts';

export const LOCATION_FRESH_MS = 30_000;
export const CAMERA_DEADBAND_METERS = 5;
export interface LocationFix extends Coordinates { readonly accuracy: number; readonly timestamp: number; }
export type LocationStatus = 'idle' | 'locating' | 'located' | 'outside' | 'denied' |
  'timeout' | 'unavailable' | 'unsupported' | 'stale' | 'paused' | 'suspended';
export interface LocationView {
  readonly status: LocationStatus;
  readonly pending: boolean;
  readonly tracking: boolean;
  readonly following: boolean;
  readonly fresh: boolean;
  readonly fix: LocationFix | null;
}
export interface LocationSource {
  readonly available: boolean;
  permission(): Promise<PermissionState | 'unknown'>;
  watch(success: (point: LocationFix) => void, failure: (code: number) => void): () => void;
}
interface LocationOptions {
  readonly source: LocationSource;
  readonly contains: (point: Coordinates) => boolean;
  readonly hasSelection: () => boolean;
  readonly afterExplanation: () => Promise<void>;
  readonly onCenter: (point: Coordinates) => void;
  readonly onView: (view: LocationView) => void;
  readonly clock?: {
    now(): number;
    schedule(callback: () => void, delay: number): ReturnType<typeof setTimeout>;
    cancel(timer: ReturnType<typeof setTimeout>): void;
  };
}

export function createLocationController(options: LocationOptions) {
  const clock = options.clock ?? {
    now: () => Date.now(),
    schedule: (callback: () => void, delay: number) => setTimeout(callback, delay),
    cancel: (timer: ReturnType<typeof setTimeout>) => clearTimeout(timer)
  };
  let alive = true, entered = false, desired = false, paused = false, hidden = false;
  let entryRequested = false;
  let denied = false, interacted = false, following = true;
  let revision = 0;
  let stopWatch: (() => void) | null = null;
  let watching = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let fix: LocationFix | null = null;
  let camera: Coordinates | null = null;
  let fresh = false;
  let status: LocationStatus = 'idle';

  function show(next = status): void {
    status = next;
    if (alive) options.onView({ status, pending: status === 'locating', tracking: watching, following, fresh, fix });
  }
  function cancelFreshness(): void {
    if (timer !== undefined) clock.cancel(timer);
    timer = undefined;
  }
  function stop(): void {
    revision++;
    watching = false;
    stopWatch?.();
    stopWatch = null;
    cancelFreshness();
    fresh = false;
  }
  function center(): void {
    if (!fix || !fresh || !following || !options.contains(fix)) return;
    if (!camera || distanceKm(camera, fix) * 1000 >= CAMERA_DEADBAND_METERS) {
      camera = fix;
      options.onCenter(fix);
    }
  }
  function start(): void {
    if (!alive || watching || hidden || paused || !desired) return;
    if (!options.source.available) { show('unsupported'); return; }
    const token = ++revision;
    watching = true;
    show('locating');
    try {
      const cleanup = options.source.watch((point) => {
        if (!alive || !watching || token !== revision) return;
        const age = clock.now() - point.timestamp;
        if (!validCoordinates(point) || !Number.isFinite(point.accuracy) || point.accuracy < 0 ||
            !Number.isFinite(point.timestamp) || age < -5000 || age >= LOCATION_FRESH_MS ||
            (fix && point.timestamp <= fix.timestamp)) return;
        // Keep the actual fix and its reported uncertainty. Only the camera has a deadband.
        fix = { latitude: point.latitude, longitude: point.longitude, accuracy: point.accuracy, timestamp: point.timestamp };
        fresh = true;
        cancelFreshness();
        timer = clock.schedule(() => { fresh = false; show('stale'); }, LOCATION_FRESH_MS - Math.max(0, age));
        center();
        show(options.contains(fix) ? 'located' : 'outside');
      }, (code) => {
        if (!alive || !watching || token !== revision) return;
        fresh = false;
        cancelFreshness();
        if (code === 1) { denied = true; desired = false; stop(); fix = null; }
        show(code === 1 ? 'denied' : code === 3 ? 'timeout' : 'unavailable');
      });
      if (watching && token === revision) stopWatch = cleanup;
      else cleanup();
    } catch { stop(); show('unavailable'); }
  }
  async function enter(): Promise<void> {
    entryRequested = true;
    if (!alive || entered || hidden) return;
    entered = true;
    if (!options.source.available) { show('unsupported'); return; }
    if (denied || options.hasSelection() || interacted) return;
    const token = revision;
    let permission: PermissionState | 'unknown';
    try { permission = await options.source.permission(); } catch { permission = 'unknown'; }
    if (!alive || token !== revision || interacted || hidden || options.hasSelection()) return;
    if (permission === 'denied') { denied = true; show('denied'); return; }
    await options.afterExplanation();
    if (!alive || token !== revision || interacted || hidden || options.hasSelection()) return;
    desired = true;
    start();
  }
  return {
    enter,
    locate(): void {
      if (!alive) return;
      entered = true;
      desired = true;
      paused = false;
      denied = false;
      following = true;
      camera = null;
      if (watching) { center(); show(); }
      else start();
    },
    interrupt(): void {
      interacted = true;
      following = false;
      if (!watching) revision++;
      show();
    },
    pause(): void {
      if (!alive) return;
      paused = true;
      desired = false;
      stop();
      show('paused');
    },
    visibility(isHidden: boolean): void {
      if (!alive || hidden === isHidden) return;
      hidden = isHidden;
      if (hidden) {
        if (entryRequested && !desired && !paused && !interacted && !denied) entered = false;
        stop();
        if (desired && !paused) show('suspended');
      } else if (desired && !paused && !denied) start();
      else if (entryRequested && !entered && !paused && !interacted && !denied) void enter();
    },
    destroy(): void { alive = false; desired = false; stop(); fix = null; }
  };
}
