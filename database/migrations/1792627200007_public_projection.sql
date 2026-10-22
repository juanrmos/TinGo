-- Shared approved public data only. No private table grants or HTTP authentication.
-- Up Migration
CREATE SCHEMA tingo_public;
REVOKE ALL ON SCHEMA tingo_public FROM PUBLIC;

CREATE VIEW tingo_public.eligible_places AS
  WITH approved_categories AS (
    SELECT c.id,i.public_id,p.icon_key,r.id AS revision_id
    FROM public.categories c JOIN public.category_public_ids i ON i.category_id=c.id
    JOIN public.category_revisions r ON r.id=c.live_revision_id AND r.category_id=c.id
    JOIN public.category_revision_payloads p ON p.id=r.id
    JOIN public.change_requests req ON req.id=r.change_request_id
    WHERE c.status='published' AND req.state='approved' AND r.redacted_at IS NULL
      AND EXISTS(SELECT 1 FROM public.category_translations t WHERE t.category_revision_id=r.id AND t.locale='es')
  )
SELECT p.*,i.public_id,h.head_version,c.public_id AS public_category_id
    FROM public.places h JOIN public.place_public_ids i ON i.place_id=h.id
    JOIN public.place_revisions r ON r.id=h.live_revision_id AND r.place_id=h.id
    JOIN public.place_revision_payloads p ON p.id=r.id
    JOIN public.change_requests req ON req.id=r.change_request_id
    JOIN approved_categories c ON c.id=p.category_id
    WHERE h.status='published' AND req.state='approved' AND r.redacted_at IS NULL
      AND EXISTS(SELECT 1 FROM public.place_translations t WHERE t.place_revision_id=r.id AND t.locale='es' AND t.description IS NOT NULL)
      AND EXISTS(SELECT 1 FROM public.place_media m JOIN public.media_asset_payloads a ON a.id=m.media_id
        WHERE m.place_revision_id=r.id AND m.is_primary AND a.rights_status='approved')
      AND NOT EXISTS(SELECT 1 FROM public.place_media m LEFT JOIN public.media_asset_payloads a ON a.id=m.media_id
        WHERE m.place_revision_id=r.id AND (a.id IS NULL OR a.rights_status<>'approved'))
      AND NOT EXISTS(SELECT 1 FROM public.place_sources s LEFT JOIN public.source_payloads payload ON payload.id=s.source_id
        WHERE s.place_revision_id=r.id AND payload.id IS NULL);

