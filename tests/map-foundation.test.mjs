import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const readJson = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));

test('owner-approved marker values and selected names remain unchanged', async () => {
  const places = await readJson('../src/data/places.json');
  assert.deepEqual(places.filter((place) => place.id.startsWith('sample-')).map(({ id, name, latitude, longitude }) => [id, name, latitude, longitude]), [
    ['sample-01', 'Cueva de las Lechuzas', -9.3289, -76.0274],
    ['sample-02', 'Catarata Gloriapata', -9.4240594275035, -75.98014606693746],
    ['sample-03', 'Catarata Honolulu', -9.446819973932383, -75.98543588691507]
  ]);
  for (const place of places) assert.deepEqual(Object.keys(place).sort(), [
    'categoryId', ...(place.contacts === undefined ? [] : ['contacts']), 'description', 'descriptionEn', 'id', 'latitude', 'longitude', 'name', 'nameEn',
    'sourceCheckedOn', 'sources', 'visitNotes', 'visitNotesEn'
  ]);
});

test('public OSMF source is explicit and local-development-only', async () => {
  const source = await readJson('../src/config/tile-source.json');
  assert.equal(source.url, 'https://tile.openstreetmap.org/{z}/{x}/{y}.png');
  assert.equal(source.localDevelopmentOnly, true);
  assert.equal(source.attributionUrl, 'https://www.openstreetmap.org/copyright');
  assert.match(source.attribution, /OpenStreetMap/);
});
