import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { WorkspaceMessageKey, WorkspaceMessageParameters } from '../../i18n/workspace-messages';
import { copySpanishToEnglishFields } from './bilingual-assistant';
import {
  SAFE_HTTP_URL_PATTERN,
  endOfTodayLocal,
  getTranslationPlaceholder,
  normalizeHttpUrl,
  nowLocalDateTime,
  sanitizeHttpUrlInput,
  sanitizeSingleLineText,
  todayDate
} from './place-inputs';

export type Row = Record<string, string | number | boolean | null | undefined>;
// An option is either stored data shown verbatim or a message that follows the interface language.
export type Choice = { id: string; label: string } | { id: string; key: WorkspaceMessageKey; parameters?: WorkspaceMessageParameters };

export interface EditorFieldContext {
  readonly: boolean;
  language: WorkspaceLanguage;
  changed: () => void;
  translations: (key: string, locale: string, foreign?: string, id?: string) => Row;
  addReference: (refresh: () => void) => void;
  refreshReferences: () => void;
}

export function createFieldHelpers(ctx: EditorFieldContext) {
  const { readonly, language, changed, translations, addReference, refreshReferences } = ctx;

  function attachQuickButton(control: HTMLElement, textOrKey: WorkspaceMessageKey | string, onClick: () => void, isKey = true) {
    if (readonly || !control.parentElement) return;
    const row = document.createElement('div');
    row.className = 'content-control-inline';
    control.parentElement.insertBefore(row, control);
    row.append(control);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'content-quick-btn';
    if (isKey) language.set(button, textOrKey as WorkspaceMessageKey);
    else button.textContent = textOrKey;
    button.addEventListener('click', onClick);
    row.append(button);
  }

  function field(parent: HTMLElement, row: Row, key: string, label: WorkspaceMessageKey, type = 'text', options?: () => Choice[], required = false) {
    const wrapper = document.createElement('div'), caption = document.createElement('label');
    wrapper.className = type === 'checkbox' ? 'content-field content-field--checkbox-inline' : 'content-field'; language.set(caption, label);
    const control = document.createElement(options ? 'select' : type === 'textarea' ? 'textarea' : 'input');
    control.id = 'content-field-' + crypto.randomUUID(); caption.htmlFor = control.id;
    control.dataset.field = key;
    control.disabled = readonly; control.required = required;
    if (control instanceof HTMLInputElement) {
      control.type = type; control.maxLength = 10000;
      if (type === 'number') control.step = /latitude|longitude/.test(key) ? '0.000001' : 'any';
      if (type === 'date') control.max = todayDate();
      if (type === 'datetime-local') control.max = endOfTodayLocal();
      if (type === 'url') {
        control.maxLength = 2048; control.pattern = SAFE_HTTP_URL_PATTERN;
        language.attribute(control, 'placeholder', 'workspaceEditorPlaceholderUrl');
        control.addEventListener('keydown', (event) => { if (event.key === ' ') event.preventDefault(); });
      }
      if (type === 'checkbox') control.checked = Boolean(row[key]);
    }
    if (options) {
      const refresh = () => {
        const selected = String(row[key] ?? ''), choices = options();
        if (selected && !choices.some((c) => c.id === selected)) choices.push({ id: selected, key: 'workspaceEditorRetained' });
        const placeholder = new Option('', ''); language.set(placeholder, required ? 'workspaceEditorChoose' : 'workspaceEditorNone');
        control.replaceChildren(placeholder, ...choices.map((choice) => {
          const option = new Option('', choice.id);
          if ('key' in choice) language.set(option, choice.key, choice.parameters); else option.text = choice.label;
          return option;
        }));
        control.value = selected;
      };
      addReference(refresh); refresh();
    } else if (type === 'datetime-local' && row[key]) {
      const date = new Date(String(row[key]));
      if (Number.isFinite(date.getTime())) control.value = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    } else if (type !== 'checkbox') control.value = String(row[key] ?? '');

    control.addEventListener('input', () => {
      if (readonly) return;
      if (control instanceof HTMLInputElement && type === 'checkbox') row[key] = control.checked;
      else if (type === 'number') row[key] = control.value === '' ? null : Number(control.value);
      else if (type === 'datetime-local') row[key] = control.value ? new Date(control.value).toISOString() : null;
      else {
        if (control instanceof HTMLInputElement && type === 'url') {
          const cleanUrl = sanitizeHttpUrlInput(control.value);
          if (cleanUrl !== control.value) control.value = cleanUrl;
        } else if (control instanceof HTMLInputElement && type === 'text') {
          const cleanText = sanitizeSingleLineText(control.value, control.maxLength > 0 ? control.maxLength : 10000);
          if (cleanText !== control.value) control.value = cleanText;
        }
        row[key] = control.value || null;
      }
      changed();
    });

    control.addEventListener('blur', () => {
      if (!readonly && control instanceof HTMLInputElement) {
        if (type === 'url' && control.value) {
          const normalized = normalizeHttpUrl(control.value);
          if (normalized !== control.value) { control.value = normalized; row[key] = normalized || null; changed(); }
        } else if (type === 'text' && control.value) {
          const trimmed = control.value.trim();
          if (trimmed !== control.value) { control.value = trimmed; row[key] = trimmed || null; changed(); }
        } else if ((type === 'date' || type === 'datetime-local') && control.max && control.value && control.value > control.max) {
          control.value = control.max;
          row[key] = type === 'datetime-local' ? new Date(control.value).toISOString() : control.value;
          changed();
        }
      } else if (!readonly && control instanceof HTMLTextAreaElement && control.value) {
        const trimmed = control.value.trim();
        if (trimmed !== control.value) { control.value = trimmed; row[key] = trimmed || null; changed(); }
      }
      refreshReferences();
    });

    wrapper.append(caption, control);
    if (type === 'datetime-local') {
      attachQuickButton(control, 'workspaceEditorNow', () => {
        if (!(control instanceof HTMLInputElement) || readonly) return;
        control.value = nowLocalDateTime();
        row[key] = new Date(control.value).toISOString();
        control.dispatchEvent(new Event('input', { bubbles: true }));
      });
      const help = document.createElement('span'); help.className = 'content-field-help'; help.id = control.id + '-help';
      language.set(help, 'workspaceEditorLocalTime', { zone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      control.setAttribute('aria-describedby', help.id); wrapper.append(help);
    }
    parent.append(wrapper); return control;
  }

  function rowGrid(parent: HTMLElement, columns: 2 | 3 = 2) {
    const row = document.createElement('div');
    row.className = 'content-field-row';
    if (columns === 3) row.dataset.cols = '3';
    parent.append(row);
    return row;
  }

  function textFields(parent: HTMLElement, table: string, fields: [string, WorkspaceMessageKey, string?][], foreign?: string, id?: string, compactVisitor = false) {
    const grid = document.createElement('div');
    grid.className = compactVisitor ? 'content-bilingual-grid content-bilingual-grid--visitor' : 'content-bilingual-grid';
    for (const locale of ['es', 'en'] as const) {
      const group = document.createElement('fieldset'), legend = document.createElement('legend');
      group.className = 'content-locale-group';
      language.set(legend, locale === 'es' ? 'workspaceEditorLocaleSpanish' : 'workspaceEditorLocaleEnglish'); group.append(legend);
      const row = translations(table, locale, foreign, id);
      if (!readonly) {
        const bar = document.createElement('div');
        bar.className = 'content-bilingual-assist';
        if (locale === 'en') {
          const fill = document.createElement('button');
          fill.type = 'button';
          fill.className = 'content-assist-btn';
          language.set(fill, 'workspaceEditorFillEnglishFromSpanish');
          fill.addEventListener('click', () => {
            const spanish = translations(table, 'es', foreign, id);
            const keys = fields.map(([key]) => key);
            const filled = copySpanishToEnglishFields(spanish, row, keys);
            if (!filled.length) return;
            for (const key of filled) {
              const input = group.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[data-field="${key}"]`);
              if (input) input.value = String(row[key] ?? '');
            }
            changed();
          });
          bar.append(fill);
        } else {
          bar.classList.add('content-bilingual-assist--spacer');
          bar.setAttribute('aria-hidden', 'true');
        }
        group.append(bar);
      }
      const controlsByKey = new Map<string, HTMLInputElement | HTMLTextAreaElement>();
      if (compactVisitor) {
        const topRow = rowGrid(group, 2);
        const subGrid = document.createElement('div');
        subGrid.className = 'content-visitor-subgrid';
        for (const [key, label, type] of fields) {
          const target = key === 'name' || key === 'hours_text' ? topRow : key === 'description' ? group : subGrid;
          const ctrl = field(target, row, key, label, type ?? 'text', undefined, key === 'name' && locale === 'es') as HTMLInputElement | HTMLTextAreaElement;
          ctrl.placeholder = getTranslationPlaceholder(table, key, locale);
          controlsByKey.set(key, ctrl);
        }
        if (subGrid.children.length) group.append(subGrid);
      } else {
        for (const [key, label, type] of fields) {
          const ctrl = field(group, row, key, label, type ?? 'text', undefined, key === 'name' && locale === 'es') as HTMLInputElement | HTMLTextAreaElement;
          ctrl.placeholder = getTranslationPlaceholder(table, key, locale);
          controlsByKey.set(key, ctrl);
        }
      }
      const nameCtrl = controlsByKey.get('name');
      const audienceCtrl = controlsByKey.get('audience_label');
      const nameRequiredTable = ['translations', 'place_translations', 'price_item_translations', 'menu_section_translations'].includes(table);
      const syncLocaleRequirements = () => {
        if (nameCtrl) {
          if (locale === 'es' || (nameRequiredTable && fields.some(([key]) => key !== 'name' && String(row[key] ?? '').trim() !== ''))) {
            nameCtrl.required = true;
          } else {
            nameCtrl.required = false;
          }
          if (nameCtrl instanceof HTMLInputElement) nameCtrl.maxLength = 160;
        }
        if (audienceCtrl) {
          audienceCtrl.required = String(row.note ?? '').trim() !== '';
          if (audienceCtrl instanceof HTMLInputElement) audienceCtrl.maxLength = 120;
        }
      };
      syncLocaleRequirements();
      group.addEventListener('input', syncLocaleRequirements);
      if (locale === 'en' && !readonly) {
        const fillBtn = group.querySelector<HTMLButtonElement>('.content-assist-btn');
        fillBtn?.addEventListener('click', syncLocaleRequirements);
      }
      grid.append(group);
    }
    parent.append(grid);
  }

  function setChoice(node: HTMLElement, choice: Choice) {
    if ('key' in choice) language.set(node, choice.key, choice.parameters);
    else node.textContent = choice.label;
  }

  function chip(parent: HTMLElement, key: WorkspaceMessageKey, warning = false) {
    const node = document.createElement('span'); node.className = 'content-chip'; if (warning) node.dataset.tone = 'warning'; language.set(node, key); parent.append(' ', node);
  }

  return { attachQuickButton, field, rowGrid, textFields, setChoice, chip };
}
