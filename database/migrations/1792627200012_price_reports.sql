-- Scoped owner intent and versioned staff triage; never publishes catalog content.
-- Up Migration
CREATE FUNCTION tingo_review.report_actor(digest text, staff boolean, touch boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE context record;
BEGIN
  IF touch THEN PERFORM pg_advisory_xact_lock(846207,1); END IF;
  SELECT * INTO context FROM tingo_identity.session_context(digest,touch);
  IF NOT FOUND THEN RAISE EXCEPTION 'session_required'; END IF;
  IF context.restricted THEN RAISE EXCEPTION 'password_change_required'; END IF;
  IF (staff AND context.role_code NOT IN ('administrator','operator')) OR
    (NOT staff AND context.role_code<>'business_owner') THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN context.account_id;
END $$;

CREATE FUNCTION tingo_review.report_projection(report_id uuid) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT jsonb_build_object('id',r.id,'businessId',r.business_id,'placeId',r.place_id,
    'baseRevisionId',r.base_revision_id,'baseHeadVersion',r.base_head_version::text,
    'status',r.status_code,'state',r.state,'version',r.version::text,'createdAt',r.created_at,
    'followupRequestId',r.followup_request_id,'publicId',e.public_id,'name',t.name,
    'currentHeadVersion',e.head_version::text,
    'staleReason',CASE WHEN e.id IS NULL THEN 'unavailable' WHEN e.business_id IS DISTINCT FROM r.business_id
      THEN 'association_changed' WHEN e.id<>r.base_revision_id OR e.head_version<>r.base_head_version THEN 'new_revision' ELSE NULL END)
  FROM public.owner_price_reports r LEFT JOIN tingo_public.eligible_places e ON e.place_id=r.place_id
  LEFT JOIN public.place_translations t ON t.place_revision_id=e.id AND t.locale='es' WHERE r.id=report_id
$$;

CREATE FUNCTION tingo_review.owner_price_context(digest text, public_id text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor uuid; place record; details jsonb;
BEGIN
  actor:=tingo_review.report_actor(digest,false,false);
  SELECT e.* INTO place FROM tingo_public.eligible_places e JOIN public.business_owners o ON o.business_id=e.business_id
    WHERE e.public_id=$2 AND o.account_id=actor;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  SELECT d INTO details FROM jsonb_array_elements(tingo_public.catalog()->'details') d WHERE d->>'id'=place.public_id;
  RETURN jsonb_build_object('businessId',place.business_id,'placeId',place.place_id,'baseRevisionId',place.id,
    'baseHeadVersion',place.head_version::text,'publicId',place.public_id,
    'name',(SELECT name FROM public.place_translations WHERE place_revision_id=place.id AND locale='es'),
    'items',details->'items');
END $$;

CREATE FUNCTION tingo_review.create_price_report(digest text, report_id uuid, business_id uuid, place_id uuid,
  base_revision_id uuid, base_head_version bigint, status_code text, audit_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor uuid; previous public.owner_price_reports%ROWTYPE;
BEGIN
  actor:=tingo_review.report_actor(digest,false,true);
  IF report_id IS NULL OR business_id IS NULL OR place_id IS NULL OR base_revision_id IS NULL OR
    base_head_version IS NULL OR base_head_version<1 OR status_code IS NULL OR status_code NOT IN ('changed','unchanged') OR audit_id IS NULL
    THEN RAISE EXCEPTION 'invalid_input'; END IF;
  PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  PERFORM b.id FROM public.businesses b WHERE b.id=$3 FOR UPDATE;
  IF NOT EXISTS(SELECT 1 FROM public.business_owners o WHERE o.business_id=$3 AND o.account_id=actor)
    THEN RAISE EXCEPTION 'not_found'; END IF;
  PERFORM p.id FROM public.places p WHERE p.id=$4 FOR UPDATE;
  SELECT * INTO previous FROM public.owner_price_reports r WHERE r.id=report_id FOR UPDATE;
  IF FOUND THEN
    IF previous.owner_account_id<>actor THEN RAISE EXCEPTION 'not_found'; END IF;
    IF previous.business_id<>$3 OR previous.place_id<>$4 OR previous.base_revision_id<>$5 OR
      previous.base_head_version<>$6 OR previous.status_code<>$7 THEN RAISE EXCEPTION 'conflict'; END IF;
    RETURN jsonb_build_object('report',tingo_review.report_projection(report_id),'replayed',true);
  END IF;
  IF NOT EXISTS(SELECT 1 FROM tingo_public.eligible_places e WHERE e.place_id=$4 AND e.business_id=$3
    AND e.id=$5 AND e.head_version=$6) THEN RAISE EXCEPTION 'stale_public_base'; END IF;
  IF (SELECT count(*) FROM public.owner_price_reports r WHERE r.owner_account_id=actor AND
    r.created_at>clock_timestamp()-interval '1 hour')>=20 THEN RAISE EXCEPTION 'quota_exceeded'; END IF;
  INSERT INTO public.owner_price_reports(id,owner_account_id,business_id,place_id,base_revision_id,base_head_version,status_code)
    VALUES(report_id,actor,$3,$4,$5,$6,$7);
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,resource_version)
    VALUES(audit_id,actor,'report.create','report',report_id,1);
  RETURN jsonb_build_object('report',tingo_review.report_projection(report_id),'replayed',false);
END $$;

CREATE FUNCTION tingo_review.list_price_reports(digest text, staff boolean, state_filter text, after_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor uuid; anchor public.owner_price_reports%ROWTYPE; result jsonb;
BEGIN
  actor:=tingo_review.report_actor(digest,staff,false);
  IF staff AND (state_filter IS NULL OR state_filter NOT IN ('pending','closed')) OR
    NOT staff AND state_filter IS NOT NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF after_id IS NOT NULL THEN
    SELECT r.* INTO anchor FROM public.owner_price_reports r WHERE r.id=after_id AND
      (staff AND r.state=state_filter OR NOT staff AND r.owner_account_id=actor AND
        EXISTS(SELECT 1 FROM public.business_owners o WHERE o.business_id=r.business_id AND o.account_id=actor));
    IF NOT FOUND THEN RAISE EXCEPTION 'invalid_input'; END IF;
  END IF;
  WITH matching AS (
    SELECT r.id,r.created_at FROM public.owner_price_reports r WHERE
      (staff AND r.state=state_filter OR NOT staff AND r.owner_account_id=actor AND
        EXISTS(SELECT 1 FROM public.business_owners o WHERE o.business_id=r.business_id AND o.account_id=actor)) AND
      (after_id IS NULL OR (r.created_at,r.id)<(anchor.created_at,anchor.id))
    ORDER BY r.created_at DESC,r.id DESC LIMIT 21
  ), page AS (SELECT * FROM matching ORDER BY created_at DESC,id DESC LIMIT 20)
  SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(tingo_review.report_projection(p.id) ORDER BY p.created_at DESC,p.id DESC) FROM page p),'[]'::jsonb),
    'nextCursor',CASE WHEN (SELECT count(*) FROM matching)>20 THEN (SELECT id::text FROM page ORDER BY created_at,id LIMIT 1) ELSE NULL END) INTO result;
  RETURN result;
