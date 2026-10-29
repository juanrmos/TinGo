import type { CategorySnapshot, PlaceSnapshot } from '../../application/catalog/content-service';
import type { CatalogWorkspace } from '../../application/catalog/workspace-service';

type Row = Record<string, string | number | boolean | null | undefined>;
type Choice = { id: string; label: string };
export class ContentEditorError extends Error {}

// Edit a cloned, complete snapshot. Fields without a control remain intact;
// related translations/quotes are removed only by an explicit Remove action.
export function renderContentEditor(form: HTMLFormElement, kind: 'category' | 'place', snapshot: CategorySnapshot | PlaceSnapshot,
  catalog: CatalogWorkspace, readonly: boolean, changed: () => void) {
  const state = structuredClone(snapshot) as unknown as Record<string, unknown>;
  const rows = (key: string): Row[] => (state[key] ??= []) as Row[];
  const translations = (key: string, locale: string, foreign?: string, id?: string): Row => {
    const list = rows(key), found = list.find((r) => r.locale === locale && (!foreign || r[foreign] === id));
    if (found) return found;
    const row: Row = { locale, ...(foreign ? { [foreign]: id } : {}) }; list.push(row); return row;
  };
  const name = (key: string, foreign: string, id: unknown, field = 'name') => String(rows(key).find((r) => r[foreign] === id && r.locale === 'es')?.[field] ?? '');
  let references: (() => void)[] = [];
  let expanded = new Set<string>();
  const rowKeys = new WeakMap<Row, string>();
  const rowKey = (row: Row) => { if (!rowKeys.has(row)) rowKeys.set(row, crypto.randomUUID()); return rowKeys.get(row)!; };
  function field(parent: HTMLElement, row: Row, key: string, label: string, type = 'text', options?: () => Choice[], required = false) {
    const wrapper = document.createElement('div'), caption = document.createElement('label');
    wrapper.className = 'content-field'; caption.textContent = label;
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
        if (selected && !choices.some((c) => c.id === selected)) choices.push({ id: selected, label: 'Current selection (retained)' });
        control.replaceChildren(new Option(required ? 'Choose an option' : 'None', ''), ...choices.map((c) => new Option(c.label, c.id)));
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
      help.textContent = `Local time (${Intl.DateTimeFormat().resolvedOptions().timeZone}).`;
      control.setAttribute('aria-describedby', help.id); wrapper.append(help);
    }
    parent.append(wrapper); return control;
  }
  function section(title: string, open = false) {
    const detail = document.createElement('details'), heading = document.createElement('summary');
    const key = title.replace(/\s*\([0-9]+\)$/, '');
    heading.textContent = title; detail.dataset.section = key; detail.open = open || expanded.has(key); detail.append(heading); form.append(detail); return detail;
  }
  function textFields(parent: HTMLElement, table: string, fields: [string, string, string?][], foreign?: string, id?: string) {
    for (const locale of ['es', 'en']) {
      const group = document.createElement('fieldset'), legend = document.createElement('legend');
      legend.textContent = locale === 'es' ? 'Spanish' : 'English'; group.append(legend);
      const row = translations(table, locale, foreign, id);
      for (const [key, label, type] of fields) field(group, row, key, label, type ?? 'text', undefined, key === 'name' && locale === 'es');
      parent.append(group);
    }
  }
  function erase(table: string, foreign: string, id: unknown) { state[table] = rows(table).filter((r) => r[foreign] !== id); }
  function collection(parent: HTMLElement, table: string, label: string, create: () => Row, draw: (box: HTMLElement, row: Row, index: number) => void,
    remove?: (row: Row) => void, include: (row: Row) => boolean = () => true) {
    rows(table).filter(include).forEach((row, index) => {
      const box = document.createElement('fieldset'), legend = document.createElement('legend');
      box.dataset.editorRow = rowKey(row);
      legend.textContent = `${label} ${index + 1}`; box.append(legend); draw(box, row, index);
      if (!readonly) {
        const button = document.createElement('button'); button.type = 'button'; button.textContent = `Remove ${label.toLowerCase()}`;
        button.addEventListener('click', () => {
          if (!window.confirm(`Remove this ${label.toLowerCase()} from the draft?`)) return;
          remove?.(row); state[table] = rows(table).filter((r) => r !== row); changed(); render();
        }); box.append(button);
      }
      parent.append(box);
    });
    if (!readonly) {
      const add = document.createElement('button'); add.type = 'button'; add.textContent = `Add ${label.toLowerCase()}`;
      add.addEventListener('click', () => {
        const row = create(); rows(table).push(row); changed(); render();
        form.querySelector<HTMLElement>(`[data-editor-row="${rowKey(row)}"] input, [data-editor-row="${rowKey(row)}"] select`)?.focus();
      }); parent.append(add);
    }
  }
  const options = (key: 'categories' | 'businesses' | 'media' | 'sources'): Choice[] => catalog[key].map((r) => ({
    id: 'entityId' in r ? r.entityId : r.id, label: 'name' in r ? r.name : 'credit' in r ? r.credit : r.title
  }));
  const sourceOptions = () => options('sources');
  function render() {
    expanded = new Set([...form.querySelectorAll<HTMLDetailsElement>('details[open][data-section]')].map((node) => node.dataset.section!));
    form.replaceChildren(); references = [];
    if (kind === 'category') {
      const iconRow = state as Row;
      field(form, iconRow, 'icon_key', 'Category symbol', 'text', () => [
        { id: 'nature', label: 'Nature' }, { id: 'bed', label: 'Lodging' }, { id: 'pin', label: 'Place' }
      ], true);
      textFields(form, 'translations', [['name', 'Category name']]); return;
    }
    const root = state.root as Row;
    const basic = section('Place and location', true);
    const type = field(basic, root, 'kind', 'Place type', 'text', () => Object.entries({ attraction: 'Attraction', lodging: 'Hotel or lodging', restaurant: 'Restaurant', other: 'Other' }).map(([id, label]) => ({ id, label })), true);
    type.addEventListener('change', () => { if (root.kind !== 'attraction') root.admission_mode = null; render(); });
    field(basic, root, 'category_id', 'Category', 'text', () => options('categories'), true);
    field(basic, root, 'business_id', 'Business (optional)', 'text', () => options('businesses'));
    field(basic, root, 'address', 'Street address');
    field(basic, root, 'latitude', 'Map latitude', 'number', undefined, true);
    field(basic, root, 'longitude', 'Map longitude', 'number', undefined, true);
    field(basic, root, 'arrival_latitude', 'Visitor entrance latitude', 'number');
    field(basic, root, 'arrival_longitude', 'Visitor entrance longitude', 'number');
    field(basic, root, 'arrival_verified_at', 'Entrance verified on', 'datetime-local');
    field(basic, root, 'verified_at', 'Place information verified on', 'datetime-local');
    field(basic, root, 'source_checked_on', 'Sources checked on', 'date');
    if (root.kind === 'attraction' || root.admission_mode) field(basic, root, 'admission_mode', 'Admission', 'text', () => [
      { id: 'free', label: 'Free' }, { id: 'paid', label: 'Paid' }, { id: 'unknown', label: 'Not confirmed' }
    ]);
    textFields(section('Name and visitor information', true), 'place_translations', [
      ['name', 'Place name'], ['description', 'Description', 'textarea'], ['visit_notes', 'Visit notes', 'textarea'],
      ['access_text', 'How to reach the entrance', 'textarea'], ['hours_text', 'Opening hours'], ['admission_text', 'Admission notes', 'textarea']
    ]);
    const gallery = section(`Images (${rows('place_media').length})`);
    const help = document.createElement('p'); help.textContent = 'Choose an approved image. Select one primary image and describe it in Spanish; English is optional.'; gallery.append(help);
    collection(gallery, 'place_media', 'Image', () => ({ media_id: '', is_primary: rows('place_media').length === 0, display_order: rows('place_media').length }), (box, row) => {
      const previous = row.media_id;
      const select = field(box, row, 'media_id', 'Image', 'text', () => options('media'), true);
      select.addEventListener('change', () => {
        rows('place_media_translations').filter((t) => t.media_id === previous).forEach((t) => { t.media_id = row.media_id; });
        render();
      });
      field(box, row, 'is_primary', 'Primary image', 'checkbox');
      textFields(box, 'place_media_translations', [['alt_text', 'Image description']], 'media_id', String(row.media_id));
    }, (row) => erase('place_media_translations', 'media_id', row.media_id));
    collection(section(`Reference sources (${rows('place_sources').length})`), 'place_sources', 'Source', () => ({ source_id: '', checked_on: null, display_order: rows('place_sources').length }), (box, row) => {
      field(box, row, 'source_id', 'Reference source', 'text', sourceOptions, true); field(box, row, 'checked_on', 'Checked on', 'date');
    });
    collection(section(`Contacts (${rows('place_contacts').length})`), 'place_contacts', 'Contact', () => ({ id: crypto.randomUUID(), channel: 'phone', number: '', display_order: rows('place_contacts').length }), (box, row) => {
      field(box, row, 'channel', 'Contact channel', 'text', () => [{ id: 'phone', label: 'Phone' }, { id: 'whatsapp', label: 'WhatsApp' }], true);
      field(box, row, 'number', 'International number (for example +51999999999)', 'tel', undefined, true);
    });
    collection(section(`Menu sections (${rows('menu_sections').length})`), 'menu_sections', 'Menu section', () => ({ id: crypto.randomUUID(), display_order: rows('menu_sections').length }), (box, row) => {
      textFields(box, 'menu_section_translations', [['name', 'Section name']], 'section_id', String(row.id));
    }, (row) => erase('menu_section_translations', 'section_id', row.id));
    collection(section(`Rooms, dishes and admission (${rows('price_items').length})`), 'price_items', 'Item', () => ({
      id: crypto.randomUUID(), kind: root.kind === 'lodging' ? 'room' : root.kind === 'restaurant' ? 'dish' : 'admission', display_order: rows('price_items').length
    }), (box, row) => {
      field(box, row, 'kind', 'Item type', 'text', () => Object.entries({ room: 'Room', dish: 'Dish', admission: 'Admission', other: 'Other' }).map(([id, label]) => ({ id, label })), true);
      textFields(box, 'price_item_translations', [['name', 'Item name'], ['features_text', 'Features or dish description', 'textarea']], 'item_id', String(row.id));
      field(box, row, 'guests', 'Guests (rooms only)', 'number');
      field(box, row, 'menu_section_id', 'Menu section (dishes only)', 'text', () => rows('menu_sections').map((section, index) => ({ id: String(section.id), label: name('menu_section_translations', 'section_id', section.id) || `Section ${index + 1}` })));
      field(box, row, 'is_featured', 'Highlighted dish', 'checkbox');
      const priceBox = document.createElement('div'); box.append(priceBox);
      collection(priceBox, 'price_quotes', 'Price', () => ({ id: crypto.randomUUID(), item_id: row.id, audience_code: 'general', price_kind: 'exact', currency_code: 'PEN',
        charging_unit: row.kind === 'room' ? 'room_night' : row.kind === 'dish' ? 'dish' : 'person' }), (quoteBox, quote) => {
        field(quoteBox, quote, 'price_kind', 'Price format', 'text', () => Object.entries({ exact: 'Exact', from: 'From', range: 'Range', on_request: 'Ask the provider', unknown: 'Not confirmed' }).map(([id, label]) => ({ id, label })), true);
        field(quoteBox, quote, 'amount_min', 'Amount / from amount', 'text');
        field(quoteBox, quote, 'amount_max', 'Maximum amount (ranges only)', 'text');
        field(quoteBox, quote, 'currency_code', 'Currency', 'text', () => [{ id: 'PEN', label: 'PEN' }, { id: 'USD', label: 'USD' }]);
        field(quoteBox, quote, 'charging_unit', 'Price applies per', 'text', () => ['person', 'night', 'room_night', 'visit', 'dish', 'other'].map((id) => ({ id, label: id.replaceAll('_', ' ') })), true);
        field(quoteBox, quote, 'source_id', 'Price source', 'text', sourceOptions);
        field(quoteBox, quote, 'checked_on', 'Price checked on', 'date');
        field(quoteBox, quote, 'valid_from', 'Valid from (optional)', 'date'); field(quoteBox, quote, 'valid_until', 'Valid until (optional)', 'date');
        textFields(quoteBox, 'price_quote_translations', [['audience_label', 'Who this price applies to'], ['note', 'Price note', 'textarea']], 'quote_id', String(quote.id));
      }, (quote) => erase('price_quote_translations', 'quote_id', quote.id), (quote) => quote.item_id === row.id);
    }, (row) => {
      const quotes = rows('price_quotes').filter((q) => q.item_id === row.id);
      for (const quote of quotes) erase('price_quote_translations', 'quote_id', quote.id);
      erase('price_quotes', 'item_id', row.id); erase('price_item_translations', 'item_id', row.id);
    });
    if (root.kind === 'lodging' || rows('lodging_details').length) {
      const lodging = section('Booking and stay information');
      const detail = rows('lodging_details')[0] ?? {}; if (!rows('lodging_details').length) rows('lodging_details').push(detail);
      field(lodging, detail, 'booking_url', 'Booking URL (optional)', 'url');
      textFields(lodging, 'lodging_translations', [['stay_note', 'Stay notes', 'textarea']]);
    }
    collection(section(`Services and features (${rows('place_features').length})`), 'place_features', 'Feature', () => ({ id: crypto.randomUUID(), display_order: rows('place_features').length }), (box, row) => {
      textFields(box, 'place_feature_translations', [['description', 'Service or feature']], 'feature_id', String(row.id));
    }, (row) => erase('place_feature_translations', 'feature_id', row.id));
  }
  const invalidListener = (event: Event) => {
    let node = (event.target as HTMLElement).parentElement;
    while (node && node !== form) { if (node instanceof HTMLDetailsElement) node.open = true; node = node.parentElement; }
  };
  form.addEventListener('invalid', invalidListener, true);
  render();
  return {
    read(validate = true): CategorySnapshot | PlaceSnapshot {
      if (validate && !form.reportValidity()) throw new ContentEditorError('Complete the highlighted fields before saving the draft.');
      // Empty optional translations are absent, not invalid empty database rows.
      for (const key of Object.keys(state).filter((key) => key === 'translations' || key.endsWith('_translations'))) {
        state[key] = rows(key).filter((r) => Object.entries(r).some(([k, v]) => !['locale', 'media_id', 'item_id', 'quote_id', 'section_id', 'feature_id'].includes(k) && v !== null && v !== undefined && v !== ''));
        for (const row of rows(key)) {
          if (validate && ['translations', 'place_translations', 'price_item_translations', 'menu_section_translations'].includes(key) && !row.name) throw new ContentEditorError('Add a name for every language containing information, or clear the optional translation.');
        }
      }
      return structuredClone(state) as unknown as CategorySnapshot | PlaceSnapshot;
    },
    destroy() { form.removeEventListener('invalid', invalidListener, true); }
  };
}
