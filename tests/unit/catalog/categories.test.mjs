import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { categoryPlaces, visibleCategories, placeName, parsePublishedCategories } from '../../../src/domain/catalog/categories.ts';
import { parseCatalog } from '../../../src/domain/catalog/catalog.ts';
import { loadCatalog } from '../../../src/infrastructure/http/load-catalog.ts';
import { categories, MINIMUM_CATEGORY_PLACES } from '../../../src/config/categories.ts';

const places = JSON.parse(await readFile(new URL('../../../src/data/places.json', import.meta.url), 'utf8'));

test('catalog category validation uses the supplied definitions independently of configured categories', () => {
  const first = Object.freeze([{ id: 'test-only-first' }]);
  const second = Object.freeze([{ id: 'test-only-second' }]);
  const record = { ...places[0], categoryId: first[0].id };
  assert.equal(parseCatalog([record], first)[0].categoryId, first[0].id);
  assert.throws(() => parseCatalog([record], second), TypeError);
  assert.equal(parseCatalog([{ ...record, categoryId: second[0].id }], second)[0].categoryId, second[0].id);
  assert.equal(parseCatalog([record], first)[0].categoryId, first[0].id);
  assert.throws(() => parseCatalog([places[0]], first), TypeError);
  assert.throws(() => parseCatalog([record], []), TypeError);
  assert.equal(parseCatalog([{ ...record, categoryId: undefined }], []).length, 1);
  assert.equal(categories.some((category) => category.id === first[0].id), false);
});

test('published category parsing returns immutable public fields without changing the input', () => {
  const input = [{ id: 'test-only', es: 'Synthetic ES', en: 'Synthetic EN', icon: 'pin', privateEvidence: 'PRIVATE' }];
  const parsed = parsePublishedCategories(input);
  assert.deepEqual(parsed, [{ id: 'test-only', es: 'Synthetic ES', en: 'Synthetic EN', icon: 'pin' }]);
  assert.ok(Object.isFrozen(parsed) && Object.isFrozen(parsed[0]));
  assert.equal(input[0].privateEvidence, 'PRIVATE');
  assert.deepEqual(parsePublishedCategories([]), []);
});

test('published category parsing rejects duplicates and invalid identities, translations and icons', () => {
  const category = { id: 'test-only', es: 'Synthetic ES', en: 'Synthetic EN', icon: 'pin' };
  for (const value of [null, {}, [null], [category, category]]) {
    assert.throws(() => parsePublishedCategories(value), TypeError);
  }
  for (const patch of [{ id: '' }, { id: 'Bad ID' }, { es: ' ' }, { en: null },
    { icon: '<svg/>' }, { icon: '' }]) {
    assert.throws(() => parsePublishedCategories([{ ...category, ...patch }]), TypeError);
  }
});

test('confirmed category and translations cover all three unchanged marker IDs', () => {
  assert.equal(MINIMUM_CATEGORY_PLACES, 1);
  assert.deepEqual(visibleCategories(places, categories, MINIMUM_CATEGORY_PLACES), [
    { ...categories[0], count: 3 }, { ...categories[1], count: 2 }
  ]);
  assert.equal(visibleCategories([places[3]], categories, MINIMUM_CATEGORY_PLACES)[0].id, 'hotels');
  assert.deepEqual(categoryPlaces(places, 'natural-attractions').map((place) => placeName(place, 'en')), [
    "Cueva de las Lechuzas (Owls' Cave)", 'Gloriapata Waterfall', 'Honolulu Waterfall'
  ]);
  assert.equal(placeName(places[2], 'es'), 'Catarata Honolulu');
  assert.equal(placeName({ ...places[0], nameEn: undefined }, 'en'), places[0].name);
});

test('catalog-wide threshold includes equality and above; hidden categories retain All places access', () => {
  // Test-only extra record, never exported to the real catalog.
  const extra = { ...places[0], id: 'test-only-extra' };
  for (const [records, count] of [[places.slice(0, 2), 0], [places, 1], [[...places, extra], 1]]) {
    assert.equal(visibleCategories(records, categories, 3).length, count);
    assert.equal(categoryPlaces(records).length, records.length);
  }
  assert.equal(visibleCategories(places, categories, 4).length, 0);
  assert.equal(visibleCategories(places.slice(0, 2), categories, 2).length, 1);
  assert.deepEqual(categoryPlaces(places, 'natural-attractions'), places.slice(0, 3));
  assert.deepEqual(categoryPlaces(places, 'hotels').map((place) => place.id), ['hotel-shushupe', 'hotel-villa-rosa']);
  assert.ok(!visibleCategories(places, categories, 3).some((category) => category.id === 'hotels'));
  assert.deepEqual(categoryPlaces(places, 'unavailable'), []);
  for (const minimum of [0, -1, 1.5, NaN]) assert.throws(() => visibleCategories(places, categories, minimum), RangeError);
});

test('drafts never count or reach the client catalog; malformed metadata fails validation', async () => {
  const records = [...places.slice(0, 2), { ...places[2], status: 'draft' }];
  assert.equal(visibleCategories(records, categories, 3).length, 0);
  assert.equal(categoryPlaces(records).length, 2);
  const loaded = await loadCatalog(new AbortController().signal, async () => new Response(JSON.stringify(records)));
  assert.deepEqual(loaded, places.slice(0, 2));
  for (const patch of [{ nameEn: '' }, { categoryId: 'unknown' }, { status: 'unknown' }]) {
    assert.throws(() => parseCatalog([{ ...places[0], ...patch }], categories), TypeError);
  }
});
