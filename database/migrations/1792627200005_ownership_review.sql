-- Reviewed ownership only; content approval requires a separate validated slice.
-- Up Migration
CREATE SCHEMA tingo_review;
REVOKE ALL ON SCHEMA tingo_review FROM PUBLIC;

-- Account administration shares this advisory lock. Lock every affected account
-- before session_context; no operation acquires it after locking a request.
CREATE FUNCTION tingo_review.actor(digest text, owners uuid[], reviewer boolean, fresh boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE context record; moment timestamptz;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);
  PERFORM a.id FROM public.accounts a WHERE a.id = ANY(owners) OR
    a.id = (SELECT s.account_id FROM public.sessions s WHERE s.token_digest = digest)
    ORDER BY a.id FOR UPDATE;
  SELECT * INTO context FROM tingo_identity.session_context(digest, true);
  IF NOT FOUND THEN RAISE EXCEPTION 'session_required'; END IF;
  IF context.restricted THEN RAISE EXCEPTION 'password_change_required'; END IF;
  IF context.role_code NOT IN ('administrator','operator') OR
    (reviewer AND context.role_code <> 'administrator') THEN RAISE EXCEPTION 'forbidden'; END IF;
  moment := clock_timestamp();
  IF fresh AND (context.reauthenticated_at > moment OR
      context.reauthenticated_at <= moment - interval '15 minutes') THEN RAISE EXCEPTION 'reauthentication_required'; END IF;
  RETURN context.account_id;
END $$;

CREATE FUNCTION tingo_review.lock_request(request_id uuid, actor_id uuid)
RETURNS public.change_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE request public.change_requests%ROWTYPE;
BEGIN
  SELECT * INTO request FROM public.change_requests r WHERE r.id = request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  IF request.author_id <> actor_id AND NOT EXISTS (SELECT 1 FROM public.accounts a
      WHERE a.id = actor_id AND a.role_code = 'administrator') THEN RAISE EXCEPTION 'forbidden'; END IF;
  -- Never approve content with an ownership-only validator.
  IF EXISTS (SELECT 1 FROM public.place_revisions r WHERE r.change_request_id = request_id) OR
     EXISTS (SELECT 1 FROM public.category_revisions r WHERE r.change_request_id = request_id) THEN
    RAISE EXCEPTION 'unsupported_request';
  END IF;
  RETURN request;
END $$;

