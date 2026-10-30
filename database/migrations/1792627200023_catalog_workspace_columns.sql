-- Catalog rows carry the place kind, its category name and the approval time so the workspace tables can show and filter them.
-- Up Migration
CREATE OR REPLACE FUNCTION tingo_review.workspace_catalog(digest text, search_text text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor_id uuid; administrator boolean; result jsonb;
BEGIN
  actor_id:=tingo_review.catalog_reader(digest);
  IF search_text IS NULL OR length(search_text)>80 THEN RAISE EXCEPTION 'invalid_input'; END IF;
  SELECT role_code='administrator' INTO administrator FROM public.accounts WHERE id=actor_id;
  WITH category_rows AS (
    SELECT c.id AS "entityId",i.public_id AS "publicId",c.head_version::text AS version,c.status,t.name,q.decided_at AS "updatedAt"
    FROM public.categories c JOIN public.category_public_ids i ON i.category_id=c.id
    JOIN public.category_revisions r ON r.id=c.live_revision_id AND r.redacted_at IS NULL
    JOIN public.change_requests q ON q.id=r.change_request_id
    JOIN public.category_translations t ON t.category_revision_id=r.id AND t.locale='es'
    WHERE strpos(lower(t.name),lower(search_text))>0 ORDER BY t.name,c.id LIMIT 101
  ), place_rows AS (
    SELECT p.id AS "entityId",i.public_id AS "publicId",p.head_version::text AS version,p.status,t.name,
      d.kind,ct.name AS "categoryName",q.decided_at AS "updatedAt"
    FROM public.places p JOIN public.place_public_ids i ON i.place_id=p.id
    JOIN public.place_revisions r ON r.id=p.live_revision_id AND r.redacted_at IS NULL
    JOIN public.change_requests q ON q.id=r.change_request_id
    JOIN public.place_translations t ON t.place_revision_id=r.id AND t.locale='es'
    LEFT JOIN public.place_revision_payloads d ON d.id=r.id
    LEFT JOIN public.categories pc ON pc.id=d.category_id
    LEFT JOIN public.category_revisions cr ON cr.id=pc.live_revision_id AND cr.redacted_at IS NULL
    LEFT JOIN public.category_translations ct ON ct.category_revision_id=cr.id AND ct.locale='es'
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

-- Down Migration
DO $$ BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration; never restore erased values' USING ERRCODE='0A000';
END $$;
