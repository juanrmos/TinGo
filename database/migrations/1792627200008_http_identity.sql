-- Shared short-lived authentication reservations/cooldowns; no raw IP or email.
-- Up Migration
CREATE SCHEMA tingo_http;
REVOKE ALL ON SCHEMA tingo_http FROM PUBLIC;

CREATE TABLE tingo_http.auth_attempts (
  id uuid PRIMARY KEY,
  account_key text NOT NULL CHECK (account_key ~ '^[a-f0-9]{64}$'),
  ip_key text NOT NULL CHECK (ip_key ~ '^[a-f0-9]{64}$'),
  failed boolean NOT NULL DEFAULT false,
  expires_at timestamptz NOT NULL
);
CREATE INDEX auth_attempts_account ON tingo_http.auth_attempts(account_key,expires_at);
CREATE INDEX auth_attempts_ip ON tingo_http.auth_attempts(ip_key,expires_at);
CREATE INDEX auth_attempts_expiry ON tingo_http.auth_attempts(expires_at);
CREATE TABLE tingo_http.auth_cooldowns (
  bucket text PRIMARY KEY CHECK (bucket ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz NOT NULL
);
CREATE INDEX auth_cooldowns_expiry ON tingo_http.auth_cooldowns(expires_at);

CREATE FUNCTION tingo_http.begin_attempt(attempt_id uuid, account_bucket text, ip_bucket text)
RETURNS TABLE(id uuid,retry_after integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE moment timestamptz; blocked_until timestamptz;
BEGIN
  IF attempt_id IS NULL OR account_bucket IS NULL OR ip_bucket IS NULL OR
    account_bucket !~ '^[a-f0-9]{64}$' OR ip_bucket !~ '^[a-f0-9]{64}$' OR account_bucket=ip_bucket THEN
    RAISE EXCEPTION 'invalid throttle input' USING ERRCODE='22023';
  END IF;
  -- A bounded, short shared critical section across all instances, never held
  -- during password hashing. Namespace 1 remains reserved for identity locks.
  PERFORM pg_advisory_xact_lock(846207,2);
  moment:=clock_timestamp();
  DELETE FROM tingo_http.auth_attempts a WHERE a.expires_at<=moment;
  DELETE FROM tingo_http.auth_cooldowns c WHERE c.expires_at<=moment;
  SELECT max(c.expires_at) INTO blocked_until FROM tingo_http.auth_cooldowns c
    WHERE c.bucket IN (account_bucket,ip_bucket);
  IF blocked_until IS NOT NULL THEN
    RETURN QUERY SELECT NULL::uuid,greatest(1,ceil(extract(epoch FROM blocked_until-moment))::integer); RETURN;
  END IF;
  IF (SELECT count(*) FROM tingo_http.auth_attempts a WHERE a.account_key=account_bucket)>=5 OR
     (SELECT count(*) FROM tingo_http.auth_attempts a WHERE a.ip_key=ip_bucket)>=5 THEN
    RETURN QUERY SELECT NULL::uuid,30; RETURN;
  END IF;
  IF (SELECT count(*) FROM tingo_http.auth_attempts)>=10000 OR
     (SELECT count(*) FROM tingo_http.auth_cooldowns)>=20000 THEN
    RETURN QUERY SELECT NULL::uuid,30; RETURN;
  END IF;
  INSERT INTO tingo_http.auth_attempts(id,account_key,ip_key,expires_at)
    VALUES(attempt_id,account_bucket,ip_bucket,moment+interval '30 seconds');
  RETURN QUERY SELECT attempt_id,0;
END $$;

CREATE FUNCTION tingo_http.finish_attempt(attempt_id uuid, succeeded boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE attempt tingo_http.auth_attempts%ROWTYPE; moment timestamptz; candidate text;
BEGIN
  IF attempt_id IS NULL OR succeeded IS NULL THEN RAISE EXCEPTION 'invalid throttle input' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(846207,2);
  moment:=clock_timestamp();
  SELECT * INTO attempt FROM tingo_http.auth_attempts a WHERE a.id=attempt_id;
  IF NOT FOUND OR attempt.expires_at<=moment THEN RETURN false; END IF;
  IF attempt.failed THEN RETURN true; END IF;
  IF succeeded THEN DELETE FROM tingo_http.auth_attempts a WHERE a.id=attempt_id; RETURN true; END IF;
  UPDATE tingo_http.auth_attempts a SET failed=true,expires_at=moment+interval '15 minutes' WHERE a.id=attempt_id;
  FOREACH candidate IN ARRAY ARRAY[attempt.account_key,attempt.ip_key] LOOP
    IF (SELECT count(*) FROM tingo_http.auth_attempts a WHERE a.failed AND a.expires_at>moment
        AND (a.account_key=candidate OR a.ip_key=candidate))>=5 THEN
      INSERT INTO tingo_http.auth_cooldowns(bucket,expires_at) VALUES(candidate,moment+interval '15 minutes')
        ON CONFLICT(bucket) DO NOTHING;
    END IF;
  END LOOP;
  RETURN true;
END $$;
REVOKE ALL ON ALL TABLES IN SCHEMA tingo_http FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tingo_http FROM PUBLIC;

-- Down Migration
DO $$ BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration' USING ERRCODE='0A000';
END $$;
