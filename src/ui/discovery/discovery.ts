import 'leaflet/dist/leaflet.css';
import '../../styles/discovery.css';
import source from '../../config/tile-source.json';
import { tilesEnabledForHost } from '../../map/tile-policy';
import { CatalogError, loadCatalog } from '../../infrastructure/http/load-catalog';
import { createLeafletMap } from '../../map/leaflet-adapter';
import type { MapAdapter } from '../../map/map-adapter';
import { bindPlaceSelection } from '../places/place-selection';
import { bindRadiusDiscovery } from './radius-discovery';
import { createLocaleController, isLocale } from '../../i18n/locale';
import { message, type MessageKey, type Translator } from '../../i18n/messages';
import { bindLanguageSwitch, renderPageLanguage } from '../settings/language-switch';
import { bindLocationDiscovery } from './location-discovery';
import { bindCategoryDiscovery } from './category-discovery';
import { placeName } from '../../domain/catalog/categories';
import type { Place } from '../../domain/catalog/places';
import { linkedPlace } from '../../domain/navigation/place-links';
import { bindPlaceDetails } from '../places/place-details';
import { renderPlaceButton } from '../places/place-presentation';
import { categoryIcon } from './category-icons';
import { categories as publishedCategories } from '../../config/categories';
import { bindPlaceCardPosition } from '../places/place-card-position';
import { bindMapOptions } from '../settings/map-options';
import { RESOURCE_TIMEOUT_MS } from '../../config/recovery';
import { bindAccessEntry } from '../identity/access-entry';

const root = document.querySelector<HTMLElement>('main')!;
const container = root.querySelector<HTMLElement>('#discovery-map')!;
const status = root.querySelector<HTMLElement>('#map-status')!;
const catalogStatus = root.querySelector<HTMLElement>('#catalog-status')!;
const results = root.querySelector<HTMLElement>('#results-status')!;
const list = root.querySelector<HTMLElement>('#place-list')!;
const card = root.querySelector<HTMLElement>('#place-card')!;
const retry = root.querySelector<HTMLButtonElement>('#retry-catalog')!;
const retryTiles = root.querySelector<HTMLButtonElement>('#retry-tiles')!;
const connectionStatus = root.querySelector<HTMLElement>('#connection-status')!;
const controls = root.querySelector<HTMLFieldSetElement>('#discovery-controls')!;
const controller = new AbortController();
const mapOptions = bindMapOptions(root, controller.signal);
const entry = new URLSearchParams(window.location.search);
const entryLocale = root.dataset.publicPlace ? root.dataset.pageLocale : entry.get('lang');
const language = createLocaleController(navigator.languages.length ? navigator.languages : [navigator.language],
  () => window.localStorage, isLocale(entryLocale) ? entryLocale : undefined);
const text: Translator = (key, parameters) => message(language.current(), key, parameters);
const providerFree = new URLSearchParams(window.location.search).get('tiles') === 'off';
const tilesEnabled = tilesEnabledForHost(source.deployedHosts, window.location.hostname, import.meta.env.DEV, providerFree);

let adapter: MapAdapter | undefined;
let selection: ReturnType<typeof bindPlaceSelection> | undefined;
let radius: ReturnType<typeof bindRadiusDiscovery> | undefined;
let location: ReturnType<typeof bindLocationDiscovery> | undefined;
let categories: ReturnType<typeof bindCategoryDiscovery> | undefined;
const access = bindAccessEntry(root, () => location?.pause());
let loadedPlaces: readonly Place[] = [];
let catalogState: MessageKey | null = 'catalogLoading';
let mapState: MessageKey | null = 'mapLoading';
let connectionState: MessageKey | null = navigator.onLine === false ? 'connectionOffline' : null;
let catalogRequest: AbortController | undefined;
let catalogReady = false;
let catalogFailed = false;
const cardPosition = bindPlaceCardPosition(root, card, () => {
  const place = selection?.current();
  return place ? adapter?.getPlaceAnchor(place.id) ?? null : null;
});
const details = bindPlaceDetails({ locale: language.current, chooseLocale: language.choose, text,
  onIntent: () => location?.interrupt(),
  onSelect: (id) => {
    if (selection?.current()?.id === id) return;
    const place = linkedPlace(loadedPlaces, id);
    if (!place) return;
    selection?.clear();
    radius?.revealPlace(place);
    adapter?.setCenter(place);
    selection?.select(place.id, root.querySelector<HTMLElement>('#view-place')!);
  }
});

