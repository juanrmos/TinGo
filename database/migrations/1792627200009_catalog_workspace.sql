-- Bounded staff catalog discovery and reference registration, no raw table grants.
-- Up Migration
CREATE FUNCTION tingo_review.catalog_reader(digest text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE context record;
BEGIN
  SELECT * INTO context FROM tingo_identity.session_context(digest,false);
  IF NOT FOUND THEN RAISE EXCEPTION 'session_required'; END IF;
  IF context.restricted THEN RAISE EXCEPTION 'password_change_required'; END IF;
  IF context.role_code NOT IN ('administrator','operator') THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN context.account_id;
END $$;

CREATE FUNCTION tingo_review.workspace_catalog(digest text, search_text text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor_id uuid; administrator boolean; result jsonb;
BEGIN
  actor_id:=tingo_review.catalog_reader(digest);
  IF search_text IS NULL OR length(search_text)>80 THEN RAISE EXCEPTION 'invalid_input'; END IF;
  SELECT role_code='administrator' INTO administrator FROM public.accounts WHERE id=actor_id;
  WITH category_rows AS (
    SELECT c.id AS "entityId",i.public_id AS "publicId",c.head_version::text AS version,c.status,t.name
    FROM public.categories c JOIN public.category_public_ids i ON i.category_id=c.id
    JOIN public.category_revisions r ON r.id=c.live_revision_id AND r.redacted_at IS NULL
    JOIN public.category_translations t ON t.category_revision_id=r.id AND t.locale='es'
    WHERE strpos(lower(t.name),lower(search_text))>0 ORDER BY t.name,c.id LIMIT 101
  ), place_rows AS (
    SELECT p.id AS "entityId",i.public_id AS "publicId",p.head_version::text AS version,p.status,t.name
    FROM public.places p JOIN public.place_public_ids i ON i.place_id=p.id
    JOIN public.place_revisions r ON r.id=p.live_revision_id AND r.redacted_at IS NULL
    JOIN public.place_translations t ON t.place_revision_id=r.id AND t.locale='es'
    WHERE strpos(lower(t.name),lower(search_text))>0 ORDER BY t.name,p.id LIMIT 101
  ), business_rows AS (
    SELECT b.id,p.name,b.version::text FROM public.businesses b JOIN public.business_payloads p ON p.business_id=b.id
    WHERE strpos(lower(p.name),lower(search_text))>0 ORDER BY p.name,b.id LIMIT 101
  ), media_rows AS (
    SELECT id,credit,width,height FROM public.media_asset_payloads WHERE rights_status='approved'
      AND rights_checked_at<=clock_timestamp() AND strpos(lower(credit),lower(search_text))>0 ORDER BY credit,id LIMIT 101
  ), source_rows AS (
    SELECT id,title,url FROM public.source_payloads WHERE strpos(lower(title||' '||url),lower(search_text))>0 ORDER BY title,id LIMIT 101
  ), request_rows AS (
    SELECT req.id,req.state,req.version::text,req.updated_at AS "updatedAt",
      coalesce((SELECT t.name FROM public.place_revisions r JOIN public.place_translations t ON t.place_revision_id=r.id
        WHERE r.change_request_id=req.id AND t.locale='es' ORDER BY r.id LIMIT 1),
        (SELECT t.name FROM public.category_revisions r JOIN public.category_translations t ON t.category_revision_id=r.id
        WHERE r.change_request_id=req.id AND t.locale='es' ORDER BY r.id LIMIT 1),'Untitled proposal') AS name
    FROM public.change_requests req WHERE (administrator OR req.author_id=actor_id)
      AND NOT EXISTS(SELECT 1 FROM public.business_ownership_revisions m WHERE m.change_request_id=req.id)
  ), matching_requests AS (
    SELECT * FROM request_rows WHERE strpos(lower(name),lower(search_text))>0 ORDER BY "updatedAt" DESC,id LIMIT 101
  ) SELECT jsonb_build_object(
    'categories',coalesce((SELECT jsonb_agg(r) FROM (SELECT * FROM category_rows LIMIT 100) r),'[]'::jsonb),
    'places',coalesce((SELECT jsonb_agg(r) FROM (SELECT * FROM place_rows LIMIT 100) r),'[]'::jsonb),
    'businesses',coalesce((SELECT jsonb_agg(r) FROM (SELECT * FROM business_rows LIMIT 100) r),'[]'::jsonb),
    'media',coalesce((SELECT jsonb_agg(r) FROM (SELECT * FROM media_rows LIMIT 100) r),'[]'::jsonb),
    'sources',coalesce((SELECT jsonb_agg(r) FROM (SELECT * FROM source_rows LIMIT 100) r),'[]'::jsonb),
    'requests',coalesce((SELECT jsonb_agg(r) FROM (SELECT * FROM matching_requests LIMIT 100) r),'[]'::jsonb),
    'truncated',(SELECT count(*)>100 FROM category_rows) OR (SELECT count(*)>100 FROM place_rows) OR
      (SELECT count(*)>100 FROM business_rows) OR (SELECT count(*)>100 FROM media_rows) OR
      (SELECT count(*)>100 FROM source_rows) OR (SELECT count(*)>100 FROM matching_requests)
  ) INTO result;
  RETURN result;
END $$;

CREATE FUNCTION tingo_review.live_content(digest text, kind text, entity_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
  PERFORM tingo_review.catalog_reader(digest);
  IF entity_id IS NULL OR kind IS NULL OR kind NOT IN ('category','place') THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF kind='category' THEN
    SELECT jsonb_build_object('entityId',c.id,'publicId',i.public_id,'baseHeadVersion',c.head_version::text,'action','upsert',
      'snapshot',tingo_review.category_snapshot(r.id)) INTO result
    FROM public.categories c JOIN public.category_public_ids i ON i.category_id=c.id
    JOIN public.category_revisions r ON r.id=c.live_revision_id AND r.redacted_at IS NULL WHERE c.id=entity_id;
  ELSE
    SELECT jsonb_build_object('entityId',p.id,'publicId',i.public_id,'baseHeadVersion',p.head_version::text,'action','upsert',
      'snapshot',tingo_review.place_snapshot(r.id)) INTO result
    FROM public.places p JOIN public.place_public_ids i ON i.place_id=p.id
    JOIN public.place_revisions r ON r.id=p.live_revision_id AND r.redacted_at IS NULL WHERE p.id=entity_id;
  END IF;
  IF result IS NULL OR result->'snapshot'='null'::jsonb THEN RAISE EXCEPTION 'not_found'; END IF;
  RETURN result;
END $$;

CREATE FUNCTION tingo_review.register_source(digest text, source_id uuid, source_url text, source_title text, audit_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor_id uuid; existing public.source_payloads%ROWTYPE;
BEGIN
  actor_id:=tingo_review.actor(digest,ARRAY[]::uuid[],false,false);
  IF source_id IS NULL OR audit_id IS NULL OR source_url IS NULL OR length(source_url)>2000 OR
    NOT tingo_review.safe_url(source_url) OR source_title IS NULL OR source_title<>btrim(source_title) OR
    length(source_title) NOT BETWEEN 1 AND 200 OR source_title ~ '[[:cntrl:]]' THEN RAISE EXCEPTION 'invalid_input'; END IF;
  SELECT * INTO existing FROM public.source_payloads WHERE url=source_url AND title=source_title ORDER BY id LIMIT 1;
  IF FOUND THEN RETURN jsonb_build_object('id',existing.id,'url',existing.url,'title',existing.title); END IF;
  INSERT INTO public.sources(id) VALUES(source_id);
  INSERT INTO public.source_payloads(id,url,title) VALUES(source_id,source_url,source_title);
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,resource_version)
    VALUES(audit_id,actor_id,'catalog.edit','source',source_id,1);
  RETURN jsonb_build_object('id',source_id,'url',source_url,'title',source_title);
END $$;

REVOKE ALL ON FUNCTION tingo_review.catalog_reader(text),tingo_review.workspace_catalog(text,text),
  tingo_review.live_content(text,text,uuid),tingo_review.register_source(text,uuid,text,text,uuid) FROM PUBLIC;

-- Down Migration
DO $$ BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration; never restore erased values' USING ERRCODE='0A000';
END $$;
