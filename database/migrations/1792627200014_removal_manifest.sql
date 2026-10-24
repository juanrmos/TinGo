-- Independent removal-ledger export, restore verification and metadata-only status.
-- Up Migration
CREATE TABLE tingo_review.removal_dataset (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  dataset_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid()
);
INSERT INTO tingo_review.removal_dataset(singleton) VALUES(true);
CREATE TABLE tingo_review.removal_exports (
  operation_id uuid PRIMARY KEY REFERENCES public.removal_operations(id) ON DELETE RESTRICT,
  target_count bigint NOT NULL CHECK(target_count>=0),
  exported_at timestamptz NOT NULL
);

CREATE FUNCTION tingo_review.removal_manifest() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT jsonb_build_object('format',1,'datasetId',(SELECT dataset_id FROM tingo_review.removal_dataset WHERE singleton),
    'operations',coalesce((SELECT jsonb_agg(jsonb_build_object('id',o.id,'actorId',o.actor_id,'reasonCode',o.reason_code,
      'createdAt',to_char(o.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'targets',coalesce((SELECT jsonb_agg(jsonb_build_object('resourceKind',t.resource_kind,'resourceId',t.resource_id,
        'revisionId',t.revision_id,'fieldCode',t.field_code) ORDER BY t.resource_kind,t.resource_id,t.revision_id,t.field_code)
        FROM public.removal_targets t WHERE t.operation_id=o.id),'[]'::jsonb)) ORDER BY o.id)
      FROM public.removal_operations o),'[]'::jsonb))
$$;

CREATE FUNCTION tingo_review.acknowledge_removal_manifest(snapshot jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE moment timestamptz:=clock_timestamp();
BEGIN
  PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  LOCK TABLE public.removal_operations,public.removal_targets IN SHARE ROW EXCLUSIVE MODE;
  IF snapshot IS NULL OR snapshot IS DISTINCT FROM tingo_review.removal_manifest() THEN RAISE EXCEPTION 'manifest_changed'; END IF;
  INSERT INTO tingo_review.removal_exports(operation_id,target_count,exported_at)
    SELECT o.id,(SELECT count(*) FROM public.removal_targets t WHERE t.operation_id=o.id),moment FROM public.removal_operations o
    ON CONFLICT(operation_id) DO UPDATE SET target_count=EXCLUDED.target_count,exported_at=EXCLUDED.exported_at;
  UPDATE public.removal_operations SET manifest_acknowledged_at=moment WHERE manifest_acknowledged_at IS NULL;
END $$;

CREATE FUNCTION tingo_review.removal_target_absent(target public.removal_targets) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT CASE
    WHEN ($1).resource_kind='place' AND ($1).field_code='public_id' THEN
      EXISTS(SELECT 1 FROM public.places p WHERE p.id=($1).resource_id) AND
      NOT EXISTS(SELECT 1 FROM public.place_public_ids p WHERE p.place_id=($1).resource_id)
    WHEN ($1).resource_kind='category' AND ($1).field_code='public_id' THEN
      EXISTS(SELECT 1 FROM public.categories p WHERE p.id=($1).resource_id) AND
      NOT EXISTS(SELECT 1 FROM public.category_public_ids p WHERE p.category_id=($1).resource_id)
    WHEN ($1).resource_kind='place' AND ($1).field_code='all_content' THEN
      EXISTS(SELECT 1 FROM public.place_revisions r WHERE r.id=($1).revision_id AND r.place_id=($1).resource_id
        AND r.redacted_at IS NOT NULL AND r.removal_operation_id=($1).operation_id) AND
      NOT EXISTS(SELECT 1 FROM public.place_revision_payloads p WHERE p.id=($1).revision_id)
    WHEN ($1).resource_kind='category' AND ($1).field_code='all_content' THEN
      EXISTS(SELECT 1 FROM public.category_revisions r WHERE r.id=($1).revision_id AND r.category_id=($1).resource_id
        AND r.redacted_at IS NOT NULL AND r.removal_operation_id=($1).operation_id) AND
      NOT EXISTS(SELECT 1 FROM public.category_revision_payloads p WHERE p.id=($1).revision_id)
    WHEN ($1).resource_kind='business' AND ($1).field_code IN ('all_content','name') THEN
      EXISTS(SELECT 1 FROM public.businesses p WHERE p.id=($1).resource_id) AND
      NOT EXISTS(SELECT 1 FROM public.business_payloads p WHERE p.business_id=($1).resource_id)
    WHEN ($1).resource_kind='media' AND ($1).field_code='all_content' THEN
      EXISTS(SELECT 1 FROM public.media_assets p WHERE p.id=($1).resource_id) AND
      NOT EXISTS(SELECT 1 FROM public.media_asset_payloads p WHERE p.id=($1).resource_id) AND
      NOT EXISTS(SELECT 1 FROM tingo_review.media_uploads p WHERE p.media_id=($1).resource_id)
    WHEN ($1).resource_kind='source' AND ($1).field_code='all_content' THEN
      EXISTS(SELECT 1 FROM public.sources p WHERE p.id=($1).resource_id) AND
      NOT EXISTS(SELECT 1 FROM public.source_payloads p WHERE p.id=($1).resource_id)
    WHEN ($1).resource_kind='request' AND ($1).field_code='review_note' THEN
      EXISTS(SELECT 1 FROM public.change_requests p WHERE p.id=($1).resource_id) AND
      NOT EXISTS(SELECT 1 FROM public.request_review_notes p WHERE p.change_request_id=($1).resource_id)
    ELSE false END
$$;

CREATE FUNCTION tingo_review.guard_removal_completion() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  IF TG_OP='UPDATE' AND (NEW.id IS DISTINCT FROM OLD.id OR NEW.actor_id IS DISTINCT FROM OLD.actor_id OR
    NEW.reason_code IS DISTINCT FROM OLD.reason_code OR NEW.created_at IS DISTINCT FROM OLD.created_at) THEN
    RAISE EXCEPTION 'Removal identity metadata is immutable' USING ERRCODE='23514';
  END IF;
  IF TG_OP='UPDATE' AND OLD.state='complete' AND (NEW.state<>'complete' OR NEW.completed_at IS DISTINCT FROM OLD.completed_at OR
    NEW.manifest_acknowledged_at IS DISTINCT FROM OLD.manifest_acknowledged_at) THEN
    RAISE EXCEPTION 'Completed removal is immutable' USING ERRCODE='23514';
  END IF;
  IF NEW.state='complete' AND (NEW.manifest_acknowledged_at IS NULL OR
    NOT EXISTS(SELECT 1 FROM tingo_review.removal_exports e WHERE e.operation_id=NEW.id AND
      e.target_count=(SELECT count(*) FROM public.removal_targets t WHERE t.operation_id=NEW.id)) OR
    NOT EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=NEW.id) OR
    EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=NEW.id AND NOT tingo_review.removal_target_absent(t)) OR
    EXISTS(SELECT 1 FROM public.cleanup_tasks t WHERE t.operation_id=NEW.id AND t.state<>'complete') OR
    EXISTS(SELECT 1 FROM public.cleanup_tasks t JOIN public.cleanup_locators l ON l.object_id=t.object_id WHERE t.operation_id=NEW.id)) THEN
    RAISE EXCEPTION 'Removal requires exported manifest and complete cleanup' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER removal_completion BEFORE INSERT OR UPDATE ON public.removal_operations
  FOR EACH ROW EXECUTE FUNCTION tingo_review.guard_removal_completion();

