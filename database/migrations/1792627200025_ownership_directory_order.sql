-- Business directory: order by name and filter by assignment; cursors stay opaque business ids.
-- Up Migration
CREATE OR REPLACE FUNCTION tingo_review.ownership_directory(digest text, kind text, search_text text,
  state_filter text, after_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor_id uuid; administrator boolean; result jsonb; after_name text;
BEGIN
  actor_id:=tingo_review.catalog_reader(digest);
  IF kind IS NULL OR kind NOT IN ('businesses','owners','requests') OR
    search_text IS NULL OR length(search_text)>80 OR search_text ~ '[[:cntrl:]]' OR
    (state_filter IS NOT NULL AND NOT (
      (kind='requests' AND state_filter IN ('draft','submitted','approved','rejected')) OR
      (kind='businesses' AND state_filter IN ('assigned','unassigned')))) THEN
    RAISE EXCEPTION 'invalid_input';
  END IF;
  SELECT role_code='administrator' INTO administrator FROM public.accounts WHERE id=actor_id;
  IF kind='businesses' AND after_id IS NOT NULL THEN
    SELECT lower(p.name) INTO after_name FROM public.business_payloads p WHERE p.business_id=after_id;
  END IF;
  WITH candidates AS (
    SELECT b.id,lower(p.name) AS sort_key,
      jsonb_build_object('id',b.id,'name',p.name,'version',b.version::text,'ownerAccountId',o.account_id) AS item
    FROM public.businesses b JOIN public.business_payloads p ON p.business_id=b.id
    LEFT JOIN public.business_owners o ON o.business_id=b.id
    WHERE kind='businesses' AND strpos(lower(p.name),lower(search_text))>0
      AND (after_id IS NULL OR (lower(p.name),b.id)>(after_name,after_id))
      AND (state_filter IS NULL OR (state_filter='assigned')=(o.account_id IS NOT NULL))
    UNION ALL
    SELECT a.id,'',jsonb_build_object('id',a.id,'email',a.email) FROM public.accounts a
    WHERE kind='owners' AND a.role_code='business_owner' AND a.status='active'
      AND (after_id IS NULL OR a.id>after_id) AND strpos(lower(a.email),lower(search_text))>0
    UNION ALL
    SELECT r.id,'',jsonb_build_object('id',r.id,'state',r.state,'version',r.version::text,
      'authorId',r.author_id,'updatedAt',r.updated_at,'name',coalesce((
        SELECT p.name FROM public.business_ownership_revisions m
        JOIN public.business_payloads p ON p.business_id=m.business_id
        WHERE m.change_request_id=r.id ORDER BY m.business_id LIMIT 1),'Empty assignment proposal'))
    FROM public.change_requests r
    WHERE kind='requests' AND (administrator OR r.author_id=actor_id)
      AND (after_id IS NULL OR r.id>after_id) AND (state_filter IS NULL OR r.state=state_filter)
      AND NOT EXISTS(SELECT 1 FROM public.place_revisions p WHERE p.change_request_id=r.id)
      AND NOT EXISTS(SELECT 1 FROM public.category_revisions c WHERE c.change_request_id=r.id)
      AND (strpos(lower(r.id::text),lower(search_text))>0 OR EXISTS(
        SELECT 1 FROM public.business_ownership_revisions m
        JOIN public.business_payloads p ON p.business_id=m.business_id
        WHERE m.change_request_id=r.id AND strpos(lower(p.name),lower(search_text))>0))
  ), bounded AS (SELECT * FROM candidates ORDER BY sort_key,id LIMIT 26),
  page AS (SELECT * FROM bounded ORDER BY sort_key,id LIMIT 25)
  SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(item ORDER BY sort_key,id) FROM page),'[]'::jsonb),
    'nextAfter',CASE WHEN (SELECT count(*) FROM bounded)>25
      THEN (SELECT id FROM page ORDER BY sort_key DESC,id DESC LIMIT 1) ELSE NULL END) INTO result;
  RETURN result;
END $$;

-- Down Migration
DO $$ BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration; never restore erased values' USING ERRCODE='0A000';
END $$;
