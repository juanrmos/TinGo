-- Explicit snapshot paths select literal text; grouped copies require complete review.
-- Up Migration
CREATE FUNCTION tingo_review.is_literal_removal_selector(selector text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
  SELECT coalesce(char_length(selector)<=512 AND selector ~ '^(literal|literal-group):/([a-z][a-z0-9_]{0,63}|0|[1-9][0-9]{0,5})(/([a-z][a-z0-9_]{0,63}|0|[1-9][0-9]{0,5})){0,11}$',false)
$$;

CREATE FUNCTION tingo_review.removal_literal_source(revision uuid, selector text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  WITH selected AS (SELECT tingo_review.place_snapshot(revision) #>
    string_to_array(substr(split_part(selector,':',2),2),'/') AS value
    WHERE tingo_review.is_literal_removal_selector(selector))
  SELECT value #>> '{}' FROM selected WHERE jsonb_typeof(value)='string'
    AND char_length(value #>> '{}') BETWEEN 1 AND 10000
$$;

CREATE FUNCTION tingo_review.removal_literal_occurs(document jsonb, needle text) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE child jsonb;
BEGIN
  IF document IS NULL OR needle IS NULL OR needle='' THEN RETURN false; END IF;
  CASE jsonb_typeof(document)
    WHEN 'string' THEN RETURN strpos(document #>> '{}',needle)>0;
    WHEN 'object' THEN
      FOR child IN SELECT value FROM jsonb_each(document) LOOP
        IF tingo_review.removal_literal_occurs(child,needle) THEN RETURN true; END IF;
      END LOOP;
    WHEN 'array' THEN
      FOR child IN SELECT value FROM jsonb_array_elements(document) LOOP
        IF tingo_review.removal_literal_occurs(child,needle) THEN RETURN true; END IF;
      END LOOP;
    ELSE RETURN false;
  END CASE;
  RETURN false;
END $$;

ALTER TABLE tingo_review.resource_removal_plans DROP CONSTRAINT resource_removal_plans_resource_kind_check;
ALTER TABLE tingo_review.resource_removal_plans ADD CHECK(resource_kind IN ('media','source','business','category','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text','contacts.phone','contacts.whatsapp','prices.PEN','prices.USD','menu') OR tingo_review.is_literal_removal_selector(resource_kind));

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
    WHEN tingo_review.is_literal_removal_selector(selector) THEN
      tingo_review.removal_literal_occurs(tingo_review.place_snapshot(candidate),tingo_review.removal_literal_source(seed,selector))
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
    OR (tingo_review.is_literal_removal_selector(target_kind)
      AND (left(target_kind,14)='literal-group:' OR r.place_id=(SELECT place_id FROM public.place_revisions WHERE id=target_resource))
      AND tingo_review.removal_snapshot_matches(r.id,target_resource,target_kind))
$$;

CREATE OR REPLACE FUNCTION tingo_review.resource_removal_scope(review_request uuid, target_kind text, target_resource uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
  IF target_kind IS NULL OR (NOT tingo_review.is_literal_removal_selector(target_kind) AND target_kind NOT IN ('media','source','business','category','menu','prices.PEN','prices.USD','contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text')) OR target_resource IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.change_requests q JOIN public.accounts a ON a.id=q.decided_by
    WHERE q.id=review_request AND q.state='approved' AND a.status='active' AND a.role_code='administrator'
      AND NOT a.password_change_required) THEN RAISE EXCEPTION 'reviewed_replacement_required'; END IF;
  IF target_kind='category' AND NOT EXISTS(SELECT 1 FROM public.categories c
    JOIN public.category_revisions r ON r.id=c.live_revision_id WHERE c.id=target_resource
      AND c.status='withdrawn' AND r.action='withdraw' AND r.change_request_id=review_request AND r.redacted_at IS NULL) THEN
    RAISE EXCEPTION 'reviewed_category_withdrawal_required';
  END IF;
  IF tingo_review.is_literal_removal_selector(target_kind) AND EXISTS(
    SELECT 1 FROM public.place_public_ids route
    WHERE (left(target_kind,14)='literal-group:' OR route.place_id=(SELECT place_id FROM public.place_revisions WHERE id=target_resource))
      AND strpos(route.public_id,tingo_review.removal_literal_source(target_resource,target_kind))>0) THEN
    RAISE EXCEPTION 'removal_plan_required';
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
    UNION SELECT 'place',p.id,p.live_revision_id,'scalar_scope' FROM public.places p
      WHERE tingo_review.is_literal_removal_selector(target_kind)
        AND EXISTS(SELECT 1 FROM revisions affected WHERE affected.place_id=p.id)
    UNION SELECT 'place',r.place_id,r.id,'coverage_revision' FROM public.place_revisions r
      WHERE tingo_review.is_literal_removal_selector(target_kind)
        AND EXISTS(SELECT 1 FROM revisions affected WHERE affected.place_id=r.place_id)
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
