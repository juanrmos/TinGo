import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createContentService } from '../../src/application/catalog/content-service.ts';
import { createOwnershipService } from '../../src/application/catalog/ownership-service.ts';
import { createPostgresContentStore } from '../../src/infrastructure/postgres/content-store.ts';
import { createPostgresOwnershipStore } from '../../src/infrastructure/postgres/ownership-store.ts';
import { identitySecurity } from '../../src/infrastructure/security/identity-security.mjs';

export async function publicSubtypeCases({ runtime, workspace, token, origin }) {
  const catalog = await workspace.catalog(token, '');
  const template = await workspace.live(token, 'place', catalog.places.find(place => place.publicId === 'sample-01').entityId);
  const source = template.snapshot.place_sources[0], categoryId = randomUUID();
  const clock = (await runtime.query("SELECT current_date::text AS day,(clock_timestamp()-interval '1 minute')::text AS moment")).rows[0];
  const content = createContentService(createPostgresContentStore(runtime), identitySecurity);
  const ownership = createOwnershipService(createPostgresOwnershipStore(runtime), identitySecurity);
  const places = ['lodging', 'restaurant'].map(kind => {
    const entityId = randomUUID(), itemId = randomUUID(), sectionId = randomUUID();
    const root = { ...template.snapshot.root, business_id: null, kind, category_id: categoryId, admission_mode: null,
      arrival_latitude: template.snapshot.root.latitude, arrival_longitude: template.snapshot.root.longitude,
      verified_at: clock.moment, arrival_verified_at: clock.moment, source_checked_on: clock.day };
    const currencies = kind === 'restaurant' ? ['PEN', 'USD'] : ['PEN'];
    const quotes = currencies.map(currency_code => ({ id: randomUUID(), item_id: itemId, audience_code: 'general', price_kind: 'exact',
      amount_min: currency_code === 'USD' ? '4.70' : kind === 'restaurant' ? '17.50' : '125.50', currency_code,
      charging_unit: kind === 'restaurant' ? 'dish' : 'room_night', checked_on: source.checked_on, source_id: source.source_id }));
    return { entityId, publicId: 'acceptance-' + kind + '-' + entityId, baseHeadVersion: '0', action: 'upsert', snapshot: {
      root, place_translations: ['es', 'en'].map(locale => ({ locale, name: 'Synthetic ' + kind, description: 'Subtype acceptance <script>not-executable</script>' })),
      place_media: structuredClone(template.snapshot.place_media), place_media_translations: structuredClone(template.snapshot.place_media_translations),
      place_sources: structuredClone(template.snapshot.place_sources),
      price_items: [{ id: itemId, kind: kind === 'restaurant' ? 'dish' : 'room', ...(kind === 'restaurant' ? { is_featured: true, menu_section_id: sectionId } : { guests: 3 }) }],
      price_item_translations: ['es', 'en'].map(locale => ({ locale, item_id: itemId, name: kind === 'restaurant' ? 'Synthetic highlighted dish' : 'Synthetic triple room', features_text: 'Synthetic item description' })),
      price_quotes: quotes,
      price_quote_translations: quotes.flatMap(quote => ['es', 'en'].map(locale => ({ locale, quote_id: quote.id, audience_label: 'General' }))),
      ...(kind === 'restaurant' ? { menu_sections: [{ id: sectionId }], menu_section_translations: ['es', 'en'].map(locale => ({ locale, section_id: sectionId, name: 'Synthetic menu section' })) } : {})
    } };
  });
  let proposal = await ownership.createRequest(token);
  proposal = await content.save(token, proposal.id, proposal.version, { places,
    categories: [{ entityId: categoryId, publicId: 'acceptance-category-' + categoryId, baseHeadVersion: '0', action: 'upsert',
      snapshot: { icon_key: 'pin', translations: [{ locale: 'es', name: 'Synthetic subtypes' }, { locale: 'en', name: 'Synthetic subtypes' }] } }] });
  proposal = await content.submit(token, proposal.id, proposal.version); await content.decide(token, proposal.id, proposal.version, 'approved');
  for (const place of places) {
    const response = await fetch(origin + '/api/v1/public/places/' + place.publicId + '/'); assert.equal(response.status, 200);
    const detail = (await response.json()).place;
    assert.equal(detail.items[0].guests, place.snapshot.root.kind === 'lodging' ? 3 : null);
    assert.equal(detail.items[0].featured, place.snapshot.root.kind === 'restaurant');
    assert.deepEqual(detail.items[0].quotes.map(quote => [quote.currency, quote.min]).sort(), place.snapshot.price_quotes.map(quote => [quote.currency_code, quote.amount_min]).sort());
    for (const locale of ['es', 'en']) {
      const page = await fetch(`${origin}/${locale}/places/${place.publicId}/`), html = await page.text(); assert.equal(page.status, 200);
      // Angle brackets are valid inside quoted metadata attributes. Check
      // executable markup in the body rather than rejecting safe attribute text.
      assert.ok(html.includes('&lt;script&gt;not-executable&lt;/script&gt;')); assert.ok(!html.slice(html.indexOf('<body')).includes('<script>not-executable</script>'));
      if (place.snapshot.root.kind === 'restaurant') {
        assert.ok(html.includes(locale === 'es' ? 'Carta y precios' : 'Menu and prices'));
        assert.ok(html.includes(locale === 'es' ? 'Plato destacado' : 'Featured dish')); assert.ok(html.includes('data-featured-dish'));
        assert.ok(html.includes('Synthetic menu section')); assert.match(html, /17[.,]50/); assert.match(html, /4[.,]70/);
      } else {
        assert.ok(html.includes(locale === 'es' ? 'Habitaciones y tarifas' : 'Rooms and rates'));
        assert.match(html, /data-room-capacity[^>]*>[^<]*3/); assert.match(html, /125[.,]50/);
      }
    }
  }
  console.log('Public subtype PostgreSQL/HTTP checks passed: approved menu sections, highlighted dishes, exact independent PEN/USD prices, room capacity and safe bilingual no-JavaScript HTML.');
}
