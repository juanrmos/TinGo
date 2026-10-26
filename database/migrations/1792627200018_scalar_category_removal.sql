-- Reviewed scalar replacement and category retirement reuse opaque snapshot coverage.
-- Up Migration
ALTER TABLE tingo_review.resource_removal_plans DROP CONSTRAINT resource_removal_plans_resource_kind_check;
ALTER TABLE tingo_review.resource_removal_plans ADD CHECK(resource_kind IN ('media','source','business','category','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text'));

ALTER TABLE public.removal_targets DROP CONSTRAINT removal_targets_field_code_check;
ALTER TABLE public.removal_targets ADD CHECK(field_code IN ('all_content','name','contact','price','menu','media','source','public_id','review_note','scalar_scope','coverage_revision'));

-- Scalar values are read transiently; neither values nor hashes enter the ledger.
CREATE FUNCTION tingo_review.removal_scalar_value(revision uuid, selector text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT CASE WHEN selector='address' THEN (SELECT address FROM public.place_revision_payloads WHERE id=revision)
    WHEN selector ~ '^(es|en)\.(name|description|visit_notes|access_text|hours_text|admission_text)$' THEN
      (SELECT to_jsonb(t)->>split_part(selector,'.',2) FROM public.place_translations t
        WHERE t.place_revision_id=revision AND t.locale=split_part(selector,'.',1)) END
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
    OR (target_kind IN ('address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text') AND r.place_id=(SELECT place_id FROM public.place_revisions WHERE id=target_resource)
      AND tingo_review.removal_scalar_value(r.id,target_kind)=tingo_review.removal_scalar_value(target_resource,target_kind))
$$;

CREATE OR REPLACE FUNCTION tingo_review.resource_removal_scope(review_request uuid, target_kind text, target_resource uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
  IF target_kind IS NULL OR target_kind NOT IN ('media','source','business','category','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text') OR target_resource IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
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
      JOIN public.place_revisions seed ON seed.place_id=p.id WHERE seed.id=target_resource AND target_kind IN ('address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text')
    UNION SELECT 'place',r.place_id,r.id,'coverage_revision' FROM public.place_revisions r
      JOIN public.place_revisions seed ON seed.place_id=r.place_id WHERE seed.id=target_resource AND target_kind IN ('address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text')
      AND NOT EXISTS(SELECT 1 FROM revisions erased WHERE erased.revision_id=r.id)
    UNION SELECT 'request',id,id,'review_note' FROM requests
  ) SELECT jsonb_build_object('resourceKind',target_kind,'resourceId',target_resource,'targets',jsonb_agg(jsonb_build_object(
    'resourceKind',t.kind,'resourceId',t.resource,'revisionId',t.revision,'fieldCode',t.field)
    ORDER BY t.kind,t.resource,t.revision,t.field)) INTO result FROM targets t;
  RETURN result;
END $$;

CREATE OR REPLACE FUNCTION tingo_review.guard_removed_resource() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE resource uuid; kind text;
BEGIN
  CASE TG_TABLE_NAME
    WHEN 'place_revision_payloads' THEN resource:=NEW.place_id;kind:='place';
    WHEN 'category_revision_payloads' THEN SELECT category_id INTO resource FROM public.category_revisions WHERE id=NEW.id;kind:='category';
    WHEN 'place_public_ids' THEN resource:=NEW.place_id;kind:='place';
    WHEN 'category_public_ids' THEN resource:=NEW.category_id;kind:='category';
    WHEN 'business_payloads' THEN resource:=NEW.business_id;kind:='business';
    WHEN 'media_asset_payloads' THEN resource:=NEW.id;kind:='media';
    WHEN 'media_uploads' THEN resource:=NEW.media_id;kind:='media';
    WHEN 'source_payloads' THEN resource:=NEW.id;kind:='source';
    WHEN 'place_media' THEN resource:=NEW.media_id;kind:='media';
    WHEN 'place_sources' THEN resource:=NEW.source_id;kind:='source';
    WHEN 'price_quotes' THEN resource:=NEW.source_id;kind:='source';
    WHEN 'request_review_notes' THEN resource:=NEW.change_request_id;kind:='request';
  END CASE;
  IF EXISTS(SELECT 1 FROM public.removal_targets WHERE resource_kind=kind AND resource_id=resource
    AND (kind<>'place' OR field_code='public_id' OR (TG_TABLE_NAME='place_revision_payloads' AND field_code='all_content' AND revision_id=(to_jsonb(NEW)->>'id')::uuid))) THEN
    RAISE EXCEPTION 'Removed resource cannot receive content' USING ERRCODE='23514';
  END IF;
  IF TG_TABLE_NAME='place_revision_payloads' THEN
    IF EXISTS(SELECT 1 FROM public.removal_targets WHERE (resource_kind='business' AND resource_id=NEW.business_id) OR (resource_kind='category' AND resource_id=NEW.category_id)) THEN
      RAISE EXCEPTION 'Removed resource cannot receive content' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;


-- Unknown older draft identities cannot be trusted merely because their current
-- versions disappeared before preparation. Retain opaque coverage, not values.
CREATE FUNCTION tingo_review.scalar_removal_coverage_valid(operation uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT NOT EXISTS(SELECT 1 FROM public.removal_targets scope
    LEFT JOIN public.place_revisions anchor ON anchor.id=scope.revision_id
    JOIN public.place_revisions r ON r.place_id=scope.resource_id
    JOIN public.place_revision_payloads p ON p.id=r.id
    WHERE scope.operation_id=operation AND scope.resource_kind='place' AND scope.field_code='scalar_scope'
      AND ((anchor.id IS NOT NULL AND anchor.place_id<>scope.resource_id) OR
        ((anchor.id IS NULL OR r.base_head_version<=anchor.base_head_version)
          AND NOT EXISTS(SELECT 1 FROM public.removal_targets covered
            WHERE covered.operation_id=operation AND covered.resource_kind='place'
              AND covered.resource_id=r.place_id AND covered.revision_id=r.id
              AND covered.field_code IN ('all_content','coverage_revision')))))
$$;


CREATE OR REPLACE FUNCTION tingo_review.validate_removal_scope(operation uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  IF NOT tingo_review.scalar_removal_coverage_valid(operation) THEN RAISE EXCEPTION 'removal_plan_required'; END IF;
  -- Resource erasure requires every exact referencing revision in coverage.
  IF EXISTS(SELECT 1 FROM public.removal_targets t
    CROSS JOIN LATERAL tingo_review.resource_removal_revisions(t.resource_kind,t.resource_id) r
    WHERE t.operation_id=operation AND t.resource_kind IN ('media','source','business')
      AND NOT EXISTS(SELECT 1 FROM public.removal_targets p WHERE p.operation_id=operation
        AND p.resource_kind='place' AND p.field_code='all_content' AND p.resource_id=r.place_id AND p.revision_id=r.revision_id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.media_asset_payloads a ON a.id=t.resource_id
      JOIN public.media_asset_payloads other ON other.storage_key=a.storage_key AND other.id<>a.id
      WHERE t.operation_id=operation AND t.resource_kind='media' AND NOT EXISTS(
        SELECT 1 FROM public.removal_targets covered WHERE covered.operation_id=operation
          AND covered.resource_kind='media' AND covered.resource_id=other.id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.place_revision_payloads p ON p.category_id=t.resource_id
      WHERE t.operation_id=operation AND t.resource_kind='category' AND NOT EXISTS(
        SELECT 1 FROM public.removal_targets covered WHERE covered.operation_id=operation
          AND covered.resource_kind='place' AND covered.field_code='all_content' AND covered.revision_id=p.id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.place_revisions r ON r.place_id=t.resource_id
      WHERE t.operation_id=operation AND t.resource_kind='place' AND t.field_code='public_id' AND NOT EXISTS(
        SELECT 1 FROM public.removal_targets covered WHERE covered.operation_id=operation
          AND covered.resource_kind='place' AND covered.revision_id=r.id AND covered.field_code='all_content')) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.place_revisions r ON r.id=t.revision_id
      WHERE t.operation_id=operation AND t.resource_kind='place' AND t.field_code='all_content' AND
        (r.place_id<>t.resource_id OR (r.redacted_at IS NOT NULL AND r.removal_operation_id<>operation AND NOT EXISTS(
          SELECT 1 FROM public.removal_targets prior WHERE prior.operation_id=r.removal_operation_id
            AND prior.resource_kind='place' AND prior.resource_id=r.place_id AND prior.revision_id=r.id AND prior.field_code='all_content')))) THEN
    RAISE EXCEPTION 'removal_plan_required';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION tingo_review.prepare_resource_removal(operation uuid, review_request uuid, reason text, kind text, resource uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE scope jsonb; existing record;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);
  PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  IF operation IS NULL OR reason IS NULL OR reason NOT IN ('owner_request','privacy','rights','editorial') THEN RAISE EXCEPTION 'invalid_input'; END IF;
  SELECT p.*,o.reason_code INTO existing FROM tingo_review.resource_removal_plans p
    JOIN public.removal_operations o ON o.id=p.operation_id WHERE p.operation_id=operation;
  IF FOUND THEN
    IF existing.request_id IS DISTINCT FROM review_request OR existing.reason_code IS DISTINCT FROM reason OR
      existing.resource_kind IS DISTINCT FROM kind OR existing.resource_id IS DISTINCT FROM resource THEN RAISE EXCEPTION 'conflict'; END IF;
    RETURN jsonb_build_object('id',operation,'prepared',true);
  END IF;
  scope:=tingo_review.resource_removal_scope(review_request,kind,resource);
  IF jsonb_array_length(scope->'targets')+(SELECT count(*) FROM public.removal_targets)>100000 OR
    (SELECT count(*) FROM public.removal_operations)>=10000 THEN RAISE EXCEPTION 'removal_scope_limit'; END IF;
  -- Never assign a second redaction owner to the same revision/resource.
  IF EXISTS(SELECT 1 FROM public.removal_targets old JOIN jsonb_to_recordset(scope->'targets')
    AS t("resourceKind" text,"resourceId" uuid,"revisionId" uuid,"fieldCode" text)
    ON old.resource_kind=t."resourceKind" AND old.resource_id=t."resourceId" AND old.revision_id=t."revisionId"
      AND old.field_code=t."fieldCode" WHERE old.resource_kind<>'request' AND old.field_code NOT IN ('scalar_scope','coverage_revision')) THEN RAISE EXCEPTION 'conflict'; END IF;
  INSERT INTO public.removal_operations(id,actor_id,reason_code)
    SELECT operation,decided_by,reason FROM public.change_requests WHERE id=review_request;
  INSERT INTO tingo_review.resource_removal_plans(operation_id,request_id,resource_kind,resource_id)
    VALUES(operation,review_request,kind,resource);
  INSERT INTO public.removal_targets(operation_id,resource_kind,resource_id,revision_id,field_code)
    SELECT operation,t."resourceKind",t."resourceId",t."revisionId",t."fieldCode" FROM jsonb_to_recordset(scope->'targets')
      AS t("resourceKind" text,"resourceId" uuid,"revisionId" uuid,"fieldCode" text);
  PERFORM tingo_review.validate_removal_scope(operation);
  UPDATE public.change_requests q SET blocked_by_removal_id=coalesce(blocked_by_removal_id,operation)
    WHERE q.state IN ('draft','submitted') AND EXISTS(SELECT 1 FROM public.removal_targets t
      WHERE t.operation_id=operation AND t.resource_kind='request' AND t.resource_id=q.id);
  RETURN jsonb_build_object('id',operation,'prepared',true);
END $$;

CREATE OR REPLACE FUNCTION tingo_review.removal_target_absent(target public.removal_targets) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT CASE
    WHEN ($1).resource_kind='place' AND ($1).field_code='scalar_scope' THEN
      tingo_review.scalar_removal_coverage_valid(($1).operation_id) AND
      NOT EXISTS(SELECT 1 FROM public.place_revisions WHERE id=($1).revision_id AND place_id<>($1).resource_id)
    WHEN ($1).resource_kind='place' AND ($1).field_code='coverage_revision' THEN
      NOT EXISTS(SELECT 1 FROM public.place_revisions WHERE id=($1).revision_id AND place_id<>($1).resource_id)
    WHEN ($1).resource_kind='place' AND ($1).field_code='public_id' THEN
      NOT EXISTS(SELECT 1 FROM public.place_public_ids WHERE place_id=($1).resource_id)
    WHEN ($1).resource_kind='category' AND ($1).field_code='public_id' THEN
      NOT EXISTS(SELECT 1 FROM public.category_public_ids WHERE category_id=($1).resource_id)
    WHEN ($1).resource_kind='place' AND ($1).field_code='all_content' THEN
      NOT EXISTS(SELECT 1 FROM public.place_revision_payloads WHERE id=($1).revision_id) AND
      NOT EXISTS(SELECT 1 FROM public.place_revisions WHERE id=($1).revision_id AND
        (place_id<>($1).resource_id OR redacted_at IS NULL OR (removal_operation_id<>($1).operation_id AND NOT EXISTS(
          SELECT 1 FROM public.removal_targets prior WHERE prior.operation_id=removal_operation_id
            AND prior.resource_kind='place' AND prior.resource_id=($1).resource_id
            AND prior.revision_id=($1).revision_id AND prior.field_code='all_content'))))
    WHEN ($1).resource_kind='category' AND ($1).field_code='all_content' THEN
      NOT EXISTS(SELECT 1 FROM public.category_revision_payloads WHERE id=($1).revision_id) AND
      NOT EXISTS(SELECT 1 FROM public.category_revisions WHERE id=($1).revision_id AND
        (category_id<>($1).resource_id OR redacted_at IS NULL OR removal_operation_id<>($1).operation_id))
    WHEN ($1).resource_kind='business' AND ($1).field_code IN ('all_content','name') THEN
      NOT EXISTS(SELECT 1 FROM public.business_payloads WHERE business_id=($1).resource_id)
    WHEN ($1).resource_kind='media' AND ($1).field_code='all_content' THEN
      NOT EXISTS(SELECT 1 FROM public.media_asset_payloads WHERE id=($1).resource_id) AND
      NOT EXISTS(SELECT 1 FROM tingo_review.media_uploads WHERE media_id=($1).resource_id)
    WHEN ($1).resource_kind='source' AND ($1).field_code='all_content' THEN
      NOT EXISTS(SELECT 1 FROM public.source_payloads WHERE id=($1).resource_id)
    WHEN ($1).resource_kind='request' AND ($1).field_code='review_note' THEN
      NOT EXISTS(SELECT 1 FROM public.request_review_notes WHERE change_request_id=($1).resource_id)
    ELSE false END
$$;

CREATE OR REPLACE FUNCTION tingo_review.replay_removal_manifest(snapshot jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE entry jsonb; current jsonb; item jsonb; operation uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  IF NOT (SELECT maintenance AND restore_pending FROM tingo_review.removal_dataset WHERE singleton) THEN RAISE EXCEPTION 'maintenance_required'; END IF;
  IF (snapshot->>'datasetId')::uuid IS DISTINCT FROM (SELECT dataset_id FROM tingo_review.removal_dataset WHERE singleton) THEN RAISE EXCEPTION 'foreign_manifest'; END IF;
  current:=tingo_review.removal_manifest();
  FOR entry IN SELECT value FROM jsonb_array_elements(current->'operations') LOOP
    IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(snapshot->'operations') external WHERE external->>'id'=entry->>'id'
      AND external-'targets'=entry-'targets' AND (external->'targets') @> (entry->'targets')) THEN RAISE EXCEPTION 'unexported_removal'; END IF;
  END LOOP;
  FOR entry IN SELECT value FROM jsonb_array_elements(snapshot->'operations') LOOP
    operation:=(entry->>'id')::uuid;
    IF NOT EXISTS(SELECT 1 FROM public.accounts WHERE id=(entry->>'actorId')::uuid) THEN RAISE EXCEPTION 'restore_actor_required'; END IF;
    INSERT INTO public.removal_operations(id,actor_id,reason_code,created_at)
      VALUES(operation,(entry->>'actorId')::uuid,entry->>'reasonCode',(entry->>'createdAt')::timestamptz) ON CONFLICT(id) DO NOTHING;
    FOR item IN SELECT value FROM jsonb_array_elements(entry->'targets') LOOP
      IF NOT EXISTS(SELECT 1 FROM public.removal_targets WHERE operation_id=operation AND resource_kind=item->>'resourceKind'
        AND resource_id=(item->>'resourceId')::uuid AND revision_id=(item->>'revisionId')::uuid AND field_code=item->>'fieldCode') THEN
        INSERT INTO public.removal_targets(operation_id,resource_kind,resource_id,revision_id,field_code)
          VALUES(operation,item->>'resourceKind',(item->>'resourceId')::uuid,(item->>'revisionId')::uuid,item->>'fieldCode');
      END IF;
    END LOOP;
    IF EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND
      NOT ((t.resource_kind IN ('place','category') AND t.field_code IN ('all_content','public_id')) OR
        (t.resource_kind='place' AND t.field_code IN ('scalar_scope','coverage_revision')) OR
        (t.resource_kind IN ('business','media','source') AND t.field_code='all_content') OR (t.resource_kind='request' AND t.field_code='review_note'))) THEN RAISE EXCEPTION 'unsupported_replay_target'; END IF;
    PERFORM tingo_review.erase_removal_payloads(operation);
    IF EXISTS(SELECT 1 FROM public.audit_events WHERE id=operation AND (resource_type<>'removal' OR resource_id<>operation)) THEN RAISE EXCEPTION 'conflict'; END IF;
    INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,catalog_revision)
      SELECT operation,(entry->>'actorId')::uuid,'content.redact','removal',operation,revision FROM public.catalog_state WHERE singleton ON CONFLICT(id) DO NOTHING;
  END LOOP;
  PERFORM tingo_review.acknowledge_removal_manifest(snapshot);
  UPDATE public.catalog_state SET revision=revision+1,updated_at=clock_timestamp() WHERE singleton;
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tingo_review FROM PUBLIC;

-- Down Migration
DO $$ BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration; never restore erased values' USING ERRCODE='0A000';
END $$;
