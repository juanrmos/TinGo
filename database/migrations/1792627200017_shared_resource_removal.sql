-- Reviewed replacement permits bounded resource erasure across shared snapshots.
-- Up Migration
CREATE TABLE tingo_review.resource_removal_plans (
  operation_id uuid PRIMARY KEY REFERENCES public.removal_operations(id),
  request_id uuid NOT NULL REFERENCES public.change_requests(id),
  resource_kind text NOT NULL CHECK(resource_kind IN ('media','source','business')),
  resource_id uuid NOT NULL,
  applied_at timestamptz
);

CREATE FUNCTION tingo_review.resource_removal_revisions(target_kind text, target_resource uuid)
RETURNS TABLE(revision_id uuid, place_id uuid, request_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT r.id,r.place_id,r.change_request_id FROM public.place_revisions r
  JOIN public.place_revision_payloads p ON p.id=r.id
  WHERE (target_kind='business' AND p.business_id=target_resource)
    OR (target_kind='media' AND EXISTS(SELECT 1 FROM public.place_media m WHERE m.place_revision_id=r.id AND m.media_id=target_resource))
    OR (target_kind='source' AND (EXISTS(SELECT 1 FROM public.place_sources s WHERE s.place_revision_id=r.id AND s.source_id=target_resource)
      OR EXISTS(SELECT 1 FROM public.price_quotes q WHERE q.place_revision_id=r.id AND q.source_id=target_resource)))
$$;

CREATE FUNCTION tingo_review.resource_removal_scope(review_request uuid, target_kind text, target_resource uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
  IF target_kind IS NULL OR target_kind NOT IN ('media','source','business') OR target_resource IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.change_requests q JOIN public.accounts a ON a.id=q.decided_by
    WHERE q.id=review_request AND q.state='approved' AND a.status='active' AND a.role_code='administrator'
      AND NOT a.password_change_required) THEN RAISE EXCEPTION 'reviewed_replacement_required'; END IF;
  -- All affected identities must have their current head in the reviewed group.
  -- Historical/draft copies are derived in SQL, never supplied by the operator.
  IF NOT EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource)) OR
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
    SELECT change_request_id FROM public.business_ownership_revisions WHERE target_kind='business' AND business_id=target_resource),
  targets AS (
    SELECT 'place'::text AS kind,place_id AS resource,revision_id AS revision,'all_content'::text AS field FROM revisions
    UNION SELECT target_kind,target_resource,target_resource,'all_content'
    UNION SELECT 'request',id,id,'review_note' FROM requests
  ) SELECT jsonb_build_object('resourceKind',target_kind,'resourceId',target_resource,'targets',jsonb_agg(jsonb_build_object(
    'resourceKind',t.kind,'resourceId',t.resource,'revisionId',t.revision,'fieldCode',t.field)
    ORDER BY t.kind,t.resource,t.revision,t.field)) INTO result FROM targets t;
  RETURN result;
END $$;

CREATE FUNCTION tingo_review.prepare_resource_removal(operation uuid, review_request uuid, reason text, kind text, resource uuid) RETURNS jsonb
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
      AND old.field_code=t."fieldCode" WHERE old.resource_kind<>'request') THEN RAISE EXCEPTION 'conflict'; END IF;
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

