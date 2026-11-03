import test from 'node:test';
import assert from 'node:assert/strict';
import { placeFacts } from '../../../src/application/catalog/public-catalog.ts';

const quote = (min, unit, kind = 'exact') => ({ id: 'q' + min, kind, min, max: null, currency: 'PEN', unit, checkedOn: null, validFrom: null, validUntil: null, audience: {} });
const item = (kind, quotes, extra = {}) => ({ id: kind + quotes.length, kind, sectionId: null, featured: false, guests: null, texts: [{ locale: 'es', name: 'Nombre ' + kind, features: null }], quotes, ...extra });
const place = (kind, extra) => ({ kind, admissionMode: null, texts: [{ locale: 'es', name: 'Lugar', description: 'd', hours: '8 a 17 h', visitNotes: null, access: null, admission: null, stayNote: null }], items: [], ...extra });

test('a free attraction shows free admission and its hours', () => {
  const facts = placeFacts(place('attraction', { admissionMode: 'free' }), 'es');
  assert.equal(facts.admission, 'free');
  assert.equal(facts.hours.text, '8 a 17 h');
});
test('a paid attraction shows the lowest admission price per person or visit', () => {
  const facts = placeFacts(place('attraction', { admissionMode: 'paid', items: [item('admission', [quote('15.00', 'person'), quote('5.00', 'visit')])] }), 'es');
  assert.deepEqual(facts.admission, { min: '5.00', currency: 'PEN' });
});
test('a lodging shows the lowest nightly rate and no hours', () => {
  const facts = placeFacts(place('lodging', { items: [item('room', [quote('120.00', 'night')]), item('room', [quote('90.00', 'room_night')])] }), 'es');
  assert.deepEqual(facts.nightlyFrom, { min: '90.00', currency: 'PEN' });
  assert.equal(facts.hours, null);
});
test('a restaurant lists only featured dishes', () => {
  const facts = placeFacts(place('restaurant', { items: [item('dish', [quote('20.00', 'dish')], { featured: true }), item('dish', [quote('18.00', 'dish')])] }), 'es');
  assert.equal(facts.featuredDishes.length, 1);
  assert.equal(facts.admission, null);
});
test('on request prices never become a from price', () => {
  assert.equal(placeFacts(place('lodging', { items: [item('room', [{ ...quote('0', 'night'), kind: 'on_request', min: null }])] }), 'es').nightlyFrom, null);
});
