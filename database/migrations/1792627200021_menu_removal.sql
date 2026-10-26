-- Reviewed source-menu trees include structural identities and localized copies.
-- Up Migration
ALTER TABLE tingo_review.resource_removal_plans DROP CONSTRAINT resource_removal_plans_resource_kind_check;
ALTER TABLE tingo_review.resource_removal_plans ADD CHECK(resource_kind IN ('media','source','business','category','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text','contacts.phone','contacts.whatsapp','prices.PEN','prices.USD','menu'));

CREATE FUNCTION tingo_review.removal_menu_text(revision uuid) RETURNS TABLE(locale text, content text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT t.locale,t.name FROM public.menu_section_translations t WHERE t.place_revision_id=revision
  UNION SELECT t.locale,v.content FROM public.price_item_translations t
    JOIN public.price_items i ON i.place_revision_id=t.place_revision_id AND i.id=t.item_id
    CROSS JOIN LATERAL (VALUES(t.name),(t.features_text)) v(content)
    WHERE t.place_revision_id=revision AND i.kind='dish' AND v.content IS NOT NULL
$$;

CREATE FUNCTION tingo_review.removal_menu_matches(candidate uuid, seed uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT EXISTS(SELECT 1 FROM public.menu_sections original JOIN public.menu_sections copied ON copied.id=original.id
      WHERE original.place_revision_id=seed AND copied.place_revision_id=candidate)
    OR EXISTS(SELECT 1 FROM public.price_items original JOIN public.price_items copied ON copied.id=original.id
      WHERE original.place_revision_id=seed AND original.kind='dish' AND copied.place_revision_id=candidate)
    OR EXISTS(SELECT 1 FROM public.price_quotes original JOIN public.price_items item
      ON item.place_revision_id=original.place_revision_id AND item.id=original.item_id AND item.kind='dish'
      JOIN public.price_quotes copied ON copied.id=original.id
      WHERE original.place_revision_id=seed AND copied.place_revision_id=candidate)
    OR EXISTS(SELECT 1 FROM tingo_review.removal_menu_text(seed) original
      JOIN tingo_review.removal_menu_text(candidate) copied ON copied.content=original.content)
$$;

CREATE OR REPLACE FUNCTION tingo_review.removal_snapshot_matches(candidate uuid, seed uuid, selector text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT CASE WHEN selector IN ('contacts.phone','contacts.whatsapp') THEN
    EXISTS(SELECT 1 FROM public.place_contacts original JOIN public.place_contacts copied
      ON copied.number=original.number
      WHERE original.place_revision_id=seed AND original.channel=split_part(selector,'.',2)
        AND copied.place_revision_id=candidate)
    WHEN selector IN ('prices.PEN','prices.USD') THEN
      EXISTS(SELECT 1 FROM public.price_quotes original JOIN public.price_quotes copied
        ON copied.currency_code=original.currency_code AND copied.charging_unit=original.charging_unit
          AND (copied.amount_min=original.amount_min OR copied.amount_min=original.amount_max
            OR copied.amount_max=original.amount_min OR copied.amount_max=original.amount_max)
        WHERE original.place_revision_id=seed AND original.currency_code=split_part(selector,'.',2)
          AND copied.place_revision_id=candidate)
    WHEN selector='menu' THEN tingo_review.removal_menu_matches(candidate,seed)
    ELSE coalesce(tingo_review.removal_scalar_value(candidate,selector)=tingo_review.removal_scalar_value(seed,selector),false) END
$$;

CREATE OR REPLACE FUNCTION tingo_review.resource_removal_revisions(target_kind text, target_resource uuid)
RETURNS TABLE(revision_id uuid, place_id uuid, request_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT r.id,r.place_id,r.change_request_id FROM public.place_revisions r
  JOIN public.place_revision_payloads p ON p.id=r.id
  WHERE (target_kind='business' AND p.business_id=target_resource)
    OR (target_kind='category' AND p.category_id=target_resource)
    OR (target_kind='media' AND EXISTS(SELECT 1 FROM public.place_media m WHERE m.place_revision_id=r.id AND m.media_id=target_resource))
    OR (target_kind='source' AND (EXISTS(SELECT 1 FROM public.place_sources s WHERE s.place_revision_id=r.id AND s.source_id=target_resource)
      OR EXISTS(SELECT 1 FROM public.price_quotes q WHERE q.place_revision_id=r.id AND q.source_id=target_resource)))
    OR (target_kind IN ('menu','prices.PEN','prices.USD','contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text') AND r.place_id=(SELECT place_id FROM public.place_revisions WHERE id=target_resource)
      AND tingo_review.removal_snapshot_matches(r.id,target_resource,target_kind))
$$;

CREATE OR REPLACE FUNCTION tingo_review.resource_removal_scope(review_request uuid, target_kind text, target_resource uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
  IF target_kind IS NULL OR target_kind NOT IN ('media','source','business','category','menu','prices.PEN','prices.USD','contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text') OR target_resource IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.change_requests q JOIN public.accounts a ON a.id=q.decided_by
    WHERE q.id=review_request AND q.state='approved' AND a.status='active' AND a.role_code='administrator'
      AND NOT a.password_change_required) THEN RAISE EXCEPTION 'reviewed_replacement_required'; END IF;
  IF target_kind='category' AND NOT EXISTS(SELECT 1 FROM public.categories c
    JOIN public.category_revisions r ON r.id=c.live_revision_id WHERE c.id=target_resource
      AND c.status='withdrawn' AND r.action='withdraw' AND r.change_request_id=review_request AND r.redacted_at IS NULL) THEN
    RAISE EXCEPTION 'reviewed_category_withdrawal_required';
  END IF;
  -- All affected identities must have their current head in the reviewed group.
  -- Historical/draft copies are derived in SQL, never supplied by the operator.
  IF (target_kind<>'category' AND NOT EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource))) OR
    EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) old
      JOIN public.places p ON p.id=old.place_id JOIN public.place_revisions live ON live.id=p.live_revision_id
      WHERE live.change_request_id<>review_request OR live.redacted_at IS NOT NULL
        OR p.status NOT IN ('published','withdrawn')
        OR (p.status='withdrawn' AND live.action<>'withdraw')
        OR (p.status='published' AND (live.action<>'upsert' OR EXISTS(
          SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) used WHERE used.revision_id=live.id)))) OR
    EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) old
      JOIN public.places p ON p.id=old.place_id WHERE p.live_revision_id IS NULL) THEN
    RAISE EXCEPTION 'reviewed_replacement_required';
  END IF;
  WITH revisions AS (SELECT * FROM tingo_review.resource_removal_revisions(target_kind,target_resource)),
  requests AS (SELECT request_id AS id FROM revisions UNION
    SELECT change_request_id FROM public.category_revisions WHERE target_kind='category' AND category_id=target_resource UNION
    SELECT change_request_id FROM public.business_ownership_revisions WHERE target_kind='business' AND business_id=target_resource),
  targets AS (
    SELECT 'place'::text AS kind,place_id AS resource,revision_id AS revision,'all_content'::text AS field FROM revisions
    UNION SELECT target_kind,target_resource,target_resource,'all_content' WHERE target_kind IN ('media','source','business')
    UNION SELECT 'category',target_resource,id,'all_content' FROM public.category_revisions WHERE target_kind='category' AND category_id=target_resource
    UNION SELECT 'category',target_resource,target_resource,'public_id' WHERE target_kind='category'
    UNION SELECT 'place',p.id,p.live_revision_id,'scalar_scope' FROM public.places p
      JOIN public.place_revisions seed ON seed.place_id=p.id WHERE seed.id=target_resource AND target_kind IN ('menu','prices.PEN','prices.USD','contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text')
    UNION SELECT 'place',r.place_id,r.id,'coverage_revision' FROM public.place_revisions r
      JOIN public.place_revisions seed ON seed.place_id=r.place_id WHERE seed.id=target_resource AND target_kind IN ('menu','prices.PEN','prices.USD','contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text')
      AND NOT EXISTS(SELECT 1 FROM revisions erased WHERE erased.revision_id=r.id)
    UNION SELECT 'request',id,id,'review_note' FROM requests
  ) SELECT jsonb_build_object('resourceKind',target_kind,'resourceId',target_resource,'targets',jsonb_agg(jsonb_build_object(
    'resourceKind',t.kind,'resourceId',t.resource,'revisionId',t.revision,'fieldCode',t.field)
    ORDER BY t.kind,t.resource,t.revision,t.field)) INTO result FROM targets t;
  RETURN result;
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tingo_review FROM PUBLIC;

-- Down Migration
DO $$ BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration; never restore erased values' USING ERRCODE='0A000';
END $$;
