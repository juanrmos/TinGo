-- Reviewed whole-place erasure, private cleanup leases and offline restore replay.
-- Up Migration
ALTER TABLE tingo_review.removal_dataset ADD COLUMN maintenance boolean NOT NULL DEFAULT false;
ALTER TABLE tingo_review.removal_dataset ADD COLUMN restore_pending boolean NOT NULL DEFAULT false;
ALTER TABLE tingo_review.removal_dataset ADD COLUMN media_reconciled boolean NOT NULL DEFAULT false;
CREATE TABLE tingo_review.place_removal_plans (
  operation_id uuid PRIMARY KEY REFERENCES public.removal_operations(id),
  request_id uuid NOT NULL UNIQUE REFERENCES public.change_requests(id),
  place_id uuid NOT NULL REFERENCES public.places(id),
  head_version bigint NOT NULL,
  applied_at timestamptz
);
CREATE TABLE tingo_review.cleanup_leases (
  task_id uuid PRIMARY KEY REFERENCES public.cleanup_tasks(id),
  token uuid NOT NULL, expires_at timestamptz NOT NULL
);
CREATE TABLE tingo_review.removal_replays (
  id uuid PRIMARY KEY, completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  operation_count integer NOT NULL CHECK(operation_count>=0),
  removed_file_count integer NOT NULL CHECK(removed_file_count>=0)
);

CREATE FUNCTION tingo_review.removal_runtime_available() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT NOT maintenance AND NOT restore_pending FROM tingo_review.removal_dataset WHERE singleton
$$;
ALTER FUNCTION tingo_review.removal_restore_matches(jsonb) RENAME TO removal_coverage_matches;
REVOKE ALL ON FUNCTION tingo_review.removal_coverage_matches(jsonb) FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tingo_runtime') THEN
    REVOKE ALL ON FUNCTION tingo_review.removal_coverage_matches(jsonb) FROM tingo_runtime;
  END IF;
END $$;
CREATE FUNCTION tingo_review.removal_restore_matches(snapshot jsonb) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT tingo_review.removal_coverage_matches(snapshot) AND NOT restore_pending
    FROM tingo_review.removal_dataset WHERE singleton
$$;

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
        (place_id<>($1).resource_id OR redacted_at IS NULL OR removal_operation_id<>($1).operation_id))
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

