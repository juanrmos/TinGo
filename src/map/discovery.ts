import 'leaflet/dist/leaflet.css';
import '../styles/discovery.css';
import { places } from '../domain/places';
import source from '../config/tile-source.json';
import { createLeafletMap } from './leaflet-adapter';

const container = document.querySelector<HTMLElement>('#discovery-map');
const status = document.querySelector<HTMLElement>('#map-status');
const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
const providerFree = new URLSearchParams(window.location.search).get('tiles') === 'off';
const tilesEnabled = !providerFree && (!source.localDevelopmentOnly || (import.meta.env.DEV && isLoopback));

if (container && status) {
  const messages = {
    loading: 'Loading map…', ready: '',
    error: 'The basemap is unavailable. The three place markers remain available.',
    disabled: 'Basemap disabled. The three place markers remain available.'
  } as const;
  try {
    const adapter = createLeafletMap(container, {
      places, source, tilesEnabled,
      onTileState(state) { status.textContent = messages[state]; container!.dataset.tileMode = state; }
    });
    container.dataset.markerCount = String(places.length);
    if (import.meta.hot) import.meta.hot.dispose(() => adapter.destroy());
  } catch {
    status.textContent = 'The map could not start. Reload this page to try again.';
  }
}
