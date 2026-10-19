import 'leaflet/dist/leaflet.css';
import '../styles/discovery.css';
import source from '../config/tile-source.json';
import { CatalogError, loadCatalog } from '../data/load-catalog';
import { createLeafletMap } from './leaflet-adapter';
import type { MapAdapter } from './map-adapter';
import { bindPlaceSelection } from '../ui/place-selection';
import { bindRadiusDiscovery } from '../ui/radius-discovery';

const root = document.querySelector<HTMLElement>('main')!;
const container = root.querySelector<HTMLElement>('#discovery-map')!;
const status = root.querySelector<HTMLElement>('#map-status')!;
const catalogStatus = root.querySelector<HTMLElement>('#catalog-status')!;
const results = root.querySelector<HTMLElement>('#results-status')!;
const list = root.querySelector<HTMLElement>('#place-list')!;
const card = root.querySelector<HTMLElement>('#place-card')!;
const retry = root.querySelector<HTMLButtonElement>('#retry-catalog')!;
const controls = root.querySelector<HTMLFieldSetElement>('#discovery-controls')!;
const controller = new AbortController();
const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
const providerFree = new URLSearchParams(window.location.search).get('tiles') === 'off';
const tilesEnabled = !providerFree && (!source.localDevelopmentOnly || (import.meta.env.DEV && isLoopback));

let adapter: MapAdapter | undefined;
let selection: ReturnType<typeof bindPlaceSelection> | undefined;
let radius: ReturnType<typeof bindRadiusDiscovery> | undefined;

async function start(): Promise<void> {
  retry.hidden = true;
  catalogStatus.textContent = 'Loading sample catalog…';
  try {
    const places = await loadCatalog(controller.signal);
    if (controller.signal.aborted) return;
    catalogStatus.textContent = '';
    list.hidden = false;
    controls.disabled = false;
    if (places.length === 0) {
      catalogStatus.textContent = 'The sample catalog is empty. Nearby results cannot be shown.';
      status.textContent = '';
      list.hidden = true;
      controls.disabled = true;
      return;
    }
    selection = bindPlaceSelection({ places, list, card, onSelectionChange: (id) => {
      adapter?.setSelectedPlace(id);
      root.classList.toggle('has-selection', id !== null);
    } });
    const messages = {
      loading: 'Loading basemap…', ready: '',
      error: 'Basemap tiles could not load (network or tile service). The catalog and place list remain available.',
      disabled: 'Basemap disabled. Catalog browsing remains available.'
    } as const;
    try {
      adapter = createLeafletMap(container, {
        places, source, tilesEnabled,
        onTileState(state) { status.textContent = messages[state]; container.dataset.tileMode = state; },
        onSelectPlace: selection.select,
        onCenterChange: () => radius?.refresh()
      });
      container.dataset.markerCount = String(places.length);
    } catch {
      status.textContent = 'The map could not start. All places remain available in the list; radius filtering is unavailable.';
    }
    radius = bindRadiusDiscovery({ places, adapter, selection, root });
  } catch (error) {
    if (controller.signal.aborted) return;
    catalogStatus.textContent = error instanceof CatalogError && error.kind === 'network' ?
      'The sample catalog could not be reached. Check your connection and retry.' :
      'The sample catalog is unavailable or invalid. Retry loading it.';
    status.textContent = '';
    results.textContent = '';
    list.hidden = true;
    controls.disabled = true;
    retry.hidden = false;
  }
}

retry.addEventListener('click', () => { void start(); }, { signal: controller.signal });
void start();
if (import.meta.hot) import.meta.hot.dispose(() => {
  controller.abort(); radius?.destroy(); selection?.destroy(); adapter?.destroy();
});
