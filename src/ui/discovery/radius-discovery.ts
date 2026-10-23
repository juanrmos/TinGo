import { DEFAULT_RADIUS_KM, MAX_RADIUS_KM } from '../../config/discovery';
import { validRadius, withinRadius, type Coordinates } from '../../domain/discovery/radius';
import type { Place } from '../../domain/catalog/places';
import type { MapAdapter } from '../../map/map-adapter';
import type { bindPlaceSelection } from '../places/place-selection';
import type { Translator } from '../../i18n/messages';
import { categoryPlaces } from '../../domain/catalog/categories';
import { categories } from '../../config/categories';
import type { Locale } from '../../i18n/locale';

interface RadiusOptions {
  readonly places: readonly Place[];
  readonly adapter: MapAdapter | undefined;
  readonly selection: ReturnType<typeof bindPlaceSelection>;
  readonly root: HTMLElement;
  readonly text: Translator;
  readonly locale: () => Locale;
  readonly onApplied: () => void;
}

export function bindRadiusDiscovery({ places, adapter, selection, root, text, locale, onApplied }: RadiusOptions) {
  const form = root.querySelector<HTMLFormElement>('#radius-form')!;
  const input = root.querySelector<HTMLInputElement>('#radius-km')!;
  const widen = root.querySelector<HTMLButtonElement>('#widen-radius')!;
  const all = root.querySelector<HTMLButtonElement>('#all-places')!;
  const error = root.querySelector<HTMLElement>('#radius-error')!;
  const results = root.querySelector<HTMLElement>('#results-status')!;
  const summary = root.querySelector<HTMLElement>('#places-summary')!;
  const controller = new AbortController();
  let radius = DEFAULT_RADIUS_KM;
  let origin: Coordinates | null = null;
  let categoryId: string | undefined;
  root.querySelector<HTMLFieldSetElement>('#map-category-filters')!.disabled = false;
  root.querySelector<HTMLFieldSetElement>('#radius-controls')!.disabled = false;

  function render(): void {
    const provinceWide = !adapter || !origin || radius === MAX_RADIUS_KM;
    const nearby = origin && !provinceWide ? withinRadius(places, origin, radius, MAX_RADIUS_KM) : places;
    const visible = categoryPlaces(nearby, categoryId);
    root.querySelectorAll<HTMLButtonElement>('[data-map-category]').forEach((button) => {
      const id = button.dataset.mapCategory || undefined;
      const category = categories.find((item) => item.id === id);
      button.querySelector('[data-filter-label]')!.textContent = category?.[locale()] ?? (locale() === 'es' ? 'Todos' : 'All');
      button.querySelector('[data-filter-count]')!.textContent = String(categoryPlaces(nearby, id).length);
      button.setAttribute('aria-pressed', String(id === categoryId));
    });
    const ids = visible.map((place) => place.id);
    const selected = selection.current();
    const outsideResults = Boolean(selected && !ids.includes(selected.id));
    const selectionStatus = root.querySelector<HTMLElement>('#place-filter-status')!;
    selectionStatus.hidden = !outsideResults;
    const selectionText = outsideResults ? text('selectionOutsideResults') : '';
    if (selectionStatus.textContent !== selectionText) selectionStatus.textContent = selectionText;
    root.querySelectorAll<HTMLButtonElement>('#place-list button[data-place-id]').forEach((button) => {
      button.closest('li')!.hidden = !ids.includes(button.dataset.placeId!);
    });
    adapter?.setVisiblePlaces(selected && outsideResults ? [...ids, selected.id] : ids);
    adapter?.setRadius(provinceWide ? null : radius, origin);
    all.setAttribute('aria-pressed', String(provinceWide));
    summary.textContent = text('placesCount', { count: visible.length });
    const countText = text(visible.length === 1 ? 'countOne' : 'countOther', { count: visible.length });
    const recovery = text('recoveryWiden');
    let resultText = provinceWide ? text('resultsAll', { countText }) :
      visible.length === 0 ? text('resultsEmpty', { recovery }) :
      text('resultsNearby', { countText, radius, recovery });
    const category = categories.find((item) => item.id === categoryId);
    if (category) resultText = `${category[locale()]}: ${resultText}`;
    if (results.textContent !== resultText) results.textContent = resultText;
    root.querySelector<HTMLElement>('#radius-limit')!.hidden = !provinceWide;
    widen.disabled = !adapter || radius >= MAX_RADIUS_KM;
    form.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input, button').forEach((element) => { element.disabled = !adapter; });
    root.querySelector<HTMLElement>('#location-radius-help')!.hidden = Boolean(origin);
  }
  root.querySelector('#map-category-filters')!.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-map-category]');
    if (!button) return;
    categoryId = button.dataset.mapCategory || undefined;
    const selected = selection.current();
    if (selected && categoryId && selected.categoryId !== categoryId) selection.clear();
    render();
  }, { signal: controller.signal });

  function apply(): void {
    const candidate = input.valueAsNumber;
    if (!validRadius(candidate, MAX_RADIUS_KM)) {
      root.querySelector<HTMLDetailsElement>('#map-options')!.open = true;
      error.textContent = text('radiusInvalid', { maximum: MAX_RADIUS_KM });
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    error.textContent = '';
    input.removeAttribute('aria-invalid');
    radius = candidate;
    render();
    onApplied();
  }

  form.addEventListener('submit', (event) => { event.preventDefault(); apply(); }, { signal: controller.signal });
  widen.addEventListener('click', () => {
    input.value = String(Math.min(radius * 2, MAX_RADIUS_KM));
    apply();
  }, { signal: controller.signal });
  all.addEventListener('click', () => {
    categoryId = undefined;
    radius = MAX_RADIUS_KM;
    input.value = String(MAX_RADIUS_KM);
    error.textContent = '';
    input.removeAttribute('aria-invalid');
    render();
    root.querySelector<HTMLDetailsElement>('.places-list')!.open = true;
    onApplied();
  }, { signal: controller.signal });
  render();
  function refreshLanguage(): void {
    render();
    if (input.getAttribute('aria-invalid') === 'true') error.textContent = text('radiusInvalid', { maximum: MAX_RADIUS_KM });
  }
  return { refresh: render, refreshLanguage,
    setOrigin(point: Coordinates | null) { if (origin !== point) { origin = point; render(); } },
    revealPlace(place: Place) { if (categoryId && categoryId !== place.categoryId) { categoryId = undefined; render(); } },
    destroy: () => controller.abort() };
}
