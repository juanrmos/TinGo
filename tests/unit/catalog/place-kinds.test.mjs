import test from 'node:test';
import assert from 'node:assert/strict';
import { kindProfile, placeKinds } from '../../../src/ui/catalog/place-kinds.ts';
import { placeReadiness } from '../../../src/ui/catalog/place-readiness.ts';

test('each kind offers the item kind its publication rule requires', () => {
  assert.ok(kindProfile('lodging').itemKinds.includes('room'));
  assert.ok(kindProfile('restaurant').itemKinds.includes('dish'));
  assert.ok(kindProfile('attraction').itemKinds.includes('admission'));
  assert.deepEqual(kindProfile('other').itemKinds, ['other']);
});

test('menu sections and stay details are exclusive to their kind', () => {
  for (const kind of placeKinds) {
    assert.equal(kindProfile(kind).menu, kind === 'restaurant');
    assert.equal(kindProfile(kind).lodging, kind === 'lodging');
  }
});

test('an item kind of another place kind is not offered, except the generic one', () => {
  for (const kind of placeKinds) {
    for (const item of kindProfile(kind).itemKinds) {
      if (item === 'other') continue;
      const wanted = { room: 'lodging', dish: 'restaurant', admission: 'attraction' }[item];
      assert.equal(kind, wanted);
    }
  }
});

test('readiness only asks for item kinds the profile offers', () => {
  const base = (kind) => ({ root: { kind }, place_translations: [], place_media: [], place_sources: [], price_items: [], price_quotes: [], price_item_translations: [] });
  const asked = { lodging: 'workspaceReadyLodgingRoom', restaurant: 'workspaceReadyDish' };
  for (const [kind, key] of Object.entries(asked)) {
    assert.ok(placeReadiness(base(kind)).some((issue) => issue.key === key));
    assert.ok(kindProfile(kind).itemKinds.includes(kind === 'lodging' ? 'room' : 'dish'));
  }
});

test('suggested services exist for kinds that need them, with both languages and unique ids', () => {
  for (const kind of placeKinds) {
    const list = kindProfile(kind).suggestions;
    assert.equal(list.length > 0, kind !== 'other');
    assert.equal(new Set(list.map((s) => s.id)).size, list.length);
    assert.equal(new Set(list.map((s) => s.es.toLowerCase())).size, list.length);
    for (const s of list) assert.ok(s.es.trim() && s.en.trim());
  }
});