CREATE FUNCTION tingo_review.guard_removal_children() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE operation uuid; operation_state text;
BEGIN
  IF TG_TABLE_NAME='removal_targets' AND TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Removal targets are append-only' USING ERRCODE='23514'; END IF;
  operation:=CASE WHEN TG_OP='DELETE' THEN OLD.operation_id ELSE NEW.operation_id END;
  SELECT state INTO operation_state FROM public.removal_operations WHERE id=operation FOR UPDATE;
  IF operation_state='complete' OR
    (TG_OP='UPDATE' AND NEW.operation_id IS DISTINCT FROM OLD.operation_id) THEN
    RAISE EXCEPTION 'Completed removal children are immutable' USING ERRCODE='23514';
  END IF;
  IF TG_TABLE_NAME='removal_targets' THEN
    UPDATE public.removal_operations SET manifest_acknowledged_at=NULL WHERE id=operation;
    DELETE FROM tingo_review.removal_exports WHERE operation_id=operation;
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
CREATE TRIGGER removal_target_coverage BEFORE INSERT OR UPDATE OR DELETE ON public.removal_targets
  FOR EACH ROW EXECUTE FUNCTION tingo_review.guard_removal_children();
CREATE TRIGGER removal_cleanup_state BEFORE INSERT OR UPDATE OR DELETE ON public.cleanup_tasks
  FOR EACH ROW EXECUTE FUNCTION tingo_review.guard_removal_children();

