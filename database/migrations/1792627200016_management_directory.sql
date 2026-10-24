-- Passive bounded private directories; no raw runtime reads.
-- Up Migration
CREATE FUNCTION tingo_identity.list_accounts(digest text, search_text text, role_filter text,
  status_filter text, after_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
  PERFORM tingo_identity.administrator_context(digest,NULL);
  IF search_text IS NULL OR length(search_text)>80 OR search_text ~ '[[:cntrl:]]' OR
    (role_filter IS NOT NULL AND role_filter NOT IN ('administrator','operator','business_owner')) OR
    (status_filter IS NOT NULL AND status_filter NOT IN ('active','disabled')) THEN
    RAISE EXCEPTION 'invalid_input';
  END IF;
  WITH candidates AS (
    SELECT a.id,a.email,a.role_code AS role,a.status,a.version::text,
      a.password_change_required AS "passwordChangeRequired",
      a.temporary_password_expires_at AS "temporaryPasswordExpiresAt"
    FROM public.accounts a WHERE (after_id IS NULL OR a.id>after_id)
      AND strpos(lower(a.email),lower(search_text))>0
      AND (role_filter IS NULL OR a.role_code=role_filter)
      AND (status_filter IS NULL OR a.status=status_filter)
    ORDER BY a.id LIMIT 26
  ), page AS (SELECT * FROM candidates ORDER BY id LIMIT 25)
  SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(p ORDER BY id) FROM page p),'[]'::jsonb),
    'nextAfter',CASE WHEN (SELECT count(*) FROM candidates)>25
      THEN (SELECT id FROM page ORDER BY id DESC LIMIT 1) ELSE NULL END) INTO result;
  RETURN result;
END $$;

CREATE FUNCTION tingo_review.ownership_directory(digest text, kind text, search_text text,
  state_filter text, after_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor_id uuid; administrator boolean; result jsonb;
BEGIN
  actor_id:=tingo_review.catalog_reader(digest);
  IF kind IS NULL OR kind NOT IN ('businesses','owners','requests') OR
    search_text IS NULL OR length(search_text)>80 OR search_text ~ '[[:cntrl:]]' OR
    (state_filter IS NOT NULL AND (kind<>'requests' OR state_filter NOT IN ('draft','submitted','approved','rejected'))) THEN
    RAISE EXCEPTION 'invalid_input';
  END IF;
  SELECT role_code='administrator' INTO administrator FROM public.accounts WHERE id=actor_id;
  WITH candidates AS (
    SELECT b.id,jsonb_build_object('id',b.id,'name',p.name,'version',b.version::text,'ownerAccountId',o.account_id) AS item
    FROM public.businesses b JOIN public.business_payloads p ON p.business_id=b.id
    LEFT JOIN public.business_owners o ON o.business_id=b.id
    WHERE kind='businesses' AND (after_id IS NULL OR b.id>after_id) AND strpos(lower(p.name),lower(search_text))>0
    UNION ALL
    SELECT a.id,jsonb_build_object('id',a.id,'email',a.email) FROM public.accounts a
    WHERE kind='owners' AND a.role_code='business_owner' AND a.status='active'
      AND (after_id IS NULL OR a.id>after_id) AND strpos(lower(a.email),lower(search_text))>0
    UNION ALL
    SELECT r.id,jsonb_build_object('id',r.id,'state',r.state,'version',r.version::text,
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
  ), bounded AS (SELECT * FROM candidates ORDER BY id LIMIT 26),
  page AS (SELECT * FROM bounded ORDER BY id LIMIT 25)
  SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(item ORDER BY id) FROM page),'[]'::jsonb),
    'nextAfter',CASE WHEN (SELECT count(*) FROM bounded)>25
      THEN (SELECT id FROM page ORDER BY id DESC LIMIT 1) ELSE NULL END) INTO result;
  RETURN result;
END $$;

REVOKE ALL ON FUNCTION tingo_identity.list_accounts(text,text,text,text,uuid),
  tingo_review.ownership_directory(text,text,text,text,uuid) FROM PUBLIC;

-- Down Migration
DO $$ BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration; never restore erased values' USING ERRCODE='0A000';
END $$;