CREATE FUNCTION tingo_review.place_removal_scope(request_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE place uuid; head bigint; result jsonb;
BEGIN
  SELECT r.place_id,p.head_version INTO place,head FROM public.place_revisions r
    JOIN public.change_requests q ON q.id=r.change_request_id
    JOIN public.accounts a ON a.id=q.decided_by
    JOIN public.places p ON p.id=r.place_id AND p.live_revision_id=r.id
    WHERE q.id=request_id AND q.state='approved' AND r.action='withdraw' AND p.status='withdrawn'
      AND a.status='active' AND a.role_code='administrator' AND NOT a.password_change_required;
  IF NOT FOUND OR (SELECT count(*) FROM public.place_revisions WHERE change_request_id=request_id)<>1 OR
    EXISTS(SELECT 1 FROM public.category_revisions WHERE change_request_id=request_id) OR
    EXISTS(SELECT 1 FROM public.business_ownership_revisions WHERE change_request_id=request_id) THEN
    RAISE EXCEPTION 'reviewed_withdrawal_required';
  END IF;
  WITH revisions AS (SELECT id,change_request_id FROM public.place_revisions WHERE place_id=place),
  businesses AS (SELECT DISTINCT p.business_id AS id FROM public.place_revision_payloads p JOIN revisions r ON r.id=p.id WHERE p.business_id IS NOT NULL),
  media AS (SELECT DISTINCT m.media_id AS id FROM public.place_media m JOIN revisions r ON r.id=m.place_revision_id),
  sources AS (SELECT s.source_id AS id FROM public.place_sources s JOIN revisions r ON r.id=s.place_revision_id
    UNION SELECT q.source_id FROM public.price_quotes q JOIN revisions r ON r.id=q.place_revision_id WHERE q.source_id IS NOT NULL),
  requests AS (SELECT change_request_id AS id FROM revisions UNION SELECT r.change_request_id FROM public.business_ownership_revisions r JOIN businesses b ON b.id=r.business_id),
  targets AS (
    SELECT 'place'::text AS kind,place AS resource,id AS revision,'all_content'::text AS field FROM revisions
    UNION SELECT 'place',place,p.live_revision_id,'public_id' FROM public.places p WHERE p.id=place
    UNION SELECT 'business',id,id,'all_content' FROM businesses
    UNION SELECT 'media',id,id,'all_content' FROM media
    UNION SELECT 'source',id,id,'all_content' FROM sources
    UNION SELECT 'request',id,id,'review_note' FROM requests
  ) SELECT jsonb_build_object('placeId',place,'headVersion',head::text,'targets',jsonb_agg(jsonb_build_object(
    'resourceKind',kind,'resourceId',resource,'revisionId',revision,'fieldCode',field) ORDER BY kind,resource,revision,field)) INTO result FROM targets;
  RETURN result;
END $$;

CREATE FUNCTION tingo_review.validate_removal_scope(operation uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  -- Every linked copy, including old/draft snapshots, counts as shared usage.
  IF EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.place_media m ON m.media_id=t.resource_id
      JOIN public.place_revisions r ON r.id=m.place_revision_id WHERE t.operation_id=operation AND t.resource_kind='media'
      AND NOT EXISTS(SELECT 1 FROM public.removal_targets p WHERE p.operation_id=operation AND p.resource_kind='place' AND p.resource_id=r.place_id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.place_revision_payloads p ON p.category_id=t.resource_id
      WHERE t.operation_id=operation AND t.resource_kind='category' AND NOT EXISTS(
        SELECT 1 FROM public.removal_targets covered WHERE covered.operation_id=operation AND covered.resource_kind='place' AND covered.resource_id=p.place_id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.place_sources s ON s.source_id=t.resource_id
      JOIN public.place_revisions r ON r.id=s.place_revision_id WHERE t.operation_id=operation AND t.resource_kind='source'
      AND NOT EXISTS(SELECT 1 FROM public.removal_targets p WHERE p.operation_id=operation AND p.resource_kind='place' AND p.resource_id=r.place_id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.price_quotes q ON q.source_id=t.resource_id
      JOIN public.place_revisions r ON r.id=q.place_revision_id WHERE t.operation_id=operation AND t.resource_kind='source'
      AND NOT EXISTS(SELECT 1 FROM public.removal_targets p WHERE p.operation_id=operation AND p.resource_kind='place' AND p.resource_id=r.place_id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.place_revision_payloads p ON p.business_id=t.resource_id
      WHERE t.operation_id=operation AND t.resource_kind='business' AND NOT EXISTS(
        SELECT 1 FROM public.removal_targets covered WHERE covered.operation_id=operation AND covered.resource_kind='place' AND covered.resource_id=p.place_id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.media_asset_payloads a ON a.id=t.resource_id
      JOIN public.media_asset_payloads other ON other.storage_key=a.storage_key AND other.id<>a.id
      WHERE t.operation_id=operation AND t.resource_kind='media' AND NOT EXISTS(
        SELECT 1 FROM public.removal_targets covered WHERE covered.operation_id=operation AND covered.resource_kind='media' AND covered.resource_id=other.id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.place_revisions r ON r.place_id=t.resource_id
      WHERE t.operation_id=operation AND t.resource_kind='place' AND NOT EXISTS(
        SELECT 1 FROM public.removal_targets covered WHERE covered.operation_id=operation AND covered.resource_kind='place' AND covered.revision_id=r.id AND covered.field_code='all_content')) THEN
    RAISE EXCEPTION 'removal_plan_required';
  END IF;
END $$;

CREATE FUNCTION tingo_review.prepare_place_removal(operation uuid, request_id uuid, reason text) RETURNS jsonb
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
  IF EXISTS(SELECT 1 FROM public.removal_targets WHERE resource_kind='place' AND resource_id=(scope->>'placeId')::uuid) THEN RAISE EXCEPTION 'conflict'; END IF;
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

CREATE FUNCTION tingo_review.erase_removal_payloads(operation uuid) RETURNS void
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
    WHERE t.operation_id=operation AND t.resource_kind='place' AND p.id=t.resource_id AND p.status='published';
  UPDATE public.categories p SET status='withdrawn',head_version=head_version+1 FROM public.removal_targets t
    WHERE t.operation_id=operation AND t.resource_kind='category' AND p.id=t.resource_id AND p.status='published';
  DELETE FROM public.business_payloads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='business' AND p.business_id=t.resource_id;
  DELETE FROM tingo_review.media_uploads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='media' AND p.media_id=t.resource_id;
  DELETE FROM public.media_asset_payloads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='media' AND p.id=t.resource_id;
  DELETE FROM public.source_payloads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='source' AND p.id=t.resource_id;
  DELETE FROM public.request_review_notes p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='request' AND t.field_code='review_note' AND p.change_request_id=t.resource_id;
  UPDATE public.change_requests q SET blocked_by_removal_id=coalesce(blocked_by_removal_id,operation) WHERE q.state IN ('draft','submitted') AND
    EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='request' AND t.resource_id=q.id);
  IF EXISTS(SELECT 1 FROM public.metric_routes m JOIN public.removal_targets t ON t.resource_id=m.place_id WHERE t.operation_id=operation AND t.resource_kind='place') THEN
    INSERT INTO public.metric_routes(id,route_kind) VALUES(gen_random_uuid(),'removed_place') ON CONFLICT(route_kind) WHERE route_kind<>'place' DO NOTHING;
    SELECT id INTO route FROM public.metric_routes WHERE route_kind='removed_place';
    INSERT INTO public.daily_page_views(route_id,utc_date,view_count)
      SELECT route,v.utc_date,sum(v.view_count) FROM public.daily_page_views v JOIN public.metric_routes m ON m.id=v.route_id
      WHERE EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='place' AND t.resource_id=m.place_id)
      GROUP BY v.utc_date ON CONFLICT(route_id,utc_date) DO UPDATE SET view_count=public.daily_page_views.view_count+EXCLUDED.view_count;
    DELETE FROM public.daily_page_views v USING public.metric_routes m WHERE v.route_id=m.id AND EXISTS(
      SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='place' AND t.resource_id=m.place_id);
    DELETE FROM public.metric_routes m WHERE EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='place' AND t.resource_id=m.place_id);
  END IF;
END $$;

CREATE FUNCTION tingo_review.execute_place_removal(operation uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE plan record;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);
  PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  SELECT p.*,q.state AS request_state,h.head_version AS current_head,h.status INTO plan FROM tingo_review.place_removal_plans p
    JOIN public.change_requests q ON q.id=p.request_id JOIN public.places h ON h.id=p.place_id WHERE p.operation_id=operation FOR UPDATE OF p;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  IF plan.applied_at IS NOT NULL THEN RETURN; END IF;
  IF plan.request_state<>'approved' OR plan.current_head<>plan.head_version OR plan.status<>'withdrawn' THEN RAISE EXCEPTION 'conflict'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.removal_operations o JOIN tingo_review.removal_exports e ON e.operation_id=o.id
    WHERE o.id=operation AND o.manifest_acknowledged_at IS NOT NULL AND e.target_count=(SELECT count(*) FROM public.removal_targets t WHERE t.operation_id=operation)) THEN RAISE EXCEPTION 'manifest_export_required'; END IF;
  PERFORM tingo_review.erase_removal_payloads(operation);
  UPDATE tingo_review.place_removal_plans SET applied_at=clock_timestamp() WHERE operation_id=operation;
  UPDATE public.removal_operations SET version=version+1 WHERE id=operation;
  UPDATE public.catalog_state SET revision=revision+1,updated_at=clock_timestamp() WHERE singleton;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,catalog_revision)
    SELECT operation,o.actor_id,'content.redact','removal',operation,c.revision FROM public.removal_operations o CROSS JOIN public.catalog_state c WHERE o.id=operation AND c.singleton;
END $$;

CREATE FUNCTION tingo_review.claim_removal_cleanup() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE task record; nonce uuid:=gen_random_uuid();
BEGIN
  SELECT t.*,l.private_locator INTO task FROM public.cleanup_tasks t JOIN public.cleanup_locators l ON l.object_id=t.object_id
    LEFT JOIN tingo_review.cleanup_leases lease ON lease.task_id=t.id
    WHERE t.state<>'complete' AND t.backend_kind='media' AND t.next_attempt_at<=clock_timestamp()
      AND (lease.task_id IS NULL OR lease.expires_at<=clock_timestamp()) ORDER BY t.id FOR UPDATE OF t SKIP LOCKED LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;
  INSERT INTO tingo_review.cleanup_leases(task_id,token,expires_at) VALUES(task.id,nonce,clock_timestamp()+interval '1 minute')
    ON CONFLICT(task_id) DO UPDATE SET token=EXCLUDED.token,expires_at=EXCLUDED.expires_at;
  UPDATE public.cleanup_tasks SET attempt_count=attempt_count+1 WHERE id=task.id;
  RETURN jsonb_build_object('id',task.id,'objectId',task.object_id,'key',task.private_locator,'lease',nonce);
END $$;
CREATE FUNCTION tingo_review.finish_removal_cleanup(cleanup_id uuid, nonce uuid, success boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE item record;
BEGIN
  SELECT t.* INTO item FROM public.cleanup_tasks t JOIN tingo_review.cleanup_leases l ON l.task_id=t.id
    WHERE t.id=cleanup_id AND l.token=nonce FOR UPDATE OF t;
  IF NOT FOUND THEN RAISE EXCEPTION 'cleanup_lease_lost'; END IF;
  IF success THEN
    DELETE FROM public.cleanup_locators WHERE object_id=item.object_id;
    UPDATE public.cleanup_tasks SET state='complete',completed_at=clock_timestamp() WHERE id=cleanup_id;
  ELSE
    UPDATE public.cleanup_tasks SET state='failed',next_attempt_at=clock_timestamp()+interval '1 minute' WHERE id=cleanup_id;
  END IF;
  DELETE FROM tingo_review.cleanup_leases WHERE cleanup_leases.task_id=cleanup_id AND token=nonce;
END $$;
CREATE FUNCTION tingo_review.complete_ready_removals() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE operation record; completed integer:=0;
BEGIN
  FOR operation IN SELECT o.id FROM public.removal_operations o JOIN tingo_review.removal_exports e ON e.operation_id=o.id
    WHERE o.state<>'complete' AND o.manifest_acknowledged_at IS NOT NULL
      AND e.target_count=(SELECT count(*) FROM public.removal_targets t WHERE t.operation_id=o.id)
      AND EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=o.id)
      AND NOT EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=o.id AND NOT tingo_review.removal_target_absent(t))
      AND NOT EXISTS(SELECT 1 FROM public.cleanup_tasks t WHERE t.operation_id=o.id AND t.state<>'complete')
      AND NOT EXISTS(SELECT 1 FROM public.cleanup_tasks t JOIN public.cleanup_locators l ON l.object_id=t.object_id WHERE t.operation_id=o.id)
      ORDER BY o.id FOR UPDATE OF o LOOP
    UPDATE public.removal_operations SET state='complete',version=version+1,completed_at=clock_timestamp() WHERE id=operation.id;
    completed:=completed+1;
  END LOOP;
  RETURN completed;
END $$;

CREATE FUNCTION tingo_review.begin_removal_maintenance(snapshot jsonb, replay boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  IF (snapshot->>'datasetId')::uuid IS DISTINCT FROM (SELECT dataset_id FROM tingo_review.removal_dataset WHERE singleton) THEN RAISE EXCEPTION 'foreign_manifest'; END IF;
  IF NOT replay AND (SELECT restore_pending FROM tingo_review.removal_dataset WHERE singleton) THEN RAISE EXCEPTION 'restore_replay_required'; END IF;
  UPDATE tingo_review.removal_dataset SET maintenance=true,restore_pending=restore_pending OR replay,
    media_reconciled=CASE WHEN replay THEN false ELSE media_reconciled END WHERE singleton;
END $$;
CREATE FUNCTION tingo_review.replay_removal_manifest(snapshot jsonb) RETURNS void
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
        (t.resource_kind IN ('business','media','source') AND t.field_code='all_content') OR (t.resource_kind='request' AND t.field_code='review_note'))) THEN RAISE EXCEPTION 'unsupported_replay_target'; END IF;
    PERFORM tingo_review.erase_removal_payloads(operation);
    IF EXISTS(SELECT 1 FROM public.audit_events WHERE id=operation AND (resource_type<>'removal' OR resource_id<>operation)) THEN RAISE EXCEPTION 'conflict'; END IF;
    INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,catalog_revision)
      SELECT operation,(entry->>'actorId')::uuid,'content.redact','removal',operation,revision FROM public.catalog_state WHERE singleton ON CONFLICT(id) DO NOTHING;
  END LOOP;
  PERFORM tingo_review.acknowledge_removal_manifest(snapshot);
  UPDATE public.catalog_state SET revision=revision+1,updated_at=clock_timestamp() WHERE singleton;
