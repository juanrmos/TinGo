import type { CategorySnapshot, PlaceSnapshot } from '../../application/catalog/content-service';
import type { CatalogWorkspace } from '../../application/catalog/workspace-service';
import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { Confirmations } from '../feedback/confirm-dialog';
import type { WorkspaceMessageKey, WorkspaceMessageParameters } from '../../i18n/workspace-messages';
import { chargingUnitMessage, priceKindMessage } from '../../i18n/workspace-labels';
import { placeReadiness, placeRecommendations, type PlaceStep } from './place-readiness';
import { kindProfile } from './place-kinds';

type Row = Record<string, string | number | boolean | null | undefined>;
// An option is either stored data shown verbatim or a message that follows the interface language.
type Choice = { id: string; label: string } | { id: string; key: WorkspaceMessageKey; parameters?: WorkspaceMessageParameters };
type CompactPrefix = 'workspaceEditorImage' | 'workspaceEditorSource' | 'workspaceEditorContact' | 'workspaceEditorMenuSection' | 'workspaceEditorItem' | 'workspaceEditorFeature';
type CollectionPrefix = 'workspaceEditorImage' | 'workspaceEditorSource' | 'workspaceEditorContact' | 'workspaceEditorMenuSection' | 'workspaceEditorItem' | 'workspaceEditorPrice' | 'workspaceEditorFeature';
export class ContentEditorError extends Error {
  readonly key: WorkspaceMessageKey;
  constructor(key: WorkspaceMessageKey) { super(key); this.key = key; }
}
const message = (id: string, key: WorkspaceMessageKey): Choice => ({ id, key });
// Check dates start as today in the operator's calendar; a date that is wrong is easier to correct than one that is empty.
const today = () => { const now = new Date(); return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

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
  const rowKeys = new WeakMap<Row, string>();
  const rowKey = (row: Row) => { if (!rowKeys.has(row)) rowKeys.set(row, crypto.randomUUID()); return rowKeys.get(row)!; };
  function field(parent: HTMLElement, row: Row, key: string, label: WorkspaceMessageKey, type = 'text', options?: () => Choice[], required = false) {
    const wrapper = document.createElement('div'), caption = document.createElement('label');
    wrapper.className = 'content-field'; language.set(caption, label);
    const control = document.createElement(options ? 'select' : type === 'textarea' ? 'textarea' : 'input');
    control.id = 'content-field-' + crypto.randomUUID(); caption.htmlFor = control.id;
    control.dataset.field = key;
    control.disabled = readonly; control.required = required;
    if (control instanceof HTMLInputElement) {
      control.type = type; control.maxLength = 10000;
      if (type === 'number') control.step = /latitude|longitude/.test(key) ? '0.000001' : 'any';
      if (type === 'checkbox') control.checked = Boolean(row[key]);
    }
    if (options) {
      const refresh = () => {
        const selected = String(row[key] ?? ''), choices = options();
        if (selected && !choices.some((c) => c.id === selected)) choices.push(message(selected, 'workspaceEditorRetained'));
        const placeholder = new Option('', ''); language.set(placeholder, required ? 'workspaceEditorChoose' : 'workspaceEditorNone');
        control.replaceChildren(placeholder, ...choices.map((choice) => {
          const option = new Option('', choice.id);
          if ('key' in choice) language.set(option, choice.key, choice.parameters); else option.text = choice.label;
          return option;
        }));
        control.value = selected;
      };
      references.push(refresh); refresh();
    } else if (type === 'datetime-local' && row[key]) {
      const date = new Date(String(row[key]));
      if (Number.isFinite(date.getTime())) control.value = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    } else if (type !== 'checkbox') control.value = String(row[key] ?? '');
    control.addEventListener('input', () => {
      if (readonly) return;
      if (control instanceof HTMLInputElement && type === 'checkbox') row[key] = control.checked;
      else if (type === 'number') row[key] = control.value === '' ? null : Number(control.value);
      else if (type === 'datetime-local') row[key] = control.value ? new Date(control.value).toISOString() : null;
      else row[key] = control.value || null;
      changed();
    });
    control.addEventListener('blur', () => references.forEach((refresh) => refresh()));
    wrapper.append(caption, control);
    if (type === 'datetime-local') {
      const help = document.createElement('span'); help.className = 'content-field-help'; help.id = control.id + '-help';
      language.set(help, 'workspaceEditorLocalTime', { zone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      control.setAttribute('aria-describedby', help.id); wrapper.append(help);
    }
    parent.append(wrapper); return control;
  }
  // The active step already limits what is shown, so a section is a fixed heading, not a toggle: it is always open.
  function section(id: string, title: WorkspaceMessageKey, parameters?: WorkspaceMessageParameters) {
    const detail = document.createElement('details'), heading = document.createElement('summary');
    language.set(heading, title, parameters); heading.tabIndex = -1;
    heading.addEventListener('click', (event) => event.preventDefault());
    detail.dataset.section = id; detail.dataset.step = sectionStep[id]; detail.hidden = sectionStep[id] !== step; detail.open = true;
    detail.append(heading); form.append(detail); return detail;
  }
  function textFields(parent: HTMLElement, table: string, fields: [string, WorkspaceMessageKey, string?][], foreign?: string, id?: string) {
    for (const locale of ['es', 'en']) {
      const group = document.createElement('fieldset'), legend = document.createElement('legend');
      language.set(legend, locale === 'es' ? 'workspaceEditorLocaleSpanish' : 'workspaceEditorLocaleEnglish'); group.append(legend);
      const row = translations(table, locale, foreign, id);
      for (const [key, label, type] of fields) field(group, row, key, label, type ?? 'text', undefined, key === 'name' && locale === 'es');
      parent.append(group);
    }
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
  let editing = false, modal: HTMLDialogElement | undefined, activeSource: { row: Row } | null = null;
  function setChoice(node: HTMLElement, choice: Choice) { if ('key' in choice) language.set(node, choice.key, choice.parameters); else node.textContent = choice.label; }
  function chip(parent: HTMLElement, key: WorkspaceMessageKey, warning = false) {
    const node = document.createElement('span'); node.className = 'content-chip'; if (warning) node.dataset.tone = 'warning'; language.set(node, key); parent.append(' ', node);
  }
  function openItemDialog(title: WorkspaceMessageKey, row: Row, snapshot: unknown, draw: (box: HTMLElement, row: Row, redraw: () => void) => void, withSlot: boolean, opener: HTMLElement) {
    editing = true;
    const dialog = document.createElement('dialog'), heading = document.createElement('h3'), fields = document.createElement('div'), actions = document.createElement('div');
    const cancel = document.createElement('button'), done = document.createElement('button'), outer = references, openerKey = opener.dataset.opener!;
    dialog.className = 'content-dialog content-item-dialog'; heading.tabIndex = -1; language.set(heading, title);
    actions.className = 'content-dialog-actions'; cancel.type = 'button'; done.type = 'button'; done.className = 'content-primary';
    language.set(cancel, 'workspacePlacesCategoryDialogCancel'); language.set(done, 'workspaceEditorDialogDone');
    const redraw = () => { references = []; fields.replaceChildren(); draw(fields, row, redraw); };
    modalRedraw = redraw;
    function finish(commit: boolean) {
      if (commit && !readonly) for (const control of fields.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea')) if (!control.reportValidity()) return;
      if (!commit) { for (const key of Object.keys(state)) delete state[key]; Object.assign(state, structuredClone(snapshot)); }
      restoreSlot(); editing = false; activeSource = null; modalRedraw = undefined; references = outer; modal = undefined; dialog.close(); dialog.remove();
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
    const type = field(place, root, 'kind', 'workspaceEditorPlaceType', 'text', choices([
      ['attraction', 'workspaceEditorKindAttraction'], ['lodging', 'workspaceEditorKindLodging'], ['restaurant', 'workspaceEditorKindRestaurant'], ['other', 'workspaceEditorKindOther']
    ]), true);
    let shownKind = String(root.kind ?? '');
    type.addEventListener('change', () => {
      const apply = () => { if (root.kind !== 'attraction') root.admission_mode = null; render(); };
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
    field(place, root, 'category_id', 'workspaceEditorCategory', 'text', () => options('categories'), true);
    field(place, root, 'business_id', 'workspaceEditorBusiness', 'text', () => options('businesses'));
    const map = group('workspaceEditorGroupMap');
    field(map, root, 'address', 'workspaceEditorAddress');
    field(map, root, 'latitude', 'workspaceEditorLatitude', 'number', undefined, true);
    field(map, root, 'longitude', 'workspaceEditorLongitude', 'number', undefined, true);
    const entrance = group('workspaceEditorGroupEntrance');
    field(entrance, root, 'arrival_latitude', 'workspaceEditorArrivalLatitude', 'number');
    field(entrance, root, 'arrival_longitude', 'workspaceEditorArrivalLongitude', 'number');
    field(entrance, root, 'arrival_verified_at', 'workspaceEditorArrivalVerified', 'datetime-local');
    const checks = group('workspaceEditorGroupVerification');
    field(checks, root, 'verified_at', 'workspaceEditorVerified', 'datetime-local');
    field(checks, root, 'source_checked_on', 'workspaceEditorSourcesChecked', 'date');
    if (root.kind === 'attraction' || root.admission_mode) field(checks, root, 'admission_mode', 'workspaceEditorAdmission', 'text', choices([
      ['free', 'workspaceEditorAdmissionFree'], ['paid', 'workspaceEditorAdmissionPaid'], ['unknown', 'workspaceEditorAdmissionUnknown']
    ]));
    textFields(section('visitor', 'workspaceEditorVisitorSection'), 'place_translations', [
      ['name', 'workspaceEditorPlaceName'], ['description', 'workspaceEditorDescription', 'textarea'], ['visit_notes', 'workspaceEditorVisitNotes', 'textarea'],
      ['access_text', 'workspaceEditorAccessText', 'textarea'], ['hours_text', 'workspaceEditorHours'], ['admission_text', 'workspaceEditorAdmissionText', 'textarea']
    ]);
    const gallery = section('images', 'workspaceEditorImagesSection', { count: rows('place_media').length });
    const help = document.createElement('p'); language.set(help, 'workspaceEditorImagesHelp'); gallery.append(help);
    compactList(gallery, 'place_media', 'workspaceEditorImage', 'workspaceEditorImageDialogEdit', () => ({ media_id: '', is_primary: rows('place_media').length === 0, display_order: rows('place_media').length }), (line, row) => {
      setChoice(line, options('media').find((c) => c.id === row.media_id) ?? message(String(row.media_id), 'workspaceEditorRetained'));
      if (row.is_primary) chip(line, 'workspaceEditorPrimaryImage');
      if (!rows('place_media_translations').some((t) => t.media_id === row.media_id && t.locale === 'es' && t.alt_text)) chip(line, 'workspaceEditorImageNoAlt', true);
    }, (box, row, redraw) => {
      const previous = row.media_id;
      const select = field(box, row, 'media_id', 'workspaceEditorImageField', 'text', () => options('media'), true);
      select.addEventListener('change', () => {
        rows('place_media_translations').filter((t) => t.media_id === previous).forEach((t) => { t.media_id = row.media_id; });
        redraw();
      });
      field(box, row, 'is_primary', 'workspaceEditorPrimaryImage', 'checkbox');
      textFields(box, 'place_media_translations', [['alt_text', 'workspaceEditorImageDescription']], 'media_id', String(row.media_id));
    }, (row) => erase('place_media_translations', 'media_id', row.media_id));
    if (!readonly) {
      const uploadShortcut = document.createElement('button'); uploadShortcut.type = 'button'; uploadShortcut.className = 'content-upload-shortcut';
      language.set(uploadShortcut, 'workspaceMediaAdd');
      uploadShortcut.addEventListener('click', () => { form.closest('#content-management')?.querySelector<HTMLButtonElement>('#media-new')?.click(); });
      gallery.append(uploadShortcut);
    }
    const sources = section('sources', 'workspaceEditorSourcesSection', { count: rows('place_sources').length });
    const sourcesHelp = document.createElement('p'); language.set(sourcesHelp, 'workspaceEditorSourcesHelp'); sources.append(sourcesHelp);
    compactList(sources, 'place_sources', 'workspaceEditorSource', 'workspaceEditorSourceDialogEdit', () => ({ source_id: '', checked_on: today(), display_order: rows('place_sources').length }), (line, row) => {
      setChoice(line, sourceOptions().find((c) => c.id === row.source_id) ?? message(String(row.source_id), 'workspaceEditorRetained'));
      if (row.checked_on) line.append(' · ' + String(row.checked_on)); else chip(line, 'workspaceEditorSourceNoDate', true);
    }, (box, row) => {
      activeSource = { row }; field(box, row, 'source_id', 'workspaceEditorReferenceSource', 'text', sourceOptions, true);
      field(box, row, 'checked_on', 'workspaceEditorCheckedOn', 'date');
    }, undefined, true);
    const sectionLabel = (id: unknown, index: number) => {
      const label = name('menu_section_translations', 'section_id', id);
      return label ? { id: String(id), label } : { id: String(id), key: 'workspaceEditorSectionFallback' as const, parameters: { number: index + 1 } };
    };
    compactList(section('contacts', 'workspaceEditorContactsSection', { count: rows('place_contacts').length }), 'place_contacts', 'workspaceEditorContact', 'workspaceEditorContactDialogEdit', () => ({ id: crypto.randomUUID(), channel: 'phone', number: '', display_order: rows('place_contacts').length }), (line, row) => {
      const channel = document.createElement('span'); setChoice(channel, message(String(row.channel), row.channel === 'whatsapp' ? 'workspaceEditorChannelWhatsapp' : 'workspaceEditorChannelPhone'));
      line.append(channel, ' · ' + String(row.number ?? ''));
    }, (box, row) => {
      field(box, row, 'channel', 'workspaceEditorContactChannel', 'text', choices([['phone', 'workspaceEditorChannelPhone'], ['whatsapp', 'workspaceEditorChannelWhatsapp']]), true);
      field(box, row, 'number', 'workspaceEditorContactNumber', 'tel', undefined, true);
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
      const itemKind = field(box, row, 'kind', 'workspaceEditorItemType', 'text', () => itemKindChoices.filter((c) => profile.itemKinds.includes(c.id as never)), true);
      // Fields that only make sense for one item kind leave with it, as the database requires.
      itemKind.addEventListener('change', () => {
        if (row.kind !== 'room') row.guests = null;
        if (row.kind !== 'dish') { row.menu_section_id = null; row.is_featured = false; }
        redraw();
      });
      textFields(box, 'price_item_translations', [['name', 'workspaceEditorItemName'], ['features_text', 'workspaceEditorItemFeatures', 'textarea']], 'item_id', String(row.id));
      if (row.kind === 'room') field(box, row, 'guests', 'workspaceEditorGuests', 'number');
      if (row.kind === 'dish') {
        field(box, row, 'menu_section_id', 'workspaceEditorMenuSectionField', 'text', () => rows('menu_sections').map((menu, index): Choice => sectionLabel(menu.id, index)), true);
        field(box, row, 'is_featured', 'workspaceEditorFeaturedDish', 'checkbox');
      }
      const priceBox = document.createElement('div'); box.append(priceBox);
      collection(priceBox, 'price_quotes', 'workspaceEditorPrice', () => ({ id: crypto.randomUUID(), item_id: row.id, audience_code: 'general', price_kind: 'exact', currency_code: 'PEN', source_id: rows('place_sources').find((r) => r.source_id)?.source_id ?? null, checked_on: today(),
        charging_unit: row.kind === 'room' ? 'room_night' : row.kind === 'dish' ? 'dish' : 'person' }), (quoteBox, quote) => {
        field(quoteBox, quote, 'price_kind', 'workspaceEditorPriceKind', 'text', priceKinds, true);
        field(quoteBox, quote, 'amount_min', 'workspaceEditorAmountMin', 'text');
        field(quoteBox, quote, 'amount_max', 'workspaceEditorAmountMax', 'text');
        field(quoteBox, quote, 'currency_code', 'workspaceEditorCurrency', 'text', () => [{ id: 'PEN', label: 'PEN' }, { id: 'USD', label: 'USD' }]);
        field(quoteBox, quote, 'charging_unit', 'workspaceEditorChargingUnit', 'text', chargingUnits, true);
        field(quoteBox, quote, 'source_id', 'workspaceEditorPriceSource', 'text', sourceOptions);
        field(quoteBox, quote, 'checked_on', 'workspaceEditorPriceChecked', 'date');
        field(quoteBox, quote, 'valid_from', 'workspaceEditorValidFrom', 'date'); field(quoteBox, quote, 'valid_until', 'workspaceEditorValidUntil', 'date');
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
    destroy() { form.removeEventListener('invalid', invalidListener, true); restoreSlot(); modal?.remove(); }
  };
}
