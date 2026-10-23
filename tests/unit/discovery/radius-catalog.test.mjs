import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { distanceKm, validRadius, withinRadius } from '../../../src/domain/discovery/radius.ts';
import { parseCatalog } from '../../../src/domain/catalog/catalog.ts';
import { categories } from '../../../src/config/categories.ts';
import { CatalogError, loadCatalog } from '../../../src/infrastructure/http/load-catalog.ts';
import { DEFAULT_RADIUS_KM, MAX_RADIUS_KM } from '../../../src/config/discovery.ts';
import { provinceRegion } from '../../../src/data/province-region.ts';

const places = JSON.parse(await readFile(new URL('../../../src/data/places.json', import.meta.url), 'utf8'));

test('great-circle distances are symmetric, zero at the same marker and match an independent formula', () => {
  const radians = Math.PI / 180;
  for (const a of places) {
    assert.equal(distanceKm(a, a), 0);
    for (const b of places.filter((place) => place !== a)) {
      const cosine = Math.sin(a.latitude * radians) * Math.sin(b.latitude * radians) +
        Math.cos(a.latitude * radians) * Math.cos(b.latitude * radians) * Math.cos((a.longitude - b.longitude) * radians);
      const reference = Math.acos(cosine) * 6371.0088;
      assert.ok(Math.abs(distanceKm(a, b) - reference) < 0.000001);
      assert.equal(distanceKm(a, b), distanceKm(b, a));
    }
  }
});

test('radius boundary includes equality and excludes the same marker just beyond the radius', () => {
  const boundary = distanceKm(places[0], places[1]);
  const ids = (radius) => withinRadius(places, places[0], radius, MAX_RADIUS_KM).map((p) => p.id);
  assert.ok(ids(boundary).includes('sample-02'));
  assert.ok(!ids(boundary - 0.000001).includes('sample-02'));
  assert.ok(ids(boundary + 0.000001).includes('sample-02'));
});

test('default, sparse, empty and maximum filtering use the unchanged catalog', () => {
  assert.equal(DEFAULT_RADIUS_KM, 15);
  assert.equal(validRadius(MAX_RADIUS_KM, MAX_RADIUS_KM), true);
  assert.deepEqual(withinRadius(places, places[0], 1, MAX_RADIUS_KM), [places[0]]);
  assert.deepEqual(withinRadius(places.slice(1), places[0], 1, MAX_RADIUS_KM), []);
  assert.deepEqual(withinRadius(places, places[0], MAX_RADIUS_KM, MAX_RADIUS_KM), places);
  assert.equal(places.length, 5);
});

test('invalid radius and coordinates fail explicitly without guessing a search center', () => {
  for (const radius of [0, -1, NaN, Infinity, '1', MAX_RADIUS_KM + 0.001]) {
    assert.equal(validRadius(radius, MAX_RADIUS_KM), false);
    assert.throws(() => withinRadius(places, places[0], radius, MAX_RADIUS_KM), RangeError);
  }
  assert.equal(validRadius(0.5, MAX_RADIUS_KM), true);
  assert.throws(() => distanceKm({ ...places[0], latitude: NaN }, places[1]), TypeError);
  assert.throws(() => withinRadius(places, { ...places[0], longitude: Infinity }, 1, MAX_RADIUS_KM), TypeError);
});

test('the province-derived ceiling covers every boundary vertex from all navigation-frame corners', () => {
  const { south, west, north, east } = provinceRegion.bounds;
  assert.equal(MAX_RADIUS_KM, Math.ceil(distanceKm({ latitude: south, longitude: west }, { latitude: north, longitude: east })));
  for (const latitude of [south, north]) for (const longitude of [west, east]) {
    const center = { latitude, longitude };
    for (const [vertexLongitude, vertexLatitude] of provinceRegion.ring) {
      assert.ok(distanceKm(center, { latitude: vertexLatitude, longitude: vertexLongitude }) <= MAX_RADIUS_KM);
    }
    assert.deepEqual(withinRadius(places, center, MAX_RADIUS_KM, MAX_RADIUS_KM), places);
  }
});

test('catalog validation retains marker precision and rejects invalid or duplicate records', () => {
  assert.deepEqual(parseCatalog(places, categories), places);
  assert.deepEqual(parseCatalog([], categories), []);
  for (const value of [null, {}, [null], [places[0], places[0]], [{ ...places[0], name: '' }], [{ ...places[0], latitude: 'invalid' }]]) {
    assert.throws(() => parseCatalog(value, categories), TypeError);
  }
});

test('local catalog loads normally without cache bypass and propagates cancellation', async () => {
  const signal = new AbortController().signal;
  const result = await loadCatalog(signal, async (url, options) => {
    assert.equal(url, '/catalog.json');
    assert.deepEqual(options, { signal });
    return new Response(JSON.stringify(places));
  });
  assert.deepEqual(result, places);
});

test('catalog/network errors cannot masquerade as empty nearby results', async () => {
  const signal = new AbortController().signal;
  const cases = [
    [async () => { throw new TypeError('Test-only offline transport'); }, 'network'],
    [async () => new Response('', { status: 503 }), 'catalog'],
    [async () => new Response('invalid JSON'), 'catalog'],
    [async () => new Response('{}'), 'catalog']
  ];
  for (const [fetcher, kind] of cases) {
    await assert.rejects(loadCatalog(signal, fetcher), (error) => error instanceof CatalogError && error.kind === kind);
  }
});
