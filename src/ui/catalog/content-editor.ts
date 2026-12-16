import type { CategorySnapshot, PlaceSnapshot } from '../../application/catalog/content-service';
import type { CatalogWorkspace } from '../../application/catalog/workspace-service';
import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { Confirmations } from '../feedback/confirm-dialog';
import type { WorkspaceMessageKey, WorkspaceMessageParameters } from '../../i18n/workspace-messages';
import { chargingUnitMessage, priceKindMessage } from '../../i18n/workspace-labels';
import { placeReadiness, placeRecommendations, type PlaceStep } from './place-readiness';
import { isPlaceKind, kindProfile, kindSummaryMessage, matchingCategoryForKind, type PlaceKind } from './place-kinds';
import { createCoordinateMapPicker, parseCoordinatePair } from './coordinate-map-picker';
import { createFieldHelpers, type Choice, type Row } from './editor-fields';
import {
  COORD_KEY_RE,
  CURRENCY_AMOUNT_PATTERN,
  CURRENCY_KEY_RE,
  DIGIT_KEY_RE,
  E164_PHONE_PATTERN,
  PHONE_KEY_RE,
  isControlOrShortcutKey,
  normalizeCurrencyAmount,
  normalizePhoneNumber,
  normalizePositiveInteger,
  roundCoordinate,
  sanitizeCoordinateInput,
  sanitizeCurrencyAmountInput,
  sanitizePhoneInput,
  sanitizePositiveIntegerInput,
  todayDate
} from './place-inputs';

// An option is either stored data shown verbatim or a message that follows the interface language.
type CompactPrefix = 'workspaceEditorImage' | 'workspaceEditorSource' | 'workspaceEditorContact' | 'workspaceEditorMenuSection' | 'workspaceEditorItem' | 'workspaceEditorFeature';
type CollectionPrefix = 'workspaceEditorImage' | 'workspaceEditorSource' | 'workspaceEditorContact' | 'workspaceEditorMenuSection' | 'workspaceEditorItem' | 'workspaceEditorPrice' | 'workspaceEditorFeature';
export class ContentEditorError extends Error {
  readonly key: WorkspaceMessageKey;
  constructor(key: WorkspaceMessageKey) { super(key); this.key = key; }
}
const message = (id: string, key: WorkspaceMessageKey): Choice => ({ id, key });
// Check dates start as today in the operator's calendar; a date that is wrong is easier to correct than one that is empty.
const today = todayDate;

// A place is edited in steps; each editor section belongs to one step and the last step lists what is still missing.
type StepId = PlaceStep | 'review';
const stepOrder: StepId[] = ['basic', 'visitor', 'media', 'details', 'review'];
const stepMessage: Record<StepId, WorkspaceMessageKey> = {
  basic: 'workspaceEditorStepBasic', visitor: 'workspaceEditorStepVisitor', media: 'workspaceEditorStepMedia', details: 'workspaceEditorStepDetails', review: 'workspaceEditorStepReview'
};
const sectionStep: Record<string, PlaceStep> = { basic: 'basic', visitor: 'visitor', images: 'media', sources: 'media', contacts: 'details', menu: 'details', items: 'details', lodging: 'details', features: 'details' };

