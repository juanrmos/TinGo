import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCatalog } from '../../../src/domain/catalog/catalog.ts';
import { categories } from '../../../src/config/categories.ts';
import { localizedText } from '../../../src/domain/localization/localized-text.ts';
import { loadCatalog } from '../../../src/infrastructure/http/load-catalog.ts';
import { readFile } from 'node:fs/promises';

const record = { id: 'test-only', name: 'Test only', latitude: -9.3289, longitude: -76.0274 };

test('researched text retains Unicode accents and public source provenance', async () => {
  const records = JSON.parse(await readFile(new URL('../../../src/data/places.json', import.meta.url), 'utf8'));
  for (const place of records) {
    for (const field of ['description', 'descriptionEn', 'visitNotes', 'visitNotesEn']) {
      assert.equal(typeof place[field], 'string');
      assert.doesNotMatch(place[field], /\?|\uFFFD/);
    }
    assert.equal(place.sourceCheckedOn, '2026-10-19');
    const host = place.id === 'hotel-shushupe' ? 'shushupehotel.pe' : place.id === 'hotel-villa-rosa' ? 'www.grandhotelvillarosa.com' : 'consultasenlinea.mincetur.gob.pe';
    assert.ok(place.sources.some((source) => new URL(source.url).hostname === host));
  }
  assert.match(records[0].description, /María.*guácharos/);
  assert.match(records[1].description, /vegetación.*orquídeas/);
  assert.match(records[2].description, /Dámaso Beraún/);
});

test('public text uses its requested language, with an identified Spanish fallback or no content', () => {
  assert.deepEqual(localizedText('Español', 'English', 'en'), { text: 'English', lang: 'en', fallback: false });
  assert.deepEqual(localizedText('Español', undefined, 'en'), { text: 'Español', lang: 'es', fallback: true });
  assert.deepEqual(localizedText('Español', 'English', 'es'), { text: 'Español', lang: 'es', fallback: false });
  assert.equal(localizedText(undefined, undefined, 'en'), undefined);
  assert.equal(localizedText(undefined, 'English', 'es'), undefined);
});

test('catalog retains optional public descriptions and strips private evidence even inside source objects', () => {
  const [place] = parseCatalog([{ ...record, description: '<script>Test-only text</script>', descriptionEn: 'English',
    visitNotes: 'Access reference', visitNotesEn: 'Access reference EN', sourceCheckedOn: '2026-10-19',
    privateEvidence: 'PRIVATE', sources: [{ title: 'Test source', url: 'https://example.test/source', privateEvidence: 'PRIVATE' }] }], categories);
  assert.equal(place.description, '<script>Test-only text</script>');
  assert.equal(place.visitNotesEn, 'Access reference EN');
  assert.equal(place.sourceCheckedOn, '2026-10-19');
  assert.equal(JSON.stringify(place).includes('PRIVATE'), false);
  assert.ok(Object.isFrozen(place.sources));
  assert.ok(Object.isFrozen(place.sources[0]));
  assert.equal(parseCatalog([record], categories)[0].description, undefined);
});

test('malformed public text, unsafe sources and impossible review dates fail validation', () => {
  for (const field of ['description', 'descriptionEn', 'visitNotes', 'visitNotesEn']) {
    for (const value of ['', '  ', null, 123, {}]) assert.throws(() => parseCatalog([{ ...record, [field]: value }], categories), TypeError);
  }
  for (const sources of [null, {}, [], [null], [{ title: '', url: 'https://example.test' }],
    [{ title: 'Bad', url: 'javascript:alert(1)' }], [{ title: 'Bad', url: 'data:text/html,test' }],
    [{ title: 'Bad', url: 'https://user:secret@example.test' }], [{ title: 'Bad', url: '/relative' }]]) {
    assert.throws(() => parseCatalog([{ ...record, sources }], categories), TypeError);
  }
  for (const sourceCheckedOn of [null, 2026, '', '2026-02-30', '2026-13-01', '19/10/2026']) {
    assert.throws(() => parseCatalog([{ ...record, sourceCheckedOn }], categories), TypeError);
  }
});

test('public client catalog preserves sourced content and excludes draft text and private evidence', async () => {
  const loaded = await loadCatalog(new AbortController().signal, async () => new Response(JSON.stringify([
    { ...record, description: 'Public text', privateEvidence: 'PRIVATE' },
    { ...record, id: 'test-only-draft', status: 'draft', description: 'DRAFT SECRET' }
  ])));
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].description, 'Public text');
  assert.equal(JSON.stringify(loaded).includes('PRIVATE'), false);
  assert.equal(JSON.stringify(loaded).includes('DRAFT SECRET'), false);
});
