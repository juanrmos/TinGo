import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { LOCALE_STORAGE_KEY } from '../../../src/i18n/locale.ts';
import { WORKSPACE_LOCALE_STORAGE_KEY, createWorkspaceLocaleController } from '../../../src/i18n/workspace-locale.ts';
import { workspaceMessage, workspaceMessageParameters, createWorkspaceTranslator } from '../../../src/i18n/workspace-messages.ts';
import { workspaceMarkup } from '../../../src/i18n/workspace-markup.ts';

const source = new URL('../../../src/', import.meta.url);
const read = (path) => readFile(new URL(path, source), 'utf8');
const dictionaries = { es: JSON.parse(await read('i18n/workspace-es.json')), en: JSON.parse(await read('i18n/workspace-en.json')) };

async function sourceFiles(directory) {
  const files = [];
  for (const entry of await readdir(new URL(directory, source), { withFileTypes: true })) {
    const path = `${directory}${entry.name}`;
    if (entry.isDirectory()) files.push(...await sourceFiles(`${path}/`));
    else if (/\.(ts|astro)$/.test(entry.name)) files.push(path);
  }
  return files;
}

test('workspace dictionaries have identical keys, complete values and identical parameters', () => {
  assert.deepEqual(Object.keys(dictionaries.es).sort(), Object.keys(dictionaries.en).sort());
  for (const key of Object.keys(dictionaries.es)) {
    assert.match(key, /^workspace[A-Z][A-Za-z0-9]*$/, key);
    for (const locale of ['es', 'en']) assert.ok(dictionaries[locale][key].trim().length > 0, `${locale}:${key}`);
    assert.deepEqual(workspaceMessageParameters(dictionaries.es[key]), workspaceMessageParameters(dictionaries.en[key]), key);
  }
});

test('Spanish and English values differ except for deliberately shared words', () => {
  const shared = new Set(['workspaceFormatValue', 'workspaceMediaRecordSize','workspaceAccountsResult', 'workspaceReportsQuote', 'workspaceReportsQuoteWithAudience', 'workspaceReportsSummary',
    'workspaceBusinessesViewLabel', 'workspaceSettingsLanguageSpanish', 'workspaceSettingsLanguageEnglish', 'workspaceCommonNo',
    'workspaceSettingsGeneral', 'workspacePlacesUpdated', 'workspacePlacesDetailByAt', 'workspaceEditorChannelWhatsapp', 'workspaceAccessErrorRateLimited', 'workspaceAccountsErrorRateLimited', 'workspaceNavbarMenu', 'workspaceAlertKindError']);
  const identical = Object.keys(dictionaries.es).filter((key) => dictionaries.es[key] === dictionaries.en[key] && !shared.has(key));
  assert.deepEqual(identical, []);
});

test('every workspace message key referenced by source exists in both dictionaries', async () => {
  const collectionPrefixes = ['Image', 'Source', 'Contact', 'MenuSection', 'Item', 'Price', 'Feature'].map((name) => `workspaceEditor${name}`);
  const referenced = new Set();
  for (const file of [...await sourceFiles('components/'), ...await sourceFiles('ui/'), ...await sourceFiles('i18n/')]) {
    for (const [, key] of (await read(file)).matchAll(/'(workspace[A-Z][A-Za-z0-9]*)'/g)) referenced.add(key);
  }
  for (const prefix of collectionPrefixes) {
    referenced.delete(prefix);
    for (const suffix of ['Legend', 'Remove', 'Add', 'RemoveConfirm']) referenced.add(prefix + suffix);
  }
  assert.deepEqual([...referenced].filter((key) => !Object.hasOwn(dictionaries.es, key) || !Object.hasOwn(dictionaries.en, key)), []);
  const unused = Object.keys(dictionaries.es).filter((key) => !referenced.has(key));
  assert.deepEqual(unused, []);
});

test('interpolation, pluralization and nested messages follow each locale', () => {
  assert.equal(workspaceMessage('es', 'workspaceAccountsSearchResults', { count: 1 }), '1 cuenta en esta página. Selecciona una cuenta para abrir su registro más reciente.');
  assert.equal(workspaceMessage('es', 'workspaceAccountsSearchResults', { count: 3 }), '3 cuentas en esta página. Selecciona una cuenta para abrir su registro más reciente.');
  assert.equal(workspaceMessage('en', 'workspaceAccountsSearchResults', { count: 1 }), '1 account on this page. Select an account to open its latest record.');
  assert.equal(workspaceMessage('en', 'workspaceAccountsSearchResults', { count: 0 }), '0 accounts on this page. Select an account to open its latest record.');
  assert.equal(workspaceMessage('en', 'workspaceOverviewViewsCount', { views: 1200 }), '1,200 page views');
  assert.equal(workspaceMessage('es', 'workspaceOverviewViewsCount', { views: 1 }), '1 visita');
  assert.equal(workspaceMessage('es', 'workspaceAccountsResult', { email: 'a@example.invalid', role: { message: 'workspaceRoleOperator' }, status: { message: 'workspaceAccountsStatusActive' } }),
    'a@example.invalid · Operador · Activa');
  assert.equal(workspaceMessage('en', 'workspaceAccountsResult', { email: 'a@example.invalid', role: { message: 'workspaceRoleOperator' }, status: { message: 'workspaceAccountsStatusActive' } }),
    'a@example.invalid · Operator · Active');
  assert.equal(workspaceMessage('es', 'workspacePlacesSummary', { state: { message: 'workspaceProposalStateDraft' }, categories: 0, places: 2 }), 'Borrador · 0 categorías · 2 lugares');
  assert.throws(() => workspaceMessage('es', 'workspaceReportsReceipt'), /Missing message parameter: id/);
  assert.throws(() => workspaceMessage('es', 'workspaceOverviewViewsCount', { views: 'many' }), /Plural parameter must be a number/);
});

