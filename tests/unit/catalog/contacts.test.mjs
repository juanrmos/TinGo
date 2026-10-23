import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseContacts, contactUrl } from '../../../src/domain/catalog/contacts.ts';
import { parseCatalog } from '../../../src/domain/catalog/catalog.ts';
import { categories } from '../../../src/config/categories.ts';
import { loadCatalog } from '../../../src/infrastructure/http/load-catalog.ts';

// Reserved NANP fictional numbers; these are never part of the published fixture.
const phone = { id: 'phone-main', type: 'phone', number: '+12025550101', order: 0 };
const place = { id: 'test-only-contact', name: 'Contact test only', latitude: -9.3289, longitude: -76.0274 };

test('contacts preserve configured order with stable ID tie-breaking across channel types', () => {
  const input = [
    { ...phone, id: 'phone-z', order: 1 },
    { ...phone, id: 'whatsapp', type: 'whatsapp', order: 0 },
    { ...phone, id: 'phone-a', order: 1 }
  ];
  const result = parseContacts(input);
  assert.deepEqual(result.map((item) => item.id), ['whatsapp', 'phone-a', 'phone-z']);
  assert.deepEqual(input.map((item) => item.id), ['phone-z', 'whatsapp', 'phone-a']);
  assert.ok(Object.isFrozen(result) && result.every(Object.isFrozen));
  assert.deepEqual(parseContacts([]), []);
});

test('invalid numbers, destinations, identifiers, channel types and order fail explicitly', () => {
  for (const number of [null, 12025550101, '', '2025550101', '+02025550101', '+123', '+1234567890123456',
    '+1 202 555 0101', '+12025550101;ext=1', '+12025550101\n', 'tel:+12025550101',
    'https://wa.me/12025550101', 'javascript:alert(1)', '+12025550101?text=bad']) {
    assert.throws(() => parseContacts([{ ...phone, number }]), TypeError);
    assert.throws(() => contactUrl({ type: 'phone', number }), TypeError);
  }
  for (const patch of [{ id: '' }, { id: 'unsafe id' }, { id: '<img>' }, { id: 1 },
    { type: 'sms' }, { type: null }, { order: -1 }, { order: 0.5 }, { order: '1' },
    { order: Infinity }, { order: Number.MAX_SAFE_INTEGER + 1 }]) {
    assert.throws(() => parseContacts([{ ...phone, ...patch }]), TypeError);
  }
  for (const value of [undefined, null, {}, [null], [phone, phone]]) assert.throws(() => parseContacts(value), TypeError);
  assert.throws(() => contactUrl({ ...phone, type: 'sms' }), TypeError);
});

test('contact destinations contain only the configured number, never a message or arbitrary URL', () => {
  assert.equal(contactUrl(phone), 'tel:+12025550101');
  const url = new URL(contactUrl({ ...phone, type: 'whatsapp' }));
  assert.equal(url.href, 'https://wa.me/12025550101');
  assert.equal(url.search, '');
  assert.equal(url.hash, '');
});

test('catalog strips private contact evidence and exposes only immutable public channels', async () => {
  const record = { ...place, contacts: [{ ...phone, privateEvidence: 'CONTACT_PRIVATE', url: 'https://unsafe.test', verifiedBy: 'PRIVATE_OWNER' }] };
  const [parsed] = parseCatalog([record], categories);
  assert.deepEqual(parsed.contacts, [phone]);
  assert.doesNotMatch(JSON.stringify(parsed), /CONTACT_PRIVATE|PRIVATE_OWNER|unsafe/);
  assert.ok(Object.isFrozen(parsed.contacts));
  assert.equal(parseCatalog([place], categories)[0].contacts, undefined);
  assert.deepEqual(parseCatalog([{ ...place, contacts: [] }], categories)[0].contacts, []);
  assert.throws(() => parseCatalog([{ ...place, contacts: null }], categories), TypeError);
  const loaded = await loadCatalog(new AbortController().signal, async () => new Response(JSON.stringify([
    record, { ...record, id: 'test-only-draft-contact', status: 'draft' }
  ])));
  assert.equal(loaded.length, 1);
  assert.deepEqual(loaded[0].contacts, [phone]);
  assert.doesNotMatch(JSON.stringify(loaded), /CONTACT_PRIVATE|test-only-draft/);
});

test('real hotel contacts retain sourced phone numbers and only explicit WhatsApp configuration', async () => {
  const records = parseCatalog(JSON.parse(await readFile(new URL('../../../src/data/places.json', import.meta.url), 'utf8')), categories);
  const shushupe = records.find((item) => item.id === 'hotel-shushupe');
  const villa = records.find((item) => item.id === 'hotel-villa-rosa');
  assert.deepEqual(shushupe.contacts.map(contactUrl), ['tel:+51987604849']);
  assert.deepEqual(villa.contacts.map(contactUrl), ['tel:+51941656297', 'https://wa.me/51941656297']);
  assert.ok(records.filter((item) => item.id.startsWith('sample-')).every((item) => item.contacts === undefined));
});
