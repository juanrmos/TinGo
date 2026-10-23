import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createSelection } from '../../../src/domain/discovery/selection.ts';
import { directionsUrl } from '../../../src/domain/navigation/directions.ts';

const places = JSON.parse(await readFile(new URL('../../../src/data/places.json', import.meta.url), 'utf8'));

test('selection resolves each real ID without depending on a map', () => {
  const selection = createSelection(places);
  assert.equal(selection.current(), null);
  for (const place of places) {
    assert.equal(selection.select(place.id), place);
    assert.equal(selection.current(), place);
  }
});

test('unknown selection preserves current record, and closing clears it', () => {
  const selection = createSelection(places);
  selection.select('sample-02');
  assert.throws(() => selection.select('unknown'), RangeError);
  assert.equal(selection.current(), places[1]);
  selection.clear();
  assert.equal(selection.current(), null);
});

test('directions navigate from the current Google Maps device location to each unchanged marker', () => {
  for (const place of places) {
    const urlText = directionsUrl(place);
    const url = new URL(urlText);
    assert.equal(url.origin, 'https://www.google.com');
    assert.equal(url.pathname, '/maps/dir/');
    assert.equal(url.searchParams.get('api'), '1');
    assert.equal(url.searchParams.get('destination'), `${place.latitude},${place.longitude}`);
    assert.equal(url.searchParams.get('dir_action'), 'navigate');
    assert.equal(url.searchParams.has('origin'), false);
    assert.match(urlText, /%2C/);
    assert.deepEqual([...url.searchParams.keys()].sort(), ['api', 'destination', 'dir_action']);
  }
});

test('directions reject invalid coordinates rather than guessing a destination', () => {
  for (const [latitude, longitude] of [[NaN, -76], [-9, Infinity], [91, 0], [0, -181], ['-9', -76]]) {
    assert.throws(() => directionsUrl({ latitude, longitude }), TypeError);
  }
});