END $$;
CREATE FUNCTION tingo_review.record_media_reconciliation(snapshot jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  IF NOT tingo_review.removal_coverage_matches(snapshot) OR NOT (SELECT maintenance AND restore_pending FROM tingo_review.removal_dataset WHERE singleton) THEN
    RAISE EXCEPTION 'reconciliation_required'; END IF;
  UPDATE tingo_review.removal_dataset SET media_reconciled=true WHERE singleton;
END $$;
CREATE FUNCTION tingo_review.finish_removal_maintenance(snapshot jsonb, removed_files integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  IF removed_files IS NULL OR removed_files<0 OR NOT tingo_review.removal_coverage_matches(snapshot) OR
    EXISTS(SELECT 1 FROM public.removal_operations WHERE state<>'complete') OR
    EXISTS(SELECT 1 FROM tingo_review.removal_dataset WHERE singleton AND restore_pending AND NOT media_reconciled) THEN RAISE EXCEPTION 'removal_incomplete'; END IF;
  INSERT INTO tingo_review.removal_replays(id,operation_count,removed_file_count) VALUES(gen_random_uuid(),jsonb_array_length(snapshot->'operations'),removed_files);
  UPDATE tingo_review.removal_dataset SET maintenance=false,restore_pending=false WHERE singleton;
END $$;
CREATE FUNCTION tingo_review.removal_media_inventory() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT jsonb_build_object('datasetId',(SELECT dataset_id FROM tingo_review.removal_dataset WHERE singleton),
    'keys',coalesce((SELECT jsonb_agg(storage_key ORDER BY storage_key) FROM public.media_asset_payloads),'[]'::jsonb))
$$;

CREATE FUNCTION tingo_review.guard_removed_resource() RETURNS trigger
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
  IF EXISTS(SELECT 1 FROM public.removal_targets WHERE resource_kind=kind AND resource_id=resource) THEN
    RAISE EXCEPTION 'Removed resource cannot receive content' USING ERRCODE='23514';
  END IF;
  IF TG_TABLE_NAME='place_revision_payloads' THEN
    IF EXISTS(SELECT 1 FROM public.removal_targets WHERE resource_kind='business' AND resource_id=NEW.business_id) THEN
      RAISE EXCEPTION 'Removed resource cannot receive content' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DO $$ DECLARE name text; BEGIN
  FOREACH name IN ARRAY ARRAY['place_revision_payloads','category_revision_payloads','place_public_ids','category_public_ids','business_payloads',
    'media_asset_payloads','source_payloads','place_media','place_sources','price_quotes','request_review_notes'] LOOP
    EXECUTE format('CREATE TRIGGER removed_resource_guard BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION tingo_review.guard_removed_resource()',name);
  END LOOP;
END $$;
CREATE TRIGGER removed_resource_guard BEFORE INSERT OR UPDATE ON tingo_review.media_uploads FOR EACH ROW EXECUTE FUNCTION tingo_review.guard_removed_resource();
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tingo_review FROM PUBLIC;
REVOKE ALL ON TABLE tingo_review.place_removal_plans,tingo_review.cleanup_leases,tingo_review.removal_replays FROM PUBLIC;

-- Down Migration
DO $$ BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration; never restore erased values' USING ERRCODE='0A000';
END $$;