CREATE FUNCTION tingo_review.projection(request_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
  SELECT jsonb_build_object('id',r.id,'authorId',r.author_id,'state',r.state,'version',r.version::text,
    'submittedVersion',r.submitted_version::text,'submittedBy',r.submitted_by,'decidedBy',r.decided_by,
    'rejectionReason',r.rejection_reason_code,'blockedByRemovalId',r.blocked_by_removal_id,
    'createdAt',r.created_at,'updatedAt',r.updated_at,'submittedAt',r.submitted_at,'decidedAt',r.decided_at,
    'decisionCatalogRevision',(SELECT a.catalog_revision::text FROM public.audit_events a
      WHERE a.change_request_id=r.id AND a.action='review.decision'),
    'members',coalesce((SELECT jsonb_agg(jsonb_build_object('revisionId',m.id,'businessId',m.business_id,
      'baseBusinessVersion',m.base_business_version::text,'ownerAccountId',m.owner_account_id,
      'businessName',p.name,'currentBusinessVersion',b.version::text,'currentOwnerAccountId',o.account_id)
      ORDER BY m.business_id) FROM public.business_ownership_revisions m
      JOIN public.businesses b ON b.id=m.business_id
      LEFT JOIN public.business_payloads p ON p.business_id=b.id
      LEFT JOIN public.business_owners o ON o.business_id=b.id
      WHERE m.change_request_id=r.id),'[]'::jsonb))
  FROM public.change_requests r WHERE r.id=request_id
$$;

CREATE FUNCTION tingo_review.create_business(digest text, business_id uuid, business_name text, audit_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor_id uuid;
BEGIN
  actor_id := tingo_review.actor(digest,ARRAY[]::uuid[],false,true);
  IF business_id IS NULL OR audit_id IS NULL OR business_name IS NULL OR business_name <> btrim(business_name) OR
     length(business_name) NOT BETWEEN 1 AND 200 OR business_name ~ '[[:cntrl:]]' THEN RAISE EXCEPTION 'invalid_input'; END IF;
  INSERT INTO public.businesses(id) VALUES(business_id);
  INSERT INTO public.business_payloads(business_id,name) VALUES(business_id,business_name);
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,resource_version)
    VALUES(audit_id,actor_id,'catalog.edit','business',business_id,1);
  RETURN jsonb_build_object('id',business_id,'version','1','name',business_name);
END $$;

CREATE FUNCTION tingo_review.create_request(digest text, request_id uuid, audit_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor_id uuid;
BEGIN
  actor_id := tingo_review.actor(digest,ARRAY[]::uuid[],false,false);
  IF request_id IS NULL OR audit_id IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  INSERT INTO public.change_requests(id,author_id) VALUES(request_id,actor_id);
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,change_request_id,resource_version)
    VALUES(audit_id,actor_id,'catalog.edit','request',request_id,request_id,1);
  RETURN tingo_review.projection(request_id);
END $$;

CREATE FUNCTION tingo_review.read_request(digest text, request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor_id uuid;
BEGIN
  actor_id := tingo_review.actor(digest,ARRAY[]::uuid[],false,false);
  IF request_id IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  PERFORM tingo_review.lock_request(request_id,actor_id);
  RETURN tingo_review.projection(request_id);
END $$;

-- Transport JSON is immediately normalized into typed relational revisions.
-- No client-supplied SQL identifiers or generic stored review blob.
CREATE FUNCTION tingo_review.save_ownership(digest text, request_id uuid, expected_version bigint, members jsonb, audit_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor_id uuid; request public.change_requests%ROWTYPE; owners uuid[];
BEGIN
  IF request_id IS NULL OR audit_id IS NULL OR expected_version IS NULL OR expected_version < 1 OR
     members IS NULL OR jsonb_typeof(members) <> 'array' THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF jsonb_array_length(members) > 100 THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(members) m WHERE jsonb_typeof(m)<>'object' OR
      NOT (m ?& ARRAY['revisionId','businessId','baseBusinessVersion','ownerAccountId']) OR
      (m - ARRAY['revisionId','businessId','baseBusinessVersion','ownerAccountId']) <> '{}'::jsonb OR
      jsonb_typeof(m->'revisionId') <> 'string' OR jsonb_typeof(m->'businessId') <> 'string' OR
      jsonb_typeof(m->'baseBusinessVersion') <> 'string' OR
      m->>'revisionId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' OR
      m->>'businessId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' OR
      m->>'baseBusinessVersion' !~ '^[1-9][0-9]{0,18}$' OR
      (jsonb_typeof(m->'ownerAccountId') <> 'null' AND (jsonb_typeof(m->'ownerAccountId') <> 'string' OR
       m->>'ownerAccountId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))) THEN
    RAISE EXCEPTION 'invalid_input';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(members) m WHERE (m->>'baseBusinessVersion')::numeric > 9223372036854775807) OR
     (SELECT count(*) <> count(DISTINCT (m->>'businessId')::uuid) OR count(*) <> count(DISTINCT (m->>'revisionId')::uuid)
       FROM jsonb_array_elements(members) m) THEN RAISE EXCEPTION 'invalid_input'; END IF;
  SELECT array_agg((m->>'ownerAccountId')::uuid) INTO owners FROM jsonb_array_elements(members) m;
  actor_id := tingo_review.actor(digest,owners,false,true);
  request := tingo_review.lock_request(request_id,actor_id);
  IF request.state <> 'draft' OR request.version <> expected_version THEN RAISE EXCEPTION 'conflict'; END IF;
  IF request.blocked_by_removal_id IS NOT NULL THEN RAISE EXCEPTION 'blocked_request'; END IF;
  PERFORM b.id FROM public.businesses b WHERE b.id IN
    (SELECT (m->>'businessId')::uuid FROM jsonb_array_elements(members) m) ORDER BY b.id FOR UPDATE;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(members) m LEFT JOIN public.businesses b
      ON b.id=(m->>'businessId')::uuid LEFT JOIN public.business_payloads p ON p.business_id=b.id
      WHERE b.id IS NULL OR p.business_id IS NULL) THEN RAISE EXCEPTION 'not_found'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(members) m JOIN public.businesses b ON b.id=(m->>'businessId')::uuid
      WHERE b.version <> (m->>'baseBusinessVersion')::bigint) THEN RAISE EXCEPTION 'stale_public_base'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(members) m LEFT JOIN public.accounts a ON a.id=(m->>'ownerAccountId')::uuid
      WHERE m->>'ownerAccountId' IS NOT NULL AND (a.id IS NULL OR a.role_code<>'business_owner' OR a.status<>'active')) THEN
    RAISE EXCEPTION 'invalid_owner';
  END IF;
  DELETE FROM public.business_ownership_revisions WHERE change_request_id=request_id;
  INSERT INTO public.business_ownership_revisions(id,business_id,change_request_id,base_business_version,owner_account_id)
    SELECT (m->>'revisionId')::uuid,(m->>'businessId')::uuid,request_id,(m->>'baseBusinessVersion')::bigint,
      (m->>'ownerAccountId')::uuid FROM jsonb_array_elements(members) m;
  UPDATE public.change_requests SET version=version+1,updated_at=clock_timestamp() WHERE id=request_id;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,change_request_id,resource_version)
    VALUES(audit_id,actor_id,'catalog.edit','request',request_id,request_id,request.version+1);
  RETURN tingo_review.projection(request_id);