CREATE FUNCTION tingo_review.execute_resource_removal(operation uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE plan record; scope jsonb;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);
  PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  SELECT * INTO plan FROM tingo_review.resource_removal_plans WHERE operation_id=operation FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  IF plan.applied_at IS NOT NULL THEN RETURN; END IF;
  scope:=tingo_review.resource_removal_scope(plan.request_id,plan.resource_kind,plan.resource_id);
  IF scope->'targets' IS DISTINCT FROM (SELECT jsonb_agg(jsonb_build_object(
    'resourceKind',t.resource_kind,'resourceId',t.resource_id,'revisionId',t.revision_id,'fieldCode',t.field_code)
    ORDER BY t.resource_kind,t.resource_id,t.revision_id,t.field_code)
    FROM public.removal_targets t WHERE t.operation_id=operation) THEN RAISE EXCEPTION 'removal_plan_required'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.removal_operations o JOIN tingo_review.removal_exports e ON e.operation_id=o.id
    WHERE o.id=operation AND o.manifest_acknowledged_at IS NOT NULL
      AND e.target_count=(SELECT count(*) FROM public.removal_targets t WHERE t.operation_id=operation)) THEN RAISE EXCEPTION 'manifest_export_required'; END IF;
  PERFORM tingo_review.erase_removal_payloads(operation);
  UPDATE tingo_review.resource_removal_plans SET applied_at=clock_timestamp() WHERE operation_id=operation;
  UPDATE public.removal_operations SET version=version+1 WHERE id=operation;
  UPDATE public.catalog_state SET revision=revision+1,updated_at=clock_timestamp() WHERE singleton;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,catalog_revision)
    SELECT operation,o.actor_id,'content.redact','removal',operation,c.revision FROM public.removal_operations o
      CROSS JOIN public.catalog_state c WHERE o.id=operation AND c.singleton;
END $$;

