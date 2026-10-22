-- Forward-only baseline; see database/README.md and ADR-013.
-- Up Migration
-- Direct-DML guard for the explicitly erasable roots. Editorial freeze, public
-- projection eligibility, actor authorization and all-copy erasure still require
-- a transactional service and restricted grants; these are not provided here.
CREATE FUNCTION guard_revision_payload() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE erased timestamptz;
BEGIN
  IF TG_TABLE_NAME = 'place_revision_payloads' THEN
    SELECT redacted_at INTO erased FROM place_revisions WHERE id = NEW.id FOR UPDATE;
  ELSE
    SELECT redacted_at INTO erased FROM category_revisions WHERE id = NEW.id FOR UPDATE;
  END IF;
  IF erased IS NOT NULL THEN
    RAISE EXCEPTION 'Redacted revision cannot receive a payload' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER place_payload_guard BEFORE INSERT OR UPDATE ON place_revision_payloads
  FOR EACH ROW EXECUTE FUNCTION guard_revision_payload();
CREATE TRIGGER category_payload_guard BEFORE INSERT OR UPDATE ON category_revision_payloads
  FOR EACH ROW EXECUTE FUNCTION guard_revision_payload();

CREATE FUNCTION guard_revision_redaction() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.redacted_at IS NOT NULL AND
    (NEW.redacted_at IS DISTINCT FROM OLD.redacted_at OR
     NEW.removal_operation_id IS DISTINCT FROM OLD.removal_operation_id) THEN
    RAISE EXCEPTION 'Redaction marker is irreversible' USING ERRCODE = '23514';
  END IF;
  IF NEW.redacted_at IS NOT NULL THEN
    IF TG_TABLE_NAME = 'place_revisions' THEN
      IF EXISTS (SELECT 1 FROM place_revision_payloads WHERE id = NEW.id) THEN
        RAISE EXCEPTION 'Delete revision payload before redaction' USING ERRCODE = '23514';
      END IF;
    ELSE
      IF EXISTS (SELECT 1 FROM category_revision_payloads WHERE id = NEW.id) THEN
        RAISE EXCEPTION 'Delete revision payload before redaction' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER place_redaction_guard BEFORE UPDATE ON place_revisions
  FOR EACH ROW EXECUTE FUNCTION guard_revision_redaction();
CREATE TRIGGER category_redaction_guard BEFORE UPDATE ON category_revisions
  FOR EACH ROW EXECUTE FUNCTION guard_revision_redaction();

-- Down Migration
DO $$
BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration; never restore erased values'
    USING ERRCODE = '0A000';
END $$;
