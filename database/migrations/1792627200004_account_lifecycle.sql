-- Administrator-controlled account transactions; no direct runtime table grants.
-- Up Migration
CREATE FUNCTION tingo_identity.administrator_context(digest text, target_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE context record; moment timestamptz;
BEGIN
  PERFORM pg_advisory_xact_lock(846207, 1);
  -- Acquire every account lock before session_context locks the actor/session.
  PERFORM a.id FROM public.accounts a
    WHERE a.id = target_id OR a.id = (SELECT s.account_id FROM public.sessions s WHERE s.token_digest = digest)
    ORDER BY a.id FOR UPDATE;
  SELECT * INTO context FROM tingo_identity.session_context(digest, false);
  IF NOT FOUND THEN RAISE EXCEPTION 'session_required'; END IF;
  IF context.restricted THEN RAISE EXCEPTION 'password_change_required'; END IF;
  IF context.role_code <> 'administrator' THEN RAISE EXCEPTION 'forbidden'; END IF;
  moment := clock_timestamp();
  IF context.reauthenticated_at > moment OR context.reauthenticated_at <= moment - interval '15 minutes' THEN
    RAISE EXCEPTION 'reauthentication_required';
  END IF;
  RETURN context.account_id;
END $$;

-- Internal, hash-free projection. Never grant it without administrator_context.
CREATE FUNCTION tingo_identity.account_projection(target_id uuid)
RETURNS TABLE(account_id uuid, email text, role_code text, status text, account_version bigint,
  password_change_required boolean, temporary_password_expires_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
  SELECT a.id, a.email, a.role_code, a.status, a.version, a.password_change_required,
    a.temporary_password_expires_at FROM public.accounts a WHERE a.id = target_id
$$;

CREATE FUNCTION tingo_identity.managed_account(digest text, target_id uuid)
RETURNS TABLE(account_id uuid, email text, role_code text, status text, account_version bigint,
  password_change_required boolean, temporary_password_expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  PERFORM tingo_identity.administrator_context(digest, target_id);
  IF target_id IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  RETURN QUERY SELECT * FROM tingo_identity.account_projection(target_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
END $$;

CREATE FUNCTION tingo_identity.create_account(digest text, target_id uuid, address text,
  target_role text, new_hash text, audit_id uuid)
RETURNS TABLE(account_id uuid, email text, role_code text, status text, account_version bigint,
  password_change_required boolean, temporary_password_expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor uuid; moment timestamptz;
BEGIN
  actor := tingo_identity.administrator_context(digest, target_id);
  IF target_id IS NULL OR audit_id IS NULL OR address IS NULL OR address <> btrim(address) OR
     length(address) NOT BETWEEN 3 AND 254 OR address !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR
     target_role IS NULL OR target_role NOT IN ('administrator','operator','business_owner') OR
     new_hash IS NULL OR NOT tingo_identity.valid_password_hash(new_hash) THEN
    RAISE EXCEPTION 'invalid_input';
  END IF;
  moment := clock_timestamp();
  INSERT INTO public.accounts(id,email,password_hash,role_code,password_change_required,
    temporary_password_expires_at,created_at,updated_at)
    VALUES(target_id,address,new_hash,target_role,true,moment + interval '24 hours',moment,moment);
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,resource_version,occurred_at)
    VALUES(audit_id,actor,'account.change','account',target_id,1,moment);
  RETURN QUERY SELECT * FROM tingo_identity.account_projection(target_id);
END $$;

CREATE FUNCTION tingo_identity.reset_account_password(digest text, target_id uuid,
  expected_version bigint, new_hash text, audit_id uuid)
RETURNS TABLE(account_id uuid, email text, role_code text, status text, account_version bigint,
  password_change_required boolean, temporary_password_expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor uuid; a public.accounts%ROWTYPE; moment timestamptz;
BEGIN
  actor := tingo_identity.administrator_context(digest, target_id);
  IF target_id IS NULL OR audit_id IS NULL OR expected_version IS NULL OR expected_version < 1 OR
     new_hash IS NULL OR NOT tingo_identity.valid_password_hash(new_hash) THEN RAISE EXCEPTION 'invalid_input'; END IF;
  SELECT * INTO a FROM public.accounts account WHERE account.id = target_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  IF a.version <> expected_version THEN RAISE EXCEPTION 'conflict'; END IF;
  IF a.password_hash = new_hash THEN RAISE EXCEPTION 'invalid_input'; END IF;
  moment := clock_timestamp();
  UPDATE public.accounts SET password_hash = new_hash, password_change_required = true,
    temporary_password_expires_at = moment + interval '24 hours', version = version + 1, updated_at = moment
    WHERE id = target_id;
  UPDATE public.sessions SET revoked_at = moment WHERE sessions.account_id = target_id AND revoked_at IS NULL;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,resource_version,occurred_at)
    VALUES(audit_id,actor,'account.change','account',target_id,a.version + 1,moment);
  RETURN QUERY SELECT * FROM tingo_identity.account_projection(target_id);
END $$;

CREATE FUNCTION tingo_identity.change_account_access(digest text, target_id uuid,
  expected_version bigint, target_role text, target_status text, audit_id uuid)
RETURNS TABLE(account_id uuid, email text, role_code text, status text, account_version bigint,
  password_change_required boolean, temporary_password_expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor uuid; a public.accounts%ROWTYPE; moment timestamptz;
BEGIN
  actor := tingo_identity.administrator_context(digest, target_id);
  IF target_id IS NULL OR audit_id IS NULL OR expected_version IS NULL OR expected_version < 1 OR
     target_role IS NULL OR target_role NOT IN ('administrator','operator','business_owner') OR
     target_status IS NULL OR target_status NOT IN ('active','disabled') THEN RAISE EXCEPTION 'invalid_input'; END IF;
  SELECT * INTO a FROM public.accounts account WHERE account.id = target_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  IF a.version <> expected_version THEN RAISE EXCEPTION 'conflict'; END IF;
  IF a.role_code = target_role AND a.status = target_status THEN
    RETURN QUERY SELECT * FROM tingo_identity.account_projection(target_id);
    RETURN;
  END IF;
  IF a.role_code = 'administrator' AND a.status = 'active' AND
     (target_role <> 'administrator' OR target_status <> 'active') AND
     NOT EXISTS (SELECT 1 FROM public.accounts other WHERE other.id <> target_id
       AND other.role_code = 'administrator' AND other.status = 'active') THEN
    RAISE EXCEPTION 'last_administrator';
  END IF;
  -- Resolve ownership through its reviewed workflow; never rewrite frozen proposals.
  IF a.role_code <> target_role AND target_role <> 'business_owner' AND (
    EXISTS (SELECT 1 FROM public.business_owners owner WHERE owner.account_id = target_id) OR
    EXISTS (SELECT 1 FROM public.business_ownership_revisions r JOIN public.change_requests request
      ON request.id = r.change_request_id WHERE r.owner_account_id = target_id AND request.state IN ('draft','submitted'))
  ) THEN RAISE EXCEPTION 'assignment_conflict'; END IF;
  moment := clock_timestamp();
  UPDATE public.accounts SET role_code = target_role, status = target_status,
    version = version + 1, updated_at = moment WHERE id = target_id;
  UPDATE public.sessions SET revoked_at = moment WHERE sessions.account_id = target_id AND revoked_at IS NULL;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,resource_version,occurred_at)
    VALUES(audit_id,actor,'account.change','account',target_id,a.version + 1,moment);
  RETURN QUERY SELECT * FROM tingo_identity.account_projection(target_id);
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tingo_identity FROM PUBLIC;

-- Down Migration
DO $$ BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration; never restore erased values'
    USING ERRCODE = '0A000';
END $$;