test('dates use Intl in the active locale, show instants in Lima time and keep unparseable values', () => {
  const stamp = { utc: '2026-10-29T23:30:00Z' };
  assert.equal(workspaceMessage('en', 'workspaceAccountsExpires', { expiresAt: stamp }), 'Expires: Oct 29, 2026, 6:30 PM (Lima time)');
  assert.match(workspaceMessage('es', 'workspaceAccountsExpires', { expiresAt: stamp }), /^Caduca: 29 oct 2026,? 18:30 \(hora de Lima\)$/);
  assert.equal(workspaceMessage('en', 'workspaceFormatValue', { value: { utcDay: '2026-10-29' } }), 'Oct 29, 2026');
  assert.match(workspaceMessage('es', 'workspaceFormatValue', { value: { utcDay: '2026-10-29' } }), /^29 oct 2026$/);
  assert.equal(workspaceMessage('en', 'workspaceFormatValue', { value: { utcDay: 'not a date' } }), 'not a date');
  assert.equal(workspaceMessage('es', 'workspaceFormatValue', { value: 12345 }), '12.345');
  assert.equal(workspaceMessage('en', 'workspaceFormatValue', { value: 12345 }), '12,345');
});

test('translators are bound to one locale and markup helpers render Spanish with re-render bindings', () => {
  assert.equal(createWorkspaceTranslator('en')('workspaceNavigationOverview'), 'Home');
  assert.equal(createWorkspaceTranslator('es')('workspaceNavigationOverview'), 'Inicio');
  const { t, i, a } = workspaceMarkup();
  assert.equal(t('workspaceNavigationOverview'), 'Inicio');
  assert.deepEqual(i('workspaceNavigationOverview'), { 'data-i18n': 'workspaceNavigationOverview' });
  assert.deepEqual(i(['workspaceReportsReceipt', { id: 'r1' }]), { 'data-i18n': 'workspaceReportsReceipt', 'data-i18n-params': '{"id":"r1"}' });
  assert.deepEqual(a({ 'aria-label': 'workspaceNavigationLabel' }), { 'aria-label': 'Tareas del espacio de trabajo', 'data-i18n-attrs': '{"aria-label":["workspaceNavigationLabel"]}' });
});

test('workspace presentation code never injects translations or received content as HTML', async () => {
  for (const file of [...await sourceFiles('ui/identity/'), ...await sourceFiles('ui/catalog/'), 'ui/settings/workspace-language.ts', ...await sourceFiles('components/identity/'), ...await sourceFiles('components/catalog/')]) {
    assert.doesNotMatch(await read(file), /innerHTML|outerHTML|insertAdjacentHTML|set:html/, file);
  }
});

test('workspace preference defaults to Spanish regardless of browser language and persists only its own key', () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); } };
  const controller = createWorkspaceLocaleController(() => storage);
  assert.equal(controller.current(), 'es');
  assert.equal(values.size, 0);
  controller.choose('en');
  assert.deepEqual([...values], [[WORKSPACE_LOCALE_STORAGE_KEY, 'en']]);
  assert.equal(WORKSPACE_LOCALE_STORAGE_KEY, 'tingo.workspace.locale');
  assert.ok(!values.has(LOCALE_STORAGE_KEY));
  assert.equal(createWorkspaceLocaleController(() => storage).current(), 'en');
  values.set(WORKSPACE_LOCALE_STORAGE_KEY, 'fr');
  assert.equal(createWorkspaceLocaleController(() => storage).current(), 'es');
  values.set(LOCALE_STORAGE_KEY, 'en');
  values.delete(WORKSPACE_LOCALE_STORAGE_KEY);
  assert.equal(createWorkspaceLocaleController(() => storage).current(), 'es');
  assert.throws(() => controller.choose('fr'), RangeError);
});

test('blocked workspace storage still allows switching during the session and notifies once', () => {
  const denied = () => { throw new Error('Test-only denied preference storage'); };
  for (const storage of [denied, () => ({ getItem: denied, setItem: denied }), () => ({ getItem: () => 'en', setItem: denied })]) {
    const controller = createWorkspaceLocaleController(storage);
    let changes = 0;
    controller.subscribe(() => { changes++; });
    const next = controller.current() === 'en' ? 'es' : 'en';
    controller.choose(next);
    controller.choose(next);
    assert.equal(controller.current(), next);
    assert.equal(changes, 1);
  }
});
