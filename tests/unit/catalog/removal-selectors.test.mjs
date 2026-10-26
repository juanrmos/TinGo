import test from 'node:test';
import assert from 'node:assert/strict';
import { isRemovalSelector, isLiteralRemovalSelector } from '../../../src/domain/catalog/removal-selectors.ts';
import { prepareResourceRemoval } from '../../../tools/database/removal-workflow.mjs';

const invalidLiteralSelectors=['literal:', 'literal:/', 'literal:/root/', 'literal://root/address', 'literal:/../address',
  'literal:/root/*', 'literal:/root/address;drop_table', 'literal:/root/~1', 'literal:/root/address\n', 'literal:/root/address\0',
  'literal:/place_translations/01/name', 'literal:/place_translations/-1/name', 'literal:/place_translations/1000000/name',
  'literal:/Root/address', 'literal:/root/dirección', 'literal:C:\\private', 'literal:/'+Array(13).fill('a').join('/'),
  'literal:/'+Array(9).fill('a'.repeat(64)).join('/'), 'literal-group:/root/address/'];

test('literal selectors accept bounded canonical snapshot paths and explicit groups',()=>{
  for(const value of ['literal:/root/address','literal:/place_translations/0/name','literal-group:/place_feature_translations/0/description',
    'literal:/'+Array(12).fill('a').join('/'),'literal:/place_translations/999999/name']) {
    assert.equal(isLiteralRemovalSelector(value),true);
    assert.equal(isRemovalSelector(value),true);
  }
  for(const value of [...invalidLiteralSelectors,'address','menu',null,{},42])assert.equal(isLiteralRemovalSelector(value),false);
});

test('offline removal accepts typed resources, contacts, prices, menus and exact localized scalar paths', () => {
  for (const kind of ['media', 'source', 'business', 'category', 'address', 'contacts.phone', 'contacts.whatsapp', 'prices.PEN', 'prices.USD', 'menu']) assert.equal(isRemovalSelector(kind), true);
  for (const locale of ['es', 'en']) for (const field of ['name', 'description', 'visit_notes', 'access_text', 'hours_text', 'admission_text']) {
    assert.equal(isRemovalSelector(`${locale}.${field}`), true);
  }
});

test('unsupported removal selectors fail before database or filesystem access', async () => {
  const id = '00000000-0000-4000-8000-000000000001';
  const database = { query() { throw new Error('Unexpected database access'); } };
  for (const kind of [null, {}, '', 'fr.name', 'es', 'es.name.extra', 'root.address', 'price', 'menu.es', 'menu.section', 'menu.*', 'public_id', 'name', 'es.*', 'es.name\n', 'contacts', 'contacts.email', 'contacts.phone.number', 'contacts.*', 'prices', 'prices.pen', 'prices.EUR', 'prices.PEN.amount', 'prices.*',...invalidLiteralSelectors]) {
    assert.equal(isRemovalSelector(kind), false);
    await assert.rejects(prepareResourceRemoval(database, '', '', id, id, 'privacy', kind, id), /Invalid resource removal intent/);
  }
});