// Edit a cloned, complete snapshot. Fields without a control remain intact;
// related translations/quotes are removed only by an explicit Remove action.
// An optional slot (the source registration form) is shown inside the sources section and returned to its place afterwards.
export function renderContentEditor(form: HTMLFormElement, language: WorkspaceLanguage, confirm: Confirmations, kind: 'category' | 'place', snapshot: CategorySnapshot | PlaceSnapshot,
  catalog: CatalogWorkspace, readonly: boolean, notify: () => void, slot?: HTMLElement) {
  const state = structuredClone(snapshot) as unknown as Record<string, unknown>;
  const changed = () => { if (editing) return; notify(); refreshReview(); };
  let tipList: HTMLElement | undefined, tipTitle: HTMLElement | undefined;
  let step: StepId = 'basic', reviewList: HTMLElement | undefined, previousButton: HTMLButtonElement | undefined, nextButton: HTMLButtonElement | undefined, revealInvalid = false;
  const stepButtons = new Map<StepId, HTMLButtonElement>(), badges = new Map<StepId, { badge: HTMLElement; count: HTMLElement; text: HTMLElement }>();
  const home = slot?.parentNode ? { parent: slot.parentNode, next: slot.nextSibling } : null;
  const restoreSlot = () => { if (slot && home && slot.parentNode !== home.parent) home.parent.insertBefore(slot, home.next?.parentNode === home.parent ? home.next : null); };
  const rows = (key: string): Row[] => (state[key] ??= []) as Row[];
  // A place with no reference yet starts with the latest registered source and today's date; the server still requires one.
  if (kind === 'place' && !readonly && !rows('place_sources').length && catalog.sources.length) {
    rows('place_sources').push({ source_id: catalog.sources[catalog.sources.length - 1].id, checked_on: today(), display_order: 0 });
  }
  const translations = (key: string, locale: string, foreign?: string, id?: string): Row => {
    const list = rows(key), found = list.find((r) => r.locale === locale && (!foreign || r[foreign] === id));
    if (found) return found;
    const row: Row = { locale, ...(foreign ? { [foreign]: id } : {}) }; list.push(row); return row;
  };
  const name = (key: string, foreign: string, id: unknown, field = 'name') => String(rows(key).find((r) => r[foreign] === id && r.locale === 'es')?.[field] ?? '');
  let references: (() => void)[] = [];
  let mapPickers: ReturnType<typeof createCoordinateMapPicker>[] = [];
  let renderEvents: AbortController | undefined;
  const rowKeys = new WeakMap<Row, string>();
  const rowKey = (row: Row) => { if (!rowKeys.has(row)) rowKeys.set(row, crypto.randomUUID()); return rowKeys.get(row)!; };
  const { attachQuickButton, field, rowGrid, textFields, setChoice, chip } = createFieldHelpers({
    readonly,
    language,
    changed,
    translations,
    addReference: (refresh) => references.push(refresh),
    refreshReferences: () => references.forEach((refresh) => refresh())
  });
  // The active step already limits what is shown, so a section is a fixed heading, not a toggle: it is always open.
  function section(id: string, title: WorkspaceMessageKey, parameters?: WorkspaceMessageParameters) {
    const detail = document.createElement('details'), heading = document.createElement('summary');
    language.set(heading, title, parameters); heading.tabIndex = -1;
    heading.addEventListener('click', (event) => event.preventDefault());
    detail.dataset.section = id; detail.dataset.step = sectionStep[id]; detail.hidden = sectionStep[id] !== step; detail.open = true;
    detail.append(heading); form.append(detail); return detail;
  }
  function erase(table: string, foreign: string, id: unknown) { state[table] = rows(table).filter((r) => r[foreign] !== id); }
  function collection(parent: HTMLElement, table: string, prefix: CollectionPrefix, create: () => Row, draw: (box: HTMLElement, row: Row, index: number) => void,
    remove?: (row: Row) => void, include: (row: Row) => boolean = () => true) {
    rows(table).filter(include).forEach((row, index) => {
      const box = document.createElement('fieldset'), legend = document.createElement('legend');
      box.dataset.editorRow = rowKey(row);
      language.set(legend, `${prefix}Legend`, { number: index + 1 }); box.append(legend); draw(box, row, index);
      if (!readonly) {
        const button = document.createElement('button'); button.type = 'button'; language.set(button, `${prefix}Remove`);
        button.addEventListener('click', () => {
          void confirm.ask({ message: `${prefix}RemoveConfirm`, tone: 'danger' }).then((accepted) => {
            if (!accepted) return;
            remove?.(row); state[table] = rows(table).filter((r) => r !== row); changed(); redrawView();
          });
        }); box.append(button);
      }
      parent.append(box);
    });
    if (!readonly) {
      const add = document.createElement('button'); add.type = 'button'; language.set(add, `${prefix}Add`);
      add.addEventListener('click', () => {
        const row = create(); rows(table).push(row); changed(); redrawView();
        (modal ?? form).querySelector<HTMLElement>(`[data-editor-row="${rowKey(row)}"] input, [data-editor-row="${rowKey(row)}"] select`)?.focus();
      }); parent.append(add);
    }
  }
  // Images and sources are long records, so the page lists them compactly and each one is added or edited in its own dialog.
  // The dialog edits the live state and an untouched copy restores it on cancel; notifications wait until the dialog is confirmed.
  let modalRedraw: (() => void) | undefined;
  const redrawView = () => (modalRedraw ? modalRedraw() : render());
  let editing = false, modal: HTMLDialogElement | undefined, activeSource: { row: Row } | null = null, activeMedia: { row: Row } | null = null;
  const showsSources = () => !readonly && kind === 'place' && (step === 'media' || Boolean(activeSource));
  const syncSlotVisibility = () => { if (slot) slot.hidden = !showsSources(); };
  function openItemDialog(title: WorkspaceMessageKey, row: Row, snapshot: unknown, draw: (box: HTMLElement, row: Row, redraw: () => void) => void, withSlot: boolean, opener: HTMLElement) {
    editing = true;
    const dialog = document.createElement('dialog'), heading = document.createElement('h3'), fields = document.createElement('div'), actions = document.createElement('div');
    const cancel = document.createElement('button'), done = document.createElement('button'), outer = references, openerKey = opener.dataset.opener!;
    dialog.className = 'content-dialog content-item-dialog workspace-dialog'; heading.tabIndex = -1; language.set(heading, title);
    actions.className = 'content-dialog-actions workspace-dialog-actions'; cancel.type = 'button'; done.type = 'button'; done.className = 'content-primary';
    language.set(cancel, 'workspacePlacesCategoryDialogCancel'); language.set(done, 'workspaceEditorDialogDone');
    const redraw = () => { references = []; fields.replaceChildren(); draw(fields, row, redraw); syncSlotVisibility(); };
    modalRedraw = redraw;
    function finish(commit: boolean) {
      if (commit && !readonly) for (const control of fields.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea')) if (!control.reportValidity()) return;
      if (!commit) { for (const key of Object.keys(state)) delete state[key]; Object.assign(state, structuredClone(snapshot)); }
      restoreSlot(); editing = false; activeSource = null; activeMedia = null; modalRedraw = undefined; references = outer; modal = undefined; dialog.close(); dialog.remove();
      if (commit && !readonly) changed();
      render();
      form.querySelector<HTMLElement>(`[data-opener="${openerKey}"]`)?.focus();
    }
    cancel.addEventListener('click', () => finish(false)); done.addEventListener('click', () => finish(true));
    dialog.addEventListener('cancel', (event) => { event.preventDefault(); finish(false); });
    if (!readonly) actions.append(cancel);
    actions.append(done);
    dialog.append(heading, fields);
    // With no source registered yet, registering one is the first thing to do, so it comes before the choice.
    if (withSlot && slot && !readonly) { if (catalog.sources.length) dialog.append(slot); else dialog.insertBefore(slot, fields); }
    dialog.append(actions);
    (form.parentElement ?? document.body).append(dialog); modal = dialog; redraw(); dialog.showModal();
  }
  function compactList(parent: HTMLElement, table: string, prefix: CompactPrefix, editKey: WorkspaceMessageKey, create: () => Row, describe: (line: HTMLElement, row: Row, index: number) => void,
    draw: (box: HTMLElement, row: Row, redraw: () => void) => void, remove?: (row: Row) => void, withSlot = false) {
    const list = document.createElement('ul'); list.className = 'content-compact';
    const addKey = `${prefix}Add` as WorkspaceMessageKey;
    rows(table).forEach((row, position) => {
      const item = document.createElement('li'), line = document.createElement('span'), edit = document.createElement('button'), id = rowKey(row);
      item.className = 'content-compact-row'; line.className = 'content-compact-text'; line.id = 'content-compact-' + id; describe(line, row, position);
      edit.type = 'button'; edit.dataset.opener = id; language.set(edit, readonly ? 'workspaceEditorItemView' : 'workspaceEditorItemEdit'); edit.setAttribute('aria-describedby', line.id);
      edit.addEventListener('click', () => openItemDialog(editKey, row, structuredClone(state), draw, withSlot, edit));
      item.append(line, edit);
      if (!readonly) {
        const drop = document.createElement('button'); drop.type = 'button'; language.set(drop, `${prefix}Remove`); drop.setAttribute('aria-describedby', line.id);
        drop.addEventListener('click', () => {
          void confirm.ask({ message: `${prefix}RemoveConfirm`, tone: 'danger' }).then((accepted) => {
            if (!accepted) return;
            remove?.(row); state[table] = rows(table).filter((r) => r !== row); changed(); render();
          });
        });
        item.append(drop);
      }
      list.append(item);
    });
    parent.append(list);
    if (!readonly) {
      const add = document.createElement('button'); add.type = 'button'; add.dataset.opener = prefix + '-add'; language.set(add, addKey);
      add.addEventListener('click', () => { const snapshot = structuredClone(state), row = create(); rows(table).push(row); openItemDialog(addKey, row, snapshot, draw, withSlot, add); });
      parent.append(add);
    }
  }
  const options = (key: 'categories' | 'businesses' | 'media' | 'sources'): Choice[] => catalog[key].map((r): Choice => {
    const id = 'entityId' in r ? r.entityId : r.id;
    if ('name' in r) return r.name ? { id, label: r.name } : message(id, 'workspacePlacesNewCategory');
    if ('credit' in r) return r.awaitingRights ? { id, key: 'workspaceEditorMediaAwaiting', parameters: { credit: r.credit } } : { id, label: r.credit };
    return { id, label: r.title };
  });
  const sourceOptions = () => options('sources');
  const itemKindChoices: Choice[] = [message('room', 'workspaceEditorItemRoom'), message('dish', 'workspaceEditorItemDish'), message('admission', 'workspaceEditorItemAdmission'), message('other', 'workspaceEditorItemOther')];
  const itemsTitle = (kind: unknown): WorkspaceMessageKey => kind === 'lodging' ? 'workspaceEditorItemsSectionLodging' : kind === 'restaurant' ? 'workspaceEditorItemsSectionRestaurant'
    : kind === 'attraction' ? 'workspaceEditorItemsSectionAttraction' : 'workspaceEditorItemsSection';
  const choices = (pairs: [string, WorkspaceMessageKey][]) => () => pairs.map(([id, key]) => message(id, key));
  const priceKinds = choices(['exact', 'from', 'range', 'on_request', 'unknown'].map((id) => [id, priceKindMessage[id]]));
  const chargingUnits = choices(['person', 'night', 'room_night', 'visit', 'dish', 'other'].map((id) => [id, chargingUnitMessage[id]]));
  // Common services are offered as a checklist; a checked one is stored as an ordinary feature in both languages.
  function suggestionGroup(parent: HTMLElement, suggestions: { id: string; es: string; en: string }[]) {
    if (!suggestions.length) return;
    const group = document.createElement('fieldset'), legend = document.createElement('legend');
    group.className = 'content-suggestions'; language.set(legend, 'workspaceEditorSuggestedFeatures'); group.append(legend);
    const featureOf = (es: string) => rows('place_features').find((f) => name('place_feature_translations', 'feature_id', f.id, 'description').toLowerCase() === es.toLowerCase());
    for (const suggestion of suggestions) {
      const label = document.createElement('label'), box = document.createElement('input'), text = document.createElement('span');
      box.type = 'checkbox'; box.checked = Boolean(featureOf(suggestion.es)); box.disabled = readonly; box.dataset.suggestion = suggestion.id; text.textContent = suggestion.es;
      text.lang = 'es'; label.className = 'content-suggestion'; label.append(box, text);
      box.addEventListener('change', () => {
        const existing = featureOf(suggestion.es);
        if (box.checked && !existing) {
          const id = crypto.randomUUID();
          rows('place_features').push({ id, display_order: rows('place_features').length });
          rows('place_feature_translations').push({ feature_id: id, locale: 'es', description: suggestion.es }, { feature_id: id, locale: 'en', description: suggestion.en });
        } else if (!box.checked && existing) {
          erase('place_feature_translations', 'feature_id', existing.id); state.place_features = rows('place_features').filter((f) => f !== existing);
        }
        changed(); render();
        form.querySelector<HTMLElement>(`[data-suggestion="${suggestion.id}"]`)?.focus();
      });
      group.append(label);
    }
    parent.append(group);
  }
  function render() {
    renderEvents?.abort(); renderEvents = new AbortController();
    mapPickers.forEach((picker) => picker.destroy()); mapPickers = [];
    restoreSlot(); form.replaceChildren(); references = []; stepButtons.clear(); badges.clear(); reviewList = undefined; tipList = undefined; tipTitle = undefined;
    if (kind === 'category') {
      const iconRow = state as Row;
      field(form, iconRow, 'icon_key', 'workspaceEditorCategorySymbol', 'text', choices([
        ['nature', 'workspaceEditorIconNature'], ['bed', 'workspaceEditorIconLodging'], ['pin', 'workspaceEditorIconPlace']
      ]), true);
      textFields(form, 'translations', [['name', 'workspaceEditorCategoryName']]); return;
    }
    const root = state.root as Row;
    const basic = section('basic', 'workspaceEditorBasicSection');
    // Related fields share a titled group, like the Spanish and English groups of the information step.
    const group = (title: WorkspaceMessageKey) => {
      const box = document.createElement('fieldset'), legend = document.createElement('legend');
      language.set(legend, title); box.append(legend); basic.append(box); return box;
    };
    const place = group('workspaceEditorGroupPlace');
    const chosenKind: PlaceKind = isPlaceKind(root.kind) ? root.kind : 'other';
    const kindBanner = document.createElement('p');
    kindBanner.className = 'content-kind-banner';
    language.set(kindBanner, kindSummaryMessage[chosenKind]);
    place.append(kindBanner);

    const placeRow = rowGrid(place, 2);
    const type = field(placeRow, root, 'kind', 'workspaceEditorPlaceType', 'text', choices([
      ['attraction', 'workspaceEditorKindAttraction'], ['lodging', 'workspaceEditorKindLodging'], ['restaurant', 'workspaceEditorKindRestaurant'], ['other', 'workspaceEditorKindOther']
    ]), true);
    let shownKind = String(root.kind ?? '');
    type.addEventListener('change', () => {
      const nextKind: PlaceKind = isPlaceKind(root.kind) ? root.kind : 'other';
      const apply = () => {
        const previousAuto = isPlaceKind(shownKind) ? matchingCategoryForKind(catalog.categories, shownKind) : '';
        const nextAuto = matchingCategoryForKind(catalog.categories, nextKind);
        if (nextAuto && (!root.category_id || root.category_id === previousAuto)) root.category_id = nextAuto;
        if (root.kind !== 'attraction') root.admission_mode = null;
        render();
      };
      const filled = (r: Row) => Object.entries(r).some(([k, v]) => k !== 'locale' && v !== null && v !== undefined && v !== '');
      const kindData = rows('price_items').length > 0 || rows('menu_sections').length > 0 || rows('lodging_details').some(filled) || rows('lodging_translations').some(filled);
      if (!kindData) { apply(); return; }
      // Rooms, dishes, menu sections and stay details belong to one kind, so they leave with it.
      void confirm.ask({ message: 'workspaceEditorKindChangeConfirm', tone: 'danger' }).then((accepted) => {
        if (!accepted) { root.kind = shownKind; (type as HTMLSelectElement).value = shownKind; return; }
        for (const key of ['price_items', 'price_quotes', 'price_item_translations', 'price_quote_translations', 'menu_sections', 'menu_section_translations', 'lodging_details', 'lodging_translations']) state[key] = [];
        apply(); changed();
      });
    });
    field(placeRow, root, 'category_id', 'workspaceEditorCategory', 'text', () => options('categories'), true);
    const businessCtrl = field(place, root, 'business_id', 'workspaceEditorBusiness', 'text', () => options('businesses')) as HTMLSelectElement;
    const map = group('workspaceEditorGroupMap');
    const addressCtrl = field(map, root, 'address', 'workspaceEditorAddress') as HTMLInputElement;
    addressCtrl.maxLength = 240;
    language.attribute(addressCtrl, 'placeholder', 'workspaceEditorPlaceholderAddress');
    const businessAddressHint = document.createElement('p');
    businessAddressHint.className = 'content-field-hint';
    language.set(businessAddressHint, 'workspaceEditorBusinessAddressHint');
    addressCtrl.parentElement?.append(businessAddressHint);
    const syncBusinessAddress = () => {
      const hasBusiness = Boolean(root.business_id);
      const hasAccess = Boolean(String(translations('place_translations', 'es').access_text ?? '').trim());
      const missingAddress = !String(root.address ?? '').trim();
      const needed = hasBusiness && !hasAccess;
      addressCtrl.required = needed;
      businessAddressHint.hidden = !(needed && missingAddress);
    };
    addressCtrl.addEventListener('blur', () => {
      if (readonly) return;
      const trimmed = addressCtrl.value.trim();
      if (trimmed !== addressCtrl.value) { addressCtrl.value = trimmed; root.address = trimmed || null; changed(); }
      syncBusinessAddress();
    });
    businessCtrl.addEventListener('change', syncBusinessAddress);
    form.addEventListener('input', syncBusinessAddress, { signal: renderEvents?.signal });
    syncBusinessAddress();
    const mainCoordsRow = rowGrid(map, 2);
    const latInput = field(mainCoordsRow, root, 'latitude', 'workspaceEditorLatitude', 'number', undefined, true) as HTMLInputElement;
    const lngInput = field(mainCoordsRow, root, 'longitude', 'workspaceEditorLongitude', 'number', undefined, true) as HTMLInputElement;
    const entrance = group('workspaceEditorGroupEntrance');
    const arrivalCoordsRow = rowGrid(entrance, 2);
    const arrLatInput = field(arrivalCoordsRow, root, 'arrival_latitude', 'workspaceEditorArrivalLatitude', 'number') as HTMLInputElement;
    const arrLngInput = field(arrivalCoordsRow, root, 'arrival_longitude', 'workspaceEditorArrivalLongitude', 'number') as HTMLInputElement;
    const coordInputs: [HTMLInputElement, 'latitude' | 'longitude' | 'arrival_latitude' | 'arrival_longitude', boolean][] = [
      [latInput, 'latitude', true],
      [lngInput, 'longitude', false],
      [arrLatInput, 'arrival_latitude', true],
      [arrLngInput, 'arrival_longitude', false]
    ];
    for (const [el, , isLat] of coordInputs) {
      el.inputMode = 'decimal';
      el.min = isLat ? '-90' : '-180';
      el.max = isLat ? '90' : '180';
      language.attribute(el, 'placeholder', isLat ? 'workspaceEditorPlaceholderLatitude' : 'workspaceEditorPlaceholderLongitude');
      el.addEventListener('keydown', (event) => {
        if (!isControlOrShortcutKey(event) && !COORD_KEY_RE.test(event.key)) event.preventDefault();
      });
    }
    const numOrNull = (val: unknown) => typeof val === 'number' && Number.isFinite(val) ? val : (val !== null && val !== undefined && val !== '' && Number.isFinite(Number(val)) ? Number(val) : null);
    let entranceMap: ReturnType<typeof createCoordinateMapPicker> | undefined;
    let syncArrivalPair = () => {};
    const mainMap = createCoordinateMapPicker(map, language, {
      readonly,
      pinVariant: 'primary',
      getPoint: () => ({ latitude: numOrNull(root.latitude), longitude: numOrNull(root.longitude) }),
      setPoint: (latitude, longitude) => {
        root.latitude = latitude; root.longitude = longitude;
        latInput.value = String(latitude); lngInput.value = String(longitude);
        entranceMap?.sync(false);
        changed();
      }
    });
    entranceMap = createCoordinateMapPicker(entrance, language, {
      readonly,
      pinVariant: 'entrance',
      getPoint: () => ({ latitude: numOrNull(root.arrival_latitude), longitude: numOrNull(root.arrival_longitude) }),
      getReferencePoint: () => ({ latitude: numOrNull(root.latitude), longitude: numOrNull(root.longitude) }),
      setPoint: (latitude, longitude) => {
        root.arrival_latitude = latitude; root.arrival_longitude = longitude;
        arrLatInput.value = String(latitude); arrLngInput.value = String(longitude);
        syncArrivalPair();
        changed();
      }
    });
    mapPickers.push(mainMap, entranceMap);
    const bindCoordInput = (input: HTMLInputElement, key: 'latitude' | 'longitude' | 'arrival_latitude' | 'arrival_longitude', after: () => void) => {
      input.addEventListener('input', () => {
        if (!readonly && input.value !== '') {
          const clean = sanitizeCoordinateInput(input.value);
          if (clean !== input.value && !clean.endsWith('.')) {
            input.value = clean;
            root[key] = clean === '-' ? null : Number(clean);
          }
        }
        after();
      });
    };
    const bindCoordBlur = (input: HTMLInputElement, key: 'latitude' | 'longitude' | 'arrival_latitude' | 'arrival_longitude', after: () => void) => {
      input.addEventListener('blur', () => {
        if (readonly || input.value === '') return;
        const parsed = Number(input.value);
        if (!Number.isFinite(parsed)) return;
        const rounded = roundCoordinate(parsed);
        if (String(rounded) !== input.value) { input.value = String(rounded); root[key] = rounded; after(); changed(); }
      });
    };
    const bindCoordPaste = (input: HTMLInputElement, applyPair: (lat: number, lng: number) => void) => {
      input.addEventListener('paste', (event) => {
        if (readonly) return;
        const parsed = parseCoordinatePair(event.clipboardData?.getData('text') ?? '');
        if (!parsed) return;
        event.preventDefault();
        applyPair(parsed.latitude, parsed.longitude);
      });
    };
    bindCoordBlur(latInput, 'latitude', () => { mainMap.sync(true); entranceMap?.sync(false); });
    bindCoordBlur(lngInput, 'longitude', () => { mainMap.sync(true); entranceMap?.sync(false); });
    bindCoordBlur(arrLatInput, 'arrival_latitude', () => { entranceMap?.sync(true); });
    bindCoordBlur(arrLngInput, 'arrival_longitude', () => { entranceMap?.sync(true); });
    bindCoordPaste(latInput, (lat, lng) => {
      root.latitude = lat; root.longitude = lng;
      latInput.value = String(lat); lngInput.value = String(lng);
      mainMap.sync(true, true); entranceMap?.sync(false); changed();
    });
    bindCoordPaste(arrLatInput, (lat, lng) => {
      root.arrival_latitude = lat; root.arrival_longitude = lng;
      arrLatInput.value = String(lat); arrLngInput.value = String(lng);
      syncArrivalPair(); entranceMap?.sync(true, true); changed();
    });
    const arrVerifiedInput = field(entrance, root, 'arrival_verified_at', 'workspaceEditorArrivalVerified', 'datetime-local') as HTMLInputElement;
    syncArrivalPair = () => {
      const needBoth = arrLatInput.value.trim() !== '' || arrLngInput.value.trim() !== '' || arrVerifiedInput.value.trim() !== '';
      arrLatInput.required = needBoth;
      arrLngInput.required = needBoth;
    };
    bindCoordInput(latInput, 'latitude', () => { mainMap.sync(true); entranceMap?.sync(false); });
    bindCoordInput(lngInput, 'longitude', () => { mainMap.sync(true); entranceMap?.sync(false); });
    bindCoordInput(arrLatInput, 'arrival_latitude', () => { syncArrivalPair(); entranceMap?.sync(true); });
    bindCoordInput(arrLngInput, 'arrival_longitude', () => { syncArrivalPair(); entranceMap?.sync(true); });
    arrVerifiedInput.addEventListener('input', syncArrivalPair);
    syncArrivalPair();
    const checks = group('workspaceEditorGroupVerification');
    const checksDatesRow = rowGrid(checks, 2);
    field(checksDatesRow, root, 'verified_at', 'workspaceEditorVerified', 'datetime-local');
    field(checksDatesRow, root, 'source_checked_on', 'workspaceEditorSourcesChecked', 'date');
    if (root.kind === 'attraction' || root.admission_mode) field(checks, root, 'admission_mode', 'workspaceEditorAdmission', 'text', choices([
      ['free', 'workspaceEditorAdmissionFree'], ['paid', 'workspaceEditorAdmissionPaid'], ['unknown', 'workspaceEditorAdmissionUnknown']
    ]));
    textFields(section('visitor', 'workspaceEditorVisitorSection'), 'place_translations', [
      ['name', 'workspaceEditorPlaceName'], ['description', 'workspaceEditorDescription', 'textarea'], ['visit_notes', 'workspaceEditorVisitNotes', 'textarea'],
      ['access_text', 'workspaceEditorAccessText', 'textarea'], ['hours_text', 'workspaceEditorHours'], ['admission_text', 'workspaceEditorAdmissionText', 'textarea']
    ], undefined, undefined, true);
    const gallery = section('images', 'workspaceEditorImagesSection', { count: rows('place_media').length });
    const help = document.createElement('p'); language.set(help, 'workspaceEditorImagesHelp'); gallery.append(help);
    const hasMediaManager = Boolean(form.closest('#content-management')?.querySelector('#media-new'));
    const openUpload = () => { form.closest('#content-management')?.querySelector<HTMLButtonElement>('#media-new')?.click(); };
    compactList(gallery, 'place_media', 'workspaceEditorImage', 'workspaceEditorImageDialogEdit', () => ({ media_id: '', is_primary: rows('place_media').length === 0, display_order: rows('place_media').length }), (line, row) => {
      setChoice(line, options('media').find((c) => c.id === row.media_id) ?? message(String(row.media_id), 'workspaceEditorRetained'));
      if (row.is_primary) chip(line, 'workspaceEditorPrimaryImage');
      if (!rows('place_media_translations').some((t) => t.media_id === row.media_id && t.locale === 'es' && t.alt_text)) chip(line, 'workspaceEditorImageNoAlt', true);
    }, (box, row, redraw) => {
      activeMedia = { row };
      const previous = row.media_id;
      const select = field(box, row, 'media_id', 'workspaceEditorImageField', 'text', () => options('media'), true);
      select.addEventListener('change', () => {
        rows('place_media_translations').filter((t) => t.media_id === previous).forEach((t) => { t.media_id = row.media_id; });
        redraw();
      });
      const uploadZone = document.createElement('div');
      uploadZone.className = 'content-image-upload-zone';
      if (hasMediaManager && row.media_id) {
        const preview = document.createElement('img');
        preview.className = 'content-image-modal-preview';
        preview.alt = '';
        preview.src = `/api/v1/manage/media-uploads/${encodeURIComponent(String(row.media_id))}/preview/`;
        preview.addEventListener('error', () => { preview.hidden = true; });
        uploadZone.append(preview);
      }
      if (!readonly && hasMediaManager) {
        const uploadMeta = document.createElement('div');
        uploadMeta.className = 'content-image-upload-meta';
        const uploadHint = document.createElement('span');
        uploadHint.className = 'content-image-upload-hint';
        language.set(uploadHint, 'workspaceEditorUploadPhotoHelp');
        const uploadBtn = document.createElement('button');
        uploadBtn.type = 'button';
        uploadBtn.className = 'content-upload-inline';
        language.set(uploadBtn, 'workspaceMediaAdd');
        uploadBtn.addEventListener('click', openUpload);
        uploadMeta.append(uploadHint, uploadBtn);
        uploadZone.append(uploadMeta);
      }
      if (uploadZone.children.length) box.append(uploadZone);
      // Primary toggle stays below the upload/preview zone with a compact checkbox to the right.
      field(box, row, 'is_primary', 'workspaceEditorPrimaryImage', 'checkbox');
      textFields(box, 'place_media_translations', [['alt_text', 'workspaceEditorImageDescription']], 'media_id', String(row.media_id));
    }, (row) => erase('place_media_translations', 'media_id', row.media_id));
    if (!readonly && hasMediaManager) {
      const uploadShortcut = document.createElement('button'); uploadShortcut.type = 'button'; uploadShortcut.className = 'content-upload-shortcut';
      language.set(uploadShortcut, 'workspaceMediaAdd');
      uploadShortcut.addEventListener('click', openUpload);
      gallery.append(uploadShortcut);
    }
    const sources = section('sources', 'workspaceEditorSourcesSection', { count: rows('place_sources').length });
    const sourcesHelp = document.createElement('p'); language.set(sourcesHelp, 'workspaceEditorSourcesHelp'); sources.append(sourcesHelp);
    compactList(sources, 'place_sources', 'workspaceEditorSource', 'workspaceEditorSourceDialogEdit', () => ({ source_id: '', checked_on: today(), display_order: rows('place_sources').length }), (line, row) => {
      setChoice(line, sourceOptions().find((c) => c.id === row.source_id) ?? message(String(row.source_id), 'workspaceEditorRetained'));
      if (row.checked_on) line.append(' · ' + String(row.checked_on)); else chip(line, 'workspaceEditorSourceNoDate', true);
    }, (box, row) => {
      activeSource = { row };
      const sourceRow = rowGrid(box, 2);
      field(sourceRow, row, 'source_id', 'workspaceEditorReferenceSource', 'text', sourceOptions, true);
      field(sourceRow, row, 'checked_on', 'workspaceEditorCheckedOn', 'date');
    }, undefined, true);
    const sectionLabel = (id: unknown, index: number) => {
      const label = name('menu_section_translations', 'section_id', id);
      return label ? { id: String(id), label } : { id: String(id), key: 'workspaceEditorSectionFallback' as const, parameters: { number: index + 1 } };
    };
    compactList(section('contacts', 'workspaceEditorContactsSection', { count: rows('place_contacts').length }), 'place_contacts', 'workspaceEditorContact', 'workspaceEditorContactDialogEdit', () => ({ id: crypto.randomUUID(), channel: 'phone', number: '', display_order: rows('place_contacts').length }), (line, row) => {
      const channel = document.createElement('span'); setChoice(channel, message(String(row.channel), row.channel === 'whatsapp' ? 'workspaceEditorChannelWhatsapp' : 'workspaceEditorChannelPhone'));
      line.append(channel, ' · ' + String(row.number ?? ''));
    }, (box, row) => {
      const contactRow = rowGrid(box, 2);
      field(contactRow, row, 'channel', 'workspaceEditorContactChannel', 'text', choices([['phone', 'workspaceEditorChannelPhone'], ['whatsapp', 'workspaceEditorChannelWhatsapp']]), true);
      const numInput = field(contactRow, row, 'number', 'workspaceEditorContactNumber', 'tel', undefined, true) as HTMLInputElement;
      numInput.inputMode = 'tel';
      numInput.maxLength = 16;
      numInput.pattern = E164_PHONE_PATTERN;
      language.attribute(numInput, 'placeholder', 'workspaceEditorPlaceholderPhone');
      numInput.addEventListener('keydown', (event) => {
        if (isControlOrShortcutKey(event)) return;
        if (!PHONE_KEY_RE.test(event.key)) { event.preventDefault(); return; }
        const start = numInput.selectionStart ?? 0;
        const end = numInput.selectionEnd ?? 0;
        if (event.key === '+' && (start > 0 || (numInput.value.includes('+') && start === end))) {
          event.preventDefault();
        }
      });
      numInput.addEventListener('input', () => {
        if (readonly) return;
        const clean = sanitizePhoneInput(numInput.value);
        if (clean !== numInput.value) { numInput.value = clean; row.number = clean || null; changed(); }
      });
      numInput.addEventListener('blur', () => {
        if (readonly || !numInput.value) return;
        const normalized = normalizePhoneNumber(numInput.value);
        if (normalized !== numInput.value) { numInput.value = normalized; row.number = normalized || null; changed(); }
      });
      attachQuickButton(numInput, '+51', () => {
        if (readonly) return;
        const rest = numInput.value.replace(/^\+?51\s*/, '').trim();
        numInput.value = rest ? normalizePhoneNumber(`+51${rest}`) : '+51';
        row.number = numInput.value;
        numInput.focus();
        changed();
      }, false);
    });
    const profile = kindProfile(root.kind);
    if (profile.menu || rows('menu_sections').length) compactList(section('menu', 'workspaceEditorMenuSectionsSection', { count: rows('menu_sections').length }), 'menu_sections', 'workspaceEditorMenuSection', 'workspaceEditorMenuSectionDialogEdit', () => ({ id: crypto.randomUUID(), display_order: rows('menu_sections').length }), (line, row, index) => {
      setChoice(line, sectionLabel(row.id, index));
    }, (box, row) => {
      textFields(box, 'menu_section_translations', [['name', 'workspaceEditorSectionName']], 'section_id', String(row.id));
    }, (row) => erase('menu_section_translations', 'section_id', row.id));
    compactList(section('items', itemsTitle(root.kind), { count: rows('price_items').length }), 'price_items', 'workspaceEditorItem', 'workspaceEditorItemDialogEdit', () => ({
      id: crypto.randomUUID(), kind: profile.itemKinds[0], display_order: rows('price_items').length
    }), (line, row) => {
      const kinds: Record<string, WorkspaceMessageKey> = { room: 'workspaceEditorItemRoom', dish: 'workspaceEditorItemDish', admission: 'workspaceEditorItemAdmission', other: 'workspaceEditorItemOther' };
      const kind = document.createElement('span'); setChoice(kind, message(String(row.kind), kinds[String(row.kind)] ?? 'workspaceEditorItemOther'));
      line.append(kind, ' · ' + (name('price_item_translations', 'item_id', row.id) || '—'));
      if (!rows('price_quotes').some((q) => q.item_id === row.id)) chip(line, 'workspaceEditorItemNoPrice', true);
    }, (box, row, redraw) => {
      const itemRow = rowGrid(box, 2);
      const itemKind = field(itemRow, row, 'kind', 'workspaceEditorItemType', 'text', () => itemKindChoices.filter((c) => profile.itemKinds.includes(c.id as never)), true);
      // Fields that only make sense for one item kind leave with it, as the database requires.
      itemKind.addEventListener('change', () => {
        if (row.kind !== 'room') row.guests = null;
        if (row.kind !== 'dish') { row.menu_section_id = null; row.is_featured = false; }
        redraw();
      });
      if (row.kind === 'room') {
        const guestsInput = field(itemRow, row, 'guests', 'workspaceEditorGuests', 'number') as HTMLInputElement;
        guestsInput.min = '1'; guestsInput.max = '50'; guestsInput.step = '1';
        guestsInput.inputMode = 'numeric';
        language.attribute(guestsInput, 'placeholder', 'workspaceEditorPlaceholderGuests');
        guestsInput.addEventListener('keydown', (event) => {
          if (!isControlOrShortcutKey(event) && !DIGIT_KEY_RE.test(event.key)) event.preventDefault();
        });
        guestsInput.addEventListener('input', () => {
          if (readonly) return;
          const clean = sanitizePositiveIntegerInput(guestsInput.value, 1, 50);
          if (clean !== guestsInput.value) { guestsInput.value = clean; row.guests = clean ? Number(clean) : null; changed(); }
        });
        guestsInput.addEventListener('blur', () => {
          if (readonly || !guestsInput.value) return;
          const normalized = normalizePositiveInteger(guestsInput.value, 1, 50);
          if (normalized !== guestsInput.value) { guestsInput.value = normalized; row.guests = normalized ? Number(normalized) : null; changed(); }
        });
      }
      if (row.kind === 'dish') {
        field(itemRow, row, 'menu_section_id', 'workspaceEditorMenuSectionField', 'text', () => rows('menu_sections').map((menu, index): Choice => sectionLabel(menu.id, index)), true);
        field(box, row, 'is_featured', 'workspaceEditorFeaturedDish', 'checkbox');
      }
      textFields(box, 'price_item_translations', [['name', 'workspaceEditorItemName'], ['features_text', 'workspaceEditorItemFeatures', 'textarea']], 'item_id', String(row.id));
      const priceBox = document.createElement('div'); box.append(priceBox);
      collection(priceBox, 'price_quotes', 'workspaceEditorPrice', () => ({ id: crypto.randomUUID(), item_id: row.id, audience_code: 'general', price_kind: 'exact', currency_code: 'PEN', source_id: rows('place_sources').find((r) => r.source_id)?.source_id ?? null, checked_on: today(),
        charging_unit: row.kind === 'room' ? 'room_night' : row.kind === 'dish' ? 'dish' : 'person' }), (quoteBox, quote) => {
        const quoteRow1 = rowGrid(quoteBox, 2);
        const kindSelect = field(quoteRow1, quote, 'price_kind', 'workspaceEditorPriceKind', 'text', priceKinds, true) as HTMLSelectElement;
        const currencySelect = field(quoteRow1, quote, 'currency_code', 'workspaceEditorCurrency', 'text', () => [{ id: 'PEN', label: 'PEN' }, { id: 'USD', label: 'USD' }]) as HTMLSelectElement;
        const quoteRow2 = rowGrid(quoteBox, 2);
        const minInput = field(quoteRow2, quote, 'amount_min', 'workspaceEditorAmountMin', 'text') as HTMLInputElement;
        const maxInput = field(quoteRow2, quote, 'amount_max', 'workspaceEditorAmountMax', 'text') as HTMLInputElement;
        minInput.inputMode = maxInput.inputMode = 'decimal';
        minInput.pattern = maxInput.pattern = CURRENCY_AMOUNT_PATTERN;
        language.attribute(minInput, 'placeholder', 'workspaceEditorPlaceholderAmount');
        language.attribute(maxInput, 'placeholder', 'workspaceEditorPlaceholderAmountMax');
        const syncQuoteRangeValidity = () => {
          maxInput.setCustomValidity('');
          if (quote.price_kind === 'range' && minInput.value && maxInput.value) {
            const minVal = Number(minInput.value), maxVal = Number(maxInput.value);
            if (Number.isFinite(minVal) && Number.isFinite(maxVal) && maxVal < minVal) {
              maxInput.setCustomValidity(language.text('workspaceEditorErrorPriceRange'));
            }
          }
        };
        const bindAmountKeydown = (input: HTMLInputElement) => {
          input.addEventListener('keydown', (event) => {
            if (isControlOrShortcutKey(event)) return;
            if (!CURRENCY_KEY_RE.test(event.key)) { event.preventDefault(); return; }
            const selection = input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0);
            if ((event.key === '.' || event.key === ',') && input.value.includes('.') && !selection.includes('.')) {
              event.preventDefault();
            }
          });
        };
        const bindAmountInput = (input: HTMLInputElement, fieldKey: 'amount_min' | 'amount_max') => {
          input.addEventListener('input', () => {
            if (!readonly) {
              const clean = sanitizeCurrencyAmountInput(input.value);
              if (clean !== input.value) { input.value = clean; quote[fieldKey] = clean || null; changed(); }
            }
            syncQuoteRangeValidity();
          });
        };
        const bindAmountBlur = (input: HTMLInputElement, fieldKey: 'amount_min' | 'amount_max') => {
          input.addEventListener('blur', () => {
            if (readonly || !input.value) return;
            const normalized = normalizeCurrencyAmount(input.value);
            if (normalized !== input.value) { input.value = normalized; quote[fieldKey] = normalized || null; changed(); }
            syncQuoteRangeValidity();
          });
        };
        const syncQuoteControls = (clearHidden = false) => {
          const kind = String(quote.price_kind ?? 'exact');
          const needsCurrency = kind === 'exact' || kind === 'from' || kind === 'range';
          const needsMax = kind === 'range';
          currencySelect.parentElement!.hidden = !needsCurrency;
          minInput.parentElement!.hidden = !needsCurrency;
          maxInput.parentElement!.hidden = !needsMax;
          currencySelect.required = needsCurrency;
          minInput.required = needsCurrency;
          maxInput.required = needsMax;
          if (needsCurrency && !quote.currency_code) {
            quote.currency_code = 'PEN';
            currencySelect.value = 'PEN';
          }
          if (clearHidden && !needsCurrency) {
            quote.currency_code = null; currencySelect.value = '';
            quote.amount_min = null; minInput.value = '';
          }
          if (clearHidden && !needsMax) {
            quote.amount_max = null; maxInput.value = '';
          }
          syncQuoteRangeValidity();
        };
        bindAmountKeydown(minInput);
        bindAmountKeydown(maxInput);
        bindAmountInput(minInput, 'amount_min');
        bindAmountInput(maxInput, 'amount_max');
        bindAmountBlur(minInput, 'amount_min');
        bindAmountBlur(maxInput, 'amount_max');
        kindSelect.addEventListener('change', () => { syncQuoteControls(true); changed(); });
        kindSelect.addEventListener('input', () => { syncQuoteControls(true); });
        syncQuoteControls(false);
        const quoteRow3 = rowGrid(quoteBox, 2);
        field(quoteRow3, quote, 'charging_unit', 'workspaceEditorChargingUnit', 'text', chargingUnits, true);
        field(quoteRow3, quote, 'source_id', 'workspaceEditorPriceSource', 'text', sourceOptions);
        const quoteRow4 = rowGrid(quoteBox, 3);
        field(quoteRow4, quote, 'checked_on', 'workspaceEditorPriceChecked', 'date');
        const validFromInput = field(quoteRow4, quote, 'valid_from', 'workspaceEditorValidFrom', 'date') as HTMLInputElement;
        const validUntilInput = field(quoteRow4, quote, 'valid_until', 'workspaceEditorValidUntil', 'date') as HTMLInputElement;
        const syncDateWindow = () => {
          validFromInput.removeAttribute('max');
          validUntilInput.removeAttribute('max');
          validUntilInput.min = validFromInput.value || '';
          validFromInput.max = validUntilInput.value || '';
        };
        const clampDateWindow = () => {
          if (readonly || !validFromInput.value || !validUntilInput.value) return;
          if (validUntilInput.value < validFromInput.value) {
            validUntilInput.value = validFromInput.value;
            quote.valid_until = validFromInput.value;
            syncDateWindow();
            changed();
          }
        };
        validFromInput.addEventListener('input', syncDateWindow);
        validUntilInput.addEventListener('input', syncDateWindow);
        validFromInput.addEventListener('blur', clampDateWindow);
        validUntilInput.addEventListener('blur', clampDateWindow);
        syncDateWindow();
        textFields(quoteBox, 'price_quote_translations', [['audience_label', 'workspaceEditorAudience'], ['note', 'workspaceEditorPriceNote', 'textarea']], 'quote_id', String(quote.id));
      }, (quote) => erase('price_quote_translations', 'quote_id', quote.id), (quote) => quote.item_id === row.id);
    }, (row) => {
      const quotes = rows('price_quotes').filter((q) => q.item_id === row.id);
      for (const quote of quotes) erase('price_quote_translations', 'quote_id', quote.id);
      erase('price_quotes', 'item_id', row.id); erase('price_item_translations', 'item_id', row.id);
    });
    if (profile.lodging || rows('lodging_details').length) {
      const lodging = section('lodging', 'workspaceEditorLodgingSection');
      const detail = rows('lodging_details')[0] ?? {}; if (!rows('lodging_details').length) rows('lodging_details').push(detail);
      field(lodging, detail, 'booking_url', 'workspaceEditorBookingUrl', 'url');
      textFields(lodging, 'lodging_translations', [['stay_note', 'workspaceEditorStayNote', 'textarea']]);
    }
    const featuresTitle: WorkspaceMessageKey = root.kind === 'lodging' ? 'workspaceEditorFeaturesSectionLodging' : root.kind === 'restaurant' ? 'workspaceEditorFeaturesSectionRestaurant'
      : root.kind === 'attraction' ? 'workspaceEditorFeaturesSectionAttraction' : 'workspaceEditorFeaturesSection';
    const featuresSection = section('features', featuresTitle, { count: rows('place_features').length });
    suggestionGroup(featuresSection, profile.suggestions);
    compactList(featuresSection, 'place_features', 'workspaceEditorFeature', 'workspaceEditorFeatureDialogEdit', () => ({ id: crypto.randomUUID(), display_order: rows('place_features').length }), (line, row, index) => {
      const text = name('place_feature_translations', 'feature_id', row.id, 'description');
      if (text) line.textContent = text; else language.set(line, 'workspaceEditorFeatureLegend', { number: index + 1 });
    }, (box, row) => {
      textFields(box, 'place_feature_translations', [['description', 'workspaceEditorFeatureDescription']], 'feature_id', String(row.id));
    }, (row) => erase('place_feature_translations', 'feature_id', row.id));
    buildSteps();
  }
  function showStep(next: StepId, focus = false) {
    step = next;
    form.querySelectorAll<HTMLElement>('[data-step]').forEach((node) => { node.hidden = node.dataset.step !== step; });
    stepButtons.forEach((button, id) => { if (id === step) button.setAttribute('aria-current', 'step'); else button.removeAttribute('aria-current'); });
    const index = stepOrder.indexOf(step);
    if (previousButton) previousButton.hidden = index === 0;
    if (nextButton) nextButton.hidden = index === stepOrder.length - 1;
    syncSlotVisibility();
    if (focus) form.querySelector<HTMLElement>(`[data-step="${step}"]`)?.querySelector<HTMLElement>('summary, [tabindex="-1"]')?.focus();
  }
  function buildSteps() {
    const nav = document.createElement('nav'), list = document.createElement('ol');
    nav.className = 'content-steps'; language.attribute(nav, 'aria-label', 'workspaceEditorStepsLabel');
    stepOrder.forEach((id, index) => {
      const item = document.createElement('li'), button = document.createElement('button'), number = document.createElement('span'), label = document.createElement('span');
      const badge = document.createElement('span'), count = document.createElement('span'), text = document.createElement('span');
      button.type = 'button'; button.dataset.stepControl = ''; button.className = 'content-step';
      number.className = 'content-step-number'; number.textContent = String(index + 1); number.setAttribute('aria-hidden', 'true'); label.className = 'content-step-label'; language.set(label, stepMessage[id]);
      badge.className = 'content-step-badge'; count.setAttribute('aria-hidden', 'true'); text.className = 'content-visually-hidden'; badge.append(count, text);
      button.append(number, label, badge); button.addEventListener('click', () => showStep(id)); item.append(button); list.append(item);
      stepButtons.set(id, button); badges.set(id, { badge, count, text });
    });
    nav.append(list); form.prepend(nav);
    const review = document.createElement('section'), title = document.createElement('h4'), intro = document.createElement('p');
    review.className = 'content-review-step'; review.dataset.step = 'review'; title.tabIndex = -1; language.set(title, 'workspaceEditorReviewTitle'); language.set(intro, 'workspaceEditorReviewIntro');
    reviewList = document.createElement('ul'); tipTitle = document.createElement('h5'); tipList = document.createElement('ul'); language.set(tipTitle, 'workspaceEditorTipsTitle');
    review.append(title, intro, reviewList, tipTitle, tipList); form.append(review);
    const actions = document.createElement('div'); actions.className = 'content-step-actions';
    previousButton = document.createElement('button'); previousButton.type = 'button'; previousButton.dataset.stepControl = ''; language.set(previousButton, 'workspaceEditorStepPrevious');
    nextButton = document.createElement('button'); nextButton.type = 'button'; nextButton.dataset.stepControl = ''; nextButton.className = 'content-primary'; language.set(nextButton, 'workspaceEditorStepNext');
    previousButton.addEventListener('click', () => showStep(stepOrder[Math.max(0, stepOrder.indexOf(step) - 1)], true));
    nextButton.addEventListener('click', () => showStep(stepOrder[Math.min(stepOrder.length - 1, stepOrder.indexOf(step) + 1)], true));
    actions.append(previousButton, nextButton); form.append(actions);
    showStep(step); refreshReview();
  }
  // Advisory only: the server repeats these checks when the proposal is submitted.
  function refreshReview() {
    if (!reviewList) return;
    const issues = placeReadiness(state, catalog.sources.length > 0);
    reviewList.replaceChildren();
    const tips = placeRecommendations(state);
    tipList?.replaceChildren(); if (tipTitle) tipTitle.hidden = tips.length === 0; if (tipList) tipList.hidden = tips.length === 0;
    for (const tip of tips) {
      const item = document.createElement('li'), text = document.createElement('span'), fix = document.createElement('button');
      language.set(text, tip.key); fix.type = 'button'; fix.dataset.stepControl = ''; language.set(fix, 'workspaceEditorReviewFix');
      fix.addEventListener('click', () => showStep(tip.step, true)); item.append(text, fix); tipList?.append(item);
    }
    if (!issues.length) { const ready = document.createElement('li'); ready.className = 'content-ready'; language.set(ready, 'workspaceEditorReviewReady'); reviewList.append(ready); }
    for (const issue of issues) {
      const item = document.createElement('li'), text = document.createElement('span'), fix = document.createElement('button');
      language.set(text, issue.key); fix.type = 'button'; fix.dataset.stepControl = ''; language.set(fix, 'workspaceEditorReviewFix');
      fix.addEventListener('click', () => showStep(issue.step, true)); item.append(text, fix); reviewList.append(item);
    }
    for (const [id, { badge, count, text }] of badges) {
      const pending = id === 'review' ? issues.length : issues.filter((issue) => issue.step === id).length;
      badge.hidden = pending === 0; count.textContent = pending ? String(pending) : '';
      if (pending) language.set(text, 'workspaceEditorStepIssues', { count: pending }); else language.clear(text);
    }
  }
  const invalidListener = (event: Event) => {
    let node = (event.target as HTMLElement).parentElement, panel: HTMLElement | null = null;
    while (node && node !== form) { if (node instanceof HTMLDetailsElement) node.open = true; if (node.dataset.step) panel = node; node = node.parentElement; }
    // The first invalid control decides which step opens.
    if (revealInvalid && panel) { revealInvalid = false; showStep(panel.dataset.step as StepId); }
  };
  form.addEventListener('invalid', invalidListener, true);
  render();
  return {
    read(validate = true): CategorySnapshot | PlaceSnapshot {
      if (validate) {
        // Every step is displayed while validating so a control in another step can report its error.
        revealInvalid = true; form.classList.add('is-validating');
        const valid = form.reportValidity();
        form.classList.remove('is-validating'); revealInvalid = false;
        if (!valid) throw new ContentEditorError('workspaceEditorErrorIncomplete');
      }
      // Empty optional translations are absent, not invalid empty database rows. The result is a copy: dropping rows from the live
      // state would leave the fields on screen bound to rows that are no longer part of it.
      const result = structuredClone(state) as Record<string, unknown>;
      for (const key of Object.keys(result).filter((key) => key === 'translations' || key.endsWith('_translations'))) {
        const kept = ((result[key] ?? []) as Row[]).filter((r) => Object.entries(r).some(([k, v]) => !['locale', 'media_id', 'item_id', 'quote_id', 'section_id', 'feature_id'].includes(k) && v !== null && v !== undefined && v !== ''));
        result[key] = kept;
        for (const row of kept) {
          if (validate && ['translations', 'place_translations', 'price_item_translations', 'menu_section_translations'].includes(key) && !row.name) throw new ContentEditorError('workspaceEditorErrorNameRequired');
        }
      }
      return result as unknown as CategorySnapshot | PlaceSnapshot;
    },
    // A source registered while its dialog is open becomes a choice there and is selected.
    addSource(source: CatalogWorkspace['sources'][number]) {
      if (!catalog.sources.some((r) => r.id === source.id)) catalog.sources.push(source);
      if (activeSource) activeSource.row.source_id = source.id;
      references.forEach((refresh) => refresh());
    },
    addMedia(item: CatalogWorkspace['media'][number], autoAttach = false) {
      if (!catalog.media.some((r) => r.id === item.id)) catalog.media.push(item);
      if (activeMedia) {
        const previous = activeMedia.row.media_id;
        activeMedia.row.media_id = item.id;
        rows('place_media_translations').filter((t) => t.media_id === previous).forEach((t) => { t.media_id = item.id; });
        if (modalRedraw) modalRedraw(); else references.forEach((refresh) => refresh());
        return;
      }
      if (autoAttach && !readonly) {
        rows('place_media').push({ media_id: item.id, is_primary: rows('place_media').length === 0, display_order: rows('place_media').length });
        changed();
        render();
        return;
      }
      references.forEach((refresh) => refresh());
    },
    showsSources,
    destroy() { renderEvents?.abort(); mapPickers.forEach((picker) => picker.destroy()); mapPickers = []; form.removeEventListener('invalid', invalidListener, true); restoreSlot(); modal?.remove(); }
  };
}
