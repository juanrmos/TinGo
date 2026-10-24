-- Private upload reservations; immutable sanitized derivatives and explicit rights review.
-- Up Migration
CREATE TABLE tingo_review.media_uploads (
  media_id uuid PRIMARY KEY REFERENCES public.media_assets(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','ready')),
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  credit text,source_url text,license_url text,rights_evidence text,
  content_hash text CHECK(content_hash ~ '^[0-9a-f]{64}$'),
  reason_code text CHECK(reason_code IN ('rights_missing','wrong_place','other')),
  reviewed_by uuid REFERENCES public.accounts(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK((state='pending' AND credit IS NOT NULL AND rights_evidence IS NOT NULL AND content_hash IS NULL) OR
    (state='ready' AND credit IS NULL AND source_url IS NULL AND license_url IS NULL AND rights_evidence IS NULL AND content_hash IS NOT NULL))
);
CREATE INDEX media_uploads_author_date ON tingo_review.media_uploads(author_id,created_at);

CREATE FUNCTION tingo_review.media_upload_projection(upload_id uuid) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT jsonb_build_object('id',u.media_id,'version',u.version::text,'state',u.state,
    'rightsStatus',coalesce(p.rights_status,'pending'),'credit',coalesce(p.credit,u.credit),
    'sourceUrl',coalesce(p.source_url,u.source_url),'licenseUrl',coalesce(p.license_url,u.license_url),
    'rightsEvidence',coalesce(p.rights_evidence_ref,u.rights_evidence),'width',p.width,'height',p.height,
    'createdAt',u.created_at,'reasonCode',u.reason_code,'storageKey',p.storage_key)
  FROM tingo_review.media_uploads u LEFT JOIN public.media_asset_payloads p ON p.id=u.media_id WHERE u.media_id=upload_id
$$;

CREATE FUNCTION tingo_review.read_media_upload(digest text,upload_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor_id uuid; owner_id uuid;
BEGIN
  actor_id:=tingo_review.catalog_reader(digest);
  SELECT author_id INTO owner_id FROM tingo_review.media_uploads WHERE media_id=upload_id;
  IF NOT FOUND OR (owner_id<>actor_id AND NOT EXISTS(SELECT 1 FROM public.accounts WHERE id=actor_id AND role_code='administrator')) THEN RAISE EXCEPTION 'not_found'; END IF;
  RETURN tingo_review.media_upload_projection(upload_id);
END $$;

CREATE FUNCTION tingo_review.list_media_uploads(digest text,search_text text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor_id uuid; administrator boolean; result jsonb;
BEGIN
  actor_id:=tingo_review.catalog_reader(digest);
  IF search_text IS NULL OR length(search_text)>80 THEN RAISE EXCEPTION 'invalid_input'; END IF;
  SELECT role_code='administrator' INTO administrator FROM public.accounts WHERE id=actor_id;
  WITH matches AS (
    SELECT u.media_id,u.created_at FROM tingo_review.media_uploads u LEFT JOIN public.media_asset_payloads p ON p.id=u.media_id
    WHERE (administrator OR u.author_id=actor_id) AND strpos(lower(coalesce(p.credit,u.credit)),lower(search_text))>0
    ORDER BY u.created_at DESC,u.media_id LIMIT 101
  ) SELECT jsonb_build_object('uploads',coalesce((SELECT jsonb_agg(tingo_review.media_upload_projection(r.media_id)-'storageKey')
      FROM (SELECT * FROM matches ORDER BY created_at DESC,media_id LIMIT 100) r),'[]'::jsonb),
    'truncated',(SELECT count(*)>100 FROM matches)) INTO result;
  RETURN result;
END $$;

CREATE FUNCTION tingo_review.reserve_media_upload(digest text,upload_id uuid,credit_text text,source_link text,license_link text,evidence text,audit_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor_id uuid; current jsonb;
BEGIN
  actor_id:=tingo_review.actor(digest,ARRAY[]::uuid[],false,false);
  IF upload_id IS NULL OR audit_id IS NULL OR credit_text IS NULL OR credit_text<>btrim(credit_text) OR
    length(credit_text) NOT BETWEEN 1 AND 200 OR credit_text ~ '[[:cntrl:]]' OR evidence IS NULL OR evidence<>btrim(evidence) OR
    length(evidence) NOT BETWEEN 1 AND 2000 OR (source_link IS NOT NULL AND (length(source_link)>2000 OR NOT tingo_review.safe_url(source_link))) OR
    (license_link IS NOT NULL AND (length(license_link)>2000 OR NOT tingo_review.safe_url(license_link))) THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF EXISTS(SELECT 1 FROM tingo_review.media_uploads WHERE media_id=upload_id) THEN
    current:=tingo_review.read_media_upload(digest,upload_id);
    IF NOT EXISTS(SELECT 1 FROM tingo_review.media_uploads WHERE media_id=upload_id AND author_id=actor_id) OR
      current->>'credit' IS DISTINCT FROM credit_text OR current->>'sourceUrl' IS DISTINCT FROM source_link OR
      current->>'licenseUrl' IS DISTINCT FROM license_link OR current->>'rightsEvidence' IS DISTINCT FROM evidence THEN RAISE EXCEPTION 'conflict'; END IF;
    RETURN current;
  END IF;
  IF EXISTS(SELECT 1 FROM public.media_assets WHERE id=upload_id) THEN RAISE EXCEPTION 'conflict'; END IF;
  IF (SELECT count(*) FROM tingo_review.media_uploads WHERE author_id=actor_id AND created_at>clock_timestamp()-interval '24 hours')>=100 THEN RAISE EXCEPTION 'quota_exceeded'; END IF;
  INSERT INTO public.media_assets(id) VALUES(upload_id);
  INSERT INTO tingo_review.media_uploads(media_id,author_id,credit,source_url,license_url,rights_evidence)
    VALUES(upload_id,actor_id,credit_text,source_link,license_link,evidence);
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,resource_version)
    VALUES(audit_id,actor_id,'catalog.edit','media',upload_id,1);
  RETURN tingo_review.media_upload_projection(upload_id);
END $$;

CREATE FUNCTION tingo_review.finish_media_upload(digest text,upload_id uuid,expected_version bigint,storage_key text,image_width integer,image_height integer,content_hash text,audit_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor_id uuid; upload tingo_review.media_uploads%ROWTYPE;
BEGIN
  actor_id:=tingo_review.actor(digest,ARRAY[]::uuid[],false,false);
  SELECT * INTO upload FROM tingo_review.media_uploads WHERE media_id=upload_id FOR UPDATE;
  IF NOT FOUND OR upload.author_id<>actor_id THEN RAISE EXCEPTION 'not_found'; END IF;
  IF expected_version IS NULL OR expected_version<1 OR upload.state<>'pending' OR upload.version<>expected_version THEN RAISE EXCEPTION 'conflict'; END IF;
  IF audit_id IS NULL OR image_width IS NULL OR image_height IS NULL OR image_width<640 OR image_height<360 OR
    greatest(image_width,image_height)>1600 OR content_hash IS NULL OR content_hash !~ '^[0-9a-f]{64}$' OR
    storage_key IS DISTINCT FROM 'uploads/'||upload_id::text||'/'||content_hash||'.webp' THEN RAISE EXCEPTION 'invalid_input'; END IF;
  INSERT INTO public.media_asset_payloads(id,storage_key,width,height,credit,source_url,license_url,rights_status,rights_evidence_ref)
    VALUES(upload_id,storage_key,image_width,image_height,upload.credit,upload.source_url,upload.license_url,'pending',upload.rights_evidence);
  UPDATE tingo_review.media_uploads SET state='ready',version=version+1,credit=NULL,source_url=NULL,license_url=NULL,rights_evidence=NULL,
    content_hash=finish_media_upload.content_hash WHERE media_id=upload_id;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,resource_version)
    VALUES(audit_id,actor_id,'catalog.edit','media',upload_id,upload.version+1);
  RETURN tingo_review.media_upload_projection(upload_id);
END $$;

CREATE FUNCTION tingo_review.decide_media_upload(digest text,upload_id uuid,expected_version bigint,outcome text,rights_confirmed boolean,reason text,audit_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor_id uuid; upload tingo_review.media_uploads%ROWTYPE; status text;
BEGIN
  actor_id:=tingo_review.actor(digest,ARRAY[]::uuid[],true,true);
  SELECT * INTO upload FROM tingo_review.media_uploads WHERE media_id=upload_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  SELECT rights_status INTO status FROM public.media_asset_payloads WHERE id=upload_id FOR UPDATE;
  IF status IS NULL THEN RAISE EXCEPTION 'not_found'; END IF;
  IF expected_version IS NULL OR expected_version<1 OR upload.state<>'ready' OR upload.version<>expected_version OR status='rejected' OR (outcome='approved' AND status<>'pending') THEN RAISE EXCEPTION 'conflict'; END IF;
  IF audit_id IS NULL OR outcome IS NULL OR outcome NOT IN ('approved','rejected') OR
    (outcome='approved' AND (rights_confirmed IS DISTINCT FROM true OR reason IS NOT NULL)) OR
    (outcome='rejected' AND (reason IS NULL OR reason NOT IN ('rights_missing','wrong_place','other'))) THEN RAISE EXCEPTION 'invalid_input'; END IF;
  UPDATE public.media_asset_payloads SET rights_status=outcome,rights_checked_at=clock_timestamp() WHERE id=upload_id;
  UPDATE tingo_review.media_uploads SET version=version+1,reviewed_by=actor_id,reason_code=reason WHERE media_id=upload_id;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,resource_version)
    VALUES(audit_id,actor_id,'catalog.edit','media',upload_id,upload.version+1);
  RETURN tingo_review.media_upload_projection(upload_id);
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tingo_review FROM PUBLIC;
REVOKE ALL ON TABLE tingo_review.media_uploads FROM PUBLIC;

-- Down Migration
DO $$ BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration; never restore erased values' USING ERRCODE='0A000';
END $$;