END $$;

-- Called only with the global advisory lock and affected accounts already locked.
CREATE FUNCTION tingo_review.validate_ownership(request_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.business_ownership_revisions m WHERE m.change_request_id=request_id) THEN
    RAISE EXCEPTION 'empty_request'; END IF;
  PERFORM b.id FROM public.businesses b JOIN public.business_ownership_revisions m ON m.business_id=b.id
    WHERE m.change_request_id=request_id ORDER BY b.id FOR UPDATE OF b;
  IF EXISTS (SELECT 1 FROM public.business_ownership_revisions m JOIN public.businesses b ON b.id=m.business_id
      WHERE m.change_request_id=request_id AND b.version<>m.base_business_version) THEN RAISE EXCEPTION 'stale_public_base'; END IF;
  IF EXISTS (SELECT 1 FROM public.business_ownership_revisions m LEFT JOIN public.business_payloads p ON p.business_id=m.business_id
      WHERE m.change_request_id=request_id AND p.business_id IS NULL) THEN RAISE EXCEPTION 'blocked_request'; END IF;
  IF EXISTS (SELECT 1 FROM public.business_ownership_revisions m LEFT JOIN public.accounts a ON a.id=m.owner_account_id
      WHERE m.change_request_id=request_id AND m.owner_account_id IS NOT NULL AND
      (a.id IS NULL OR a.role_code<>'business_owner' OR a.status<>'active')) THEN RAISE EXCEPTION 'invalid_owner'; END IF;
END $$;

CREATE FUNCTION tingo_review.submit_ownership(digest text, request_id uuid, expected_version bigint, audit_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor_id uuid; request public.change_requests%ROWTYPE; owners uuid[];
BEGIN
  -- Lock before reading membership, so a concurrent save cannot change account set.
  PERFORM pg_advisory_xact_lock(846207,1);
  SELECT array_agg(m.owner_account_id) INTO owners FROM public.business_ownership_revisions m WHERE m.change_request_id=request_id;
  actor_id := tingo_review.actor(digest,owners,false,true);
  IF request_id IS NULL OR audit_id IS NULL OR expected_version IS NULL OR expected_version < 1 THEN RAISE EXCEPTION 'invalid_input'; END IF;
  request := tingo_review.lock_request(request_id,actor_id);
  IF request.state <> 'draft' OR request.version <> expected_version THEN RAISE EXCEPTION 'conflict'; END IF;
  IF request.blocked_by_removal_id IS NOT NULL THEN RAISE EXCEPTION 'blocked_request'; END IF;
  PERFORM tingo_review.validate_ownership(request_id);
  UPDATE public.change_requests SET state='submitted',version=version+1,submitted_version=version+1,
    submitted_by=actor_id,submitted_at=clock_timestamp(),updated_at=clock_timestamp() WHERE id=request_id;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,change_request_id,resource_version)
    VALUES(audit_id,actor_id,'catalog.edit','request',request_id,request_id,request.version+1);
  RETURN tingo_review.projection(request_id);
