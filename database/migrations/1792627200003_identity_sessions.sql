-- Identity primitives; runtime grants are applied separately by the migration CLI.
-- Up Migration
CREATE SCHEMA tingo_identity;
REVOKE ALL ON SCHEMA tingo_identity FROM PUBLIC;

CREATE FUNCTION tingo_identity.valid_password_hash(value text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, pg_temp AS $$
  SELECT value ~ '^\$argon2id\$v=19\$m=19456,t=2,p=1\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$'
$$;

-- Offline-only: not granted to runtime. Future administrator creation/demotion
-- must acquire the same (846207, 1) transaction advisory lock first.
CREATE FUNCTION tingo_identity.bootstrap_administrator(
  account_id uuid, email text, password_hash text, audit_id uuid
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
DECLARE moment timestamptz;
BEGIN
  PERFORM pg_advisory_xact_lock(846207, 1);
  IF EXISTS (SELECT 1 FROM public.accounts a WHERE a.role_code = 'administrator') OR
     EXISTS (SELECT 1 FROM public.audit_events a WHERE a.action = 'account.bootstrap') THEN
    RAISE EXCEPTION 'bootstrap_unavailable' USING ERRCODE = 'P0001';
  END IF;
  IF email IS NULL OR email <> btrim(email) OR length(email) NOT BETWEEN 3 AND 254 OR
     NOT tingo_identity.valid_password_hash(password_hash) OR password_hash IS NULL THEN
    RAISE EXCEPTION 'invalid_identity_input' USING ERRCODE = '22023';
  END IF;
  moment := clock_timestamp();
  INSERT INTO public.accounts(id, email, password_hash, role_code,
    password_change_required, temporary_password_expires_at, created_at, updated_at)
  VALUES(account_id, email, password_hash, 'administrator', true, moment + interval '24 hours', moment, moment);
  INSERT INTO public.audit_events(id, actor_id, action, resource_type, resource_id, resource_version, occurred_at)
  VALUES(audit_id, NULL, 'account.bootstrap', 'account', account_id, 1, moment);
  RETURN account_id;
END $$;

-- Password hashes are available only to the trusted server credential verifier,
-- never to an HTTP response. Runtime still cannot SELECT raw identity tables.
CREATE FUNCTION tingo_identity.login_credential(email text)
RETURNS TABLE(account_id uuid, password_hash text, account_version bigint)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
  SELECT a.id, a.password_hash, a.version FROM public.accounts a
  WHERE lower(a.email) = lower($1) AND a.status = 'active'
    AND (NOT a.password_change_required OR a.temporary_password_expires_at > clock_timestamp())
$$;

-- All session operations lock account before session. This also serializes with
-- password changes. Not granted to runtime because its result includes a hash.
CREATE FUNCTION tingo_identity.session_context(digest text, touch boolean)
RETURNS TABLE(account_id uuid, role_code text, account_version bigint, password_hash text,
  restricted boolean, reauthenticated_at timestamptz, expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE a public.accounts%ROWTYPE; s public.sessions%ROWTYPE; moment timestamptz;
BEGIN
  SELECT account.* INTO a FROM public.accounts account JOIN public.sessions session ON session.account_id = account.id
    WHERE session.token_digest = digest FOR UPDATE OF account;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT session.* INTO s FROM public.sessions session WHERE session.token_digest = digest FOR UPDATE;
  moment := clock_timestamp();
  IF NOT FOUND OR a.status <> 'active' OR s.revoked_at IS NOT NULL OR
     s.created_at > moment OR s.last_seen_at > moment OR s.expires_at <= moment OR
     s.last_seen_at + interval '30 minutes' <= moment OR
     (a.password_change_required AND (a.temporary_password_expires_at IS NULL OR a.temporary_password_expires_at <= moment)) THEN
    RETURN;
  END IF;
  IF touch THEN UPDATE public.sessions SET last_seen_at = moment WHERE token_digest = digest; END IF;
  RETURN QUERY SELECT a.id, a.role_code, a.version, a.password_hash,
    a.password_change_required, s.reauthenticated_at, s.expires_at;
END $$;

CREATE FUNCTION tingo_identity.session_principal(digest text, touch boolean)
RETURNS TABLE(account_id uuid, role_code text, account_version bigint, restricted boolean,
  reauthenticated_at timestamptz, expires_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
  SELECT c.account_id, c.role_code, c.account_version, c.restricted, c.reauthenticated_at, c.expires_at
  FROM tingo_identity.session_context(digest, touch) c
$$;

CREATE FUNCTION tingo_identity.session_credential(digest text)
RETURNS TABLE(account_id uuid, password_hash text, account_version bigint)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
  SELECT c.account_id, c.password_hash, c.account_version FROM tingo_identity.session_context(digest, false) c
$$;

CREATE FUNCTION tingo_identity.open_session(
  target_account_id uuid, expected_hash text, expected_version bigint, digest text, previous_digest text
) RETURNS TABLE(account_id uuid, role_code text, account_version bigint, restricted boolean,
  reauthenticated_at timestamptz, expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE a public.accounts%ROWTYPE; moment timestamptz;
BEGIN
  SELECT account.* INTO a FROM public.accounts account WHERE account.id = target_account_id FOR UPDATE;
  moment := clock_timestamp();
  IF NOT FOUND OR a.status <> 'active' OR a.password_hash IS DISTINCT FROM expected_hash OR
     a.version IS DISTINCT FROM expected_version OR
     (a.password_change_required AND (a.temporary_password_expires_at IS NULL OR a.temporary_password_expires_at <= moment)) THEN
    RETURN;
  END IF;
  -- Only rotate a prior session for this same account while holding its lock.
  -- Cross-account logout is performed by a separate token-based operation.
  UPDATE public.sessions s SET revoked_at = moment
    WHERE s.token_digest = previous_digest AND s.account_id = a.id AND s.revoked_at IS NULL;
  INSERT INTO public.sessions(token_digest, account_id, created_at, last_seen_at, reauthenticated_at, expires_at)
    VALUES(digest, a.id, moment, moment, moment, moment + interval '8 hours');
  RETURN QUERY SELECT * FROM tingo_identity.session_principal(digest, false);
END $$;

CREATE FUNCTION tingo_identity.revoke_session(digest text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  PERFORM 1 FROM public.accounts a JOIN public.sessions s ON s.account_id = a.id
    WHERE s.token_digest = digest FOR UPDATE OF a;
  UPDATE public.sessions SET revoked_at = clock_timestamp()
    WHERE token_digest = digest AND revoked_at IS NULL;
END $$;

CREATE FUNCTION tingo_identity.reauthenticate_session(digest text, expected_hash text, expected_version bigint)
RETURNS TABLE(account_id uuid, role_code text, account_version bigint, restricted boolean,
  reauthenticated_at timestamptz, expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE context record;
BEGIN
  SELECT * INTO context FROM tingo_identity.session_context(digest, false);
  IF NOT FOUND OR context.restricted OR context.password_hash IS DISTINCT FROM expected_hash OR
     context.account_version IS DISTINCT FROM expected_version THEN RETURN; END IF;
  UPDATE public.sessions SET reauthenticated_at = clock_timestamp(), last_seen_at = clock_timestamp()
    WHERE token_digest = digest;
  RETURN QUERY SELECT * FROM tingo_identity.session_principal(digest, false);
END $$;

CREATE FUNCTION tingo_identity.change_own_password(
  digest text, expected_hash text, expected_version bigint, new_hash text, new_digest text, audit_id uuid
) RETURNS TABLE(account_id uuid, role_code text, account_version bigint, restricted boolean,
  reauthenticated_at timestamptz, expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE context record; moment timestamptz;
BEGIN
  SELECT * INTO context FROM tingo_identity.session_context(digest, false);
  IF NOT FOUND OR context.password_hash IS DISTINCT FROM expected_hash OR
     context.account_version IS DISTINCT FROM expected_version THEN RETURN; END IF;
  IF new_hash IS NULL OR NOT tingo_identity.valid_password_hash(new_hash) OR
     new_hash = expected_hash OR new_digest = digest THEN
    RAISE EXCEPTION 'invalid_identity_input' USING ERRCODE = '22023';
  END IF;
  moment := clock_timestamp();
  UPDATE public.accounts SET password_hash = new_hash, password_change_required = false,
    temporary_password_expires_at = NULL, version = version + 1, updated_at = moment
    WHERE id = context.account_id;
  UPDATE public.sessions s SET revoked_at = moment
    WHERE s.account_id = context.account_id AND s.revoked_at IS NULL;
  INSERT INTO public.sessions(token_digest, account_id, created_at, last_seen_at, reauthenticated_at, expires_at)
    VALUES(new_digest, context.account_id, moment, moment, moment, moment + interval '8 hours');
  INSERT INTO public.audit_events(id, actor_id, action, resource_type, resource_id, resource_version, occurred_at)
    VALUES(audit_id, context.account_id, 'account.change', 'account', context.account_id, context.account_version + 1, moment);
  RETURN QUERY SELECT * FROM tingo_identity.session_principal(new_digest, false);
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tingo_identity FROM PUBLIC;

-- Down Migration
DO $$ BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration; never restore erased values'
    USING ERRCODE = '0A000';
END $$;