END $$;

CREATE FUNCTION tingo_review.review_price_report(digest text, report_id uuid, review_id uuid, expected_version bigint,
  outcome text, followup_request_id uuid, audit_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor uuid; report public.owner_price_reports%ROWTYPE; previous public.price_report_reviews%ROWTYPE; proposal public.change_requests%ROWTYPE;
BEGIN
  actor:=tingo_review.report_actor(digest,true,true);
  IF report_id IS NULL OR review_id IS NULL OR expected_version IS NULL OR expected_version<1 OR audit_id IS NULL OR
    outcome IS NULL OR outcome NOT IN ('acknowledged','dismissed','proposal_created') OR
    (outcome='proposal_created')<>(followup_request_id IS NOT NULL) THEN RAISE EXCEPTION 'invalid_input'; END IF;
  PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  IF followup_request_id IS NOT NULL THEN
    SELECT * INTO proposal FROM public.change_requests c WHERE c.id=$6 FOR UPDATE;
    IF NOT FOUND OR proposal.author_id<>actor AND NOT EXISTS(SELECT 1 FROM public.accounts WHERE id=actor AND role_code='administrator')
      THEN RAISE EXCEPTION 'not_found'; END IF;
  END IF;
  -- All report writers share the catalog lock, following existing account/catalog order.
  SELECT * INTO report FROM public.owner_price_reports r WHERE r.id=report_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  SELECT * INTO previous FROM public.price_report_reviews v WHERE v.id=review_id;
  IF FOUND THEN
    IF previous.actor_id<>actor THEN RAISE EXCEPTION 'not_found'; END IF;
    IF previous.report_id<>report_id OR previous.expected_report_version<>expected_version OR previous.outcome<>outcome OR
      previous.followup_request_id IS DISTINCT FROM followup_request_id THEN RAISE EXCEPTION 'conflict'; END IF;
    RETURN jsonb_build_object('report',tingo_review.report_projection(report_id),'replayed',true);
  END IF;
  IF report.version<>expected_version OR report.state<>'pending' THEN RAISE EXCEPTION 'conflict'; END IF;
  IF outcome='proposal_created' THEN
    IF tingo_review.report_projection(report_id)->>'staleReason' IS NOT NULL THEN RAISE EXCEPTION 'stale_public_base'; END IF;
    IF proposal.state<>'draft' OR proposal.blocked_by_removal_id IS NOT NULL OR NOT EXISTS(
      SELECT 1 FROM public.place_revisions r JOIN public.place_revision_payloads p ON p.id=r.id WHERE r.change_request_id=$6 AND
        r.place_id=report.place_id AND r.base_head_version=report.base_head_version AND r.action='upsert' AND r.redacted_at IS NULL AND
        p.business_id=report.business_id) THEN RAISE EXCEPTION 'conflict'; END IF;
  END IF;
  INSERT INTO public.price_report_reviews(id,report_id,actor_id,expected_report_version,outcome,followup_request_id)
    VALUES(review_id,report_id,actor,expected_version,outcome,$6);
  UPDATE public.owner_price_reports r SET state=CASE WHEN outcome='proposal_created' THEN 'pending' ELSE 'closed' END,
    version=r.version+1,followup_request_id=coalesce($6,r.followup_request_id) WHERE r.id=report_id;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,resource_version)
    VALUES(audit_id,actor,'report.review','report',report_id,expected_version+1);
  RETURN jsonb_build_object('report',tingo_review.report_projection(report_id),'replayed',false);
END $$;

REVOKE ALL ON FUNCTION tingo_review.report_actor(text,boolean,boolean),tingo_review.report_projection(uuid),
  tingo_review.owner_price_context(text,text),tingo_review.create_price_report(text,uuid,uuid,uuid,uuid,bigint,text,uuid),
  tingo_review.list_price_reports(text,boolean,text,uuid),tingo_review.review_price_report(text,uuid,uuid,bigint,text,uuid,uuid) FROM PUBLIC;

-- Down Migration
DO $$ BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration; never restore erased values' USING ERRCODE='0A000';
END $$;