CREATE FUNCTION tingo_public.catalog() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  WITH approved_categories AS (
    SELECT c.id,i.public_id,p.icon_key,r.id AS revision_id
    FROM public.categories c JOIN public.category_public_ids i ON i.category_id=c.id
    JOIN public.category_revisions r ON r.id=c.live_revision_id AND r.category_id=c.id
    JOIN public.category_revision_payloads p ON p.id=r.id
    JOIN public.change_requests req ON req.id=r.change_request_id
    WHERE c.status='published' AND req.state='approved' AND r.redacted_at IS NULL
      AND EXISTS(SELECT 1 FROM public.category_translations t WHERE t.category_revision_id=r.id AND t.locale='es')
  ), approved_places AS (SELECT * FROM tingo_public.eligible_places)
  SELECT jsonb_build_object('revision',(SELECT revision::text FROM public.catalog_state WHERE singleton),
    'categories',coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.public_id,'icon',c.icon_key,
      'es',(SELECT name FROM public.category_translations WHERE category_revision_id=c.revision_id AND locale='es'),
      'en',coalesce((SELECT name FROM public.category_translations WHERE category_revision_id=c.revision_id AND locale='en'),
        (SELECT name FROM public.category_translations WHERE category_revision_id=c.revision_id AND locale='es'))) ORDER BY c.public_id)
      FROM approved_categories c),'[]'::jsonb),
    'details',coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id',p.public_id,'version',p.head_version::text,'categoryId',p.public_category_id,'kind',p.kind,
      'latitude',p.latitude,'longitude',p.longitude,'arrivalLatitude',p.arrival_latitude,'arrivalLongitude',p.arrival_longitude,
      'address',p.address,'admissionMode',p.admission_mode,'sourceCheckedOn',p.source_checked_on,'verifiedAt',p.verified_at,
      'texts',coalesce((SELECT jsonb_agg(jsonb_build_object('locale',t.locale,'name',t.name,'description',t.description,
        'visitNotes',t.visit_notes,'access',t.access_text,'hours',t.hours_text,'admission',t.admission_text,
        'stayNote',(SELECT stay_note FROM public.lodging_translations WHERE place_revision_id=p.id AND locale=t.locale)) ORDER BY t.locale)
        FROM public.place_translations t WHERE t.place_revision_id=p.id),'[]'::jsonb),
      'contacts',coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'type',c.channel,'number',c.number,'order',c.display_order) ORDER BY c.display_order,c.id)
        FROM public.place_contacts c WHERE c.place_revision_id=p.id),'[]'::jsonb),
      'images',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'src','/media/'||a.id||'/',
        'width',a.width,'height',a.height,'credit',a.credit,'sourceUrl',a.source_url,'licenseUrl',a.license_url,'primary',m.is_primary,
        'alt',coalesce((SELECT jsonb_object_agg(t.locale,t.alt_text) FROM public.place_media_translations t WHERE t.place_revision_id=p.id AND t.media_id=a.id),'{}'::jsonb))
        ORDER BY m.display_order,a.id) FROM public.place_media m JOIN public.media_asset_payloads a ON a.id=m.media_id WHERE m.place_revision_id=p.id),'[]'::jsonb),
      'sources',coalesce((SELECT jsonb_agg(jsonb_build_object('title',s.title,'url',s.url) ORDER BY ps.display_order,s.id)
        FROM public.place_sources ps JOIN public.source_payloads s ON s.id=ps.source_id WHERE ps.place_revision_id=p.id),'[]'::jsonb),
      'bookingUrl',(SELECT booking_url FROM public.lodging_details WHERE place_revision_id=p.id),
      'menuSections',coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.id,'names',coalesce((SELECT jsonb_object_agg(t.locale,t.name)
        FROM public.menu_section_translations t WHERE t.place_revision_id=p.id AND t.section_id=m.id),'{}'::jsonb)) ORDER BY m.display_order,m.id)
        FROM public.menu_sections m WHERE m.place_revision_id=p.id),'[]'::jsonb),
      'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.id,'kind',i.kind,'sectionId',i.menu_section_id,'featured',i.is_featured,'guests',i.guests,
        'texts',coalesce((SELECT jsonb_agg(jsonb_build_object('locale',t.locale,'name',t.name,'features',t.features_text) ORDER BY t.locale)
          FROM public.price_item_translations t WHERE t.place_revision_id=p.id AND t.item_id=i.id),'[]'::jsonb),
        'quotes',coalesce((SELECT jsonb_agg(jsonb_build_object('id',q.id,'kind',q.price_kind,'min',q.amount_min::text,'max',q.amount_max::text,
          'currency',q.currency_code,'unit',q.charging_unit,'checkedOn',q.checked_on,'validFrom',q.valid_from,'validUntil',q.valid_until,
          'audience',coalesce((SELECT jsonb_object_agg(t.locale,t.audience_label) FROM public.price_quote_translations t WHERE t.place_revision_id=p.id AND t.quote_id=q.id),'{}'::jsonb))
          ORDER BY q.display_order,q.id) FROM public.price_quotes q WHERE q.place_revision_id=p.id AND q.item_id=i.id),'[]'::jsonb)) ORDER BY i.display_order,i.id)
        FROM public.price_items i WHERE i.place_revision_id=p.id),'[]'::jsonb),
      'features',coalesce((SELECT jsonb_agg(coalesce((SELECT jsonb_object_agg(t.locale,t.description)
        FROM public.place_feature_translations t WHERE t.place_revision_id=p.id AND t.feature_id=f.id),'{}'::jsonb) ORDER BY f.display_order,f.id)
        FROM public.place_features f WHERE f.place_revision_id=p.id),'[]'::jsonb)) ORDER BY p.public_id) FROM approved_places p),'[]'::jsonb))
$$;

-- Server-only locator, separate from public DTOs. Recheck publication/rights on
-- every media request, including requests carrying a previously valid ETag.
CREATE FUNCTION tingo_public.media(asset_id uuid)
RETURNS TABLE(storage_key text,width integer,height integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT a.storage_key,a.width,a.height FROM public.media_asset_payloads a WHERE a.id=asset_id AND a.rights_status='approved'
    AND EXISTS(SELECT 1 FROM public.place_media m JOIN tingo_public.eligible_places p ON p.id=m.place_revision_id
      WHERE m.media_id=a.id)
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tingo_public FROM PUBLIC;

-- Down Migration
DO $$ BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration; never restore erased values' USING ERRCODE='0A000';
END $$;
