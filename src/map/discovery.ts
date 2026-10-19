import 'leaflet/dist/leaflet.css';
import '../styles/discovery.css';
import { places } from '../domain/places';
import source from '../config/tile-source.json';
import { createLeafletMap } from './leaflet-adapter';
import type { MapAdapter } from './map-adapter';
import { bindPlaceSelection } from '../ui/place-selection';

const container = document.querySelector<HTMLElement>('#discovery-map');
const status = document.querySelector<HTMLElement>('#map-status');
const list = document.querySelector<HTMLElement>('#place-list');
const card = document.querySelector<HTMLElement>('#place-card');
const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
const providerFree = new URLSearchParams(window.location.search).get('tiles') === 'off';
const tilesEnabled = !providerFree && (!source.localDevelopmentOnly || (import.meta.env.DEV && isLoopback));

if (container && status && list && card) {
  let adapter: MapAdapter | undefined;
  const selection = bindPlaceSelection({
    places, list, card,
    onSelectionChange: (id) => adapter?.setSelectedPlace(id)
  });
  const messages = {
    loading: 'Loading map…', ready: '',
    error: 'The basemap is unavailable. The three place markers remain available.',
    disabled: 'Basemap disabled. The three place markers remain available.'
  } as const;
  try {
    adapter = createLeafletMap(container, {
      places, source, tilesEnabled,
      onTileState(state) { status.textContent = messages[state]; container!.dataset.tileMode = state; },
      onSelectPlace: selection.select
    });
    container.dataset.markerCount = String(places.length);
  } catch {
    status.textContent = 'The map could not start. You can still select places from the list.';
  }
  if (import.meta.hot) import.meta.hot.dispose(() => { selection.destroy(); adapter?.destroy(); });
}