CREATE OR REPLACE FUNCTION tingo_review.validate_removal_scope(operation uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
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

CREATE OR REPLACE FUNCTION tingo_review.erase_removal_payloads(operation uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE route uuid; item record; finished boolean;
BEGIN
  PERFORM tingo_review.validate_removal_scope(operation);
  SELECT state='complete' INTO finished FROM public.removal_operations WHERE id=operation FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  IF NOT finished THEN
    FOR item IN SELECT a.id,a.storage_key FROM public.removal_targets t JOIN public.media_asset_payloads a ON a.id=t.resource_id
      WHERE t.operation_id=operation AND t.resource_kind='media' ORDER BY a.id LOOP
      IF EXISTS(SELECT 1 FROM public.cleanup_locators WHERE object_id=item.id AND (backend_kind<>'media' OR private_locator<>item.storage_key)) THEN RAISE EXCEPTION 'conflict'; END IF;
      INSERT INTO public.cleanup_locators(object_id,backend_kind,private_locator) VALUES(item.id,'media',item.storage_key) ON CONFLICT(object_id) DO NOTHING;
      INSERT INTO public.cleanup_tasks(id,operation_id,object_id,backend_kind) VALUES(gen_random_uuid(),operation,item.id,'media') ON CONFLICT(operation_id,backend_kind,object_id) DO NOTHING;
    END LOOP;
  END IF;
  DELETE FROM public.place_revision_payloads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='place' AND t.field_code='all_content' AND p.id=t.revision_id;
  UPDATE public.place_revisions r SET redacted_at=clock_timestamp(),removal_operation_id=operation FROM public.removal_targets t
    WHERE t.operation_id=operation AND t.resource_kind='place' AND t.field_code='all_content' AND r.id=t.revision_id AND r.redacted_at IS NULL;
  DELETE FROM public.category_revision_payloads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='category' AND t.field_code='all_content' AND p.id=t.revision_id;
  UPDATE public.category_revisions r SET redacted_at=clock_timestamp(),removal_operation_id=operation FROM public.removal_targets t
    WHERE t.operation_id=operation AND t.resource_kind='category' AND t.field_code='all_content' AND r.id=t.revision_id AND r.redacted_at IS NULL;
  DELETE FROM public.place_public_ids p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='place' AND t.field_code='public_id' AND p.place_id=t.resource_id;
  DELETE FROM public.category_public_ids p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='category' AND t.field_code='public_id' AND p.category_id=t.resource_id;
  UPDATE public.places p SET status='withdrawn',head_version=head_version+1 FROM public.removal_targets t
    WHERE t.operation_id=operation AND t.resource_kind='place' AND p.id=t.resource_id AND p.status='published'
      AND (t.field_code='public_id' OR (t.field_code='all_content' AND p.live_revision_id=t.revision_id));
  UPDATE public.categories p SET status='withdrawn',head_version=head_version+1 FROM public.removal_targets t
    WHERE t.operation_id=operation AND t.resource_kind='category' AND p.id=t.resource_id AND p.status='published';
  DELETE FROM public.business_payloads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='business' AND p.business_id=t.resource_id;
  DELETE FROM tingo_review.media_uploads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='media' AND p.media_id=t.resource_id;
  DELETE FROM public.media_asset_payloads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='media' AND p.id=t.resource_id;
  DELETE FROM public.source_payloads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='source' AND p.id=t.resource_id;
  DELETE FROM public.request_review_notes p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='request' AND t.field_code='review_note' AND p.change_request_id=t.resource_id;
  UPDATE public.change_requests q SET blocked_by_removal_id=coalesce(blocked_by_removal_id,operation) WHERE q.state IN ('draft','submitted') AND
    EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='request' AND t.resource_id=q.id);
  IF EXISTS(SELECT 1 FROM public.metric_routes m JOIN public.removal_targets t ON t.resource_id=m.place_id WHERE t.operation_id=operation AND t.resource_kind='place' AND
        (t.field_code='public_id' OR EXISTS(SELECT 1 FROM public.places p WHERE p.id=t.resource_id AND p.status='withdrawn' AND p.live_revision_id=t.revision_id))) THEN
    INSERT INTO public.metric_routes(id,route_kind) VALUES(gen_random_uuid(),'removed_place') ON CONFLICT(route_kind) WHERE route_kind<>'place' DO NOTHING;
    SELECT id INTO route FROM public.metric_routes WHERE route_kind='removed_place';
    INSERT INTO public.daily_page_views(route_id,utc_date,view_count)
      SELECT route,v.utc_date,sum(v.view_count) FROM public.daily_page_views v JOIN public.metric_routes m ON m.id=v.route_id
      WHERE EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='place' AND
        (t.field_code='public_id' OR EXISTS(SELECT 1 FROM public.places p WHERE p.id=t.resource_id AND p.status='withdrawn' AND p.live_revision_id=t.revision_id)) AND t.resource_id=m.place_id)
      GROUP BY v.utc_date ON CONFLICT(route_id,utc_date) DO UPDATE SET view_count=public.daily_page_views.view_count+EXCLUDED.view_count;
    DELETE FROM public.daily_page_views v USING public.metric_routes m WHERE v.route_id=m.id AND EXISTS(
      SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='place' AND
        (t.field_code='public_id' OR EXISTS(SELECT 1 FROM public.places p WHERE p.id=t.resource_id AND p.status='withdrawn' AND p.live_revision_id=t.revision_id)) AND t.resource_id=m.place_id);
    DELETE FROM public.metric_routes m WHERE EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='place' AND
        (t.field_code='public_id' OR EXISTS(SELECT 1 FROM public.places p WHERE p.id=t.resource_id AND p.status='withdrawn' AND p.live_revision_id=t.revision_id)) AND t.resource_id=m.place_id);
  END IF;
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
    AND (kind<>'place' OR field_code='public_id' OR (TG_TABLE_NAME='place_revision_payloads' AND revision_id=(to_jsonb(NEW)->>'id')::uuid))) THEN
    RAISE EXCEPTION 'Removed resource cannot receive content' USING ERRCODE='23514';
  END IF;
  IF TG_TABLE_NAME='place_revision_payloads' THEN
    IF EXISTS(SELECT 1 FROM public.removal_targets WHERE resource_kind='business' AND resource_id=NEW.business_id) THEN
      RAISE EXCEPTION 'Removed resource cannot receive content' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION tingo_review.validate_content(request_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE member_row record; place_row public.place_revision_payloads%ROWTYPE;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.place_revisions WHERE change_request_id=request_id) AND
     NOT EXISTS(SELECT 1 FROM public.category_revisions WHERE change_request_id=request_id) AND
     NOT EXISTS(SELECT 1 FROM public.business_ownership_revisions WHERE change_request_id=request_id) THEN RAISE EXCEPTION 'empty_request'; END IF;
  PERFORM b.id FROM public.businesses b WHERE b.id IN (
    SELECT m.business_id FROM public.business_ownership_revisions m WHERE m.change_request_id=request_id
    UNION SELECT p.business_id FROM public.place_revision_payloads p JOIN public.place_revisions r ON r.id=p.id WHERE r.change_request_id=request_id)
    ORDER BY b.id FOR UPDATE;
  PERFORM b.business_id FROM public.business_payloads b WHERE b.business_id IN (
    SELECT m.business_id FROM public.business_ownership_revisions m WHERE m.change_request_id=request_id
    UNION SELECT p.business_id FROM public.place_revision_payloads p JOIN public.place_revisions r ON r.id=p.id WHERE r.change_request_id=request_id)
    ORDER BY b.business_id FOR UPDATE;
  IF EXISTS(SELECT 1 FROM public.business_ownership_revisions WHERE change_request_id=request_id) THEN PERFORM tingo_review.validate_ownership(request_id); END IF;
  PERFORM c.id FROM public.categories c JOIN public.category_revisions r ON r.category_id=c.id
    WHERE r.change_request_id=request_id ORDER BY c.id FOR UPDATE OF c;
  PERFORM p.id FROM public.places p JOIN public.place_revisions r ON r.place_id=p.id
    WHERE r.change_request_id=request_id ORDER BY p.id FOR UPDATE OF p;
  PERFORM a.id FROM public.media_asset_payloads a JOIN public.place_media m ON m.media_id=a.id
    JOIN public.place_revisions r ON r.id=m.place_revision_id WHERE r.change_request_id=request_id ORDER BY a.id FOR UPDATE OF a;
  PERFORM s.id FROM public.source_payloads s WHERE s.id IN (
    SELECT m.source_id FROM public.place_sources m JOIN public.place_revisions r ON r.id=m.place_revision_id WHERE r.change_request_id=request_id
    UNION SELECT q.source_id FROM public.price_quotes q JOIN public.place_revisions r ON r.id=q.place_revision_id WHERE r.change_request_id=request_id)
    ORDER BY s.id FOR UPDATE;
  IF EXISTS(SELECT 1 FROM public.place_revisions r JOIN public.places p ON p.id=r.place_id WHERE r.change_request_id=request_id AND p.head_version<>r.base_head_version) OR
     EXISTS(SELECT 1 FROM public.category_revisions r JOIN public.categories c ON c.id=r.category_id WHERE r.change_request_id=request_id AND c.head_version<>r.base_head_version) THEN RAISE EXCEPTION 'stale_public_base'; END IF;
  IF EXISTS(SELECT 1 FROM public.place_revisions r LEFT JOIN public.place_revision_payloads p ON p.id=r.id
      LEFT JOIN public.place_public_ids i ON i.place_id=r.place_id WHERE r.change_request_id=request_id AND (r.redacted_at IS NOT NULL OR p.id IS NULL OR i.place_id IS NULL)) OR
     EXISTS(SELECT 1 FROM public.category_revisions r LEFT JOIN public.category_revision_payloads p ON p.id=r.id
      LEFT JOIN public.category_public_ids i ON i.category_id=r.category_id WHERE r.change_request_id=request_id AND (r.redacted_at IS NOT NULL OR p.id IS NULL OR i.category_id IS NULL)) OR
     EXISTS(SELECT 1 FROM public.removal_targets t WHERE
      (t.resource_kind='place' AND EXISTS(SELECT 1 FROM public.place_revisions r WHERE r.change_request_id=request_id AND r.place_id=t.resource_id
        AND (t.field_code='public_id' OR (t.field_code='all_content' AND t.revision_id=r.id)))) OR
      (t.resource_kind='category' AND EXISTS(SELECT 1 FROM public.category_revisions r WHERE r.change_request_id=request_id AND r.category_id=t.resource_id))) THEN RAISE EXCEPTION 'blocked_request'; END IF;
  IF EXISTS(SELECT 1 FROM public.place_revisions r JOIN public.places p ON p.id=r.place_id WHERE r.change_request_id=request_id AND r.action='withdraw' AND p.status<>'published') OR
     EXISTS(SELECT 1 FROM public.category_revisions r JOIN public.categories c ON c.id=r.category_id WHERE r.change_request_id=request_id AND r.action='withdraw' AND c.status<>'published') THEN RAISE EXCEPTION 'invalid_publication'; END IF;
  FOR member_row IN SELECT r.* FROM public.category_revisions r WHERE r.change_request_id=request_id AND r.action='upsert' LOOP
    IF NOT EXISTS(SELECT 1 FROM public.category_revision_payloads p JOIN public.category_translations t ON t.category_revision_id=p.id
       WHERE p.id=member_row.id AND t.locale='es' AND p.icon_key ~ '^[a-z][a-z0-9-]{0,63}$') THEN RAISE EXCEPTION 'invalid_publication'; END IF;
  END LOOP;
  -- Evaluate dependencies against the complete final set, including unchanged
  -- live places. A withdrawn category cannot strand an unaffected place.
  IF EXISTS(WITH final_places AS (
    SELECT p.id,coalesce(r.id,p.live_revision_id) AS revision_id,
      CASE WHEN r.action='upsert' THEN 'published' WHEN r.action='withdraw' THEN 'withdrawn' ELSE p.status END AS status
    FROM public.places p LEFT JOIN public.place_revisions r ON r.place_id=p.id AND r.change_request_id=request_id)
    SELECT 1 FROM final_places f JOIN public.place_revision_payloads p ON p.id=f.revision_id WHERE f.status='published' AND NOT EXISTS(
      SELECT 1 FROM public.categories c LEFT JOIN public.category_revisions proposed ON proposed.category_id=c.id AND proposed.change_request_id=request_id
      JOIN public.category_revisions head ON head.id=coalesce(proposed.id,c.live_revision_id)
      JOIN public.category_revision_payloads payload ON payload.id=head.id
      JOIN public.change_requests req ON req.id=head.change_request_id
      WHERE c.id=p.category_id AND head.redacted_at IS NULL AND
        (proposed.action='upsert' OR (proposed.id IS NULL AND c.status='published' AND req.state='approved')))) THEN RAISE EXCEPTION 'category_in_use'; END IF;
  FOR member_row IN SELECT r.* FROM public.place_revisions r WHERE r.change_request_id=request_id AND r.action='upsert' LOOP
    SELECT * INTO place_row FROM public.place_revision_payloads payload WHERE payload.id=member_row.id;
    IF place_row.verified_at IS NULL OR place_row.verified_at>clock_timestamp() OR place_row.source_checked_on IS NULL OR place_row.source_checked_on>current_date OR
      place_row.arrival_verified_at IS NULL OR place_row.arrival_verified_at>clock_timestamp() OR
      NOT tingo_review.in_province(place_row.latitude,place_row.longitude) OR NOT tingo_review.in_province(place_row.arrival_latitude,place_row.arrival_longitude) OR
      NOT EXISTS(SELECT 1 FROM public.place_translations t WHERE t.place_revision_id=member_row.id AND t.locale='es' AND t.description IS NOT NULL) OR
      (place_row.business_id IS NOT NULL AND (NOT EXISTS(SELECT 1 FROM public.business_payloads b WHERE b.business_id=place_row.business_id) OR
        (place_row.address IS NULL AND NOT EXISTS(SELECT 1 FROM public.place_translations t WHERE t.place_revision_id=member_row.id AND t.locale='es' AND t.access_text IS NOT NULL)))) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
    IF NOT EXISTS(SELECT 1 FROM public.place_media m JOIN public.media_asset_payloads a ON a.id=m.media_id
        WHERE m.place_revision_id=member_row.id AND m.is_primary AND a.width>=640 AND a.height>=360 AND greatest(a.width,a.height)<=1600) OR
      EXISTS(SELECT 1 FROM public.place_media m LEFT JOIN public.media_asset_payloads a ON a.id=m.media_id
        WHERE m.place_revision_id=member_row.id AND (a.id IS NULL OR a.rights_status<>'approved' OR a.rights_checked_at>clock_timestamp() OR
          (a.source_url IS NOT NULL AND NOT tingo_review.safe_url(a.source_url)) OR (a.license_url IS NOT NULL AND NOT tingo_review.safe_url(a.license_url)) OR
          NOT EXISTS(SELECT 1 FROM public.place_media_translations t WHERE t.place_revision_id=member_row.id AND t.media_id=m.media_id AND t.locale='es'))) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
    IF NOT EXISTS(SELECT 1 FROM public.place_sources s WHERE s.place_revision_id=member_row.id) OR
      EXISTS(SELECT 1 FROM public.place_sources s LEFT JOIN public.source_payloads source ON source.id=s.source_id WHERE s.place_revision_id=member_row.id AND
        (source.id IS NULL OR NOT tingo_review.safe_url(source.url) OR s.checked_on IS NULL OR s.checked_on>current_date)) OR
      EXISTS(SELECT 1 FROM public.price_quotes q WHERE q.place_revision_id=member_row.id AND q.price_kind IN ('exact','from','range') AND
        (q.checked_on IS NULL OR q.checked_on>current_date OR NOT EXISTS(SELECT 1 FROM public.place_sources s WHERE s.place_revision_id=member_row.id AND s.source_id=q.source_id))) OR
      EXISTS(SELECT 1 FROM public.price_quotes q WHERE q.place_revision_id=member_row.id AND NOT EXISTS(SELECT 1 FROM public.price_quote_translations t WHERE t.place_revision_id=member_row.id AND t.quote_id=q.id AND t.locale='es')) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
    IF EXISTS(SELECT 1 FROM public.price_items i WHERE i.place_revision_id=member_row.id AND
        (NOT EXISTS(SELECT 1 FROM public.price_item_translations t WHERE t.place_revision_id=member_row.id AND t.item_id=i.id AND t.locale='es') OR
         (i.kind<>'other' AND NOT ((place_row.kind='lodging' AND i.kind='room') OR (place_row.kind='restaurant' AND i.kind='dish') OR (place_row.kind='attraction' AND i.kind='admission'))))) OR
      EXISTS(SELECT 1 FROM public.place_features f WHERE f.place_revision_id=member_row.id AND NOT EXISTS(SELECT 1 FROM public.place_feature_translations t WHERE t.place_revision_id=member_row.id AND t.feature_id=f.id AND t.locale='es')) OR
      EXISTS(SELECT 1 FROM public.lodging_details l WHERE l.place_revision_id=member_row.id AND (place_row.kind<>'lodging' OR (l.booking_url IS NOT NULL AND NOT tingo_review.safe_url(l.booking_url)))) OR
      EXISTS(SELECT 1 FROM public.menu_sections m WHERE m.place_revision_id=member_row.id AND (place_row.kind<>'restaurant' OR NOT EXISTS(SELECT 1 FROM public.menu_section_translations t WHERE t.place_revision_id=member_row.id AND t.section_id=m.id AND t.locale='es'))) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
    IF place_row.kind='lodging' AND (NOT EXISTS(SELECT 1 FROM public.price_items i WHERE i.place_revision_id=member_row.id AND i.kind='room') OR
      EXISTS(SELECT 1 FROM public.price_items i WHERE i.place_revision_id=member_row.id AND i.kind='room' AND NOT EXISTS(SELECT 1 FROM public.price_quotes q
        WHERE q.place_revision_id=member_row.id AND q.item_id=i.id AND q.price_kind IN ('exact','from','range') AND q.charging_unit IN ('night','room_night')))) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
    IF place_row.kind='restaurant' AND (NOT EXISTS(SELECT 1 FROM public.price_items i WHERE i.place_revision_id=member_row.id AND i.kind='dish' AND i.is_featured) OR
      EXISTS(SELECT 1 FROM public.price_items i WHERE i.place_revision_id=member_row.id AND i.kind='dish' AND
        (NOT EXISTS(SELECT 1 FROM public.price_quotes q WHERE q.place_revision_id=member_row.id AND q.item_id=i.id AND q.price_kind IN ('exact','from','range') AND q.charging_unit='dish') OR
         NOT EXISTS(SELECT 1 FROM public.price_item_translations t WHERE t.place_revision_id=member_row.id AND t.item_id=i.id AND t.locale='es' AND t.features_text IS NOT NULL)))) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
    IF place_row.kind='attraction' AND (place_row.admission_mode IS NULL OR place_row.admission_mode='unknown' OR
      (place_row.admission_mode='paid' AND NOT EXISTS(SELECT 1 FROM public.price_items i JOIN public.price_quotes q ON q.place_revision_id=i.place_revision_id AND q.item_id=i.id
        WHERE i.place_revision_id=member_row.id AND i.kind='admission' AND q.price_kind IN ('exact','from','range') AND q.charging_unit IN ('person','visit')))) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION tingo_review.prepare_place_removal(operation uuid, request_id uuid, reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE scope jsonb; actor uuid; existing record;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);
  PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  IF operation IS NULL OR reason IS NULL OR reason NOT IN ('owner_request','privacy','rights','editorial') THEN RAISE EXCEPTION 'invalid_input'; END IF;
  SELECT p.*,o.reason_code INTO existing FROM tingo_review.place_removal_plans p JOIN public.removal_operations o ON o.id=p.operation_id WHERE p.operation_id=operation;
  IF FOUND THEN
    IF existing.request_id<>request_id OR existing.reason_code<>reason THEN RAISE EXCEPTION 'conflict'; END IF;
    RETURN jsonb_build_object('id',operation,'placeId',existing.place_id,'prepared',true);
  END IF;
  scope:=tingo_review.place_removal_scope(request_id);
  IF EXISTS(SELECT 1 FROM public.removal_targets WHERE resource_kind='place' AND field_code='public_id' AND resource_id=(scope->>'placeId')::uuid) THEN RAISE EXCEPTION 'conflict'; END IF;
  SELECT decided_by INTO actor FROM public.change_requests WHERE id=request_id;
  INSERT INTO public.removal_operations(id,actor_id,reason_code) VALUES(operation,actor,reason);
  INSERT INTO tingo_review.place_removal_plans(operation_id,request_id,place_id,head_version)
    VALUES(operation,request_id,(scope->>'placeId')::uuid,(scope->>'headVersion')::bigint);
  INSERT INTO public.removal_targets(operation_id,resource_kind,resource_id,revision_id,field_code)
    SELECT operation,t."resourceKind",t."resourceId",t."revisionId",t."fieldCode" FROM jsonb_to_recordset(scope->'targets')
      AS t("resourceKind" text,"resourceId" uuid,"revisionId" uuid,"fieldCode" text);
  PERFORM tingo_review.validate_removal_scope(operation);
  UPDATE public.change_requests q SET blocked_by_removal_id=operation WHERE q.state IN ('draft','submitted') AND
    EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='request' AND t.resource_id=q.id);
  RETURN jsonb_build_object('id',operation,'placeId',scope->>'placeId','prepared',true);
END $$;

CREATE OR REPLACE FUNCTION tingo_review.removal_target_absent(target public.removal_targets) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT CASE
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

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tingo_review FROM PUBLIC;
REVOKE ALL ON TABLE tingo_review.resource_removal_plans FROM PUBLIC;

-- Down Migration
DO $$ BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration; never restore erased values' USING ERRCODE='0A000';
END $$;