function renderStatuses(): void {
  catalogStatus.textContent = catalogState ? text(catalogState) : '';
  status.textContent = mapState ? text(mapState) : '';
  connectionStatus.textContent = connectionState ? text(connectionState) : '';
}

function renderLanguage(): void {
  renderPageLanguage(root, language.current(), text);
  renderStatuses();
  selection?.refreshLanguage();
  radius?.refreshLanguage();
  location?.refreshLanguage();
  details.refreshLanguage();
  categories?.refreshLanguage();
  const names = new Map(loadedPlaces.map((place) => [place.id, placeName(place, language.current())]));
  list.querySelectorAll<HTMLButtonElement>('button[data-place-id]').forEach((button) => {
    const place = loadedPlaces.find((place) => place.id === button.dataset.placeId);
    if (place) renderPlaceButton(button, place, language.current());
  });
  adapter?.setPlaceNames(names);
  adapter?.setControlLabels({ zoomIn: text('zoomIn'), zoomOut: text('zoomOut') });
}

bindLanguageSwitch(root, language, controller.signal);
root.querySelector('#map-category-filters')!.addEventListener('click', () => location?.interrupt(), { signal: controller.signal });
const unsubscribeLanguage = language.subscribe(renderLanguage);
renderLanguage();

async function start(): Promise<void> {
  if (catalogRequest || catalogReady || controller.signal.aborted) return;
  const request = new AbortController();
  catalogRequest = request;
  catalogFailed = false;
  const abort = () => request.abort();
  controller.signal.addEventListener('abort', abort, { once: true });
  let deadline: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    deadline = setTimeout(() => { request.abort(); reject(new CatalogError('network')); }, RESOURCE_TIMEOUT_MS);
  });
  retry.setAttribute('aria-disabled', 'true');
  retry.setAttribute('aria-busy', 'true');
  catalogState = 'catalogLoading';
  renderStatuses();
  try {
    const places = await Promise.race([loadCatalog(request.signal, fetch, root.dataset.connected === 'true'), expired]);
    if (controller.signal.aborted || request.signal.aborted) return;
    loadedPlaces = places;
    if (root.dataset.connected === 'true') {
      const filters=root.querySelector('#map-category-filters')!;
      filters.querySelectorAll<HTMLButtonElement>('button[data-map-category]').forEach((button)=>{ if (button.dataset.mapCategory) button.remove(); });
      for (const category of publishedCategories) {
        const button=document.createElement('button');button.type='button';button.dataset.mapCategory=category.id;button.setAttribute('aria-pressed','false');
        const label=document.createElement('span');label.dataset.filterLabel='';label.textContent=category[language.current()];
        const count=document.createElement('span');count.dataset.filterCount='';count.textContent=String(places.filter((place)=>place.categoryId===category.id).length);
        button.append(categoryIcon(category.id),label,' ',count);filters.append(button);
      }
    }
    catalogState = null;
    renderStatuses();
    list.hidden = false;
    list.replaceChildren(...places.map((place) => {
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button'; button.dataset.placeId = place.id;
      button.setAttribute('aria-controls', 'place-card');
      button.setAttribute('aria-pressed', 'false');
      button.textContent = place.name;
      row.append(button);
      return row;
    }));
    controls.disabled = false;
    if (places.length === 0) {
      catalogReady = true;
      retry.hidden = true;
      catalogState = 'catalogEmpty';
      mapState = null;
      renderStatuses();
      list.hidden = true;
      controls.disabled = true;
      return;
    }
    selection = bindPlaceSelection({ places, list, card, text, locale: language.current, onSelectionChange: (id) => {
      details.selectionChanged(id);
      adapter?.setSelectedPlace(id);
      radius?.refresh();
      if (id !== null) location?.interrupt();
      root.classList.toggle('has-selection', id !== null);
      if (id !== null) mapOptions.close();
      cardPosition.refresh();
    } });
    const messages = {
      loading: 'tileLoading', ready: null,
      error: 'tileError', disabled: 'tileDisabled'
    } as const;
    try {
      adapter = createLeafletMap(container, {
        places, source, tilesEnabled,
        onTileState(state) {
          mapState = messages[state]; renderStatuses(); container.dataset.tileMode = state;
          retryTiles.hidden = state !== 'error';
        },
        onSelectPlace: selection.select,
        onViewChange: cardPosition.refresh
      });
      container.dataset.markerCount = String(places.length);
      adapter.setControlLabels({ zoomIn: text('zoomIn'), zoomOut: text('zoomOut') });
    } catch {
      mapState = 'mapFailed';
      renderStatuses();
    }
    radius = bindRadiusDiscovery({ places, adapter, selection, root, text, locale: language.current,
      onApplied: () => mapOptions.close(true) });
    const directPlace = linkedPlace(places, details.currentId() ?? entry.get('place'));
    if (directPlace) {
      adapter?.setCenter(directPlace);
      selection.select(directPlace.id, root.querySelector<HTMLElement>('#places-summary')!);
    }
    if (entry.has('place') && !directPlace) {
      catalogState = 'placeMissing';
      renderStatuses();
    }
    if (adapter) location = bindLocationDiscovery({ root, adapter, hasSelection: () => Boolean(selection?.current()), text,
      automaticEntry: !root.querySelector('#access-entry') && !root.dataset.publicPlace && !entry.has('place'),
      onOrigin: (point) => radius?.setOrigin(point) });
    categories = bindCategoryDiscovery({ root, places, text, locale: language.current,
      onOpen: () => { location?.interrupt(); mapOptions.close(); },
      onSelect: (place, trigger) => {
        location?.interrupt();
        selection?.clear();
        radius?.revealPlace(place);
        adapter?.setCenter(place);
        selection?.select(place.id, trigger);
      }
    });
    renderLanguage();
    catalogReady = true;
    if (document.activeElement === retry) root.querySelector<HTMLElement>('#places-summary')!.focus();
    retry.hidden = true;
  } catch (error) {
    if (controller.signal.aborted) return;
    catalogState = error instanceof CatalogError && error.kind === 'network' ? 'catalogNetwork' : 'catalogInvalid';
    mapState = null;
    renderStatuses();
    results.textContent = '';
    list.hidden = true;
    controls.disabled = true;
    retry.hidden = false;
    catalogFailed = true;
  } finally {
    clearTimeout(deadline);
    controller.signal.removeEventListener('abort', abort);
    if (catalogRequest === request) catalogRequest = undefined;
    retry.setAttribute('aria-disabled', 'false');
    retry.setAttribute('aria-busy', 'false');
  }
}

retry.addEventListener('click', () => { void start(); }, { signal: controller.signal });
retryTiles.addEventListener('click', () => adapter?.retryTiles(), { signal: controller.signal });
window.addEventListener('offline', () => { connectionState = 'connectionOffline'; renderStatuses(); }, { signal: controller.signal });
window.addEventListener('online', () => {
  connectionState = 'connectionRestored'; renderStatuses();
  // One retry for an unusable initial catalog; loaded sessions are left intact.
  if (catalogFailed) void start();
}, { signal: controller.signal });
void start();
if (import.meta.hot) import.meta.hot.dispose(() => {
  access.destroy(); controller.abort(); unsubscribeLanguage(); cardPosition.destroy(); details.destroy(); categories?.destroy(); location?.destroy(); radius?.destroy(); selection?.destroy(); adapter?.destroy();
});
