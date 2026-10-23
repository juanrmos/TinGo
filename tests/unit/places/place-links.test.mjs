import test from 'node:test';
import assert from 'node:assert/strict';
import { placePath, discoveryPath, linkedPlace } from '../../../src/domain/navigation/place-links.ts';
import { createLocaleController } from '../../../src/i18n/locale.ts';

test('public paths retain opaque identity across name and host changes', () => {
  const record = { id: 'stable/id ?#', name: 'Old name', status: 'published' };
  const path = placePath(record.id, 'en');
  assert.equal(path, '/en/places/stable%2Fid%20%3F%23/');
  assert.equal(placePath({ ...record, name: 'New name' }.id, 'en'), path);
  for (const host of ['https://old.example', 'https://new.example']) {
    assert.equal(new URL(path, host).pathname, path);
  }
  const query = new URL(discoveryPath(record.id, 'es'), 'https://example.test').searchParams;
  assert.equal(query.get('place'), record.id);
  assert.equal(query.get('lang'), 'es');
});

test('direct links resolve only published IDs; unsupported and withdrawn IDs have no result', () => {
  const records = [{ id: 'public' }, { id: 'private', status: 'draft' }];
  assert.equal(linkedPlace(records, 'public'), records[0]);
  for (const id of ['missing', 'private', null]) assert.equal(linkedPlace(records, id), undefined);
});

test('explicit link language wins without persisting an automatic choice', () => {
  let writes = 0;
  const controller = createLocaleController(['es-PE'], () => ({
    getItem: () => 'es', setItem: () => { writes++; }
  }), 'en');
  assert.equal(controller.current(), 'en');
  assert.equal(writes, 0);
  controller.choose('es');
  assert.equal(controller.current(), 'es');
  assert.equal(writes, 1);
});
