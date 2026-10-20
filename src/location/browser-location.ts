import type { LocationSource } from './location-controller.ts';

export const LOCATION_OPTIONS: PositionOptions = Object.freeze({
  maximumAge: 0, timeout: 10_000, enableHighAccuracy: false
});

export function createBrowserLocation(browser: Navigator, secureContext: boolean): LocationSource {
  return {
    available: secureContext && typeof browser.geolocation?.watchPosition === 'function' &&
      typeof browser.geolocation?.clearWatch === 'function',
    async permission() {
      try {
        const state = (await browser.permissions?.query({ name: 'geolocation' }))?.state;
        return state === 'granted' || state === 'prompt' || state === 'denied' ? state : 'unknown';
      } catch { return 'unknown'; }
    },
    watch(success, failure) {
      const id = browser.geolocation.watchPosition(
        ({ coords, timestamp }) => success({ latitude: coords.latitude, longitude: coords.longitude,
          accuracy: coords.accuracy, timestamp }),
        ({ code }) => failure(code), LOCATION_OPTIONS
      );
      return () => browser.geolocation.clearWatch(id);
    }
  };
}
