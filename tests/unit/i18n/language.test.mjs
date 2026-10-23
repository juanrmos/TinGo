import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createLocaleController, resolveLocale, LOCALE_STORAGE_KEY } from '../../../src/i18n/locale.ts';
import { message } from '../../../src/i18n/messages.ts';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const dictionaries = { es: JSON.parse(await read('../../../src/i18n/es.json')), en: JSON.parse(await read('../../../src/i18n/en.json')) };
const parameters = (value) => [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

test('every interface key and interpolation parameter exists in both JSON dictionaries', () => {
  assert.deepEqual(Object.keys(dictionaries.es).sort(), Object.keys(dictionaries.en).sort());
  for (const key of Object.keys(dictionaries.es)) {
    for (const locale of ['es', 'en']) assert.ok(dictionaries[locale][key].trim().length > 0, `${locale}:${key}`);
    assert.deepEqual(parameters(dictionaries.es[key]), parameters(dictionaries.en[key]), key);
  }
});

test('static page translation bindings all reference existing dictionary keys', async () => {
  const page = await read('../../../src/components/discovery/DiscoveryShell.astro');
  for (const [, key] of page.matchAll(/data-i18n(?:-label)?="([^"]+)"/g)) {
    assert.ok(Object.hasOwn(dictionaries.es, key), key);
  }
});

test('remembered explicit choice precedes browser languages; regional languages resolve with Spanish fallback', () => {
  assert.equal(resolveLocale('es', ['en-US']), 'es');
  assert.equal(resolveLocale('en', ['es-PE']), 'en');
  assert.equal(resolveLocale(null, ['en-GB']), 'en');
  assert.equal(resolveLocale(null, ['ES-pe']), 'es');
  assert.equal(resolveLocale(null, ['fr-FR', 'en-US']), 'en');
  assert.equal(resolveLocale('invalid', ['fr-FR']), 'es');
  assert.equal(resolveLocale(null, []), 'es');
});

test('only an explicit choice is saved, using only the locale preference key', () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); } };
  const controller = createLocaleController(['en-US'], () => storage);
  assert.equal(controller.current(), 'en');
  assert.equal(values.size, 0);
  controller.choose('es');
  assert.deepEqual([...values], [[LOCALE_STORAGE_KEY, 'es']]);
  assert.equal(createLocaleController(['en-US'], () => storage).current(), 'es');
});

test('denied storage access, read or write does not prevent switching or notifying once', () => {
  const denied = () => { throw new Error('Test-only denied preference storage'); };
  for (const storage of [denied, () => ({ getItem: denied, setItem: denied }), () => ({ getItem: () => 'en', setItem: denied })]) {
    const controller = createLocaleController(['en-US'], storage);
    let changes = 0;
    const unsubscribe = controller.subscribe(() => { changes++; });
    controller.choose('es');
    assert.equal(controller.current(), 'es');
    assert.equal(changes, 1);
    controller.choose('es');
    assert.equal(changes, 1);
    unsubscribe();
    controller.choose('en');
    assert.equal(changes, 1);
  }
});

test('translations safely interpolate names and counts without changing proper place names', async () => {
  const places = JSON.parse(await read('../../../src/data/places.json'));
  for (const locale of ['es', 'en']) {
    assert.ok(message(locale, 'placesCount', { count: 3 }).includes('3'));
    for (const place of places) assert.ok(message(locale, 'directionsLabel', { name: place.name }).includes(place.name));
  }
  assert.equal(message('es', 'directions'), 'Cómo llegar');
  assert.equal(message('en', 'directions'), 'Get directions');
  assert.throws(() => message('es', 'placesCount'), /Missing message parameter/);
});