-- True only when the independently stored coverage agrees and each covered
-- value is absent. Unsupported partial-field proofs fail closed for later work.
CREATE FUNCTION tingo_review.removal_restore_matches(snapshot jsonb) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT snapshot IS NOT NULL AND snapshot=tingo_review.removal_manifest() AND NOT EXISTS(
    SELECT 1 FROM public.removal_operations o WHERE o.manifest_acknowledged_at IS NULL OR
      NOT EXISTS(SELECT 1 FROM tingo_review.removal_exports e WHERE e.operation_id=o.id AND
        e.target_count=(SELECT count(*) FROM public.removal_targets t WHERE t.operation_id=o.id)) OR
      NOT EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=o.id)
  ) AND NOT EXISTS(SELECT 1 FROM public.removal_targets t WHERE NOT tingo_review.removal_target_absent(t))
$$;

CREATE FUNCTION tingo_review.removal_status(digest text, operation uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
  PERFORM tingo_review.dashboard_actor(digest);
  SELECT jsonb_build_object('id',o.id,'actorId',o.actor_id,'reasonCode',o.reason_code,'state',o.state,
    'version',o.version::text,'createdAt',o.created_at,'completedAt',o.completed_at,'manifestAcknowledgedAt',o.manifest_acknowledged_at,
    'targetCount',(SELECT count(*)::text FROM public.removal_targets t WHERE t.operation_id=o.id),
    'cleanup',jsonb_build_object('pending',(SELECT count(*)::text FROM public.cleanup_tasks t WHERE t.operation_id=o.id AND t.state='pending'),
      'failed',(SELECT count(*)::text FROM public.cleanup_tasks t WHERE t.operation_id=o.id AND t.state='failed'),
      'complete',(SELECT count(*)::text FROM public.cleanup_tasks t WHERE t.operation_id=o.id AND t.state='complete')))
    INTO result FROM public.removal_operations o WHERE o.id=operation;
  IF result IS NULL THEN RAISE EXCEPTION 'not_found'; END IF;
  RETURN result;
END $$;
REVOKE ALL ON TABLE tingo_review.removal_dataset,tingo_review.removal_exports FROM PUBLIC;
REVOKE ALL ON FUNCTION tingo_review.removal_manifest(),tingo_review.acknowledge_removal_manifest(jsonb),
  tingo_review.removal_target_absent(public.removal_targets),tingo_review.guard_removal_completion(),tingo_review.guard_removal_children(),
  tingo_review.removal_restore_matches(jsonb),tingo_review.removal_status(text,uuid) FROM PUBLIC;

-- Down Migration
DO $$ BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration; never restore erased values' USING ERRCODE='0A000';
END $$;
