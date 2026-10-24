-- Current approved assignments and eligible public pages only.
-- Up Migration
CREATE FUNCTION tingo_review.owner_businesses(digest text, after_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE context record; result jsonb;
BEGIN
  SELECT * INTO context FROM tingo_identity.session_context(digest,false);
  IF NOT FOUND THEN RAISE EXCEPTION 'session_required'; END IF;
  IF context.restricted THEN RAISE EXCEPTION 'password_change_required'; END IF;
  IF context.role_code NOT IN ('business_owner','administrator') THEN RAISE EXCEPTION 'forbidden'; END IF;
  WITH assigned AS (
    SELECT b.id,p.name FROM public.business_owners o
    JOIN public.businesses b ON b.id=o.business_id
    JOIN public.business_payloads p ON p.business_id=b.id
    WHERE o.account_id=context.account_id AND (after_id IS NULL OR b.id>after_id)
    ORDER BY b.id LIMIT 21
  ), page AS (SELECT * FROM assigned ORDER BY id LIMIT 20), items AS (
    SELECT b.id,b.name,
      coalesce((SELECT jsonb_agg(jsonb_build_object('publicId',p.public_id,'name',p.name) ORDER BY p.public_id)
        FROM (SELECT e.public_id,t.name FROM tingo_public.eligible_places e
          JOIN public.place_translations t ON t.place_revision_id=e.id AND t.locale='es'
          WHERE e.business_id=b.id ORDER BY e.public_id LIMIT 100) p),'[]'::jsonb) AS places,
      (SELECT count(*)>100 FROM (SELECT 1 FROM tingo_public.eligible_places e WHERE e.business_id=b.id LIMIT 101) p) AS "placesTruncated"
    FROM page b
  ) SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(i ORDER BY i.id) FROM items i),'[]'::jsonb),
    'nextCursor',CASE WHEN (SELECT count(*) FROM assigned)>20 THEN (SELECT id::text FROM page ORDER BY id DESC LIMIT 1) ELSE NULL END)
    INTO result;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION tingo_review.owner_businesses(text,uuid) FROM PUBLIC;

-- Down Migration
DO $$ BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration; never restore erased values' USING ERRCODE='0A000';
END $$;