END $$;

CREATE FUNCTION tingo_review.decide_ownership(digest text, request_id uuid, reviewed_version bigint,
  decision text, reason text, audit_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor_id uuid; request public.change_requests%ROWTYPE; owners uuid[]; revision bigint; moment timestamptz;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);
  SELECT array_agg(m.owner_account_id) INTO owners FROM public.business_ownership_revisions m WHERE m.change_request_id=request_id;
  actor_id := tingo_review.actor(digest,owners,true,true);
  IF request_id IS NULL OR audit_id IS NULL OR reviewed_version IS NULL OR reviewed_version < 1 OR
    decision IS NULL OR decision NOT IN ('approved','rejected') OR
    (decision='approved' AND reason IS NOT NULL) OR
    (decision='rejected' AND (reason IS NULL OR reason NOT IN ('content_invalid','source_missing','conflict','other'))) THEN
    RAISE EXCEPTION 'invalid_input'; END IF;
  IF decision='approved' THEN PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE; END IF;
  request := tingo_review.lock_request(request_id,actor_id);
  IF request.submitted_version IS DISTINCT FROM reviewed_version THEN RAISE EXCEPTION 'conflict'; END IF;
  IF request.state IN ('approved','rejected') THEN
    IF request.state=decision AND request.rejection_reason_code IS NOT DISTINCT FROM reason THEN
      RETURN tingo_review.projection(request_id);
    END IF;
    RAISE EXCEPTION 'conflict';
  END IF;
  IF request.state<>'submitted' OR request.version<>reviewed_version THEN RAISE EXCEPTION 'conflict'; END IF;
  IF decision='approved' THEN
    IF request.blocked_by_removal_id IS NOT NULL THEN RAISE EXCEPTION 'blocked_request'; END IF;
    PERFORM tingo_review.validate_ownership(request_id);
    moment := clock_timestamp();
    DELETE FROM public.business_owners o USING public.business_ownership_revisions m
      WHERE m.change_request_id=request_id AND o.business_id=m.business_id;
    INSERT INTO public.business_owners(business_id,account_id,assigned_by,approved_by,assignment_revision_id,assigned_at)
      SELECT m.business_id,m.owner_account_id,request.submitted_by,actor_id,m.id,moment
      FROM public.business_ownership_revisions m WHERE m.change_request_id=request_id AND m.owner_account_id IS NOT NULL;
    UPDATE public.businesses b SET version=version+1,updated_at=moment FROM public.business_ownership_revisions m
      WHERE m.change_request_id=request_id AND b.id=m.business_id;
    UPDATE public.catalog_state SET revision=catalog_state.revision+1,updated_at=moment WHERE singleton;
  END IF;
  SELECT c.revision INTO revision FROM public.catalog_state c WHERE singleton;
  UPDATE public.change_requests SET state=decision,version=version+1,decided_by=actor_id,
    decided_at=clock_timestamp(),rejection_reason_code=reason,updated_at=clock_timestamp() WHERE id=request_id;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,change_request_id,catalog_revision,resource_version)
    VALUES(audit_id,actor_id,'review.decision','request',request_id,request_id,revision,request.version+1);
  RETURN tingo_review.projection(request_id);
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tingo_review FROM PUBLIC;

-- Down Migration
DO $$ BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration; never restore erased values'
    USING ERRCODE = '0A000';
END $$;
