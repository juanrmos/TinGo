// Local reference-data bootstrap only. Never invoked by configured/production startup.
import { createHash } from 'node:crypto';
import { readFile, mkdir, copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { visitorInfo } from '../../src/data/place-visitor-info.ts';
import { categories } from '../../src/config/categories.ts';

const locales = ['es', 'en'];
export function developmentCatalogId(key) {
  const hex = createHash('sha256').update('tingo-local-reference-v1:' + key).digest('hex');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-5${hex.slice(13,16)}-a${hex.slice(17,20)}-${hex.slice(20,32)}`;
}
export const developmentImportId = developmentCatalogId('request');

export async function developmentCatalog(root) {
  const places = JSON.parse(await readFile(join(root, 'src/data/places.json'), 'utf8'));
  const { approvedImages } = JSON.parse(await readFile(join(root, 'src/config/public-media.json'), 'utf8'));
  return {
    categories: categories.map((category) => ({
      id: developmentCatalogId(category.id), publicId: category.id,
      snapshot: { icon_key: category.icon, translations: locales.map((locale) => ({ locale, name: category[locale] })) }
    })),
    places: places.map((place) => {
      const info = visitorInfo[place.id], hotel = info.kind === 'hotel';
      const approved = approvedImages.includes(info.image);
      const image = approved ? info.image : '/local-reference-placeholder.png';
      const mediaId = developmentCatalogId('media:' + image);
      const sources = place.sources.map((source) => ({ ...source, id: developmentCatalogId('source:' + source.url) }));
      const snapshot = {
        root: {
          category_id: developmentCatalogId(place.categoryId), kind: hotel ? 'lodging' : 'attraction',
          latitude: Number(place.latitude.toFixed(6)), longitude: Number(place.longitude.toFixed(6)),
          source_checked_on: place.sourceCheckedOn,
          // Preserve reference markers: import time is not a field verification date.
          ...(hotel ? { business_id: developmentCatalogId('business:' + place.id), address: info.address } : { admission_mode: 'paid' })
        },
        place_translations: locales.map((locale) => ({
          locale, name: locale === 'es' ? place.name : place.nameEn,
          description: locale === 'es' ? place.description : place.descriptionEn,
          visit_notes: locale === 'es' ? place.visitNotes : place.visitNotesEn,
          access_text: info.access[locale],
          ...(!hotel ? { hours_text: info.hours, admission_text: info.entry[locale] } : {})
        })),
        place_contacts: (place.contacts ?? []).map(({ id, type, number, order }) => ({ id, channel: type, number, display_order: order })),
        place_media: [{ media_id: mediaId, is_primary: true }],
        place_media_translations: locales.map((locale) => ({
          media_id: mediaId, locale, alt_text: approved ? info.imageAlt[locale] :
            (locale === 'es' ? 'Imagen pendiente de aprobación.' : 'Image pending approval.')
        })),
        place_sources: sources.map((source, index) => ({ source_id: source.id, checked_on: place.sourceCheckedOn, display_order: index }))
      };
      if (hotel) {
        snapshot.lodging_details = [{ booking_url: info.bookingUrl }];
        snapshot.lodging_translations = locales.map((locale) => ({ locale, stay_note: info.stayNote[locale] }));
        snapshot.price_items = info.rooms.map((room, index) => ({
          id: developmentCatalogId(`${place.id}:room:${index}`), kind: 'room', guests: room.guests ?? null, display_order: index
        }));
        snapshot.price_item_translations = info.rooms.flatMap((room, index) => locales.map((locale) => ({
          item_id: snapshot.price_items[index].id, locale, name: room.name[locale], features_text: room.features[locale]
        })));
        snapshot.price_quotes = info.rooms.map((room, index) => ({
          id: developmentCatalogId(`${place.id}:quote:${index}`), item_id: snapshot.price_items[index].id,
          audience_code: 'general', price_kind: room.fromPEN === undefined ? 'on_request' : 'from',
          amount_min: room.fromPEN === undefined ? null : String(room.fromPEN),
          currency_code: room.fromPEN === undefined ? null : 'PEN', charging_unit: 'room_night',
          checked_on: place.sourceCheckedOn, source_id: sources[0].id
        }));
        snapshot.price_quote_translations = snapshot.price_quotes.flatMap((quote) => locales.map((locale) => ({
          quote_id: quote.id, locale, audience_label: locale === 'es' ? 'Tarifa de referencia' : 'Reference rate'
        })));
        snapshot.place_features = info.services.map((_, index) => ({ id: developmentCatalogId(`${place.id}:feature:${index}`), display_order: index }));
        snapshot.place_feature_translations = info.services.flatMap((feature, index) => locales.map((locale) => ({
          feature_id: snapshot.place_features[index].id, locale, description: feature[locale]
        })));
      }
      return {
        id: developmentCatalogId(place.id), publicId: place.id, name: place.name, snapshot, sources,
        media: {
          id: mediaId, storageKey: image.slice(1), width: approved ? info.width : 960, height: approved ? info.height : 640,
          credit: approved ? info.credit : 'TinGO · Reference image placeholder',
          sourceUrl: approved ? info.imageSource : null, licenseUrl: approved ? info.license : null,
          evidence: approved ? 'src/config/public-media.json; features/FEAT-009-places/records/place-modal-review.md' : 'Project-authored neutral SVG rendered to PNG'
        }
      };
    })
  };
}

export async function prepareDevelopmentMedia(root, directory) {
  const mediaRoot = join(directory, 'media');
  await mkdir(join(mediaRoot, 'images/places'), { recursive: true });
  const { approvedImages } = JSON.parse(await readFile(join(root, 'src/config/public-media.json'), 'utf8'));
  for (const image of approvedImages) {
    // The versioned manifest contains repository-relative public image paths.
    if (!/^\/images\/places\/[a-z0-9-]+\.(jpg|webp|png)$/.test(image)) throw new Error('Invalid local approved image path');
    await copyFile(join(root, 'public', image.slice(1)), join(mediaRoot, image.slice(1)));
  }
  const { default: sharp } = await import('sharp');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="640"><rect width="960" height="640" fill="#e7efe9"/><path d="M300 420 430 260 520 360 590 290 690 420Z" fill="#a6bbae"/><circle cx="600" cy="210" r="34" fill="#a6bbae"/><text x="480" y="510" text-anchor="middle" font-family="sans-serif" font-size="24" fill="#3c5547">TinGO · Image pending approval</text></svg>';
  await sharp(Buffer.from(svg)).png().toFile(join(mediaRoot, 'local-reference-placeholder.png'));
  return mediaRoot;
}

// Uses the owned local database's migration connection, never a user session or
// production import API. This legacy reference snapshot deliberately preserves
// missing arrival verification and on-request prices; normal editorial changes
// must still pass the stricter submit/approve validation. No grants are changed.
export async function importDevelopmentCatalog(database, catalog, administratorEmail) {
  await database.query('BEGIN');
  try {
    await database.query('SELECT pg_advisory_xact_lock(846207,1)');
    if ((await database.query('SELECT 1 FROM change_requests WHERE id=$1', [developmentImportId])).rowCount) {
      await database.query('COMMIT'); return 'already_imported';
    }
    if ((await database.query('SELECT 1 FROM categories UNION ALL SELECT 1 FROM places LIMIT 1')).rowCount) {
      await database.query('COMMIT'); return 'existing_catalog';
    }
    const administrator = (await database.query("SELECT id FROM accounts WHERE email=$1 AND role_code='administrator' AND status='active'", [administratorEmail])).rows[0];
    if (!administrator) throw new Error('Local catalog bootstrap requires the existing local administrator.');
    await database.query('INSERT INTO change_requests(id,author_id) VALUES($1,$2)', [developmentImportId, administrator.id]);
    for (const category of catalog.categories) {
      const revision = developmentCatalogId('revision:' + category.publicId);
      await database.query('INSERT INTO categories(id) VALUES($1)', [category.id]);
      await database.query('INSERT INTO category_public_ids(category_id,public_id) VALUES($1,$2)', [category.id, category.publicId]);
      await database.query("INSERT INTO category_revisions(id,category_id,change_request_id,base_head_version,action) VALUES($1,$2,$3,0,'upsert')", [revision, category.id, developmentImportId]);
      await database.query('SELECT tingo_review.write_category($1,$2::jsonb)', [revision, JSON.stringify(category.snapshot)]);
      await database.query("UPDATE categories SET live_revision_id=$2,head_version=1,status='published',first_published_at=now() WHERE id=$1", [category.id, revision]);
    }
    const mediaSeen = new Set(), sourcesSeen = new Set();
    for (const place of catalog.places) {
      const { media } = place, revision = developmentCatalogId('revision:' + place.publicId);
      if (place.snapshot.root.business_id) {
        await database.query('INSERT INTO businesses(id) VALUES($1)', [place.snapshot.root.business_id]);
        await database.query('INSERT INTO business_payloads(business_id,name) VALUES($1,$2)', [place.snapshot.root.business_id, place.name]);
      }
      if (!mediaSeen.has(media.id)) {
        await database.query('INSERT INTO media_assets(id) VALUES($1)', [media.id]);
        await database.query("INSERT INTO media_asset_payloads(id,storage_key,width,height,credit,source_url,license_url,rights_status,rights_evidence_ref,rights_checked_at) VALUES($1,$2,$3,$4,$5,$6,$7,'approved',$8,now())", [media.id, media.storageKey, media.width, media.height, media.credit, media.sourceUrl, media.licenseUrl, media.evidence]);
        mediaSeen.add(media.id);
      }
      for (const source of place.sources) if (!sourcesSeen.has(source.id)) {
        await database.query('INSERT INTO sources(id) VALUES($1)', [source.id]);
        await database.query('INSERT INTO source_payloads(id,url,title) VALUES($1,$2,$3)', [source.id, source.url, source.title]);
        sourcesSeen.add(source.id);
      }
      await database.query('INSERT INTO places(id) VALUES($1)', [place.id]);
      await database.query('INSERT INTO place_public_ids(place_id,public_id) VALUES($1,$2)', [place.id, place.publicId]);
      await database.query("INSERT INTO place_revisions(id,place_id,change_request_id,base_head_version,action) VALUES($1,$2,$3,0,'upsert')", [revision, place.id, developmentImportId]);
      await database.query('SELECT tingo_review.write_place($1,$2,$3::jsonb)', [revision, place.id, JSON.stringify(place.snapshot)]);
      await database.query("UPDATE places SET live_revision_id=$2,head_version=1,status='published',first_published_at=now() WHERE id=$1", [place.id, revision]);
    }
    await database.query("UPDATE change_requests SET state='approved',version=3,submitted_version=2,submitted_by=author_id,submitted_at=now(),decided_by=author_id,decided_at=now(),updated_at=now() WHERE id=$1", [developmentImportId]);
    await database.query('UPDATE catalog_state SET revision=revision+1,updated_at=now() WHERE singleton');
    await database.query("INSERT INTO audit_events(id,actor_id,action,resource_type,resource_id,change_request_id,catalog_revision,resource_version) SELECT $1,$2,'catalog.import','request',$3,$3,revision,3 FROM catalog_state WHERE singleton", [developmentCatalogId('audit'), administrator.id, developmentImportId]);
    await database.query('COMMIT');
    return 'imported';
  } catch (error) {
    await database.query('ROLLBACK'); throw error;
  }
}
