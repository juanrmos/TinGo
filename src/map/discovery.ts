import 'leaflet/dist/leaflet.css';
import '../styles/discovery.css';
import source from '../config/tile-source.json';
import { CatalogError, loadCatalog } from '../data/load-catalog';
import { createLeafletMap } from './leaflet-adapter';
import type { MapAdapter } from './map-adapter';
import { bindPlaceSelection } from '../ui/place-selection';
import { bindRadiusDiscovery } from '../ui/radius-discovery';
import { createLocaleController } from '../i18n/locale';
import { message, type MessageKey, type Translator } from '../i18n/messages';
import { bindLanguageSwitch, renderPageLanguage } from '../ui/language-switch';
import { bindLocationDiscovery } from '../ui/location-discovery';
import { bindCategoryDiscovery } from '../ui/category-discovery';
import { placeName } from '../domain/categories';
import type { Place } from '../domain/places';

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
const language = createLocaleController(navigator.languages.length ? navigator.languages : [navigator.language], () => window.localStorage);
const text: Translator = (key, parameters) => message(language.current(), key, parameters);
const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
const providerFree = new URLSearchParams(window.location.search).get('tiles') === 'off';
const tilesEnabled = !providerFree && (!source.localDevelopmentOnly || (import.meta.env.DEV && isLoopback));

let adapter: MapAdapter | undefined;
let selection: ReturnType<typeof bindPlaceSelection> | undefined;
let radius: ReturnType<typeof bindRadiusDiscovery> | undefined;
let location: ReturnType<typeof bindLocationDiscovery> | undefined;
let categories: ReturnType<typeof bindCategoryDiscovery> | undefined;
let loadedPlaces: readonly Place[] = [];
let catalogState: MessageKey | null = 'catalogLoading';
let mapState: MessageKey | null = 'mapLoading';

function renderStatuses(): void {
  catalogStatus.textContent = catalogState ? text(catalogState) : '';
  status.textContent = mapState ? text(mapState) : '';
}

function renderLanguage(): void {
  renderPageLanguage(root, language.current(), text);
  renderStatuses();
  selection?.refreshLanguage();
  radius?.refreshLanguage();
  location?.refreshLanguage();
  categories?.refreshLanguage();
  const names = new Map(loadedPlaces.map((place) => [place.id, placeName(place, language.current())]));
  list.querySelectorAll<HTMLButtonElement>('button[data-place-id]').forEach((button) => {
    button.textContent = names.get(button.dataset.placeId!) ?? '';
  });
  adapter?.setPlaceNames(names);
  adapter?.setControlLabels({ zoomIn: text('zoomIn'), zoomOut: text('zoomOut') });
}

bindLanguageSwitch(root, language, controller.signal);
const unsubscribeLanguage = language.subscribe(renderLanguage);
renderLanguage();

async function start(): Promise<void> {
  retry.hidden = true;
  catalogState = 'catalogLoading';
  renderStatuses();
  try {
    const places = await loadCatalog(controller.signal);
    loadedPlaces = places;
    if (controller.signal.aborted) return;
    catalogState = null;
    renderStatuses();
    list.hidden = false;
    controls.disabled = false;
    if (places.length === 0) {
      catalogState = 'catalogEmpty';
      mapState = null;
      renderStatuses();
      list.hidden = true;
      controls.disabled = true;
      return;
    }
    selection = bindPlaceSelection({ places, list, card, text, locale: language.current, onSelectionChange: (id) => {
      adapter?.setSelectedPlace(id);
      if (id !== null) location?.interrupt();
      root.classList.toggle('has-selection', id !== null);
    } });
    const messages = {
      loading: 'tileLoading', ready: null,
      error: 'tileError', disabled: 'tileDisabled'
    } as const;
    try {
      adapter = createLeafletMap(container, {
        places, source, tilesEnabled,
        onTileState(state) { mapState = messages[state]; renderStatuses(); container.dataset.tileMode = state; },
        onSelectPlace: selection.select,
        onCenterChange: () => radius?.refresh()
      });
      container.dataset.markerCount = String(places.length);
      adapter.setControlLabels({ zoomIn: text('zoomIn'), zoomOut: text('zoomOut') });
    } catch {
      mapState = 'mapFailed';
      renderStatuses();
    }
    radius = bindRadiusDiscovery({ places, adapter, selection, root, text });
    if (adapter) location = bindLocationDiscovery({ root, adapter, hasSelection: () => Boolean(selection?.current()), text });
    categories = bindCategoryDiscovery({ root, places, text, locale: language.current,
      onOpen: () => location?.interrupt(),
      onSelect: (place, trigger) => {
        location?.interrupt();
        selection?.clear();
        adapter?.setCenter(place);
        selection?.select(place.id, trigger);
      }
    });
    renderLanguage();
  } catch (error) {
    if (controller.signal.aborted) return;
    catalogState = error instanceof CatalogError && error.kind === 'network' ? 'catalogNetwork' : 'catalogInvalid';
    mapState = null;
    renderStatuses();
    results.textContent = '';
    list.hidden = true;
    controls.disabled = true;
    retry.hidden = false;
  }
}

retry.addEventListener('click', () => { void start(); }, { signal: controller.signal });
void start();
if (import.meta.hot) import.meta.hot.dispose(() => {
  controller.abort(); unsubscribeLanguage(); categories?.destroy(); location?.destroy(); radius?.destroy(); selection?.destroy(); adapter?.destroy();
});
