import test from 'node:test';
import assert from 'node:assert/strict';
import { placeReadiness, placeRecommendations } from '../../../src/ui/catalog/place-readiness.ts';

const keys = (state) => placeReadiness(state).map((issue) => issue.key);
const complete = () => ({
  root: { kind: 'attraction', category_id: 'c', latitude: -4, longitude: -73, arrival_latitude: -4, arrival_longitude: -73,
    verified_at: '2026-10-01T00:00:00Z', source_checked_on: '2026-10-01', arrival_verified_at: '2026-10-01T00:00:00Z', admission_mode: 'free' },
  place_translations: [{ locale: 'es', name: 'Cueva', description: 'Una cueva' }],
  place_media: [{ media_id: 'm', is_primary: true }], place_media_translations: [{ media_id: 'm', locale: 'es', alt_text: 'Entrada' }],
  place_sources: [{ source_id: 's', checked_on: '2026-10-01' }], price_items: [], price_quotes: [], price_item_translations: []
});

test('a complete free attraction has nothing pending', () => {
  assert.deepEqual(keys(complete()), []);
});

test('an empty draft lists each missing publication requirement with its step', () => {
  const issues = placeReadiness({ root: { kind: 'attraction' }, place_translations: [{ locale: 'es', name: 'X' }] });
  assert.deepEqual(issues.map((i) => [i.step, i.key]), [
    ['basic', 'workspaceReadyArrival'], ['basic', 'workspaceReadyDates'], ['basic', 'workspaceReadyAdmission'],
    ['visitor', 'workspaceReadyDescription'], ['media', 'workspaceReadyPrimaryImage'], ['media', 'workspaceReadySource']
  ]);
});

test('images need Spanish alternative text and a primary image', () => {
  const state = complete(); state.place_media_translations = []; state.place_media[0].is_primary = false;
  assert.deepEqual(keys(state), ['workspaceReadyPrimaryImage', 'workspaceReadyImageAlt']);
});

test('a paid attraction needs a priced admission per person or visit', () => {
  const state = complete(); state.root.admission_mode = 'paid';
  assert.deepEqual(keys(state), ['workspaceReadyAdmissionPrice']);
  state.price_items = [{ id: 'i', kind: 'admission' }];
  state.price_quotes = [{ id: 'q', item_id: 'i', price_kind: 'exact', charging_unit: 'person', checked_on: '2026-10-01', source_id: 's' }];
  assert.deepEqual(keys(state), []);
});

test('priced quotes need a check date and a source listed on the place', () => {
  const state = complete(); state.root.admission_mode = 'paid'; state.price_items = [{ id: 'i', kind: 'admission' }];
  state.price_quotes = [{ id: 'q', item_id: 'i', price_kind: 'from', charging_unit: 'visit', checked_on: null, source_id: 'other' }];
  assert.deepEqual(keys(state), ['workspaceReadyQuote']);
});

test('lodging needs a room priced per night and restaurants a featured, priced dish', () => {
  const lodging = complete(); lodging.root.kind = 'lodging'; lodging.root.admission_mode = null;
  assert.deepEqual(keys(lodging), ['workspaceReadyLodgingRoom']);
  const restaurant = complete(); restaurant.root.kind = 'restaurant';
  assert.deepEqual(keys(restaurant), ['workspaceReadyDish']);
  restaurant.price_items = [{ id: 'd', kind: 'dish', is_featured: true }];
  restaurant.price_item_translations = [{ item_id: 'd', locale: 'es', name: 'Juane', features_text: 'Arroz' }];
  restaurant.price_quotes = [{ id: 'q', item_id: 'd', price_kind: 'exact', charging_unit: 'dish', checked_on: '2026-10-01', source_id: 's' }];
  assert.deepEqual(keys(restaurant), []);
});

test('a linked business needs an address or Spanish access text', () => {
  const state = complete(); state.root.business_id = 'b';
  assert.deepEqual(keys(state), ['workspaceReadyAddress']);
  state.root.address = 'Calle 1';
  assert.deepEqual(keys(state), []);
});

test('recommendations are advice only and never appear among the requirements', () => {
  const lodging = { root: { kind: 'lodging' }, place_translations: [{ locale: 'es', name: 'X' }] };
  assert.deepEqual(placeRecommendations(lodging).map((t) => t.key), ['workspaceTipFeatures', 'workspaceTipContact']);
  assert.ok(placeReadiness(lodging).every((issue) => !issue.key.startsWith('workspaceTip')));
  assert.deepEqual(placeRecommendations({ root: { kind: 'other' } }), []);
  assert.deepEqual(placeRecommendations({ ...lodging, place_features: [{ id: 'f' }], place_contacts: [{ id: 'c' }] }), []);
});

test('references are not listed as pending when a registered source can be added for the operator', () => {
  const draft = { root: { kind: 'attraction' }, place_translations: [{ locale: 'es', name: 'X' }], place_sources: [], price_quotes: [{ id: 'q', price_kind: 'exact' }] };
  assert.ok(placeReadiness(draft).some((i) => i.key === 'workspaceReadySource'));
  assert.ok(placeReadiness(draft).some((i) => i.key === 'workspaceReadyQuote'));
  assert.ok(placeReadiness(draft, true).every((i) => i.key !== 'workspaceReadySource' && i.key !== 'workspaceReadyQuote'));
});
