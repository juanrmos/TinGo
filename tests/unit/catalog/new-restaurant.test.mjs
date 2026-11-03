import test from 'node:test';
import assert from 'node:assert/strict';
import { kindProfile } from '../../../src/ui/catalog/place-kinds.ts';
import { placeReadiness, placeRecommendations } from '../../../src/ui/catalog/place-readiness.ts';

// The snapshot "Add place" creates for a restaurant, before the operator enters anything.
const fresh = () => ({
  root: { category_id: '', kind: 'restaurant', latitude: null, longitude: null, source_checked_on: '2026-11-03' },
  place_translations: [{ locale: 'es', name: '' }]
});
const keys = (state, auto = false) => placeReadiness(state, auto).map((issue) => issue.key);

test('a new restaurant gets a menu, dishes and its own suggested services, and no rooms or admission', () => {
  const profile = kindProfile('restaurant');
  assert.equal(profile.menu, true);
  assert.equal(profile.lodging, false);
  assert.deepEqual(profile.itemKinds, ['dish', 'other']);
  const services = profile.suggestions.map((s) => s.id);
  assert.ok(services.includes('delivery') && services.includes('cards'));
  assert.ok(!services.includes('wifi') && !services.includes('guide'));
});

test('an empty new restaurant lists what is missing, including the featured dish', () => {
  const missing = keys(fresh());
  for (const key of ['workspaceReadyArrival', 'workspaceReadyDates', 'workspaceReadyDescription', 'workspaceReadyPrimaryImage', 'workspaceReadySource', 'workspaceReadyDish']) {
    assert.ok(missing.includes(key), key);
  }
  assert.ok(!missing.includes('workspaceReadyAdmission'), 'admission applies to attractions only');
  assert.ok(!missing.includes('workspaceReadyLodgingRoom'), 'rooms apply to lodging only');
});

test('a dish needs a Spanish description and a per-dish price, and one must be featured', () => {
  const state = fresh();
  state.price_items = [{ id: 'd1', kind: 'dish', menu_section_id: 's1', is_featured: false }];
  state.price_quotes = [];
  state.price_item_translations = [{ item_id: 'd1', locale: 'es', name: 'Juane' }];
  assert.ok(keys(state).includes('workspaceReadyDish'));
  state.price_items[0].is_featured = true;
  state.price_quotes = [{ id: 'q1', item_id: 'd1', price_kind: 'exact', charging_unit: 'person', source_id: 's', checked_on: '2026-11-03' }];
  assert.ok(keys(state).includes('workspaceReadyDish'), 'a person price is not a dish price');
  state.price_quotes[0].charging_unit = 'dish';
  assert.ok(keys(state).includes('workspaceReadyDish'), 'the Spanish description is still missing');
  state.price_item_translations[0].features_text = 'Arroz con gallina envuelto en bijao';
  assert.ok(!keys(state).includes('workspaceReadyDish'));
});

test('a complete new restaurant has nothing pending, only optional advice', () => {
  const state = {
    root: { kind: 'restaurant', category_id: 'c', latitude: -9.29, longitude: -76, arrival_latitude: -9.29, arrival_longitude: -76,
      verified_at: '2026-11-03T00:00:00Z', arrival_verified_at: '2026-11-03T00:00:00Z', source_checked_on: '2026-11-03' },
    place_translations: [{ locale: 'es', name: 'Sabor Selvático', description: 'Cocina amazónica' }],
    place_media: [{ media_id: 'm', is_primary: true }], place_media_translations: [{ media_id: 'm', locale: 'es', alt_text: 'Fachada' }],
    place_sources: [{ source_id: 's', checked_on: '2026-11-03' }],
    menu_sections: [{ id: 's1' }], menu_section_translations: [{ section_id: 's1', locale: 'es', name: 'Platos de fondo' }],
    price_items: [{ id: 'd1', kind: 'dish', menu_section_id: 's1', is_featured: true }],
    price_item_translations: [{ item_id: 'd1', locale: 'es', name: 'Juane', features_text: 'Arroz con gallina envuelto en bijao' }],
    price_quotes: [{ id: 'q1', item_id: 'd1', price_kind: 'exact', charging_unit: 'dish', source_id: 's', checked_on: '2026-11-03' }]
  };
  assert.deepEqual(keys(state), []);
  assert.deepEqual(placeRecommendations(state).map((tip) => tip.key), ['workspaceTipFeatures', 'workspaceTipHours', 'workspaceTipContact']);
  state.place_features = [{ id: 'f' }]; state.place_contacts = [{ id: 'c' }]; state.place_translations[0].hours_text = '12 a 22 h';
  assert.deepEqual(placeRecommendations(state), []);
});

test('references are not listed as pending when a source can be added for the operator', () => {
  assert.ok(keys(fresh()).includes('workspaceReadySource'));
  assert.ok(!keys(fresh(), true).includes('workspaceReadySource'));
});
