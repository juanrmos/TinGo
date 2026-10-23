import { categories, MINIMUM_CATEGORY_PLACES } from '../../config/categories';
import { categoryPlaces, placeName, visibleCategories } from '../../domain/catalog/categories';
import type { Place } from '../../domain/catalog/places';
import type { Locale } from '../../i18n/locale';
import type { Translator } from '../../i18n/messages';
import { renderPlaceButton } from '../places/place-presentation';
import { categoryIcon } from './category-icons';

interface CategoryDiscoveryOptions {
  readonly root: HTMLElement;
  readonly places: readonly Place[];
  readonly text: Translator;
  readonly locale: () => Locale;
  readonly onOpen: () => void;
  readonly onSelect: (place: Place, trigger: HTMLElement) => void;
}

export function bindCategoryDiscovery(options: CategoryDiscoveryOptions) {
  const { root, places, text, locale } = options;
  const dialog = root.querySelector<HTMLDialogElement>('#catalog-discovery')!;
  const trigger = root.querySelector<HTMLButtonElement>('#discover-places')!;
  const categoryList = root.querySelector<HTMLUListElement>('#category-list')!;
  const placeList = root.querySelector<HTMLUListElement>('#category-places')!;
  const results = root.querySelector<HTMLElement>('#category-results')!;
  const back = root.querySelector<HTMLButtonElement>('#back-categories')!;
  const all = root.querySelector<HTMLButtonElement>('#discovery-all')!;
  const controller = new AbortController();
  // undefined = category grid; null = All places; string = selected category.
  let selectedCategory: string | null | undefined;

  function buttonItem(label: string, action: () => void, id?: string): HTMLLIElement {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    if (id) button.dataset.placeId = id;
    button.onclick = action;
    item.append(button);
    return item;
  }

  function render(): void {
    const available = visibleCategories(places, categories, MINIMUM_CATEGORY_PLACES);
    if (selectedCategory && !available.some((category) => category.id === selectedCategory)) selectedCategory = null;
    categoryList.replaceChildren();
    placeList.replaceChildren();
    const grid = selectedCategory === undefined;
    categoryList.hidden = !grid;
    placeList.hidden = grid;
    back.hidden = grid;
    all.setAttribute('aria-pressed', String(selectedCategory === null));
    root.querySelector<HTMLElement>('#category-empty')!.hidden = available.length > 0;
    if (grid) {
      results.textContent = '';
      for (const category of available) {
        const item = buttonItem(text('categoryCount', { name: category[locale()], count: category.count }), () => {
          selectedCategory = category.id;
          render();
          back.focus();
        });
        item.querySelector('button')!.prepend(categoryIcon(category.id));
        categoryList.append(item);
      }
      return;
    }
    const visible = categoryPlaces(places, selectedCategory ?? undefined);
    const category = available.find((item) => item.id === selectedCategory);
    results.textContent = text('categoryResults', { name: category ? category[locale()] : text('allPlaces'), count: visible.length });
    for (const place of visible) {
      const item = buttonItem(placeName(place, locale()), () => {
        dialog.close();
        options.onSelect(place, trigger);
      }, place.id);
      renderPlaceButton(item.querySelector('button')!, place, locale());
      placeList.append(item);
    }
  }

  trigger.addEventListener('click', () => {
    options.onOpen();
    render();
    dialog.showModal();
  }, { signal: controller.signal });
  root.querySelector('#close-discovery')!.addEventListener('click', () => dialog.close(), { signal: controller.signal });
  all.addEventListener('click', () => { selectedCategory = null; render(); }, { signal: controller.signal });
  back.addEventListener('click', () => {
    selectedCategory = undefined;
    render();
    categoryList.querySelector<HTMLButtonElement>('button')?.focus();
  }, { signal: controller.signal });
  return { refreshLanguage: render, destroy: () => { dialog.close(); controller.abort(); } };
}
