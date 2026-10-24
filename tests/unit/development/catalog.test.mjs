import test from 'node:test';
import assert from 'node:assert/strict';
import { developmentCatalog, developmentCatalogId, importDevelopmentCatalog } from '../../../scripts/development/catalog.mjs';

test('local reference import retains stable public IDs, translations, contacts and honest source facts', async () => {
  const catalog = await developmentCatalog(process.cwd());
  assert.equal(catalog.categories.length, 2);
  assert.deepEqual(catalog.places.map((place) => place.publicId), ['sample-01', 'sample-02', 'sample-03', 'hotel-shushupe', 'hotel-villa-rosa']);
  for (const place of catalog.places) {
    assert.equal(place.id, developmentCatalogId(place.publicId));
    assert.equal(place.snapshot.root.arrival_verified_at, undefined);
    assert.equal(place.snapshot.root.verified_at, undefined);
    assert.equal(place.snapshot.root.arrival_latitude, undefined);
    assert.equal(place.snapshot.root.source_checked_on, '2026-10-19');
    assert.deepEqual(place.snapshot.place_translations.map((t) => t.locale), ['es', 'en']);
  }
  assert.equal(catalog.places[0].media.storageKey, 'images/places/cueva-lechuzas.jpg');
  assert.ok(catalog.places.slice(1).every((place) => place.media.storageKey === 'local-reference-placeholder.png'));
  const shushupe = catalog.places.find((place) => place.publicId === 'hotel-shushupe');
  assert.equal(shushupe.snapshot.place_contacts[0].number, '+51987604849');
  assert.ok(shushupe.snapshot.price_quotes.every((quote) => quote.price_kind === 'on_request' && quote.amount_min === null));
  const villa = catalog.places.find((place) => place.publicId === 'hotel-villa-rosa');
  assert.equal(villa.snapshot.price_quotes[0].amount_min, '120');
  assert.equal(villa.snapshot.price_quotes.length, 8);
});

test('restarts preserve previously imported or independently populated catalogs without writes', async () => {
  for (const imported of [true, false]) {
    const statements = [];
    const database = { async query(sql) {
      statements.push(sql);
      return { rowCount: sql.startsWith('SELECT 1 FROM change_requests') ? Number(imported) : sql.startsWith('SELECT 1 FROM categories') ? 1 : 0, rows: [] };
    } };
    assert.equal(await importDevelopmentCatalog(database, {}, 'admin@example.invalid'), imported ? 'already_imported' : 'existing_catalog');
    assert.ok(statements.every((sql) => !/INSERT|UPDATE|DELETE/.test(sql)));
    assert.equal(statements.at(-1), 'COMMIT');
  }
});

test('a failed local import rolls back and never commits a partial catalog', async () => {
  const statements = [];
  const database = { async query(sql) {
    statements.push(sql);
    if (sql.startsWith('SELECT id FROM accounts')) return { rows: [{ id: developmentCatalogId('admin') }] };
    if (sql.startsWith('INSERT INTO change_requests')) throw new Error('Injected storage failure');
    return { rowCount: 0, rows: [] };
  } };
  await assert.rejects(importDevelopmentCatalog(database, {}, 'admin@example.invalid'), /Injected storage failure/);
  assert.equal(statements.at(-1), 'ROLLBACK');
  assert.equal(statements.includes('COMMIT'), false);
});
