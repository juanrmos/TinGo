import { DEFAULT_RADIUS_KM, MAX_RADIUS_KM } from '../config/discovery';
import { validRadius, withinRadius } from '../domain/radius';
import type { Place } from '../domain/places';
import type { MapAdapter } from '../map/map-adapter';
import type { bindPlaceSelection } from './place-selection';
import type { Translator } from '../i18n/messages';

interface RadiusOptions {
  readonly places: readonly Place[];
  readonly adapter: MapAdapter | undefined;
  readonly selection: ReturnType<typeof bindPlaceSelection>;
  readonly root: HTMLElement;
  readonly text: Translator;
}

export function bindRadiusDiscovery({ places, adapter, selection, root, text }: RadiusOptions) {
  const form = root.querySelector<HTMLFormElement>('#radius-form')!;
  const input = root.querySelector<HTMLInputElement>('#radius-km')!;
  const widen = root.querySelector<HTMLButtonElement>('#widen-radius')!;
  const all = root.querySelector<HTMLButtonElement>('#all-places')!;
  const error = root.querySelector<HTMLElement>('#radius-error')!;
  const results = root.querySelector<HTMLElement>('#results-status')!;
  const summary = root.querySelector<HTMLElement>('#places-summary')!;
  const controller = new AbortController();
  let radius = DEFAULT_RADIUS_KM;

  function render(): void {
    const provinceWide = !adapter || radius === MAX_RADIUS_KM;
    const visible = adapter && !provinceWide ? withinRadius(places, adapter.getCenter(), radius, MAX_RADIUS_KM) : places;
    const ids = visible.map((place) => place.id);
    const selected = selection.current();
    if (selected && !ids.includes(selected.id)) selection.clear();
    root.querySelectorAll<HTMLButtonElement>('#place-list button[data-place-id]').forEach((button) => {
      button.closest('li')!.hidden = !ids.includes(button.dataset.placeId!);
    });
    adapter?.setVisiblePlaces(ids);
    adapter?.setRadius(provinceWide ? null : radius);
    all.setAttribute('aria-pressed', String(provinceWide));
    summary.textContent = text('placesCount', { count: visible.length });
    const countText = text(visible.length === 1 ? 'countOne' : 'countOther', { count: visible.length });
    const recovery = text('recoveryWiden');
    results.textContent = provinceWide ? text('resultsAll', { countText }) :
      visible.length === 0 ? text('resultsEmpty', { recovery }) :
      text('resultsNearby', { countText, radius, recovery });
    root.querySelector<HTMLElement>('#radius-limit')!.hidden = !provinceWide;
    widen.disabled = !adapter || radius >= MAX_RADIUS_KM;
    form.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input, button').forEach((element) => { element.disabled = !adapter; });
    root.querySelector<HTMLElement>('#map-center-crosshair')!.hidden = provinceWide;
  }

  function apply(): void {
    const candidate = input.valueAsNumber;
    if (!validRadius(candidate, MAX_RADIUS_KM)) {
      error.textContent = text('radiusInvalid', { maximum: MAX_RADIUS_KM });
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    error.textContent = '';
    input.removeAttribute('aria-invalid');
    radius = candidate;
    render();
  }

  form.addEventListener('submit', (event) => { event.preventDefault(); apply(); }, { signal: controller.signal });
  widen.addEventListener('click', () => {
    input.value = String(Math.min(radius * 2, MAX_RADIUS_KM));
    apply();
  }, { signal: controller.signal });
  all.addEventListener('click', () => {
    radius = MAX_RADIUS_KM;
    input.value = String(MAX_RADIUS_KM);
    error.textContent = '';
    input.removeAttribute('aria-invalid');
    render();
    root.querySelector<HTMLDetailsElement>('.places-list')!.open = true;
  }, { signal: controller.signal });
  render();
  function refreshLanguage(): void {
    render();
    if (input.getAttribute('aria-invalid') === 'true') error.textContent = text('radiusInvalid', { maximum: MAX_RADIUS_KM });
  }
  return { refresh: render, refreshLanguage, destroy: () => controller.abort() };
}
