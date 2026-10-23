import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRegion } from '../../../src/domain/discovery/region.ts';
import { provinceRegion } from '../../../src/data/province-region.ts';
import { DISCOVERY_CENTER } from '../../../src/config/discovery.ts';
import { loadCatalog } from '../../../src/infrastructure/http/load-catalog.ts';

const places = JSON.parse(await readFile(new URL('../../../src/data/places.json', import.meta.url), 'utf8'));
const point = (longitude, latitude) => ({ latitude, longitude });
// A concave ring distinguishes provincial membership from its rectangular extent.
const concave = createRegion([[0, 0], [4, 0], [4, 1], [1, 1], [1, 4], [0, 4], [0, 0]]);

test('approved full-precision province contains the reference center and unchanged sample', () => {
  assert.equal(provinceRegion.ring.length, 5967);
  assert.deepEqual(provinceRegion.ring[0], provinceRegion.ring.at(-1));
  assert.deepEqual(DISCOVERY_CENTER, { latitude: -9.29532, longitude: -75.99574 });
  assert.ok(provinceRegion.contains(DISCOVERY_CENTER));
  assert.ok(places.every(provinceRegion.contains));
  for (const position of provinceRegion.ring) assert.ok(provinceRegion.contains(point(...position)));
  assert.equal(provinceRegion.contains(point(-75.99574, -8.4)), true);
  assert.equal(provinceRegion.contains(point(-76.45, -8.35)), false); // Inside bounding rectangle.
  assert.equal(provinceRegion.contains(point(-77.03, -12.05)), false);
});

test('polygon membership includes edges and vertices, rejects concavities and invalid coordinates', () => {
  for (const p of [point(0, 0), point(0, 2), point(1, 2), point(2, 1), point(0.5, 3)]) {
    assert.equal(concave.contains(p), true);
  }
  for (const p of [point(2, 2), point(1.000001, 2), point(-0.000001, 2), point(NaN, 1), point(1, Infinity)]) {
    assert.equal(concave.contains(p), false);
  }
  assert.throws(() => createRegion([[0, 0], [1, 0], [1, 1], [0, 1]]), TypeError);
});

test('client catalog removes exterior listings even in All places and keeps boundary listings', async () => {
  const [longitude, latitude] = provinceRegion.ring[0];
  const boundaryPlace = { id: 'test-border', name: 'Test-only boundary point', longitude, latitude };
  const exterior = { id: 'test-exterior', name: 'Test-only exterior point', longitude: -76.45, latitude: -8.35 };
  const result = await loadCatalog(new AbortController().signal,
    async () => new Response(JSON.stringify([...places, boundaryPlace, exterior])));
  assert.deepEqual(result, [...places, boundaryPlace]);
  const empty = await loadCatalog(new AbortController().signal, async () => new Response(JSON.stringify([exterior])));
  assert.deepEqual(empty, []);
});
