-- Generated review snapshot of database/migrations; not an upgrade script.
-- Source of truth: ordered SQL migrations and database/migration-manifest.json.
-- No real database, bootstrap credentials, catalog import or runtime grants.
-- Run tools/database/verify.mjs before migration; see database/README.md.
BEGIN;

CREATE TABLE locales (
  code text PRIMARY KEY CHECK (code ~ '^[a-z]{2}(-[A-Z]{2})?$')
);
INSERT INTO locales(code) VALUES ('es'), ('en');

CREATE TABLE roles (
  code text PRIMARY KEY CHECK (code IN ('administrator', 'operator', 'business_owner'))
);
INSERT INTO roles(code) VALUES ('administrator'), ('operator'), ('business_owner');

CREATE TABLE accounts (
  id uuid PRIMARY KEY,
  email text NOT NULL CHECK (email = btrim(email) AND length(email) > 0),
  password_hash text NOT NULL CHECK (length(password_hash) > 0),
  password_change_required boolean NOT NULL DEFAULT false,
  temporary_password_expires_at timestamptz,
  role_code text NOT NULL REFERENCES roles(code) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (updated_at >= created_at),
  CHECK (temporary_password_expires_at IS NULL OR password_change_required)
);
-- Proposed login policy: case-insensitive email identity; do not strip dots/+tags.
CREATE UNIQUE INDEX accounts_email_identity ON accounts (lower(email));

CREATE TABLE sessions (
  token_digest text PRIMARY KEY CHECK (token_digest ~ '^[0-9a-f]{64}$'),
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  reauthenticated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  CHECK (expires_at > created_at),
  CHECK (last_seen_at BETWEEN created_at AND expires_at),
  CHECK (reauthenticated_at BETWEEN created_at AND expires_at),
  CHECK (revoked_at IS NULL OR revoked_at >= created_at)
);
CREATE INDEX sessions_account ON sessions(account_id);
CREATE INDEX sessions_expiry ON sessions(expires_at);

CREATE TABLE businesses (
  id uuid PRIMARY KEY,
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (updated_at >= created_at)
);

CREATE TABLE business_payloads (
  business_id uuid PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) > 0)
);

-- Metadata only; completion/manifest/cleanup policy requires application transactions.
CREATE TABLE removal_operations (
  id uuid PRIMARY KEY,
  actor_id uuid NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  reason_code text NOT NULL CHECK (reason_code IN ('owner_request', 'privacy', 'rights', 'editorial')),
  state text NOT NULL DEFAULT 'processing' CHECK (state IN ('processing', 'complete', 'failed')),
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  manifest_acknowledged_at timestamptz,
  CHECK ((state = 'complete') = (completed_at IS NOT NULL)),
  CHECK (completed_at IS NULL OR (completed_at >= created_at AND manifest_acknowledged_at IS NOT NULL)),
  CHECK (manifest_acknowledged_at IS NULL OR manifest_acknowledged_at >= created_at)
);

-- Current approved assignment only. A business has zero or one owner.
CREATE TABLE business_owners (
  business_id uuid PRIMARY KEY REFERENCES businesses(id) ON DELETE RESTRICT,
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  assigned_by uuid NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  approved_by uuid NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  assignment_revision_id uuid NOT NULL,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (assignment_revision_id)
);
CREATE INDEX business_owners_account ON business_owners(account_id, business_id);

-- A request can contain multiple typed revisions; no generic JSON content blob.
CREATE TABLE change_requests (
  id uuid PRIMARY KEY,
  author_id uuid NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'submitted', 'approved', 'rejected')),
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  submitted_version bigint,
  submitted_by uuid REFERENCES accounts(id) ON DELETE RESTRICT,
  submitted_at timestamptz,
  decided_by uuid REFERENCES accounts(id) ON DELETE RESTRICT,
  decided_at timestamptz,
  rejection_reason_code text CHECK (rejection_reason_code IN ('content_invalid', 'source_missing', 'conflict', 'other')),
  blocked_by_removal_id uuid REFERENCES removal_operations(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (updated_at >= created_at),
  CHECK (
    (state = 'draft' AND submitted_version IS NULL AND submitted_by IS NULL AND submitted_at IS NULL) OR
    (state <> 'draft' AND submitted_version IS NOT NULL AND submitted_version > 0
      AND submitted_version <= version AND submitted_by IS NOT NULL AND submitted_at IS NOT NULL
      AND submitted_at >= created_at)
  ),
  CHECK (
    (state IN ('draft', 'submitted') AND decided_by IS NULL AND decided_at IS NULL AND rejection_reason_code IS NULL) OR
    (state = 'approved' AND decided_by IS NOT NULL AND decided_at IS NOT NULL
      AND decided_at >= submitted_at AND rejection_reason_code IS NULL) OR
    (state = 'rejected' AND decided_by IS NOT NULL AND decided_at IS NOT NULL
      AND decided_at >= submitted_at AND rejection_reason_code IS NOT NULL)
  )
);
CREATE INDEX change_requests_queue ON change_requests(state, submitted_at, id);
CREATE INDEX change_requests_author ON change_requests(author_id, created_at, id);

-- Optional explanatory text is erasable, never part of the retained decision envelope.
CREATE TABLE request_review_notes (
  change_request_id uuid PRIMARY KEY REFERENCES change_requests(id) ON DELETE CASCADE,
  note text NOT NULL CHECK (length(btrim(note)) > 0)
);

-- Operator/admin proposals; activate together with the request's content members.
CREATE TABLE business_ownership_revisions (
  id uuid PRIMARY KEY,
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  change_request_id uuid NOT NULL REFERENCES change_requests(id) ON DELETE RESTRICT,
  base_business_version bigint NOT NULL CHECK (base_business_version > 0),
  owner_account_id uuid REFERENCES accounts(id) ON DELETE RESTRICT,
  UNIQUE (business_id, id),
  UNIQUE (change_request_id, business_id)
);
ALTER TABLE business_owners ADD CONSTRAINT business_owners_approved_revision
  FOREIGN KEY (business_id, assignment_revision_id)
  REFERENCES business_ownership_revisions(business_id, id) ON DELETE RESTRICT;
CREATE INDEX business_ownership_revisions_owner ON business_ownership_revisions(owner_account_id);

-- Stable identities hold public heads, not editable content.
CREATE TABLE categories (
  id uuid PRIMARY KEY,
  live_revision_id uuid,
  head_version bigint NOT NULL DEFAULT 0 CHECK (head_version >= 0),
  status text NOT NULL DEFAULT 'never_published' CHECK (status IN ('never_published', 'published', 'withdrawn')),
  first_published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (status = 'never_published' AND live_revision_id IS NULL AND head_version = 0 AND first_published_at IS NULL) OR
    (status IN ('published', 'withdrawn') AND live_revision_id IS NOT NULL AND head_version > 0 AND first_published_at IS NOT NULL)
  )
);

CREATE TABLE category_public_ids (
  category_id uuid PRIMARY KEY REFERENCES categories(id) ON DELETE RESTRICT,
  public_id text NOT NULL UNIQUE CHECK (length(btrim(public_id)) > 0)
);

CREATE TABLE category_revisions (
  id uuid PRIMARY KEY,
  category_id uuid NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  change_request_id uuid NOT NULL REFERENCES change_requests(id) ON DELETE RESTRICT,
  base_head_version bigint NOT NULL CHECK (base_head_version >= 0),
  action text NOT NULL CHECK (action IN ('upsert', 'withdraw')),
  redacted_at timestamptz,
  removal_operation_id uuid REFERENCES removal_operations(id) ON DELETE RESTRICT,
  UNIQUE (category_id, id),
  UNIQUE (change_request_id, category_id),
  CHECK (action <> 'withdraw' OR base_head_version > 0),
  CHECK ((redacted_at IS NULL) = (removal_operation_id IS NULL))
);
ALTER TABLE categories ADD CONSTRAINT categories_live_revision
  FOREIGN KEY (id, live_revision_id) REFERENCES category_revisions(category_id, id) ON DELETE RESTRICT;

CREATE TABLE category_revision_payloads (
  id uuid PRIMARY KEY REFERENCES category_revisions(id) ON DELETE CASCADE,
  icon_key text NOT NULL CHECK (length(btrim(icon_key)) > 0)
);

CREATE TABLE category_translations (
  category_revision_id uuid NOT NULL REFERENCES category_revision_payloads(id) ON DELETE CASCADE,
  locale text NOT NULL REFERENCES locales(code) ON DELETE RESTRICT,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  PRIMARY KEY (category_revision_id, locale)
);

CREATE TABLE places (
  id uuid PRIMARY KEY,
  live_revision_id uuid,
  head_version bigint NOT NULL DEFAULT 0 CHECK (head_version >= 0),
  status text NOT NULL DEFAULT 'never_published' CHECK (status IN ('never_published', 'published', 'withdrawn')),
  first_published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (status = 'never_published' AND live_revision_id IS NULL AND head_version = 0 AND first_published_at IS NULL) OR
    (status IN ('published', 'withdrawn') AND live_revision_id IS NOT NULL AND head_version > 0 AND first_published_at IS NOT NULL)
  )
);
CREATE INDEX places_published ON places(id) WHERE status = 'published';

CREATE TABLE place_public_ids (
  place_id uuid PRIMARY KEY REFERENCES places(id) ON DELETE RESTRICT,
  public_id text NOT NULL UNIQUE CHECK (length(btrim(public_id)) > 0)
);

CREATE TABLE place_revisions (
  id uuid PRIMARY KEY,
  place_id uuid NOT NULL REFERENCES places(id) ON DELETE RESTRICT,
  change_request_id uuid NOT NULL REFERENCES change_requests(id) ON DELETE RESTRICT,
  base_head_version bigint NOT NULL CHECK (base_head_version >= 0),
  action text NOT NULL CHECK (action IN ('upsert', 'withdraw')),
  redacted_at timestamptz,
  removal_operation_id uuid REFERENCES removal_operations(id) ON DELETE RESTRICT,
  UNIQUE (place_id, id),
  UNIQUE (change_request_id, place_id),
  CHECK (action <> 'withdraw' OR base_head_version > 0),
  CHECK ((redacted_at IS NULL) = (removal_operation_id IS NULL))
);
ALTER TABLE places ADD CONSTRAINT places_live_revision
  FOREIGN KEY (id, live_revision_id) REFERENCES place_revisions(place_id, id) ON DELETE RESTRICT;

CREATE TABLE place_revision_payloads (
  id uuid PRIMARY KEY REFERENCES place_revisions(id) ON DELETE CASCADE,
  place_id uuid NOT NULL REFERENCES places(id) ON DELETE RESTRICT,
  business_id uuid REFERENCES businesses(id) ON DELETE RESTRICT,
  category_id uuid NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK (kind IN ('attraction', 'lodging', 'restaurant', 'other')),
  admission_mode text CHECK (admission_mode IN ('free', 'paid', 'unknown')),
  latitude numeric(9,6) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude numeric(9,6) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  arrival_latitude numeric(9,6) CHECK (arrival_latitude BETWEEN -90 AND 90),
  arrival_longitude numeric(9,6) CHECK (arrival_longitude BETWEEN -180 AND 180),
  arrival_verified_at timestamptz,
  address text CHECK (address IS NULL OR length(btrim(address)) > 0),
  source_checked_on date,
  verified_at timestamptz,
  FOREIGN KEY (place_id, id) REFERENCES place_revisions(place_id, id) ON DELETE CASCADE,
  CHECK ((arrival_latitude IS NULL) = (arrival_longitude IS NULL)),
  CHECK (arrival_verified_at IS NULL OR arrival_latitude IS NOT NULL),
  CHECK (kind = 'attraction' OR admission_mode IS NULL)
);
CREATE INDEX place_payloads_business ON place_revision_payloads(business_id);
CREATE INDEX place_payloads_category ON place_revision_payloads(category_id, place_id);

CREATE TABLE place_translations (
  place_revision_id uuid NOT NULL REFERENCES place_revision_payloads(id) ON DELETE CASCADE,
  locale text NOT NULL REFERENCES locales(code) ON DELETE RESTRICT,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  description text CHECK (description IS NULL OR length(btrim(description)) > 0),
  visit_notes text CHECK (visit_notes IS NULL OR length(btrim(visit_notes)) > 0),
  access_text text CHECK (access_text IS NULL OR length(btrim(access_text)) > 0),
  hours_text text CHECK (hours_text IS NULL OR length(btrim(hours_text)) > 0),
  admission_text text CHECK (admission_text IS NULL OR length(btrim(admission_text)) > 0),
  PRIMARY KEY (place_revision_id, locale)
);

CREATE TABLE place_contacts (
  place_revision_id uuid NOT NULL REFERENCES place_revision_payloads(id) ON DELETE CASCADE,
  id text NOT NULL CHECK (id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  channel text NOT NULL CHECK (channel IN ('phone', 'whatsapp')),
  number text NOT NULL CHECK (number ~ '^\+[1-9][0-9]{6,14}$'),
  display_order integer NOT NULL CHECK (display_order >= 0),
  PRIMARY KEY (place_revision_id, id)
);

CREATE TABLE media_assets (
  id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE media_asset_payloads (
  id uuid PRIMARY KEY REFERENCES media_assets(id) ON DELETE CASCADE,
  storage_key text NOT NULL CHECK (length(btrim(storage_key)) > 0),
  width integer NOT NULL CHECK (width > 0),
  height integer NOT NULL CHECK (height > 0),
  credit text NOT NULL CHECK (length(btrim(credit)) > 0),
  source_url text,
  license_url text,
  rights_status text NOT NULL DEFAULT 'pending' CHECK (rights_status IN ('pending', 'approved', 'rejected')),
  rights_evidence_ref text,
  rights_checked_at timestamptz,
  CHECK (rights_status <> 'approved' OR
    (rights_checked_at IS NOT NULL AND rights_evidence_ref IS NOT NULL AND length(btrim(rights_evidence_ref)) > 0))
);

CREATE TABLE place_media (
  place_revision_id uuid NOT NULL REFERENCES place_revision_payloads(id) ON DELETE CASCADE,
  media_id uuid NOT NULL REFERENCES media_assets(id) ON DELETE RESTRICT,
  display_order integer NOT NULL CHECK (display_order >= 0),
  is_primary boolean NOT NULL DEFAULT false,
  PRIMARY KEY (place_revision_id, media_id)
);
CREATE UNIQUE INDEX place_media_one_primary ON place_media(place_revision_id) WHERE is_primary;
CREATE INDEX place_media_asset ON place_media(media_id);

-- Alt text is editorial content belonging to the reviewed place snapshot.
CREATE TABLE place_media_translations (
  place_revision_id uuid NOT NULL,
  media_id uuid NOT NULL,
  locale text NOT NULL REFERENCES locales(code) ON DELETE RESTRICT,
  alt_text text NOT NULL CHECK (length(btrim(alt_text)) > 0),
  PRIMARY KEY (place_revision_id, media_id, locale),
  FOREIGN KEY (place_revision_id, media_id) REFERENCES place_media(place_revision_id, media_id) ON DELETE CASCADE
);

CREATE TABLE sources (
  id uuid PRIMARY KEY
);

CREATE TABLE source_payloads (
  id uuid PRIMARY KEY REFERENCES sources(id) ON DELETE CASCADE,
  url text NOT NULL CHECK (length(btrim(url)) > 0),
  title text NOT NULL CHECK (length(btrim(title)) > 0)
);

CREATE TABLE place_sources (
  place_revision_id uuid NOT NULL REFERENCES place_revision_payloads(id) ON DELETE CASCADE,
  source_id uuid NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  checked_on date,
  display_order integer NOT NULL DEFAULT 0 CHECK (display_order >= 0),
  PRIMARY KEY (place_revision_id, source_id)
);
CREATE INDEX place_sources_source ON place_sources(source_id);

-- A restaurant menu is accessible structured text, not only an uploaded image.
CREATE TABLE menu_sections (
  place_revision_id uuid NOT NULL REFERENCES place_revision_payloads(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  display_order integer NOT NULL DEFAULT 0 CHECK (display_order >= 0),
  PRIMARY KEY (place_revision_id, id)
);

CREATE TABLE menu_section_translations (
  place_revision_id uuid NOT NULL,
  section_id uuid NOT NULL,
  locale text NOT NULL REFERENCES locales(code) ON DELETE RESTRICT,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  PRIMARY KEY (place_revision_id, section_id, locale),
  FOREIGN KEY (place_revision_id, section_id) REFERENCES menu_sections(place_revision_id, id) ON DELETE CASCADE
);

-- Named price subjects include room types and menu dishes; not bookable stock.
CREATE TABLE price_items (
  id uuid NOT NULL,
  place_revision_id uuid NOT NULL REFERENCES place_revision_payloads(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('admission', 'room', 'dish', 'other')),
  menu_section_id uuid,
  is_featured boolean NOT NULL DEFAULT false,
  guests integer CHECK (guests > 0),
  display_order integer NOT NULL DEFAULT 0 CHECK (display_order >= 0),
  PRIMARY KEY (place_revision_id, id),
  FOREIGN KEY (place_revision_id, menu_section_id) REFERENCES menu_sections(place_revision_id, id) ON DELETE CASCADE,
  CHECK ((kind = 'dish') = (menu_section_id IS NOT NULL)),
  CHECK (kind = 'dish' OR NOT is_featured),
  CHECK (guests IS NULL OR kind = 'room')
);
CREATE INDEX price_items_place ON price_items(place_revision_id, display_order, id);

CREATE TABLE price_item_translations (
  place_revision_id uuid NOT NULL,
  item_id uuid NOT NULL,
  locale text NOT NULL REFERENCES locales(code) ON DELETE RESTRICT,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  features_text text CHECK (features_text IS NULL OR length(btrim(features_text)) > 0),
  PRIMARY KEY (place_revision_id, item_id, locale),
  FOREIGN KEY (place_revision_id, item_id) REFERENCES price_items(place_revision_id, id) ON DELETE CASCADE
);

CREATE TABLE price_quotes (
  id uuid NOT NULL,
  place_revision_id uuid NOT NULL,
  item_id uuid NOT NULL,
  audience_code text NOT NULL CHECK (length(btrim(audience_code)) > 0),
  price_kind text NOT NULL CHECK (price_kind IN ('exact', 'from', 'range', 'on_request', 'unknown')),
  amount_min numeric(12,2) CHECK (amount_min BETWEEN 0 AND 9999999999.99),
  amount_max numeric(12,2) CHECK (amount_max BETWEEN 0 AND 9999999999.99),
  currency_code text CHECK (currency_code IN ('PEN', 'USD')),
  charging_unit text NOT NULL CHECK (charging_unit IN ('person', 'night', 'room_night', 'visit', 'dish', 'other')),
  valid_from date,
  valid_until date,
  checked_on date,
  source_id uuid REFERENCES sources(id) ON DELETE RESTRICT,
  display_order integer NOT NULL DEFAULT 0 CHECK (display_order >= 0),
  PRIMARY KEY (place_revision_id, id),
  FOREIGN KEY (place_revision_id, item_id) REFERENCES price_items(place_revision_id, id) ON DELETE CASCADE,
  CHECK (valid_from IS NULL OR valid_until IS NULL OR valid_until >= valid_from),
  CHECK (
    (price_kind IN ('exact', 'from') AND amount_min IS NOT NULL AND amount_max IS NULL AND currency_code IS NOT NULL) OR
    (price_kind = 'range' AND amount_min IS NOT NULL AND amount_max IS NOT NULL AND amount_max >= amount_min AND currency_code IS NOT NULL) OR
    (price_kind IN ('on_request', 'unknown') AND amount_min IS NULL AND amount_max IS NULL AND currency_code IS NULL)
  )
);
CREATE INDEX price_quotes_item ON price_quotes(place_revision_id, item_id, display_order, id);
CREATE INDEX price_quotes_source ON price_quotes(source_id);

CREATE TABLE price_quote_translations (
  place_revision_id uuid NOT NULL,
  quote_id uuid NOT NULL,
  locale text NOT NULL REFERENCES locales(code) ON DELETE RESTRICT,
  audience_label text NOT NULL CHECK (length(btrim(audience_label)) > 0),
  note text CHECK (note IS NULL OR length(btrim(note)) > 0),
  PRIMARY KEY (place_revision_id, quote_id, locale),
  FOREIGN KEY (place_revision_id, quote_id) REFERENCES price_quotes(place_revision_id, id) ON DELETE CASCADE
);

CREATE TABLE lodging_details (
  place_revision_id uuid PRIMARY KEY REFERENCES place_revision_payloads(id) ON DELETE CASCADE,
  booking_url text
);

CREATE TABLE lodging_translations (
  place_revision_id uuid NOT NULL REFERENCES lodging_details(place_revision_id) ON DELETE CASCADE,
  locale text NOT NULL REFERENCES locales(code) ON DELETE RESTRICT,
  stay_note text NOT NULL CHECK (length(btrim(stay_note)) > 0),
  PRIMARY KEY (place_revision_id, locale)
);

CREATE TABLE place_features (
  id uuid NOT NULL,
  place_revision_id uuid NOT NULL REFERENCES place_revision_payloads(id) ON DELETE CASCADE,
  display_order integer NOT NULL DEFAULT 0 CHECK (display_order >= 0),
  PRIMARY KEY (place_revision_id, id)
);
CREATE INDEX place_features_place ON place_features(place_revision_id, display_order, id);

CREATE TABLE place_feature_translations (
  place_revision_id uuid NOT NULL,
  feature_id uuid NOT NULL,
  locale text NOT NULL REFERENCES locales(code) ON DELETE RESTRICT,
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  PRIMARY KEY (place_revision_id, feature_id, locale),
  FOREIGN KEY (place_revision_id, feature_id) REFERENCES place_features(place_revision_id, id) ON DELETE CASCADE
);

CREATE TABLE catalog_state (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  revision bigint NOT NULL DEFAULT 0 CHECK (revision >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO catalog_state(singleton) VALUES (true);

CREATE TABLE audit_events (
  id uuid PRIMARY KEY,
  actor_id uuid REFERENCES accounts(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN ('catalog.import', 'account.bootstrap', 'account.change',
    'catalog.edit', 'review.decision', 'report.create', 'report.review', 'content.redact')),
  resource_type text NOT NULL CHECK (resource_type IN ('account', 'business', 'place', 'category',
    'request', 'media', 'source', 'report', 'removal')),
  resource_id uuid NOT NULL,
  change_request_id uuid REFERENCES change_requests(id) ON DELETE RESTRICT,
  catalog_revision bigint CHECK (catalog_revision >= 0),
  resource_version bigint CHECK (resource_version > 0),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  CHECK (actor_id IS NOT NULL OR action IN ('catalog.import', 'account.bootstrap')),
  CHECK (action <> 'review.decision' OR
    (change_request_id IS NOT NULL AND catalog_revision IS NOT NULL AND resource_version IS NOT NULL))
);
CREATE INDEX audit_events_resource ON audit_events(resource_type, resource_id, occurred_at);
CREATE INDEX audit_events_actor ON audit_events(actor_id, occurred_at);
CREATE UNIQUE INDEX audit_events_one_decision ON audit_events(change_request_id)
  WHERE action = 'review.decision';

CREATE TABLE owner_price_reports (
  id uuid PRIMARY KEY,
  owner_account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  place_id uuid NOT NULL REFERENCES places(id) ON DELETE RESTRICT,
  base_revision_id uuid NOT NULL,
  base_head_version bigint NOT NULL CHECK (base_head_version > 0),
  status_code text NOT NULL CHECK (status_code IN ('changed', 'unchanged')),
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'closed')),
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  followup_request_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (place_id, base_revision_id) REFERENCES place_revisions(place_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (followup_request_id, place_id) REFERENCES place_revisions(change_request_id, place_id) ON DELETE RESTRICT
);
CREATE INDEX owner_price_reports_queue ON owner_price_reports(state, created_at, id);
CREATE INDEX owner_price_reports_owner ON owner_price_reports(owner_account_id, created_at, id);

CREATE TABLE price_report_reviews (
  id uuid PRIMARY KEY,
  report_id uuid NOT NULL REFERENCES owner_price_reports(id) ON DELETE RESTRICT,
  actor_id uuid NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  expected_report_version bigint NOT NULL CHECK (expected_report_version > 0),
  outcome text NOT NULL CHECK (outcome IN ('acknowledged', 'proposal_created', 'dismissed')),
  followup_request_id uuid REFERENCES change_requests(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (report_id, expected_report_version),
  CHECK ((outcome = 'proposal_created') = (followup_request_id IS NOT NULL))
);
CREATE INDEX price_report_reviews_report ON price_report_reviews(report_id, id);

-- Opaque typed selectors, not values or arbitrary SQL identifiers. Cross-kind
-- target existence and complete copy coverage are application validation duties.
CREATE TABLE removal_targets (
  operation_id uuid NOT NULL REFERENCES removal_operations(id) ON DELETE RESTRICT,
  resource_kind text NOT NULL CHECK (resource_kind IN ('place', 'category', 'business', 'media', 'source', 'request')),
  resource_id uuid NOT NULL,
  revision_id uuid NOT NULL,
  field_code text NOT NULL CHECK (field_code IN ('all_content', 'name', 'contact', 'price', 'menu', 'media', 'source', 'public_id', 'review_note')),
  PRIMARY KEY (operation_id, resource_kind, resource_id, revision_id, field_code)
);

-- Transient operational locators are outside retained audit. The cleanup worker
-- deletes each locator after its backend acknowledges deletion. No runtime grants yet.
CREATE TABLE cleanup_locators (
  object_id uuid PRIMARY KEY,
  backend_kind text NOT NULL CHECK (backend_kind IN ('media', 'cache')),
  private_locator text NOT NULL CHECK (length(btrim(private_locator)) > 0)
);
CREATE TABLE cleanup_tasks (
  id uuid PRIMARY KEY,
  operation_id uuid NOT NULL REFERENCES removal_operations(id) ON DELETE RESTRICT,
  object_id uuid NOT NULL,
  backend_kind text NOT NULL CHECK (backend_kind IN ('media', 'cache')),
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'complete', 'failed')),
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE (operation_id, backend_kind, object_id),
  CHECK ((state = 'complete') = (completed_at IS NOT NULL))
);
CREATE INDEX cleanup_tasks_queue ON cleanup_tasks(state, next_attempt_at, id);

CREATE TABLE metric_routes (
  id uuid PRIMARY KEY,
  route_kind text NOT NULL CHECK (route_kind IN ('discovery', 'place', 'removed_place')),
  place_id uuid REFERENCES places(id) ON DELETE RESTRICT,
  CHECK ((route_kind = 'place') = (place_id IS NOT NULL))
);
CREATE UNIQUE INDEX metric_routes_place ON metric_routes(place_id) WHERE route_kind = 'place';
CREATE UNIQUE INDEX metric_routes_special ON metric_routes(route_kind) WHERE route_kind <> 'place';
CREATE TABLE daily_page_views (
  route_id uuid NOT NULL REFERENCES metric_routes(id) ON DELETE RESTRICT,
  utc_date date NOT NULL,
  view_count bigint NOT NULL DEFAULT 0 CHECK (view_count >= 0),
  PRIMARY KEY (route_id, utc_date)
);
CREATE INDEX daily_page_views_day ON daily_page_views(utc_date, route_id);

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

CREATE SCHEMA tingo_review;
REVOKE ALL ON SCHEMA tingo_review FROM PUBLIC;

-- Account administration shares this advisory lock. Lock every affected account
-- before session_context; no operation acquires it after locking a request.
CREATE FUNCTION tingo_review.actor(digest text, owners uuid[], reviewer boolean, fresh boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE context record; moment timestamptz;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);
  PERFORM a.id FROM public.accounts a WHERE a.id = ANY(owners) OR
    a.id = (SELECT s.account_id FROM public.sessions s WHERE s.token_digest = digest)
    ORDER BY a.id FOR UPDATE;
  SELECT * INTO context FROM tingo_identity.session_context(digest, true);
  IF NOT FOUND THEN RAISE EXCEPTION 'session_required'; END IF;
  IF context.restricted THEN RAISE EXCEPTION 'password_change_required'; END IF;
  IF context.role_code NOT IN ('administrator','operator') OR
    (reviewer AND context.role_code <> 'administrator') THEN RAISE EXCEPTION 'forbidden'; END IF;
  moment := clock_timestamp();
  IF fresh AND (context.reauthenticated_at > moment OR
      context.reauthenticated_at <= moment - interval '15 minutes') THEN RAISE EXCEPTION 'reauthentication_required'; END IF;
  RETURN context.account_id;
END $$;

CREATE FUNCTION tingo_review.lock_request(request_id uuid, actor_id uuid)
RETURNS public.change_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE request public.change_requests%ROWTYPE;
BEGIN
  SELECT * INTO request FROM public.change_requests r WHERE r.id = request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  IF request.author_id <> actor_id AND NOT EXISTS (SELECT 1 FROM public.accounts a
      WHERE a.id = actor_id AND a.role_code = 'administrator') THEN RAISE EXCEPTION 'forbidden'; END IF;
  -- Never approve content with an ownership-only validator.
  IF EXISTS (SELECT 1 FROM public.place_revisions r WHERE r.change_request_id = request_id) OR
     EXISTS (SELECT 1 FROM public.category_revisions r WHERE r.change_request_id = request_id) THEN
    RAISE EXCEPTION 'unsupported_request';
  END IF;
  RETURN request;
END $$;

CREATE FUNCTION tingo_review.projection(request_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
  SELECT jsonb_build_object('id',r.id,'authorId',r.author_id,'state',r.state,'version',r.version::text,
    'submittedVersion',r.submitted_version::text,'submittedBy',r.submitted_by,'decidedBy',r.decided_by,
    'rejectionReason',r.rejection_reason_code,'blockedByRemovalId',r.blocked_by_removal_id,
    'createdAt',r.created_at,'updatedAt',r.updated_at,'submittedAt',r.submitted_at,'decidedAt',r.decided_at,
    'decisionCatalogRevision',(SELECT a.catalog_revision::text FROM public.audit_events a
      WHERE a.change_request_id=r.id AND a.action='review.decision'),
    'members',coalesce((SELECT jsonb_agg(jsonb_build_object('revisionId',m.id,'businessId',m.business_id,
      'baseBusinessVersion',m.base_business_version::text,'ownerAccountId',m.owner_account_id,
      'businessName',p.name,'currentBusinessVersion',b.version::text,'currentOwnerAccountId',o.account_id)
      ORDER BY m.business_id) FROM public.business_ownership_revisions m
      JOIN public.businesses b ON b.id=m.business_id
      LEFT JOIN public.business_payloads p ON p.business_id=b.id
      LEFT JOIN public.business_owners o ON o.business_id=b.id
      WHERE m.change_request_id=r.id),'[]'::jsonb))
  FROM public.change_requests r WHERE r.id=request_id
$$;

CREATE FUNCTION tingo_review.create_business(digest text, business_id uuid, business_name text, audit_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor_id uuid;
BEGIN
  actor_id := tingo_review.actor(digest,ARRAY[]::uuid[],false,true);
  IF business_id IS NULL OR audit_id IS NULL OR business_name IS NULL OR business_name <> btrim(business_name) OR
     length(business_name) NOT BETWEEN 1 AND 200 OR business_name ~ '[[:cntrl:]]' THEN RAISE EXCEPTION 'invalid_input'; END IF;
  INSERT INTO public.businesses(id) VALUES(business_id);
  INSERT INTO public.business_payloads(business_id,name) VALUES(business_id,business_name);
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,resource_version)
    VALUES(audit_id,actor_id,'catalog.edit','business',business_id,1);
  RETURN jsonb_build_object('id',business_id,'version','1','name',business_name);
END $$;

CREATE FUNCTION tingo_review.create_request(digest text, request_id uuid, audit_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor_id uuid;
BEGIN
  actor_id := tingo_review.actor(digest,ARRAY[]::uuid[],false,false);
  IF request_id IS NULL OR audit_id IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  INSERT INTO public.change_requests(id,author_id) VALUES(request_id,actor_id);
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,change_request_id,resource_version)
    VALUES(audit_id,actor_id,'catalog.edit','request',request_id,request_id,1);
  RETURN tingo_review.projection(request_id);
END $$;

CREATE FUNCTION tingo_review.read_request(digest text, request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor_id uuid;
BEGIN
  actor_id := tingo_review.actor(digest,ARRAY[]::uuid[],false,false);
  IF request_id IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  PERFORM tingo_review.lock_request(request_id,actor_id);
  RETURN tingo_review.projection(request_id);
END $$;

-- Transport JSON is immediately normalized into typed relational revisions.
-- No client-supplied SQL identifiers or generic stored review blob.
CREATE FUNCTION tingo_review.save_ownership(digest text, request_id uuid, expected_version bigint, members jsonb, audit_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor_id uuid; request public.change_requests%ROWTYPE; owners uuid[];
BEGIN
  IF request_id IS NULL OR audit_id IS NULL OR expected_version IS NULL OR expected_version < 1 OR
     members IS NULL OR jsonb_typeof(members) <> 'array' THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF jsonb_array_length(members) > 100 THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(members) m WHERE jsonb_typeof(m)<>'object' OR
      NOT (m ?& ARRAY['revisionId','businessId','baseBusinessVersion','ownerAccountId']) OR
      (m - ARRAY['revisionId','businessId','baseBusinessVersion','ownerAccountId']) <> '{}'::jsonb OR
      jsonb_typeof(m->'revisionId') <> 'string' OR jsonb_typeof(m->'businessId') <> 'string' OR
      jsonb_typeof(m->'baseBusinessVersion') <> 'string' OR
      m->>'revisionId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' OR
      m->>'businessId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' OR
      m->>'baseBusinessVersion' !~ '^[1-9][0-9]{0,18}$' OR
      (jsonb_typeof(m->'ownerAccountId') <> 'null' AND (jsonb_typeof(m->'ownerAccountId') <> 'string' OR
       m->>'ownerAccountId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))) THEN
    RAISE EXCEPTION 'invalid_input';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(members) m WHERE (m->>'baseBusinessVersion')::numeric > 9223372036854775807) OR
     (SELECT count(*) <> count(DISTINCT (m->>'businessId')::uuid) OR count(*) <> count(DISTINCT (m->>'revisionId')::uuid)
       FROM jsonb_array_elements(members) m) THEN RAISE EXCEPTION 'invalid_input'; END IF;
  SELECT array_agg((m->>'ownerAccountId')::uuid) INTO owners FROM jsonb_array_elements(members) m;
  actor_id := tingo_review.actor(digest,owners,false,true);
  request := tingo_review.lock_request(request_id,actor_id);
  IF request.state <> 'draft' OR request.version <> expected_version THEN RAISE EXCEPTION 'conflict'; END IF;
  IF request.blocked_by_removal_id IS NOT NULL THEN RAISE EXCEPTION 'blocked_request'; END IF;
  PERFORM b.id FROM public.businesses b WHERE b.id IN
    (SELECT (m->>'businessId')::uuid FROM jsonb_array_elements(members) m) ORDER BY b.id FOR UPDATE;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(members) m LEFT JOIN public.businesses b
      ON b.id=(m->>'businessId')::uuid LEFT JOIN public.business_payloads p ON p.business_id=b.id
      WHERE b.id IS NULL OR p.business_id IS NULL) THEN RAISE EXCEPTION 'not_found'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(members) m JOIN public.businesses b ON b.id=(m->>'businessId')::uuid
      WHERE b.version <> (m->>'baseBusinessVersion')::bigint) THEN RAISE EXCEPTION 'stale_public_base'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(members) m LEFT JOIN public.accounts a ON a.id=(m->>'ownerAccountId')::uuid
      WHERE m->>'ownerAccountId' IS NOT NULL AND (a.id IS NULL OR a.role_code<>'business_owner' OR a.status<>'active')) THEN
    RAISE EXCEPTION 'invalid_owner';
  END IF;
  DELETE FROM public.business_ownership_revisions WHERE change_request_id=request_id;
  INSERT INTO public.business_ownership_revisions(id,business_id,change_request_id,base_business_version,owner_account_id)
    SELECT (m->>'revisionId')::uuid,(m->>'businessId')::uuid,request_id,(m->>'baseBusinessVersion')::bigint,
      (m->>'ownerAccountId')::uuid FROM jsonb_array_elements(members) m;
  UPDATE public.change_requests SET version=version+1,updated_at=clock_timestamp() WHERE id=request_id;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,change_request_id,resource_version)
    VALUES(audit_id,actor_id,'catalog.edit','request',request_id,request_id,request.version+1);
  RETURN tingo_review.projection(request_id);
END $$;

-- Called only with the global advisory lock and affected accounts already locked.
CREATE FUNCTION tingo_review.validate_ownership(request_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.business_ownership_revisions m WHERE m.change_request_id=request_id) THEN
    RAISE EXCEPTION 'empty_request'; END IF;
  PERFORM b.id FROM public.businesses b JOIN public.business_ownership_revisions m ON m.business_id=b.id
    WHERE m.change_request_id=request_id ORDER BY b.id FOR UPDATE OF b;
  IF EXISTS (SELECT 1 FROM public.business_ownership_revisions m JOIN public.businesses b ON b.id=m.business_id
      WHERE m.change_request_id=request_id AND b.version<>m.base_business_version) THEN RAISE EXCEPTION 'stale_public_base'; END IF;
  IF EXISTS (SELECT 1 FROM public.business_ownership_revisions m LEFT JOIN public.business_payloads p ON p.business_id=m.business_id
      WHERE m.change_request_id=request_id AND p.business_id IS NULL) THEN RAISE EXCEPTION 'blocked_request'; END IF;
  IF EXISTS (SELECT 1 FROM public.business_ownership_revisions m LEFT JOIN public.accounts a ON a.id=m.owner_account_id
      WHERE m.change_request_id=request_id AND m.owner_account_id IS NOT NULL AND
      (a.id IS NULL OR a.role_code<>'business_owner' OR a.status<>'active')) THEN RAISE EXCEPTION 'invalid_owner'; END IF;
END $$;

CREATE FUNCTION tingo_review.submit_ownership(digest text, request_id uuid, expected_version bigint, audit_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor_id uuid; request public.change_requests%ROWTYPE; owners uuid[];
BEGIN
  -- Lock before reading membership, so a concurrent save cannot change account set.
  PERFORM pg_advisory_xact_lock(846207,1);
  SELECT array_agg(m.owner_account_id) INTO owners FROM public.business_ownership_revisions m WHERE m.change_request_id=request_id;
  actor_id := tingo_review.actor(digest,owners,false,true);
  IF request_id IS NULL OR audit_id IS NULL OR expected_version IS NULL OR expected_version < 1 THEN RAISE EXCEPTION 'invalid_input'; END IF;
  request := tingo_review.lock_request(request_id,actor_id);
  IF request.state <> 'draft' OR request.version <> expected_version THEN RAISE EXCEPTION 'conflict'; END IF;
  IF request.blocked_by_removal_id IS NOT NULL THEN RAISE EXCEPTION 'blocked_request'; END IF;
  PERFORM tingo_review.validate_ownership(request_id);
  UPDATE public.change_requests SET state='submitted',version=version+1,submitted_version=version+1,
    submitted_by=actor_id,submitted_at=clock_timestamp(),updated_at=clock_timestamp() WHERE id=request_id;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,change_request_id,resource_version)
    VALUES(audit_id,actor_id,'catalog.edit','request',request_id,request_id,request.version+1);
  RETURN tingo_review.projection(request_id);
END $$;

CREATE FUNCTION tingo_review.decide_ownership(digest text, request_id uuid, reviewed_version bigint,
  decision text, reason text, audit_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor_id uuid; request public.change_requests%ROWTYPE; owners uuid[]; revision bigint; moment timestamptz;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);
  SELECT array_agg(m.owner_account_id) INTO owners FROM public.business_ownership_revisions m WHERE m.change_request_id=request_id;
  actor_id := tingo_review.actor(digest,owners,true,true);
  IF request_id IS NULL OR audit_id IS NULL OR reviewed_version IS NULL OR reviewed_version < 1 OR
    decision IS NULL OR decision NOT IN ('approved','rejected') OR
    (decision='approved' AND reason IS NOT NULL) OR
    (decision='rejected' AND (reason IS NULL OR reason NOT IN ('content_invalid','source_missing','conflict','other'))) THEN
    RAISE EXCEPTION 'invalid_input'; END IF;
  IF decision='approved' THEN PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE; END IF;
  request := tingo_review.lock_request(request_id,actor_id);
  IF request.submitted_version IS DISTINCT FROM reviewed_version THEN RAISE EXCEPTION 'conflict'; END IF;
  IF request.state IN ('approved','rejected') THEN
    IF request.state=decision AND request.rejection_reason_code IS NOT DISTINCT FROM reason THEN
      RETURN tingo_review.projection(request_id);
    END IF;
    RAISE EXCEPTION 'conflict';
  END IF;
  IF request.state<>'submitted' OR request.version<>reviewed_version THEN RAISE EXCEPTION 'conflict'; END IF;
  IF decision='approved' THEN
    IF request.blocked_by_removal_id IS NOT NULL THEN RAISE EXCEPTION 'blocked_request'; END IF;
    PERFORM tingo_review.validate_ownership(request_id);
    moment := clock_timestamp();
    DELETE FROM public.business_owners o USING public.business_ownership_revisions m
      WHERE m.change_request_id=request_id AND o.business_id=m.business_id;
    INSERT INTO public.business_owners(business_id,account_id,assigned_by,approved_by,assignment_revision_id,assigned_at)
      SELECT m.business_id,m.owner_account_id,request.submitted_by,actor_id,m.id,moment
      FROM public.business_ownership_revisions m WHERE m.change_request_id=request_id AND m.owner_account_id IS NOT NULL;
    UPDATE public.businesses b SET version=version+1,updated_at=moment FROM public.business_ownership_revisions m
      WHERE m.change_request_id=request_id AND b.id=m.business_id;
    UPDATE public.catalog_state SET revision=catalog_state.revision+1,updated_at=moment WHERE singleton;
  END IF;
  SELECT c.revision INTO revision FROM public.catalog_state c WHERE singleton;
  UPDATE public.change_requests SET state=decision,version=version+1,decided_by=actor_id,
    decided_at=clock_timestamp(),rejection_reason_code=reason,updated_at=clock_timestamp() WHERE id=request_id;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,change_request_id,catalog_revision,resource_version)
    VALUES(audit_id,actor_id,'review.decision','request',request_id,request_id,revision,request.version+1);
  RETURN tingo_review.projection(request_id);
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tingo_review FROM PUBLIC;

-- Existing trigger bodies relied on caller search_path. Keep protection active
-- when invoked by the new fixed-search-path security-definer transactions.
CREATE OR REPLACE FUNCTION public.guard_revision_payload() RETURNS trigger LANGUAGE plpgsql
SET search_path=pg_catalog,pg_temp AS $$
DECLARE erased timestamptz;
BEGIN
  IF TG_TABLE_NAME='place_revision_payloads' THEN
    SELECT redacted_at INTO erased FROM public.place_revisions WHERE id=NEW.id FOR UPDATE;
  ELSE
    SELECT redacted_at INTO erased FROM public.category_revisions WHERE id=NEW.id FOR UPDATE;
  END IF;
  IF erased IS NOT NULL THEN RAISE EXCEPTION 'Redacted revision cannot receive a payload' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.guard_revision_redaction() RETURNS trigger LANGUAGE plpgsql
SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  IF OLD.redacted_at IS NOT NULL AND (NEW.redacted_at IS DISTINCT FROM OLD.redacted_at OR NEW.removal_operation_id IS DISTINCT FROM OLD.removal_operation_id) THEN
    RAISE EXCEPTION 'Redaction marker is irreversible' USING ERRCODE='23514'; END IF;
  IF NEW.redacted_at IS NOT NULL THEN
    IF TG_TABLE_NAME='place_revisions' THEN
      IF EXISTS(SELECT 1 FROM public.place_revision_payloads WHERE id=NEW.id) THEN RAISE EXCEPTION 'Delete revision payload before redaction' USING ERRCODE='23514'; END IF;
    ELSE
      IF EXISTS(SELECT 1 FROM public.category_revision_payloads WHERE id=NEW.id) THEN RAISE EXCEPTION 'Delete revision payload before redaction' USING ERRCODE='23514'; END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TABLE tingo_review.logical_ids (
  kind text NOT NULL CHECK (kind IN ('menu_sections','price_items','price_quotes','place_features')),
  id uuid NOT NULL,
  place_id uuid NOT NULL REFERENCES public.places(id) ON DELETE RESTRICT,
  PRIMARY KEY(kind,id)
);

-- Preserve lineage of any pre-service snapshots too. A legacy cross-place
-- collision refuses migration rather than silently adopting one identity.
DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['menu_sections','price_items','price_quotes','place_features'] LOOP
    EXECUTE format('INSERT INTO tingo_review.logical_ids(kind,id,place_id) SELECT DISTINCT $1,c.id,r.place_id FROM public.%I c JOIN public.place_revisions r ON r.id=c.place_revision_id',table_name)
      USING table_name;
  END LOOP;
END $$;

CREATE FUNCTION tingo_review.content_lock(request_id uuid, actor_id uuid)
RETURNS public.change_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE request public.change_requests%ROWTYPE;
BEGIN
  SELECT * INTO request FROM public.change_requests r WHERE r.id=request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  IF request.author_id<>actor_id AND NOT EXISTS (SELECT 1 FROM public.accounts a WHERE a.id=actor_id AND a.role_code='administrator') THEN
    RAISE EXCEPTION 'forbidden'; END IF;
  RETURN request;
END $$;

-- Internal table names are fixed by callers, never accepted as runtime arguments.
CREATE FUNCTION tingo_review.check_fields(table_name text, value jsonb, excluded text[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  IF value IS NULL OR jsonb_typeof(value)<>'object' THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_object_keys(value) k WHERE k=ANY(excluded) OR NOT EXISTS
    (SELECT 1 FROM pg_attribute a WHERE a.attrelid=to_regclass('public.'||table_name) AND a.attname=k AND a.attnum>0 AND NOT a.attisdropped)) THEN
    RAISE EXCEPTION 'invalid_input'; END IF;
  -- jsonb_populate_record otherwise coerces arrays/objects/booleans into text.
  -- Require the transport type instead of accepting a silently changed value.
  IF EXISTS(SELECT 1 FROM jsonb_each(value) field JOIN pg_attribute a
    ON a.attrelid=to_regclass('public.'||table_name) AND a.attname=field.key AND a.attnum>0
    WHERE jsonb_typeof(field.value)<>'null' AND (
      jsonb_typeof(field.value)<>CASE
        WHEN a.attname IN ('amount_min','amount_max') THEN 'string'
        WHEN a.atttypid='bool'::regtype THEN 'boolean'
        WHEN a.atttypid IN ('int2'::regtype,'int4'::regtype,'int8'::regtype,'numeric'::regtype,'float4'::regtype,'float8'::regtype) THEN 'number'
        ELSE 'string' END OR
      (jsonb_typeof(field.value)='string' AND length(field.value#>>'{}')>10000))) THEN RAISE EXCEPTION 'invalid_input'; END IF;
END $$;

CREATE FUNCTION tingo_review.place_snapshot(revision_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb; children jsonb; table_name text;
BEGIN
  SELECT to_jsonb(p)-ARRAY['id','place_id'] INTO result FROM public.place_revision_payloads p WHERE p.id=revision_id;
  IF result IS NULL THEN RETURN NULL; END IF;
  result:=jsonb_build_object('root',result);
  FOREACH table_name IN ARRAY ARRAY['place_translations','place_contacts','place_media','place_media_translations',
    'place_sources','menu_sections','menu_section_translations','price_items','price_item_translations',
    'price_quotes','price_quote_translations','lodging_details','lodging_translations','place_features','place_feature_translations'] LOOP
    IF table_name='price_quotes' THEN
      SELECT coalesce(jsonb_agg((to_jsonb(q)-'place_revision_id')||jsonb_build_object('amount_min',q.amount_min::text,'amount_max',q.amount_max::text) ORDER BY q.id),'[]'::jsonb)
        INTO children FROM public.price_quotes q WHERE q.place_revision_id=revision_id;
    ELSE
      EXECUTE format('SELECT coalesce(jsonb_agg(v ORDER BY v::text),''[]''::jsonb) FROM (SELECT to_jsonb(t)-''place_revision_id'' AS v FROM public.%I t WHERE place_revision_id=$1) rows',table_name)
        INTO children USING revision_id;
    END IF;
    result:=result||jsonb_build_object(table_name,children);
  END LOOP;
  RETURN result;
END $$;

CREATE FUNCTION tingo_review.category_snapshot(revision_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT jsonb_build_object('icon_key',p.icon_key,'translations',coalesce((SELECT jsonb_agg(
    jsonb_build_object('locale',t.locale,'name',t.name) ORDER BY t.locale) FROM public.category_translations t
    WHERE t.category_revision_id=p.id),'[]'::jsonb)) FROM public.category_revision_payloads p WHERE p.id=revision_id
$$;

CREATE FUNCTION tingo_review.content_projection(request_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT tingo_review.projection(request_id)||jsonb_build_object(
    'categories',coalesce((SELECT jsonb_agg(jsonb_build_object('entityId',r.category_id,'revisionId',r.id,
      'publicId',ids.public_id,'baseHeadVersion',r.base_head_version::text,'currentHeadVersion',c.head_version::text,
      'action',r.action,'redacted',r.redacted_at IS NOT NULL,'snapshot',tingo_review.category_snapshot(r.id)) ORDER BY r.category_id)
      FROM public.category_revisions r JOIN public.categories c ON c.id=r.category_id
      LEFT JOIN public.category_public_ids ids ON ids.category_id=c.id WHERE r.change_request_id=request_id),'[]'::jsonb),
    'places',coalesce((SELECT jsonb_agg(jsonb_build_object('entityId',r.place_id,'revisionId',r.id,
      'publicId',ids.public_id,'baseHeadVersion',r.base_head_version::text,'currentHeadVersion',p.head_version::text,
      'action',r.action,'redacted',r.redacted_at IS NOT NULL,'snapshot',tingo_review.place_snapshot(r.id)) ORDER BY r.place_id)
      FROM public.place_revisions r JOIN public.places p ON p.id=r.place_id
      LEFT JOIN public.place_public_ids ids ON ids.place_id=p.id WHERE r.change_request_id=request_id),'[]'::jsonb))
$$;

CREATE FUNCTION tingo_review.read_content(digest text, request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor_id uuid;
BEGIN
  actor_id:=tingo_review.actor(digest,ARRAY[]::uuid[],false,false);
  IF request_id IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  PERFORM tingo_review.content_lock(request_id,actor_id);
  RETURN tingo_review.content_projection(request_id);
END $$;

CREATE FUNCTION tingo_review.write_place(revision_id uuid, place_id uuid, snapshot jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE table_name text; rows jsonb; child jsonb; logical_id uuid; root jsonb; collision boolean;
BEGIN
  IF snapshot IS NULL OR jsonb_typeof(snapshot)<>'object' OR NOT snapshot ? 'root' OR EXISTS (
    SELECT 1 FROM jsonb_object_keys(snapshot) k WHERE k<>ALL(ARRAY['root','place_translations','place_contacts','place_media','place_media_translations',
      'place_sources','menu_sections','menu_section_translations','price_items','price_item_translations','price_quotes',
      'price_quote_translations','lodging_details','lodging_translations','place_features','place_feature_translations'])) THEN RAISE EXCEPTION 'invalid_input'; END IF;
  root:=snapshot->'root';
  PERFORM tingo_review.check_fields('place_revision_payloads',root,ARRAY['id','place_id']);
  IF jsonb_typeof(root->'latitude') IS DISTINCT FROM 'number' OR jsonb_typeof(root->'longitude') IS DISTINCT FROM 'number' OR
     (root->>'latitude')::numeric<>round((root->>'latitude')::numeric,6) OR
     (root->>'longitude')::numeric<>round((root->>'longitude')::numeric,6) OR
     ((root->>'arrival_latitude') IS NOT NULL AND (root->>'arrival_latitude')::numeric<>round((root->>'arrival_latitude')::numeric,6)) OR
     ((root->>'arrival_longitude') IS NOT NULL AND (root->>'arrival_longitude')::numeric<>round((root->>'arrival_longitude')::numeric,6)) THEN RAISE EXCEPTION 'invalid_input'; END IF;
  INSERT INTO public.place_revision_payloads SELECT (jsonb_populate_record(NULL::public.place_revision_payloads,
    root||jsonb_build_object('id',revision_id,'place_id',place_id))).*;
  FOREACH table_name IN ARRAY ARRAY['place_translations','place_contacts','place_media','place_media_translations',
    'place_sources','menu_sections','menu_section_translations','price_items','price_item_translations',
    'price_quotes','price_quote_translations','lodging_details','lodging_translations','place_features','place_feature_translations'] LOOP
    rows:=coalesce(snapshot->table_name,'[]'::jsonb);
    IF jsonb_typeof(rows)<>'array' THEN RAISE EXCEPTION 'invalid_input'; END IF;
    IF jsonb_array_length(rows)>200 THEN RAISE EXCEPTION 'invalid_input'; END IF;
    FOR child IN SELECT value FROM jsonb_array_elements(rows) LOOP
      PERFORM tingo_review.check_fields(table_name,child,ARRAY['place_revision_id']);
      IF table_name='price_quotes' AND EXISTS (SELECT 1 FROM unnest(ARRAY['amount_min','amount_max']) field
        WHERE child->>field IS NOT NULL AND (jsonb_typeof(child->field)<>'string' OR child->>field !~ '^[0-9]{1,10}(\.[0-9]{1,2})?$')) THEN RAISE EXCEPTION 'invalid_input'; END IF;
      IF table_name=ANY(ARRAY['menu_sections','price_items','price_quotes','place_features']) THEN
        logical_id:=(child->>'id')::uuid;
        IF EXISTS (SELECT 1 FROM tingo_review.logical_ids l WHERE l.kind=table_name AND l.id=logical_id AND l.place_id<>write_place.place_id) THEN RAISE EXCEPTION 'logical_id_conflict'; END IF;
        -- Cover historical pre-service revisions too, then permanently reserve the ID.
        EXECUTE format('SELECT EXISTS(SELECT 1 FROM public.%I c JOIN public.place_revisions r ON r.id=c.place_revision_id WHERE c.id=$1 AND r.place_id<>$2)',table_name)
          INTO collision USING logical_id,place_id;
        IF collision THEN RAISE EXCEPTION 'logical_id_conflict'; END IF;
        INSERT INTO tingo_review.logical_ids(kind,id,place_id) VALUES(table_name,logical_id,place_id) ON CONFLICT DO NOTHING;
      END IF;
      EXECUTE format('INSERT INTO public.%I SELECT (jsonb_populate_record(NULL::public.%I,$1)).*',table_name,table_name)
        USING jsonb_build_object('display_order',0,'is_primary',false,'is_featured',false)||child||jsonb_build_object('place_revision_id',revision_id);
    END LOOP;
  END LOOP;
END $$;

CREATE FUNCTION tingo_review.write_category(revision_id uuid, snapshot jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE translation jsonb;
BEGIN
  IF snapshot IS NULL OR jsonb_typeof(snapshot)<>'object' OR (snapshot-ARRAY['icon_key','translations'])<>'{}'::jsonb OR
     jsonb_typeof(snapshot->'icon_key') IS DISTINCT FROM 'string' OR
     jsonb_typeof(snapshot->'translations') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF jsonb_array_length(snapshot->'translations')>2 THEN RAISE EXCEPTION 'invalid_input'; END IF;
  INSERT INTO public.category_revision_payloads(id,icon_key) VALUES(revision_id,snapshot->>'icon_key');
  FOR translation IN SELECT value FROM jsonb_array_elements(snapshot->'translations') LOOP
    PERFORM tingo_review.check_fields('category_translations',translation,ARRAY['category_revision_id']);
    INSERT INTO public.category_translations SELECT (jsonb_populate_record(NULL::public.category_translations,
      translation||jsonb_build_object('category_revision_id',revision_id))).*;
  END LOOP;
END $$;

CREATE FUNCTION tingo_review.save_content(digest text, request_id uuid, expected_version bigint, content jsonb, audit_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor_id uuid; request public.change_requests%ROWTYPE; kind text; member jsonb; entity uuid; revision_id uuid;
  identity_row record; mapping text; snapshot jsonb; owners uuid[];
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);
  SELECT array_agg(m.owner_account_id) INTO owners FROM public.business_ownership_revisions m WHERE m.change_request_id=request_id;
  actor_id:=tingo_review.actor(digest,owners,false,false);
  IF request_id IS NULL OR expected_version IS NULL OR expected_version<1 OR audit_id IS NULL OR
    content IS NULL OR jsonb_typeof(content)<>'object' OR (content-ARRAY['categories','places'])<>'{}'::jsonb OR
    jsonb_typeof(content->'categories') IS DISTINCT FROM 'array' OR jsonb_typeof(content->'places') IS DISTINCT FROM 'array' OR
    octet_length(content::text)>2000000 THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF jsonb_array_length(content->'categories')+jsonb_array_length(content->'places')>100 THEN RAISE EXCEPTION 'invalid_input'; END IF;
  request:=tingo_review.content_lock(request_id,actor_id);
  IF request.state<>'draft' OR request.version<>expected_version THEN RAISE EXCEPTION 'conflict'; END IF;
  IF request.blocked_by_removal_id IS NOT NULL THEN RAISE EXCEPTION 'blocked_request'; END IF;
  -- Validate everything before replacing a draft's membership. Any later failure
  -- also rolls back identity/registry reservations and all normalized children.
  FOREACH kind IN ARRAY ARRAY['categories','places'] LOOP
    IF (SELECT count(*)<>count(DISTINCT (m->>'entityId')::uuid) FROM jsonb_array_elements(content->kind) m) THEN RAISE EXCEPTION 'invalid_input'; END IF;
    FOR member IN SELECT value FROM jsonb_array_elements(content->kind) LOOP
      IF jsonb_typeof(member)<>'object' OR NOT member ?& ARRAY['entityId','revisionId','publicId','baseHeadVersion','action','snapshot'] OR
         (member-ARRAY['entityId','revisionId','publicId','baseHeadVersion','action','snapshot'])<>'{}'::jsonb OR
         member->>'publicId' IS NULL OR member->>'publicId' !~ '^[a-z0-9][a-z0-9-]{0,127}$' OR
         member->>'baseHeadVersion' IS NULL OR member->>'baseHeadVersion' !~ '^(0|[1-9][0-9]{0,18})$' OR
         (member->>'baseHeadVersion')::numeric>9223372036854775807 OR member->>'action' IS NULL OR
         member->>'action' NOT IN ('upsert','withdraw') THEN RAISE EXCEPTION 'invalid_input'; END IF;
      entity:=(member->>'entityId')::uuid; revision_id:=(member->>'revisionId')::uuid;
      IF entity IS NULL OR revision_id IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
      EXECUTE format('INSERT INTO public.%I(id) VALUES($1) ON CONFLICT DO NOTHING',kind) USING entity;
      EXECUTE format('SELECT head_version,status,live_revision_id FROM public.%I WHERE id=$1 FOR UPDATE',kind) INTO identity_row USING entity;
      IF identity_row.head_version<>(member->>'baseHeadVersion')::bigint THEN RAISE EXCEPTION 'stale_public_base'; END IF;
      IF kind='categories' THEN
        SELECT public_id INTO mapping FROM public.category_public_ids WHERE category_id=entity;
        IF mapping IS NULL AND identity_row.head_version<>0 THEN RAISE EXCEPTION 'blocked_request'; END IF;
        IF mapping IS NOT NULL AND mapping<>member->>'publicId' OR EXISTS(SELECT 1 FROM public.category_public_ids i WHERE i.public_id=member->>'publicId' AND i.category_id<>entity) THEN RAISE EXCEPTION 'public_id_conflict'; END IF;
        INSERT INTO public.category_public_ids(category_id,public_id) VALUES(entity,member->>'publicId') ON CONFLICT DO NOTHING;
      ELSE
        SELECT public_id INTO mapping FROM public.place_public_ids WHERE place_id=entity;
        IF mapping IS NULL AND identity_row.head_version<>0 THEN RAISE EXCEPTION 'blocked_request'; END IF;
        IF mapping IS NOT NULL AND mapping<>member->>'publicId' OR EXISTS(SELECT 1 FROM public.place_public_ids i WHERE i.public_id=member->>'publicId' AND i.place_id<>entity) THEN RAISE EXCEPTION 'public_id_conflict'; END IF;
        INSERT INTO public.place_public_ids(place_id,public_id) VALUES(entity,member->>'publicId') ON CONFLICT DO NOTHING;
      END IF;
      IF member->>'action'='withdraw' AND (identity_row.status<>'published' OR jsonb_typeof(member->'snapshot')<>'null') THEN RAISE EXCEPTION 'invalid_input'; END IF;
    END LOOP;
  END LOOP;
  DELETE FROM public.place_revision_payloads p USING public.place_revisions r WHERE r.change_request_id=request_id AND p.id=r.id;
  DELETE FROM public.place_revisions WHERE change_request_id=request_id;
  DELETE FROM public.category_revision_payloads p USING public.category_revisions r WHERE r.change_request_id=request_id AND p.id=r.id;
  DELETE FROM public.category_revisions WHERE change_request_id=request_id;
  FOREACH kind IN ARRAY ARRAY['categories','places'] LOOP
    FOR member IN SELECT value FROM jsonb_array_elements(content->kind) LOOP
      entity:=(member->>'entityId')::uuid; revision_id:=(member->>'revisionId')::uuid; snapshot:=member->'snapshot';
      IF kind='categories' THEN
        IF member->>'action'='withdraw' THEN SELECT tingo_review.category_snapshot(c.live_revision_id) INTO snapshot FROM public.categories c WHERE c.id=entity; END IF;
        IF snapshot IS NULL THEN RAISE EXCEPTION 'blocked_request'; END IF;
        INSERT INTO public.category_revisions(id,category_id,change_request_id,base_head_version,action)
          VALUES(revision_id,entity,request_id,(member->>'baseHeadVersion')::bigint,member->>'action');
        PERFORM tingo_review.write_category(revision_id,snapshot);
      ELSE
        IF member->>'action'='withdraw' THEN SELECT tingo_review.place_snapshot(p.live_revision_id) INTO snapshot FROM public.places p WHERE p.id=entity; END IF;
        IF snapshot IS NULL THEN RAISE EXCEPTION 'blocked_request'; END IF;
        INSERT INTO public.place_revisions(id,place_id,change_request_id,base_head_version,action)
          VALUES(revision_id,entity,request_id,(member->>'baseHeadVersion')::bigint,member->>'action');
        PERFORM tingo_review.write_place(revision_id,entity,snapshot);
      END IF;
    END LOOP;
  END LOOP;
  UPDATE public.change_requests SET version=version+1,updated_at=clock_timestamp() WHERE id=request_id;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,change_request_id,resource_version)
    VALUES(audit_id,actor_id,'catalog.edit','request',request_id,request_id,request.version+1);
  RETURN tingo_review.content_projection(request_id);
END $$;

-- Exact approved GeoJSON ring; source SHA-256 bc262a5a44293c261b4a7c6f779df6ed11b20a69142896a43ecd4c06bc6076e7
CREATE FUNCTION tingo_review.province_ring() RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
  SELECT '[[-75.99199611023226,-8.321078100973523],[-75.99015036055067,-8.32171485155908],[-75.98997461053983,-8.321656226553557],[-75.98854098507837,-8.322005851488825],[-75.98658011048366,-8.322240226505187],[-75.98642573555924,-8.322294976332046],[-75.98565236086773,-8.322222601591761],[-75.98600475931215,-8.323651674684982],[-75.98600475931215,-8.32481385147804],[-75.98579491510321,-8.326910140590485],[-75.98555073567786,-8.32821685102681],[-75.98555661004946,-8.32959572666141],[-75.98539061048825,-8.330458976000898],[-75.98520170069787,-8.330947490434312],[-75.98397958948641,-8.33139257210945],[-75.98110154040376,-8.334005890459423],[-75.97936329028357,-8.33541014046557],[-75.97707442304613,-8.337463047181814],[-75.9748738764282,-8.340043000683863],[-75.97363479051313,-8.34287501526967],[-75.96956221062749,-8.344292332425141],[-75.96758930670109,-8.34580995096843],[-75.96705813832239,-8.348314021474891],[-75.96751342550414,-8.35104573647152],[-75.9678928296903,-8.353929212962782],[-75.96834811417409,-8.35620563987834],[-75.96795087643176,-8.358171008385284],[-75.9667877805316,-8.360526848135464],[-75.96534766556226,-8.362871140590642],[-75.96527341573551,-8.363652390645257],[-75.96407943441835,-8.365177027497793],[-75.96313406978146,-8.367272164578708],[-75.9621327906957,-8.369625014982432],[-75.96040017302954,-8.373532018887488],[-75.95768354056293,-8.376500015463307],[-75.95625591537816,-8.379951140432752],[-75.95512656114187,-8.381881902128043],[-75.95206051148335,-8.385254560349608],[-75.9500931266964,-8.388754969066497],[-75.94983204001659,-8.39063476618145],[-75.95078298764474,-8.391764810197799],[-75.95083408982134,-8.392378021028776],[-75.95070633752744,-8.392633525616645],[-75.94983204001659,-8.39346676637814],[-75.94862298516261,-8.3947246013592],[-75.94850973533596,-8.395527351506018],[-75.9473574151126,-8.397320266017402],[-75.94633721249232,-8.3991233365727],[-75.94661826771886,-8.400554160645925],[-75.94718037637324,-8.402189388929116],[-75.94687377230673,-8.40385016605228],[-75.94674601821413,-8.405664247906657],[-75.94695042332336,-8.406824238447825],[-75.94697597486129,-8.408944924368711],[-75.9466679156917,-8.41021676629066],[-75.94664381745815,-8.412266480413678],[-75.94631166185366,-8.414259414040657],[-75.94646496478623,-8.415843541046513],[-75.94728257982717,-8.417632072262279],[-75.94774248502762,-8.419522805133283],[-75.94738478058309,-8.42085142665195],[-75.94716577677912,-8.42239905287397],[-75.94823829026484,-8.424209016732675],[-75.94974028668486,-8.424861629560496],[-75.95125141302225,-8.427380171957338],[-75.95242673340698,-8.430346455324582],[-75.95298640939524,-8.43348064301722],[-75.95421769638955,-8.436614828011841],[-75.95538473581689,-8.439412100887694],[-75.95593173586087,-8.440349600953255],[-75.95702348584518,-8.441636600948357],[-75.95768748498938,-8.442339851003283],[-75.95788286000595,-8.442806600943811],[-75.9580391100169,-8.443392600987693],[-75.95819536002779,-8.444601725988832],[-75.95870111086754,-8.445890601070346],[-75.9598729850502,-8.447177726071175],[-75.96061323501277,-8.44799622694427],[-75.961738235631,-8.448867227540461],[-75.96229098504091,-8.449712851966524],[-75.96287698508473,-8.450259727004777],[-75.96424211008525,-8.450923852054075],[-75.9649062351346,-8.451742227022123],[-75.96510161015112,-8.452562477076583],[-75.96521873515644,-8.453341727039003],[-75.9649062351346,-8.454318352110192],[-75.96478911012929,-8.455683602116494],[-75.96502348514571,-8.456736227095178],[-75.96545111008061,-8.457947227182729],[-75.9661542351298,-8.458882852161878],[-75.96677923517353,-8.459390602194503],[-75.96732423512532,-8.459624977210865],[-75.96755473586234,-8.45992572759019],[-75.96733398557495,-8.460228477162445],[-75.96645111033041,-8.460751977022085],[-75.9657636101025,-8.461054727493604],[-75.96499223550325,-8.461550726984399],[-75.96447261082227,-8.462298852310141],[-75.96454098537811,-8.46298635253811],[-75.96467773538916,-8.463779352235292],[-75.96447261082227,-8.464673852116562],[-75.96409373543753,-8.46581060237736],[-75.96395511034001,-8.466775351900935],[-75.96369136076765,-8.469027352330386],[-75.96340823530176,-8.470636726903365],[-75.96272261016031,-8.47316797762005],[-75.96237886049596,-8.47397260195396],[-75.9619023601058,-8.475650351982097],[-75.96098823521885,-8.476833977605963],[-75.95958986048362,-8.477695351858927],[-75.95829886030413,-8.478124976886136],[-75.95749023578571,-8.478716852200932],[-75.95711523557964,-8.479900351919639],[-75.95695311029777,-8.48124610192599],[-75.95695311029777,-8.48183785223506],[-75.95668361046023,-8.4826992273874],[-75.95603911041655,-8.483451226992486],[-75.95544723510176,-8.484474602420903],[-75.95571486075221,-8.485281226847121],[-75.95630648515612,-8.485927726982993],[-75.95679098501591,-8.486357477015929],[-75.95695311029777,-8.487003852146017],[-75.95663086072562,-8.487648477195421],[-75.95598436058975,-8.488294977331293],[-75.95537498536726,-8.488812476914234],[-75.95501560998235,-8.490230477554462],[-75.95496286024775,-8.49173822693757],[-75.95539261028068,-8.49329885196039],[-75.95533786045388,-8.494859351977482],[-75.95490823542667,-8.496365227173442],[-75.95453123512834,-8.497818352634795],[-75.95453123512834,-8.499486352213353],[-75.9546933604102,-8.501046852230388],[-75.95490823542667,-8.50201560193841],[-75.95560736029142,-8.502767602442873],[-75.95625373542151,-8.503414102578745],[-75.95702348584518,-8.503945351896448],[-75.95835161003873,-8.504542977476376],[-75.96136523551718,-8.504435602021374],[-75.9630859857296,-8.504597602297451],[-75.96491598558424,-8.505189477612248],[-75.96609573513001,-8.505933601854167],[-75.96782223560763,-8.50744922749982],[-75.96905861006678,-8.508954977689996],[-75.9701347352298,-8.510677727095356],[-75.97040423506735,-8.511431602686287],[-75.9707266105446,-8.512400352394309],[-75.97083398510028,-8.513314477281256],[-75.97078123536568,-8.514820352477216],[-75.97083398510028,-8.515951227467156],[-75.97093948546882,-8.517040977359159],[-75.97018948505666,-8.518371102544279],[-75.9696503603758,-8.519232477696619],[-75.9691308607006,-8.52046485197127],[-75.96873436040238,-8.521904352703643],[-75.96844536056489,-8.522765601950937],[-75.96835923519052,-8.524882852461644],[-75.96862886003385,-8.527087852522357],[-75.96868161066777,-8.528755852100858],[-75.9684141100231,-8.53074810224308],[-75.96830661046164,-8.531607477303169],[-75.96787498534223,-8.533007852130652],[-75.96787498534223,-8.53386722719074],[-75.96767386006053,-8.537421852436466],[-75.96756048522815,-8.53805472694404],[-75.96641598550929,-8.540699227487323],[-75.96508598532989,-8.54271485190884],[-75.96480473584984,-8.543519477142127],[-75.96486723513476,-8.544669977137687],[-75.96509573577953,-8.545472602278721],[-75.96538473561702,-8.546048851872968],[-75.96654486015711,-8.54702147765903],[-75.9696678602835,-8.549253852183483],[-75.9704198607879,-8.549945352595898],[-75.97082611063644,-8.550515601913446],[-75.97088673573421,-8.551953102553568],[-75.97065823508945,-8.552470727142293],[-75.97013861040853,-8.552931602711226],[-75.96985536083622,-8.55408197770106],[-75.96985536083622,-8.554771477121903],[-75.96991798512687,-8.556091851857445],[-75.97003123585279,-8.556552727426379],[-75.97090236055544,-8.557986351988518],[-75.97090236055544,-8.5591347268861],[-75.97033011024638,-8.560574227618474],[-75.96785736042881,-8.564142602598963],[-75.96745311067247,-8.565005851938452],[-75.96679686008696,-8.567220727454583],[-75.9663144853252,-8.56878322756387],[-75.9664218607802,-8.570236352125903],[-75.96696098546107,-8.571794977056527],[-75.96712298573715,-8.573464852620816],[-75.9667461104446,-8.575992227259462],[-75.96556248572011,-8.57868360226638],[-75.96502348514571,-8.579974602445873],[-75.96529298498325,-8.581265602625422],[-75.96561523545472,-8.582019352311193],[-75.96599223575305,-8.584171852648808],[-75.96588473529226,-8.586269477254518],[-75.96577736073658,-8.589013727001827],[-75.96588473529226,-8.590466852463237],[-75.9663144853252,-8.592027352480272],[-75.96712298573715,-8.593425727215504],[-75.96884373505031,-8.594878852676857],[-75.97024223569059,-8.596869102726885],[-75.97131836085362,-8.598107477278234],[-75.9722342358213,-8.599505852013408],[-75.97271873568104,-8.601228477312304],[-75.97261136022604,-8.603917977232811],[-75.97255661039924,-8.605423852428828],[-75.97201961081635,-8.607900352419279],[-75.97228698555591,-8.610537102605178],[-75.97282611023678,-8.612904352054159],[-75.9737011101181,-8.615330102402254],[-75.9752734856828,-8.61762497711095],[-75.97596673527659,-8.61906060266466],[-75.97625786021206,-8.619460977242284],[-75.97625786021206,-8.619634727160872],[-75.9766641100606,-8.62043747730769],[-75.97695111070516,-8.62129885246003],[-75.97724223564063,-8.621757852043174],[-75.97724223564063,-8.621988226875146],[-75.97788286050559,-8.623480477342127],[-75.97823236043507,-8.625203102641024],[-75.97853123572793,-8.627558602447493],[-75.97917186059283,-8.629912102161711],[-75.97952348562035,-8.631865227298363],[-75.97969723553894,-8.632267601968238],[-75.97975973572318,-8.636001977409308],[-75.97953711034933,-8.63755472706896],[-75.97896486004021,-8.639681602124199],[-75.97849998518615,-8.640890602119555],[-75.97781448505043,-8.64227147694703],[-75.97751361056464,-8.643478476850191],[-75.97759173557012,-8.64497260240364],[-75.97770698548896,-8.645490226992308],[-75.97815236034313,-8.647232477296939],[-75.97874411065214,-8.64852347747643],[-75.97901361048969,-8.649706977195194],[-75.97922848550616,-8.651429727499874],[-75.97933598506762,-8.652880851969712],[-75.97917386068508,-8.654011726959595],[-75.97885161021361,-8.654818352285076],[-75.97713086000113,-8.656216852026034],[-75.9762149850335,-8.658101477601065],[-75.97551561015723,-8.660736352700496],[-75.97390236040559,-8.662781227571543],[-75.97207223554517,-8.664289101960435],[-75.97131836085362,-8.66536522712346],[-75.97034961024627,-8.666441227280757],[-75.96910936060846,-8.669072227201468],[-75.96824611036965,-8.670855477598138],[-75.96779098506585,-8.672408227257847],[-75.96784961007143,-8.675455102470949],[-75.96762886068336,-8.677064477043928],[-75.96762886068336,-8.678443352678528],[-75.96705661037424,-8.681605476911159],[-75.96682811062874,-8.682294977231379],[-75.96683598509259,-8.682638726895675],[-75.96631636041167,-8.684826102042905],[-75.96603311083936,-8.687931602261585],[-75.96586523529231,-8.688447227657377],[-75.96586523529231,-8.689423852728567],[-75.96563673554687,-8.690228477062533],[-75.96553123517833,-8.692009727366951],[-75.96535548516749,-8.692988227524609],[-75.96527148579042,-8.693074226993929],[-75.96530073534063,-8.693618976934204],[-75.96512698542199,-8.694136727427974],[-75.96512698542199,-8.694482477184522],[-75.96498048586068,-8.69474222747175],[-75.96501948586052,-8.695287102417808],[-75.96489648558429,-8.695748102093205],[-75.96409573552972,-8.697357477565504],[-75.96328711011199,-8.698507977561064],[-75.96248636005743,-8.699373101987021],[-75.9623104850408,-8.69937497707349],[-75.96064061037583,-8.700814476906544],[-75.95960161012619,-8.701220727654402],[-75.95913673527207,-8.701507852405427],[-75.9582128608348,-8.701740227329594],[-75.95741211078024,-8.70208785217261],[-75.95717573567163,-8.70208785217261],[-75.95602348559532,-8.70260747685353],[-75.95550586010734,-8.702724601858847],[-75.95458198567007,-8.70330072734663],[-75.95357423506283,-8.704308477054553],[-75.95297073511131,-8.705316352667467],[-75.94914273574864,-8.709205102133694],[-75.94795898511904,-8.710730477329605],[-75.94698236004785,-8.712515601913424],[-75.94675386030235,-8.713205102233644],[-75.94646486046491,-8.713550726984408],[-75.94600720267022,-8.715191383575473],[-75.94615677611426,-8.71667714723253],[-75.94638033948104,-8.717271326610387],[-75.94660443614578,-8.717858947232571],[-75.9470110852933,-8.718891668415722],[-75.94782366143278,-8.720669965346588],[-75.94788601862484,-8.722507560875215],[-75.94708168387257,-8.724002742232699],[-75.94598902017708,-8.725613498164364],[-75.9454476184128,-8.726094727189889],[-75.94495233927898,-8.72653495702258],[-75.94460860670182,-8.72756955149356],[-75.94427598344981,-8.72843182416932],[-75.9442793064448,-8.729752701625841],[-75.94387856764172,-8.73107458272574],[-75.94290002251796,-8.73216818441415],[-75.94249740323255,-8.732743481626358],[-75.94238541785273,-8.734122073974504],[-75.94186850372841,-8.735157096522755],[-75.94066005681611,-8.736653272530475],[-75.94002782982045,-8.737746006373072],[-75.94008958356739,-8.739353887172115],[-75.93968810462229,-8.740388619239354],[-75.9389987221133,-8.741711215300313],[-75.93906090303818,-8.743491385519008],[-75.93906363607789,-8.744582545547985],[-75.9388382021213,-8.746765436675503],[-75.93815053282077,-8.748777184119717],[-75.93751856932647,-8.749984776676058],[-75.937521874335,-8.7513056550319],[-75.93700607716869,-8.752800106139944],[-75.93660659112123,-8.754638850102822],[-75.93585930486302,-8.755904154852828],[-75.93442000917605,-8.757458320944693],[-75.93361455476787,-8.758551477468643],[-75.93252060054522,-8.759702774263587],[-75.93148551144714,-8.761313360223369],[-75.93120073302737,-8.762864670068438],[-75.93122531959278,-8.763263629113169],[-75.93126089137701,-8.763840828391494],[-75.93085979824104,-8.76504784448241],[-75.93039940111146,-8.765623278391558],[-75.93017177280905,-8.766944725118947],[-75.92965421656879,-8.767750018548497],[-75.92861866971577,-8.769188313289987],[-75.92763984310426,-8.770224455494201],[-75.92660228806511,-8.770858731145495],[-75.9259116734849,-8.771721873465651],[-75.92539523959857,-8.772986599951594],[-75.92476291547615,-8.774079317606379],[-75.92389966973394,-8.775172600035432],[-75.9236162429952,-8.775531550940286],[-75.92322661081937,-8.77630285269447],[-75.92271257542495,-8.777768631616993],[-75.92275387049472,-8.778736061120298],[-75.92252479248515,-8.779483211580896],[-75.9216465325614,-8.780808465138534],[-75.92164699930953,-8.780820772360698],[-75.9223598316409,-8.78281455314908],[-75.92240923769612,-8.783433578097117],[-75.92241940722982,-8.783560995843231],[-75.92230720871066,-8.784882160183486],[-75.92207954803268,-8.786203606011554],[-75.92266311271243,-8.788729096570478],[-75.9230712160637,-8.79033613560415],[-75.92324682937766,-8.791312012439391],[-75.9239427490586,-8.792573766665953],[-75.92440831099469,-8.79406580129563],[-75.92504579452776,-8.795040544985113],[-75.9253363115215,-8.795786418408454],[-75.92545405975699,-8.796705008429342],[-75.92522569221188,-8.797739307023335],[-75.92545876680862,-8.798600182152654],[-75.92603895453408,-8.799747351958672],[-75.92656184375403,-8.8010669532772],[-75.92720020232741,-8.802386268611372],[-75.9276086321326,-8.804108157365533],[-75.92796019061029,-8.806174762555202],[-75.92848209327394,-8.807092350731352],[-75.92877305902942,-8.80801050817837],[-75.92837135075717,-8.808987807741062],[-75.92796892572528,-8.809677957371775],[-75.9275669278714,-8.81054039732146],[-75.92762680922982,-8.811401696031396],[-75.92768697927062,-8.812377854354452],[-75.927285409494,-8.813412580126453],[-75.9276333994618,-8.814043450944439],[-75.9278081818021,-8.814674746242474],[-75.92792522946576,-8.815306186331384],[-75.9283896987256,-8.816338774414874],[-75.92920073162844,-8.817427936150295],[-75.92914443137039,-8.818002373610625],[-75.92885904860617,-8.819323961531552],[-75.92915189574336,-8.820988700168357],[-75.92921350919607,-8.822539151160868],[-75.92917031745617,-8.823116435874795],[-75.92910177023049,-8.824032602222758],[-75.9288181105673,-8.8260433442249],[-75.92882112599415,-8.827249360269718],[-75.92807211213824,-8.827882939845779],[-75.92749746063924,-8.828975526199542],[-75.92773128257261,-8.830123543166962],[-75.9279090911316,-8.83196085450976],[-75.92785494205191,-8.83339673367226],[-75.92739633547245,-8.834718750569834],[-75.92693800948149,-8.836155627080473],[-75.9268841454869,-8.837706364057397],[-75.9271764314471,-8.839141383468018],[-75.92764409509886,-8.841437414704899],[-75.92799355635748,-8.842642573695798],[-75.92788281923669,-8.844538028007548],[-75.92759799764946,-8.846089334255339],[-75.926908700576,-8.847526784533443],[-75.92656404799237,-8.848245508323487],[-75.92622146205082,-8.848959930656235],[-75.9258252900051,-8.849683252679938],[-75.92543118100417,-8.850402272346969],[-75.92524224513346,-8.850746968997385],[-75.92449404246605,-8.851725122916037],[-75.92351472572398,-8.852646416299024],[-75.92240544075844,-8.853217121572868],[-75.92196241943009,-8.855349442023112],[-75.92202345012208,-8.856670174688759],[-75.9219929747959,-8.856896649161001],[-75.92185337213539,-8.8579340495167],[-75.92179777424786,-8.858795633311786],[-75.92226114723411,-8.859368787439564],[-75.92266778199252,-8.86034409050734],[-75.9222663021481,-8.861436244287177],[-75.92226845062845,-8.862297685989347],[-75.92232920253065,-8.863503559041988],[-75.92192872003437,-8.864997721467603],[-75.9218721221007,-8.86545729751623],[-75.92170232560181,-8.866836030158595],[-75.92142564737571,-8.86766841206753],[-75.92133168261103,-8.867951105858822],[-75.92124380715592,-8.868215475064062],[-75.92095694860427,-8.868962768516894],[-75.92055459731677,-8.8697103461555],[-75.91992226510041,-8.870860498113473],[-75.91963568623788,-8.871722651179368],[-75.91937729212827,-8.872355290963867],[-75.91935091501267,-8.872419871279988],[-75.91907242105538,-8.87309365684672],[-75.91850478067107,-8.874385354000822],[-75.91848749929864,-8.874424674159343],[-75.91837228805059,-8.875057973146909],[-75.91768234706262,-8.875747537318944],[-75.91664421286009,-8.876266955155813],[-75.91612592547102,-8.876842526661221],[-75.91532004838149,-8.877878238989467],[-75.9146298007247,-8.878971098737168],[-75.91434320477504,-8.879833246407145],[-75.91359406501402,-8.880466808896074],[-75.91301830734898,-8.881157374912902],[-75.91244339954324,-8.88219252066824],[-75.91204215352252,-8.88339952596732],[-75.91163934537946,-8.883974809689676],[-75.91117963802981,-8.884894808948218],[-75.91141318117332,-8.885927977094411],[-75.91159748553548,-8.886344137471895],[-75.91181968283206,-8.88684586024823],[-75.91168287886171,-8.887442104469471],[-75.91164828643923,-8.887592865918009],[-75.91183000974712,-8.888086071215184],[-75.91188083942916,-8.888224026317687],[-75.91205635471698,-8.889142473346396],[-75.91188509951769,-8.889946911520724],[-75.91155941723326,-8.890871831869504],[-75.91079732723483,-8.89246985250162],[-75.91085358522474,-8.893165502385955],[-75.9110872767564,-8.894256096741401],[-75.9107891434042,-8.895303534430525],[-75.91051140577673,-8.896327507908097],[-75.90987965542172,-8.89678605962888],[-75.9092757291915,-8.89683976804082],[-75.9085528541309,-8.89690405697661],[-75.90757083762401,-8.896791592258126],[-75.90687813212008,-8.896908138999379],[-75.90636008754797,-8.897598557527374],[-75.90601486479414,-8.898116268450963],[-75.90485987808086,-8.898119075235115],[-75.90393560884121,-8.898006459430519],[-75.90272273366719,-8.897951971306384],[-75.90127348698178,-8.898151118079568],[-75.90199828209501,-8.899345821552402],[-75.90272396483908,-8.900899455245622],[-75.90260746666121,-8.902455131299234],[-75.90249214030001,-8.90448938697557],[-75.90272799560046,-8.90495563149716],[-75.90309664119701,-8.90568437733208],[-75.90262184322347,-8.908317733476565],[-75.90154165312475,-8.909397161849483],[-75.90094330448989,-8.910714713613118],[-75.90034465548143,-8.911912621370334],[-75.90094887219266,-8.912987967720483],[-75.90215584781407,-8.914540434093738],[-75.90312072953799,-8.915495256001236],[-75.90252237820516,-8.916812811362092],[-75.90120123544864,-8.917773180288009],[-75.89999923307812,-8.918254676412118],[-75.89903815548644,-8.918855231084024],[-75.89843949118955,-8.920053135243961],[-75.89832180680588,-8.921130231674795],[-75.89736276348071,-8.922568295290546],[-75.89712475520327,-8.923645682202448],[-75.89580240735518,-8.924127457116413],[-75.89496162667768,-8.924727713213372],[-75.89556497734179,-8.925444132940356],[-75.89641043179597,-8.92675819623372],[-75.89653396626949,-8.928074000614572],[-75.89605677250199,-8.929750192117638],[-75.89569901859477,-8.931067159321913],[-75.89498117344237,-8.932743929988305],[-75.89438305953053,-8.934181120362382],[-75.8939058504746,-8.935857310966071],[-75.89330802074852,-8.937414145346509],[-75.8925886962113,-8.938492687887162],[-75.8927133917096,-8.940287075488072],[-75.89247681964946,-8.941962684230418],[-75.8919995935064,-8.943638871236885],[-75.89140174579387,-8.945195705617266],[-75.89128403802789,-8.94627280114878],[-75.89104571408842,-8.947230539557722],[-75.89008658352896,-8.94866859418022],[-75.88936694063176,-8.94962748911729],[-75.88949104617478,-8.95118258600752],[-75.8898575576801,-8.953454974967087],[-75.88986308581275,-8.955728229074452],[-75.8890230983373,-8.956687414492535],[-75.88806364761922,-8.958005821511392],[-75.88782588935328,-8.959202847933057],[-75.88843074368384,-8.960517500282378],[-75.88843626642051,-8.962790754389744],[-75.8878378008738,-8.964108295361484],[-75.8866367904555,-8.965068342330085],[-75.88579909535196,-8.96698468249707],[-75.88531949769663,-8.96770370756002],[-75.88544302047899,-8.96901951463883],[-75.88520582968528,-8.970455830871856],[-75.88472767544181,-8.971773081362585],[-75.88376730651595,-8.972732545570466],[-75.88449250902204,-8.974046913734014],[-75.88473724153044,-8.975721368646191],[-75.88474130017084,-8.977396397325833],[-75.8851049257517,-8.978472336329219],[-75.88486830962478,-8.980147944172245],[-75.88571300325248,-8.981103084439724],[-75.8880006024458,-8.98157617010412],[-75.89016728599142,-8.981810242948313],[-75.89269703843752,-8.982880942501424],[-75.89450417932437,-8.983714084337464],[-75.89462715981551,-8.984790594410356],[-75.89427142128903,-8.986945073256493],[-75.89379269867408,-8.988023042929058],[-75.8934375402103,-8.990416811586556],[-75.89380208579757,-8.99185167271645],[-75.89332482368161,-8.993527864219516],[-75.89284667933077,-8.994845121904802],[-75.8927292665424,-8.996041860543357],[-75.89201181709166,-8.997652340383183],[-75.89208027798242,-8.999672674554233],[-75.8915218151796,-9.000958219446204],[-75.89186138029845,-9.002018252140601],[-75.89147071210363,-9.003024221190799],[-75.89074498709147,-9.004812680460816],[-75.89070235922645,-9.00486947444665],[-75.88973735429545,-9.006155145243724],[-75.88934626881519,-9.006993608368305],[-75.88884408378738,-9.008334850073254],[-75.88828423333064,-9.009062050872899],[-75.88755671237232,-9.010124661024236],[-75.88660181132451,-9.010071128879474],[-75.88553458765108,-9.010017864732617],[-75.88424366301462,-9.010355977446352],[-75.8835725592262,-9.01153011612189],[-75.88307034811805,-9.01287135243092],[-75.8819497964459,-9.013990731387082],[-75.88116581155293,-9.014941799524365],[-75.88049388038826,-9.015780928147251],[-75.87987851478158,-9.016787424200231],[-75.87898192127858,-9.01762708791972],[-75.87853625504408,-9.01913568806151],[-75.87780989960714,-9.020700793506762],[-75.87702764321114,-9.022377702668791],[-75.8764700401602,-9.024054071338298],[-75.87613790164284,-9.026064911366518],[-75.87580576132677,-9.028075750495418],[-75.87575296212947,-9.029471742926546],[-75.87530646672002,-9.030645333915004],[-75.87474709560195,-9.03159585616379],[-75.87362538650234,-9.03226854365829],[-75.87323397276958,-9.032995327172557],[-75.87261735081006,-9.033499305448515],[-75.87177552601969,-9.033780479385541],[-75.87087672737903,-9.033726778168216],[-75.87009147084467,-9.034175317736697],[-75.86930674311168,-9.034847194042698],[-75.86801557925554,-9.035129421985175],[-75.86657342912042,-9.035691179904006],[-75.86646309579521,-9.03652896134247],[-75.86612849583338,-9.037534776608595],[-75.8660186940075,-9.03859589748265],[-75.86534655420007,-9.039379168313928],[-75.86456194068097,-9.04010687273393],[-75.86360815749043,-9.040555797212221],[-75.863103845566,-9.0410594975977],[-75.86321764307974,-9.041673413497165],[-75.86322003887364,-9.04267843196402],[-75.8631665283126,-9.043795254147597],[-75.86288728432066,-9.044465928060106],[-75.86215975526846,-9.045584336647778],[-75.86126451344649,-9.047038145593888],[-75.86070627637349,-9.048491163136646],[-75.86042781928842,-9.049496842605151],[-75.86003596218984,-9.050056112099867],[-75.85908214572441,-9.050505028484224],[-75.8585228375589,-9.051511366256477],[-75.85773633546347,-9.05145737455814],[-75.85548982179779,-9.051574295417367],[-75.85442247042062,-9.051520952130204],[-75.8534123411066,-9.051914151017229],[-75.8520070523835,-9.05147074298037],[-75.84964714499972,-9.05114121159761],[-75.84858241964292,-9.051929250634373],[-75.84813449521073,-9.052819766518951],[-75.84701475922373,-9.054385737112057],[-75.8457833256399,-9.056231136957365],[-75.84466330726576,-9.057685434235339],[-75.84382309316118,-9.058692401533051],[-75.84315047761243,-9.059308137660366],[-75.84217411244532,-9.059751997156923],[-75.84191601870924,-9.05986932900629],[-75.8404560934739,-9.060096024711697],[-75.83927792763421,-9.0607129128706],[-75.83838048517123,-9.061273320906992],[-75.8378764970027,-9.061944495741841],[-75.83849722976328,-9.063171446205217],[-75.83844468417482,-9.064734948159298],[-75.83867312816227,-9.066353641507305],[-75.83884574943175,-9.067576774348595],[-75.83890157574706,-9.067972333056673],[-75.83884838444533,-9.069256661165923],[-75.83857024302228,-9.070429834868946],[-75.8395280326925,-9.071656008318087],[-75.83989438951443,-9.072185598386625],[-75.84026214748008,-9.072718233559613],[-75.84082196646057,-9.073934934449596],[-75.84015009644975,-9.07579402647309],[-75.83961923563919,-9.076540952103187],[-75.83955316514641,-9.076763336458782],[-75.8393171003039,-9.077575004282949],[-75.83887160404123,-9.079251078874165],[-75.8385954051538,-9.081261774111567],[-75.8381492532854,-9.082658673958576],[-75.83787123327073,-9.083887682070838],[-75.83787356970942,-9.084892708631571],[-75.83691976223719,-9.085397410861788],[-75.83641600159717,-9.086180254515114],[-75.83551732706297,-9.08623814927114],[-75.83494588614371,-9.086264153168088],[-75.83422542936006,-9.08629693795325],[-75.83321647006403,-9.0872484404631],[-75.83260060443433,-9.088143206543691],[-75.83192817324658,-9.08887059620099],[-75.83119840578178,-9.089095600281667],[-75.8308627680023,-9.089710549502229],[-75.82973989517996,-9.089992280119588],[-75.82856046039689,-9.090106631615697],[-75.82726777668648,-9.089830389560802],[-75.82617196266591,-9.089665366663269],[-75.82501722326623,-9.090050848467854],[-75.82454454679333,-9.091709450130963],[-75.82448728426073,-9.091910376662497],[-75.82444401248114,-9.092062211002201],[-75.82428582353191,-9.092325612536968],[-75.82372811885756,-9.09325424888442],[-75.82358057518337,-9.093499922083708],[-75.82243761420449,-9.095403053008454],[-75.82242931526065,-9.095416871991006],[-75.82185506126206,-9.096949461548377],[-75.82200311844912,-9.098797311146939],[-75.82101619614048,-9.099794296869277],[-75.82012981533865,-9.10059079492919],[-75.82015929061873,-9.100877206517794],[-75.82018876679808,-9.101163616307815],[-75.82022830009595,-9.101547749129281],[-75.82023113655765,-9.102792069098655],[-75.81946309304726,-9.103846690572254],[-75.81956201487503,-9.10499507716105],[-75.8192757121044,-9.106144331595601],[-75.81956855564431,-9.107866586373802],[-75.82043749769235,-9.108821804882325],[-75.82130775364988,-9.110351323254918],[-75.8215988605989,-9.111307838585844],[-75.82112147707448,-9.113127547498266],[-75.82093257717668,-9.114755169315572],[-75.82106798809713,-9.115941812164863],[-75.82112913210375,-9.116477639031757],[-75.8215178667561,-9.11800823928877],[-75.82152005570595,-9.118965409326108],[-75.82137635753281,-9.119300744034035],[-75.82123265935968,-9.119636079641339],[-75.81978954605069,-9.120309356191797],[-75.8188292841441,-9.121555846225249],[-75.8180603296205,-9.1222275984249],[-75.81700331145362,-9.123282868309673],[-75.81613869244666,-9.124241985379285],[-75.8154679933532,-9.125774967041025],[-75.8149892626443,-9.127020370693515],[-75.81441421634298,-9.128265987485292],[-75.81383808186195,-9.129033016560413],[-75.81278016527239,-9.129705407278664],[-75.81172310843465,-9.13076066547228],[-75.81076192832029,-9.131624268245332],[-75.80999315366108,-9.132391723599142],[-75.80922394462931,-9.132967742966912],[-75.80902010249571,-9.133648549540908],[-75.80893716162069,-9.133925559616841],[-75.80845710441179,-9.134596651714048],[-75.80778528026644,-9.13565104026327],[-75.80788396647182,-9.136703712905955],[-75.8077900223916,-9.137756815424666],[-75.80663639905055,-9.138716557523082],[-75.80615783921286,-9.14005766702769],[-75.80607996961487,-9.14070196292522],[-75.80604638982896,-9.140879311031313],[-75.80594111069365,-9.141435356456498],[-75.8059347686746,-9.14173519222527],[-75.80590936012885,-9.142936503916474],[-75.80580711800405,-9.144333080906904],[-75.80535423111286,-9.146009708581119],[-75.80514566573987,-9.14698761608554],[-75.80483226279864,-9.148210120300746],[-75.80458801682346,-9.148943747655778],[-75.80409756345176,-9.149538284064533],[-75.80377715748978,-9.149874106205004],[-75.80340773577836,-9.15026130751329],[-75.8030780227325,-9.15085168635619],[-75.80302757346368,-9.150943323675392],[-75.80245188234846,-9.151775641732456],[-75.80222967156203,-9.152785661329176],[-75.80203447371196,-9.153767362173994],[-75.80198758306045,-9.155003321146296],[-75.80179667317788,-9.156899657692975],[-75.80126872976803,-9.15803216495243],[-75.80082889923426,-9.15883771558805],[-75.80056092554622,-9.15932835871672],[-75.80011649498022,-9.160054639509951],[-75.7998371826398,-9.16082324959325],[-75.79962843830174,-9.161731338230652],[-75.79987543440376,-9.162219516317577],[-75.80026341722288,-9.162916833545012],[-75.8003949835416,-9.163112003516119],[-75.80075686623633,-9.163648827731151],[-75.80111105253303,-9.16493966963003],[-75.80111347710522,-9.166021835539254],[-75.80118756955068,-9.16773220038067],[-75.80108484359062,-9.168919325266586],[-75.80094737681992,-9.170281071514182],[-75.80052800946004,-9.171259446666056],[-75.79966700752635,-9.172118839712653],[-75.79951150934863,-9.172274047409303],[-75.79944189372839,-9.17256748360245],[-75.79916348970323,-9.17374098555797],[-75.79909643265421,-9.175172393291291],[-75.79903015711602,-9.176952885467244],[-75.79903187661978,-9.177720874119018],[-75.79868283714319,-9.178734000873419],[-75.79822816779568,-9.179642633600622],[-75.79763242719474,-9.180307215505536],[-75.79693467109814,-9.180702145587475],[-75.79657982919571,-9.180902984884824],[-75.79580928467072,-9.181951948723395],[-75.7958108431958,-9.182650120306732],[-75.79577719056488,-9.183313460247973],[-75.79557952857238,-9.183863145667601],[-75.79536455283181,-9.184653290017252],[-75.7952219815092,-9.185515063569255],[-75.79526299958775,-9.18555563918136],[-75.79594604457424,-9.18623134839794],[-75.79609326179457,-9.187451424443623],[-75.79595101242921,-9.188456772062352],[-75.79609678623768,-9.189030756264344],[-75.79660459832354,-9.189962881082067],[-75.79675101604653,-9.190824016115414],[-75.79653716535785,-9.19211667644339],[-75.7961068892215,-9.19355338927744],[-75.79589118862742,-9.194020487255614],[-75.79567548983198,-9.194487587032484],[-75.79570541117573,-9.194749866213328],[-75.79582287072884,-9.195779447863174],[-75.79568110070221,-9.197000161528194],[-75.79582667576045,-9.198346548254563],[-75.79576121051144,-9.200517604303968],[-75.79617945012149,-9.201549874027421],[-75.7961971101085,-9.20159346416699],[-75.79612727055707,-9.202670438290056],[-75.79569521825965,-9.203317487012384],[-75.79475677660389,-9.203678497364706],[-75.79331290516637,-9.204184194245101],[-75.79244686882788,-9.204616829303177],[-75.79136487648782,-9.205408876618321],[-75.79057220054659,-9.206343862179438],[-75.79006852084552,-9.207278214617872],[-75.78949211027265,-9.20799735839131],[-75.78783018831251,-9.207929208665973],[-75.78674658978326,-9.208003364063927],[-75.78559042136084,-9.207934098279964],[-75.78429006733268,-9.208008717728092],[-75.78313611214185,-9.208944477605485],[-75.78241549977548,-9.209807503013792],[-75.78140650720451,-9.210958305181578],[-75.7803981396624,-9.212396258180718],[-75.77953411061065,-9.213762108034814],[-75.77852494267194,-9.214841118222978],[-75.77744367338676,-9.215992066980277],[-75.77592950913947,-9.217431101863838],[-75.7755699682794,-9.218221549285033],[-75.77557200524382,-9.219154796456621],[-75.77506748557596,-9.219730188097628],[-75.77355032568693,-9.219805241019003],[-75.77253878084002,-9.219807412881778],[-75.77174571009641,-9.220598788403322],[-75.77115793658947,-9.220420477123298],[-75.77080579265316,-9.220313649355376],[-75.7699373506282,-9.219669411014479],[-75.76885184373754,-9.218882059059752],[-75.76783905962486,-9.218309913072005],[-75.76704396630595,-9.218168030630068],[-75.7658150463273,-9.217883493228555],[-75.7650915894053,-9.21745429897669],[-75.76379026410939,-9.21709812068167],[-75.76335890698795,-9.218104075342751],[-75.76343285644111,-9.218893591965639],[-75.7635078850808,-9.220185629962828],[-75.76300396256278,-9.221048161643296],[-75.76192200529624,-9.2219119173011],[-75.76185329439397,-9.223563200281433],[-75.76185560475233,-9.224640024217706],[-75.76184699913966,-9.224649928451413],[-75.76079773133017,-9.225919960038084],[-75.76027372335363,-9.226791868050213],[-75.76022188463224,-9.226878124725602],[-75.76005462242284,-9.227156436120595],[-75.76005662071645,-9.228089684191502],[-75.76005938703105,-9.229381874174123],[-75.76020758900898,-9.231104486882543],[-75.7593703372712,-9.231880205207233],[-75.75919800558347,-9.232039872641963],[-75.76079148373992,-9.233831216937062],[-75.7620226187488,-9.235120803382301],[-75.7632526781685,-9.235907868453296],[-75.76407312427523,-9.2367871374164],[-75.7641217686047,-9.23683927021608],[-75.76396276666833,-9.237848216921634],[-75.76365056702002,-9.237886551423173],[-75.7610176497447,-9.238209842410242],[-75.75957388982312,-9.238858995546138],[-75.75834751222789,-9.23979483906055],[-75.75654429058648,-9.241306204617615],[-75.75481285283087,-9.242602042250383],[-75.75286325573461,-9.243252233203975],[-75.7497582708275,-9.24426377265496],[-75.7493265404874,-9.2451261388602],[-75.74860607560987,-9.246132684375823],[-75.74752431169759,-9.247139983523368],[-75.7457917533867,-9.247933262010406],[-75.74456681380735,-9.249586947979196],[-75.74406340929886,-9.250736614303264],[-75.74348834411177,-9.252173583444062],[-75.74349105736638,-9.253465774326003],[-75.74378251415169,-9.254613790394046],[-75.74378477864457,-9.255690616128959],[-75.74320804611438,-9.256337913064215],[-75.74292201673762,-9.257774280558579],[-75.74270734137065,-9.25877976847147],[-75.74292638744276,-9.2598561454447],[-75.74213391744627,-9.261006407119964],[-75.74126812662269,-9.261654300305679],[-75.74090891941108,-9.262660084994877],[-75.74073636828871,-9.262941382139047],[-75.74018874951116,-9.263834123845697],[-75.73958264152566,-9.264266108693903],[-75.73849945038927,-9.264627288118788],[-75.73765004881068,-9.26526289296811],[-75.73763364157924,-9.265275171411986],[-75.73748355732027,-9.265324977665557],[-75.73674503675403,-9.265570057312232],[-75.73610410072365,-9.265787594321978],[-75.73553378665491,-9.266433497308014],[-75.73473638927288,-9.26707951630658],[-75.73417082902051,-9.267279118136742],[-75.73351926210421,-9.267509075683222],[-75.73185719805122,-9.267512475120611],[-75.73041281579879,-9.267946156989524],[-75.730197803186,-9.268808063641188],[-75.72969477459412,-9.270173078924415],[-75.72998679885166,-9.271608262011625],[-75.7303501987027,-9.27261256551742],[-75.72970218860507,-9.273762510631286],[-75.72905121074473,-9.273476680004705],[-75.72832945084343,-9.27390888428755],[-75.72724754483829,-9.274916130375061],[-75.72580401064653,-9.2757805281488],[-75.72493608753035,-9.275423343512443],[-75.72385254835638,-9.27564090300524],[-75.72248141498528,-9.276576929981275],[-75.72168663912703,-9.276650325452124],[-75.72024249699359,-9.27722754631418],[-75.71995606921718,-9.278520325352702],[-75.71959590962348,-9.279095362660826],[-75.71916509119598,-9.280460221462022],[-75.71844622531302,-9.282328182599485],[-75.7178702823876,-9.28340617565442],[-75.71707767839212,-9.284556389665624],[-75.71722425709373,-9.28556114373174],[-75.71773173732976,-9.286349803300709],[-75.7181672430238,-9.287282186223877],[-75.71816841304178,-9.287856496879783],[-75.71751975363367,-9.288719268679245],[-75.71687123721779,-9.28965382706241],[-75.71643966965502,-9.29065973945535],[-75.71716586051599,-9.292381219018012],[-75.7173133214526,-9.293816704277447],[-75.7174603444193,-9.295036821691895],[-75.71710250327789,-9.29676047761393],[-75.71746589953159,-9.297764791911561],[-75.7179733995527,-9.29855345058121],[-75.71746955527573,-9.299559510462984],[-75.71667706549414,-9.300781514655114],[-75.71646127406848,-9.301284471301244],[-75.71566877619301,-9.30250647549343],[-75.71530902669019,-9.303296876149886],[-75.71531048539055,-9.304014762671102],[-75.71589172172554,-9.305521164869845],[-75.71596676835162,-9.306885007437074],[-75.71604123131772,-9.307961690179809],[-75.71546465976621,-9.30875252790679],[-75.71488881576619,-9.309902307545428],[-75.71387932946743,-9.311052952331863],[-75.71243648955232,-9.312348042628003],[-75.71171535647846,-9.313139160943479],[-75.71077754434816,-9.314002502913127],[-75.71150362009593,-9.315652200388683],[-75.71107360836032,-9.317447784087904],[-75.71093152806753,-9.318668481565112],[-75.71035608966179,-9.320033620055483],[-75.70985234161225,-9.321111460225666],[-75.70913430940084,-9.322545042519664],[-75.70880249104209,-9.322935114463917],[-75.70847067358267,-9.323325188206809],[-75.70791113339203,-9.3239816986964],[-75.70707767409533,-9.326731330886162],[-75.70661426423686,-9.328225016671126],[-75.70661532543687,-9.328751460011802],[-75.7066177338213,-9.329947945940887],[-75.70683846612229,-9.331885811381028],[-75.70684092486874,-9.333106221075184],[-75.7065587904558,-9.334106536087745],[-75.70576095060733,-9.335190247032244],[-75.70569083946066,-9.33626722115531],[-75.70504163326473,-9.336914610720669],[-75.70395918856565,-9.337778223386238],[-75.70316570863054,-9.338569473002735],[-75.70172171398588,-9.339362006851104],[-75.70071081305355,-9.339866524720321],[-75.69890555534704,-9.340731550220823],[-75.698328465786,-9.341306994921808],[-75.69833075366131,-9.342455616233678],[-75.69855031144766,-9.34381917911179],[-75.6981912004635,-9.344968510888009],[-75.69761496076177,-9.345974688580952],[-75.69653075519017,-9.345976817276267],[-75.69602507719554,-9.346121386892435],[-75.69508657348655,-9.346697538460603],[-75.69407592436437,-9.347345616007317],[-75.6924873133388,-9.348138397169237],[-75.6923775960492,-9.348163178887546],[-75.68992247384307,-9.348717704458466],[-75.68862268638782,-9.349366329692316],[-75.68876979029352,-9.350658251676919],[-75.68956813556099,-9.352307852025717],[-75.69005425869705,-9.353225204579473],[-75.69036620653515,-9.35381387471051],[-75.69159627854538,-9.354457581552083],[-75.69268249949772,-9.355460510893806],[-75.69326274927641,-9.356464424993192],[-75.69384399730262,-9.35797086226546],[-75.69406212876419,-9.358616535924341],[-75.69399212283815,-9.35976530022839],[-75.69370498369801,-9.360770909549785],[-75.6944300962719,-9.361918114429386],[-75.6950103622384,-9.362922024032116],[-75.69501236053196,-9.363927067679981],[-75.69457994041187,-9.364574016577535],[-75.69393080526243,-9.3652931792368],[-75.69393223158716,-9.366011067556656],[-75.69364494405886,-9.366944888495766],[-75.69306780503513,-9.367520329599472],[-75.69234524113995,-9.36766531919909],[-75.6911159731236,-9.367452352543978],[-75.6902488396122,-9.367597620034076],[-75.68952698168482,-9.368101547948015],[-75.68844468447458,-9.369108700506104],[-75.68736111202566,-9.369469749529287],[-75.68649368803324,-9.369471430362182],[-75.68562682701639,-9.36976026652303],[-75.68497780698016,-9.37055120227609],[-75.684690352178,-9.3714132276383],[-75.68396918043328,-9.372276091168601],[-75.68375400864056,-9.373137977135912],[-75.68339398304585,-9.373856565128335],[-75.68259953633947,-9.374217042182693],[-75.68158836650986,-9.374649724904828],[-75.6807223274734,-9.375369282366421],[-75.68029014567367,-9.376159796337504],[-75.67971366945022,-9.377094163165054],[-75.67957091106865,-9.378027696321055],[-75.67921864752253,-9.378847720645751],[-75.67885069080671,-9.37939307313178],[-75.67841933728255,-9.380614317396805],[-75.67834844462499,-9.381332345111616],[-75.67762668022709,-9.38190804252207],[-75.67761295657266,-9.381910626274362],[-75.67750888702545,-9.381930209911218],[-75.67648611054551,-9.3821226819162],[-75.6760797968451,-9.382223414978569],[-75.6755790147597,-9.382346161646012],[-75.67516391738087,-9.382405858643438],[-75.67470763734752,-9.382471479475157],[-75.67408581370927,-9.382560908958737],[-75.67336403851954,-9.383136597375994],[-75.67278739322359,-9.383999165029422],[-75.67148785667922,-9.384863105947545],[-75.67112834639602,-9.385868839375405],[-75.67112986625028,-9.386658517876242],[-75.67113207498522,-9.38780714368471],[-75.67099012059754,-9.38917140893335],[-75.67113608146497,-9.389889026557285],[-75.67092087010201,-9.39075090532998],[-75.67085037404547,-9.391684299990402],[-75.6709262561418,-9.393550679220425],[-75.67150651851097,-9.394554626594697],[-75.67194164559044,-9.395271692034896],[-75.67194255930161,-9.395745132032175],[-75.6719435854281,-9.3962767374814],[-75.67194510618168,-9.397066416881614],[-75.671802462014,-9.398071737520638],[-75.67151509444602,-9.399005544070576],[-75.67137355554513,-9.400585178962785],[-75.6713040307564,-9.402021094997508],[-75.67079992117937,-9.403027102718568],[-75.66993406740323,-9.403890218059075],[-75.66921265913686,-9.404681268026025],[-75.66870826267615,-9.405543694485857],[-75.6687093661443,-9.406118006940403],[-75.66892845268592,-9.407266219960036],[-75.66878552073513,-9.408127962035792],[-75.66849800118177,-9.408989977505428],[-75.6685000696225,-9.410066813132858],[-75.66922604734418,-9.411644800467116],[-75.66995064910316,-9.412504894984863],[-75.6701690557573,-9.41329416339488],[-75.67046058538767,-9.41451402630122],[-75.67068148586185,-9.416595493687055],[-75.67045087270958,-9.417935813586894],[-75.66896038041716,-9.418436896945195],[-75.6674962310662,-9.418052165175254],[-75.66554502598211,-9.418055854194279],[-75.66447186408521,-9.41805787856822],[-75.66252065720255,-9.418061550500113],[-75.6610561472234,-9.417483036412932],[-75.65978731353363,-9.417194782113484],[-75.65812879280952,-9.41719788207655],[-75.6568601434808,-9.417006492855307],[-75.655591130826,-9.41662134739721],[-75.65402816576722,-9.415558600548934],[-75.6522704525193,-9.414689962471755],[-75.65070877439041,-9.414305339519728],[-75.64885550547717,-9.414502506885128],[-75.64719627248996,-9.414118046710428],[-75.64524346301539,-9.413249729691245],[-75.64348649980207,-9.412768551927059],[-75.64192590985283,-9.412965149122272],[-75.64046269849467,-9.41306468608633],[-75.63821883333247,-9.413068753719983],[-75.63626817683485,-9.413362909370733],[-75.6348042532137,-9.413074913176672],[-75.63333980169045,-9.412496282177642],[-75.63265530160083,-9.411625612531964],[-75.6311913878722,-9.41133760194873],[-75.63060559467243,-9.411096454137976],[-75.6300198014726,-9.410855307226598],[-75.62957087609504,-9.410856108522523],[-75.62917748745105,-9.410856810893051],[-75.62915104468493,-9.410937024124337],[-75.62863861008373,-9.41663043594582],[-75.62789061066309,-9.41841368634249],[-75.62771673573872,-9.419337436673345],[-75.62777736083649,-9.42129056091062],[-75.62871486000273,-9.426235811433514],[-75.6300586108162,-9.43083743639852],[-75.6300586108162,-9.433315936481222],[-75.62977536034458,-9.434753436222081],[-75.6298984856266,-9.437167561034073],[-75.6313534852751,-9.443722186129946],[-75.63252348527061,-9.447690936587435],[-75.6336308600761,-9.450222186404744],[-75.63636136008864,-9.455163685855382],[-75.64106823541067,-9.461657810859265],[-75.64414261009335,-9.466653811024514],[-75.64908598552978,-9.47406993627851],[-75.65141211078026,-9.478208561475867],[-75.6526874852392,-9.480620686195664],[-75.653503860115,-9.48280031098551],[-75.65478511074423,-9.487464436134758],[-75.65583786072864,-9.490337436423488],[-75.65740236003086,-9.492062060915316],[-75.65818361008547,-9.492446811571028],[-75.65956248572007,-9.4929624360675],[-75.66030873506003,-9.493222186354785],[-75.66079686008698,-9.493595311474394],[-75.6608242354501,-9.494483936084748],[-75.66105473528779,-9.495230061318239],[-75.66162886068332,-9.496263186296972],[-75.66188288138983,-9.496744265135703],[-75.66183011007149,-9.497414102678647],[-75.66157036068358,-9.498130852456825],[-75.6610253607318,-9.499078102072701],[-75.66093948536894,-9.499738226937552],[-75.66093948536894,-9.500369102252193],[-75.6612558605695,-9.500628852539478],[-75.66220311018537,-9.501058602572414],[-75.66307811006669,-9.501527352605194],[-75.66371098547359,-9.502050602453266],[-75.66539848505198,-9.504915977390397],[-75.667585985205,-9.507943352603604],[-75.66819136024304,-9.50882622694877],[-75.66874798573093,-9.50959372726868],[-75.66895698547648,-9.510037102030594],[-75.66924223514098,-9.511386727215665],[-75.67061523550467,-9.514374977423245],[-75.67172261031016,-9.517302727538777],[-75.67201948551082,-9.52074810224309],[-75.67243161063027,-9.522927727932256],[-75.6734766102573,-9.526316228610995],[-75.67527736056172,-9.53096285295328],[-75.67691798567648,-9.53945122819158],[-75.67772661019484,-9.541972603452848],[-75.67819923540634,-9.54421485343272],[-75.67843548550923,-9.54719922846158],[-75.67769536055243,-9.554951228016705],[-75.67758986018384,-9.560060603014392],[-75.67811523512995,-9.563849603276537],[-75.67849023533603,-9.5651074787271],[-75.67905473528776,-9.567003853045321],[-75.67957223577002,-9.568152352948687],[-75.68038861064582,-9.569759728328734],[-75.68137298517507,-9.571080103064276],[-75.68537111018856,-9.57503310369475],[-75.68701761057423,-9.577380853143836],[-75.68778510999476,-9.577845727997897],[-75.68865236041808,-9.578248103567091],[-75.69044923554372,-9.578410102943849],[-75.69125598587499,-9.578550728133564],[-75.69254886024169,-9.57889447869718],[-75.69307223509554,-9.579076228085398],[-75.69404098570288,-9.579197228269436],[-75.69521286078486,-9.57905660307972],[-75.69626173559061,-9.578792978513093],[-75.69769548515848,-9.579136728177389],[-75.69834173528284,-9.579621103031457],[-75.69900786042439,-9.580408228356987],[-75.69957223537034,-9.58155860334682],[-75.69997661013241,-9.582568478152723],[-75.70072261036012,-9.584353478630078],[-75.70315623517206,-9.58825385363241],[-75.70391011076299,-9.589972477847539],[-75.70460548545475,-9.591011728108697],[-75.7062929850332,-9.593015602887704],[-75.70976948527351,-9.59662697805254],[-75.71028911085375,-9.597419978649043],[-75.71092973571871,-9.599546853704283],[-75.71255461010713,-9.60367572845206],[-75.71267773538915,-9.605628853588655],[-75.71308973550288,-9.60701172850844],[-75.712976610682,-9.609824228705122],[-75.71309573577952,-9.610564478667698],[-75.71385161056332,-9.61246285307817],[-75.71388286020579,-9.61250010299733],[-75.7147753599948,-9.613374977872866],[-75.71610948536443,-9.613779353534312],[-75.71651361011499,-9.614058602922114],[-75.71796486048987,-9.615611353481142],[-75.71848236007281,-9.615953103053243],[-75.71974611079435,-9.616611353730946],[-75.72030661056158,-9.616837853384197],[-75.72091798587633,-9.617109353313936],[-75.72125198509099,-9.61750785370441],[-75.72196273549179,-9.617203228146423],[-75.72282423564991,-9.6168028535688],[-75.7233437353251,-9.6168028535688],[-75.72374798508139,-9.616576228010445],[-75.72524986009296,-9.616335978622487],[-75.7279121105554,-9.615525353112503],[-75.7286679853392,-9.615470728291427],[-75.72975973532351,-9.615007853529562],[-75.73149798544364,-9.613683603615357],[-75.73305473528774,-9.61213285314858],[-75.73490036086292,-9.611097603071869],[-75.73577148556558,-9.610290978645708],[-75.73715236039305,-9.609367228314909],[-75.73836523556713,-9.608160103406021],[-75.74021098524872,-9.605515602862738],[-75.74111136040091,-9.604230477954161],[-75.74180661008694,-9.603197227969645],[-75.74227148584038,-9.602206978169477],[-75.74248048558593,-9.601046853629327],[-75.74283986007146,-9.599824228005673],[-75.74292386034784,-9.598326228172823],[-75.7430292357106,-9.597439478648994],[-75.74304886071633,-9.597121103356187],[-75.7435546106567,-9.596677728594273],[-75.74430073499087,-9.596011603452666],[-75.7448261108363,-9.595525353512187],[-75.74534961069594,-9.595404353328206],[-75.74567186026809,-9.595132853398411],[-75.74578511009474,-9.594968853030082],[-75.74654673514368,-9.594549728487152],[-75.74683223571907,-9.594135728281174],[-75.7472748604464,-9.593750228490194],[-75.74790298563425,-9.593150603717334],[-75.74878823508897,-9.592065603145045],[-75.74943873540929,-9.591326853251644],[-75.74963048525865,-9.591109103102553],[-75.74997311077038,-9.590723603311574],[-75.75025873545223,-9.590138228296553],[-75.75041573549777,-9.589253102948305],[-75.75041573549777,-9.588735353353854],[-75.75041573549777,-9.588439353193564],[-75.75052998537046,-9.587768228720734],[-75.75061561072181,-9.587325728099813],[-75.75082973570369,-9.586611853454201],[-75.75104386068557,-9.585883728151487],[-75.750986860755,-9.585355478072813],[-75.7508868606401,-9.585069978396746],[-75.75058711030687,-9.584698728363549],[-75.75040148573993,-9.584327603336192],[-75.75038723508277,-9.58351385358145],[-75.75041573549777,-9.582857102972866],[-75.75051573561268,-9.582200353263659],[-75.75070123517384,-9.581657853427146],[-75.75112961014338,-9.580886852945866],[-75.75131523560958,-9.580572852854857],[-75.75157211076424,-9.58018735306382],[-75.75187198520393,-9.579787603515058],[-75.75211473560654,-9.579273603194167],[-75.75225735998913,-9.578912228616389],[-75.75232886058842,-9.578731103357711],[-75.75231461083058,-9.57830285339395],[-75.75231461083058,-9.578090853510048],[-75.75231461083058,-9.577574728091179],[-75.75231461083058,-9.576917978381971],[-75.75238598552477,-9.57631835360911],[-75.7524527350057,-9.576204852871626],[-75.75250286051858,-9.576119603436894],[-75.75252873581246,-9.576075603206505],[-75.75281423548853,-9.575775852873278],[-75.75324248545229,-9.575233228030982],[-75.7534709851978,-9.574947728354914],[-75.75379936005237,-9.574533728148992],[-75.75397061075506,-9.574133978600173],[-75.75402773569141,-9.573948478139698],[-75.75402773569141,-9.573634353042905],[-75.7538861104556,-9.573303853090295],[-75.75385648498877,-9.573234603494086],[-75.75345673543995,-9.572820478282381],[-75.75337486026154,-9.57263922801792],[-75.75325686021591,-9.572377978560837],[-75.7531711107581,-9.572120978400392],[-75.753156860101,-9.571664103015905],[-75.75321398503735,-9.571335728161273],[-75.75341386026139,-9.571092978657987],[-75.75381361070953,-9.570650478037066],[-75.75424186067329,-9.570164978131174],[-75.75472736057918,-9.569679603231066],[-75.75504136067025,-9.56920847808874],[-75.75541261070339,-9.568708853430792],[-75.75564098544311,-9.568366102913274],[-75.75584086066715,-9.567766478140413],[-75.75602648523409,-9.56700985332202],[-75.75618748546407,-9.566601978398523],[-75.75624061021597,-9.566467353485507],[-75.75652623579708,-9.566053353279585],[-75.75680261005238,-9.565597227929686],[-75.75681173547315,-9.56558222813726],[-75.75708298539143,-9.564939728185834],[-75.75714123537966,-9.564555228441009],[-75.75715436008562,-9.564468603043565],[-75.75715436008562,-9.563883228028487],[-75.75708298539143,-9.563269353497844],[-75.75706198532231,-9.56318210307154],[-75.75699736004009,-9.562912478228213],[-75.75682598523099,-9.562569853615798],[-75.75646911086073,-9.5620129781164],[-75.7562692356367,-9.561498978694885],[-75.75621211070029,-9.56069960370371],[-75.75618361028535,-9.559857228528244],[-75.75618411030842,-9.55983385334963],[-75.75619786004319,-9.55920047791966],[-75.75624061021597,-9.558715103019551],[-75.75624848557914,-9.558689353630712],[-75.75639773526723,-9.55820110359798],[-75.75664036066405,-9.557644353104365],[-75.75684023498883,-9.55733972844564],[-75.75704011021287,-9.556873353522406],[-75.75713711018943,-9.556639228517554],[-75.75721148502197,-9.556459353316484],[-75.75723998543697,-9.5560167285891],[-75.75712586056994,-9.555531353688991],[-75.75694023510374,-9.555060228546665],[-75.75694023510374,-9.554517728710152],[-75.75704011021287,-9.554017978147101],[-75.75705448587576,-9.553532603246992],[-75.75696873551868,-9.553147103456013],[-75.75665473542767,-9.552704603734412],[-75.75625498497953,-9.55199072818948],[-75.7559837350613,-9.551362477995895],[-75.75576948507364,-9.550805728401599],[-75.75554111033392,-9.550448853132025],[-75.75549873517843,-9.550377478437838],[-75.75538411028845,-9.550063353341045],[-75.7552698604157,-9.549620728613661],[-75.7549557353189,-9.549220978165579],[-75.75492661077442,-9.54918572833867],[-75.75468448540062,-9.548892603310946],[-75.75462736046427,-9.548578603219937],[-75.75462736046427,-9.54822160294458],[-75.75467023564283,-9.547921853510672],[-75.75481298503121,-9.547693352865906],[-75.75498436073963,-9.547422102947621],[-75.75505573543381,-9.547122353513771],[-75.75513211035855,-9.546881978220654],[-75.75525561065785,-9.546494103320185],[-75.75548648551285,-9.545570477995113],[-75.75555536009176,-9.545294852875088],[-75.75578386073653,-9.544695228102228],[-75.75604073499187,-9.544366978253379],[-75.756382110446,-9.544025603698628],[-75.75639773526723,-9.544009977978078],[-75.75645598525546,-9.543964853595071],[-75.75696873551868,-9.543567478256477],[-75.757363610742,-9.543315478326633],[-75.75779686003705,-9.543039228177804],[-75.75787598508862,-9.54298160321838],[-75.75799273507664,-9.542843103126643],[-75.75839648570923,-9.542553728271912],[-75.7593101105731,-9.541954103499052],[-75.75982410999467,-9.54161147798726],[-75.75986698517318,-9.541482978356726],[-75.7598527354154,-9.54122597819628],[-75.7597711102485,-9.540999228531518],[-75.75976698505826,-9.540897728347431],[-75.75980986023683,-9.540640728186986],[-75.75986698517318,-9.540455103620104],[-75.76000973546087,-9.540283727911685],[-75.76003786085857,-9.540263227865637],[-75.76009536081222,-9.540226602975281],[-75.76032811075368,-9.540071478016273],[-75.76056648505522,-9.539912602884272],[-75.76079498569999,-9.539612728444638],[-75.76095198574552,-9.539241603417224],[-75.76120898500659,-9.538670478159986],[-75.76150161001124,-9.537917978531823],[-75.76150873533982,-9.53789960358381],[-75.7615851102646,-9.537696228198342],[-75.76172298532748,-9.537328478326572],[-75.76182048532712,-9.537011478097213],[-75.76189611021726,-9.536930102941824],[-75.76212273577562,-9.536685978375147],[-75.76256523549716,-9.536428978214701],[-75.7628926103057,-9.536252353163547],[-75.76346473560903,-9.535943603314593],[-75.76429273512161,-9.535658103638525],[-75.76509223511852,-9.535529603108671],[-75.7658632355998,-9.535501103592992],[-75.76632673539046,-9.535427852913017],[-75.76640573543631,-9.53541535323592],[-75.76667698535454,-9.535286978611111],[-75.76693398551498,-9.53510135314491],[-75.76703386062411,-9.534872853399406],[-75.76709098556051,-9.53440172825708],[-75.76709098556051,-9.533673602954366],[-75.76711961008192,-9.532674228632686],[-75.7671623602547,-9.532460103650806],[-75.76746223559365,-9.532188853732578],[-75.76793336073598,-9.5317748535266],[-75.76876136024856,-9.531317978142113],[-75.76984636082085,-9.530832603242004],[-75.77031786008115,-9.53063610317355],[-75.77036036024242,-9.53061835325434],[-75.77067448533921,-9.530332853578273],[-75.77081723562691,-9.530061603660045],[-75.77103136060879,-9.529490478402806],[-75.7713739852212,-9.528976603087699],[-75.7718594851271,-9.52850547794543],[-75.77187561087072,-9.52847972855659],[-75.77196448547261,-9.528338353332288],[-75.772053610086,-9.52797372860465],[-75.77204886076629,-9.527688603046556],[-75.7721734852181,-9.527534603139372],[-75.77223061015451,-9.526949228124352],[-75.77238773520577,-9.526463853224186],[-75.77274461047534,-9.526121228611771],[-75.77304436080857,-9.52590710362989],[-75.77323723570981,-9.525857103122746],[-75.77381536039053,-9.525707228405793],[-75.77420361030835,-9.525443727945628],[-75.77421511083867,-9.525435978487565],[-75.77426961065396,-9.525363228729987],[-75.77481473561153,-9.524636478490663],[-75.7751002352876,-9.524051103475585],[-75.77579986017537,-9.522994603318239],[-75.77582286033669,-9.522957853422156],[-75.77622811013913,-9.522309353194032],[-75.77622811013913,-9.521695476864693],[-75.77617098520278,-9.520981602219138],[-75.77588548552671,-9.520139227043671],[-75.77584398541154,-9.519558102224607],[-75.77584261034815,-9.519539602270754],[-75.77602823581441,-9.518740102273853],[-75.77611386026638,-9.518376102575019],[-75.77604358904034,-9.51807364708111],[-75.77586111030195,-9.517942102346126],[-75.77583161074023,-9.517904602415399],[-75.7756982349855,-9.517782352173754],[-75.77565373563135,-9.517693352566141],[-75.77562035999159,-9.517526602070973],[-75.77562035999159,-9.517326352728958],[-75.7757203601065,-9.51718185236058],[-75.77595398508828,-9.516992852637998],[-75.7763542355595,-9.516737102535217],[-75.77678798577688,-9.516436852178913],[-75.7770882352338,-9.516025352088263],[-75.77722161008921,-9.515558352136168],[-75.77722161008921,-9.515135727431812],[-75.77712148586784,-9.514857727202298],[-75.77692136063223,-9.514290602129563],[-75.7768752353038,-9.514029477678207],[-75.77685461025203,-9.51381247756376],[-75.77678011041371,-9.513381852490454],[-75.77675461013712,-9.513234226977943],[-75.77673236001039,-9.512667101905208],[-75.77675461013712,-9.51202210273783],[-75.77688798499247,-9.511588477526175],[-75.77688798499247,-9.511132602187786],[-75.77671011078297,-9.510765602350602],[-75.77644323516711,-9.510476477507382],[-75.77639323555934,-9.510411727219378],[-75.77614298571018,-9.510087227543465],[-75.77600948584904,-9.509742601939479],[-75.77601411016303,-9.509637227476048],[-75.77596423556099,-9.509426227638244],[-75.77626448501792,-9.509266102448635],[-75.77730523534831,-9.508685602658375],[-75.77778561001787,-9.508345352256129],[-75.77818586048903,-9.507905102638347],[-75.7782659855867,-9.507464727115405],[-75.7782659855867,-9.506864352307957],[-75.77828598560973,-9.506103727305117],[-75.77844611079934,-9.505203102141422],[-75.77852610999196,-9.503922102423019],[-75.77834598567864,-9.502521102566789],[-75.77800573527645,-9.501119977704775],[-75.77762548572753,-9.499959227236502],[-75.77724523527934,-9.499498852589909],[-75.77722523525637,-9.499238602279604],[-75.77730523534831,-9.498998476998054],[-75.77751511013417,-9.498769977252607],[-75.7778809858188,-9.4985748522476],[-75.77829573515999,-9.498416227127109],[-75.77855186028012,-9.498306477461938],[-75.77880798540019,-9.498013727451507],[-75.7788689855152,-9.497782102561928],[-75.77884461029049,-9.497538102101657],[-75.77874698528512,-9.497367352321419],[-75.77860061072954,-9.497257602656191],[-75.77849086016505,-9.497111227201344],[-75.77849086016505,-9.496940477421049],[-75.77855186028012,-9.496696476960778],[-75.7788568608554,-9.496293977285177],[-75.77914948586005,-9.495891477609575],[-75.77927148519086,-9.495659727714212],[-75.77932023564034,-9.495281602364003],[-75.77934473587084,-9.494854727463633],[-75.77945448553606,-9.494586477683754],[-75.77956423520124,-9.494366852448252],[-75.77957648576614,-9.494074102437821],[-75.77946661019587,-9.493854602208103],[-75.77930811008116,-9.49362285231274],[-75.77897873518043,-9.493256977527437],[-75.7788568608554,-9.492976477182651],[-75.77884461029049,-9.492464101936719],[-75.77882023506578,-9.492183602491195],[-75.77866161084461,-9.491793352481182],[-75.77832011038475,-9.491451852021328],[-75.77822261038511,-9.491159102010897],[-75.77818598549482,-9.490951727340303],[-75.77821036071953,-9.490744352669708],[-75.7782713608346,-9.490597977214804],[-75.77838111049982,-9.490439477100153],[-75.77856411084502,-9.490354102659637],[-75.77869823573496,-9.49034185209473],[-75.77894223529586,-9.490354102659637],[-75.7794056100808,-9.490427227434566],[-75.77984473554608,-9.490561477330289],[-75.78024723522168,-9.490622352439573],[-75.78051561000734,-9.490597977214804],[-75.78066198546225,-9.490488227549633],[-75.78068636068696,-9.490232102429559],[-75.78083273524248,-9.489927226860004],[-75.78089373535755,-9.489792976964281],[-75.78110098502242,-9.489634476849574],[-75.78129623503321,-9.48945147740369],[-75.78141811025756,-9.48929297728904],[-75.78145473514786,-9.489085602618445],[-75.78145473514786,-9.488817226933406],[-75.78141811025756,-9.4885854770381],[-75.7813937350328,-9.488365977707645],[-75.78132061025792,-9.487902477017656],[-75.7814059855977,-9.487670727122293],[-75.78156448571241,-9.487548726892157],[-75.78183286049807,-9.487487727676466],[-75.78206461039343,-9.487280477112279],[-75.78206461039343,-9.487121851991844],[-75.78206461039343,-9.486902352661389],[-75.7821377351683,-9.486755977206542],[-75.78219873528337,-9.486719352316186],[-75.78225973539844,-9.486719352316186],[-75.78234511073822,-9.48676822687213],[-75.78249148529375,-9.486951102211549],[-75.78258911029917,-9.487012102326617],[-75.78274761041388,-9.487024351992204],[-75.78297936030918,-9.48697547743626],[-75.78323548542926,-9.486755977206542],[-75.7833574856594,-9.486451102536307],[-75.7833574856594,-9.48601197707103],[-75.78334523509449,-9.485731477625563],[-75.78340011082639,-9.485188851883947],[-75.78325723553297,-9.484617227503009],[-75.78330486003125,-9.484117101922664],[-75.78337636063048,-9.483450227645847],[-75.78363823511643,-9.48278335246971],[-75.78406698510327,-9.481902102300126],[-75.78432923550577,-9.481246227631232],[-75.78437211068433,-9.48061810244343],[-75.78454348549343,-9.480032727428409],[-75.78487186034806,-9.479747226852965],[-75.78522873561764,-9.479590102701025],[-75.7856998607599,-9.479447352413331],[-75.78589973508468,-9.479290352367798],[-75.7860139858567,-9.478890601919716],[-75.78611386006656,-9.478305226904638],[-75.78622811083858,-9.477762727068125],[-75.78609961030872,-9.477163102295265],[-75.78589973508468,-9.476791977267908],[-75.78575698569631,-9.476349352540524],[-75.78574273503915,-9.475920977571036],[-75.7856856101028,-9.475649727652751],[-75.7855142352937,-9.475492727607275],[-75.78534298549033,-9.475292852383177],[-75.78520011019691,-9.47500735270711],[-75.78508598532994,-9.474650352431752],[-75.78508598532994,-9.47423635222583],[-75.78508136011664,-9.474203852525704],[-75.78509661081989,-9.474028852549452],[-75.78515998514519,-9.473889227405891],[-75.78526373543298,-9.473807727244775],[-75.78554286071443,-9.47379385250423],[-75.78584261014828,-9.473765227083504],[-75.78625661035426,-9.473865227198417],[-75.78654223503605,-9.473893727613415],[-75.78674211026015,-9.47383660267701],[-75.78704186059338,-9.473551102101624],[-75.78725598557526,-9.473222727246991],[-75.78738448520579,-9.472908602150198],[-75.7874844853207,-9.472680227410535],[-75.78761298585056,-9.472537477122842],[-75.78772711071753,-9.47242322725009],[-75.78795561046303,-9.472123351911137],[-75.78799836063581,-9.471852101992852],[-75.78808411009356,-9.471480976965495],[-75.78822686038126,-9.471295352398556],[-75.78865511034502,-9.471109726932298],[-75.78896923544181,-9.470966977543924],[-75.7890977350724,-9.470752852562043],[-75.7891119857295,-9.470538727580163],[-75.78901211062038,-9.470395977292469],[-75.78878361087493,-9.470310226935396],[-75.7884838605417,-9.470253101998992],[-75.7882411101391,-9.470181727304805],[-75.78806986033572,-9.470038977017111],[-75.78806986033572,-9.469667851989755],[-75.78814123502991,-9.469467977664976],[-75.78844098536314,-9.469139601911081],[-75.78888361009052,-9.468696977183697],[-75.78922623560226,-9.468282976977775],[-75.78952598503616,-9.467783227314044],[-75.78975448568093,-9.467297852413935],[-75.7897688604445,-9.467272352137286],[-75.78988298531146,-9.467069477674215],[-75.79022561082326,-9.46679822685661],[-75.79053973502073,-9.466469852002035],[-75.79081098583828,-9.46641272706563],[-75.79125348555988,-9.466298477192936],[-75.79161048583524,-9.466127227389563],[-75.79178173563855,-9.465927352165522],[-75.79182461081712,-9.465584602547324],[-75.79181036015996,-9.465042102710811],[-75.79178173563855,-9.464485352217196],[-75.79182461081712,-9.46424260271391],[-75.79196736020549,-9.464071352011217],[-75.79232423547506,-9.463714352635236],[-75.79265261032964,-9.46324322749291],[-75.79296673542643,-9.462543727610921],[-75.79299523584143,-9.461944101938684],[-75.79279536061733,-9.461558602147704],[-75.79253848546267,-9.461230227293129],[-75.79219573584447,-9.460973227132683],[-75.79206723531462,-9.46073060263518],[-75.79211011049318,-9.46043072729617],[-75.79225286078088,-9.46000247733241],[-75.79238136041141,-9.459559852605082],[-75.79248136052632,-9.458674727256835],[-75.7924527351056,-9.458274977708015],[-75.79226711053866,-9.457975102369005],[-75.79192448502693,-9.457860977502037],[-75.79149623506316,-9.457703852450777],[-75.79123923580204,-9.457389852359768],[-75.79101086016306,-9.457004352568788],[-75.79071098572336,-9.456547477184301],[-75.7905253602571,-9.455962102169224],[-75.79039686062657,-9.45541960233271],[-75.79029698551744,-9.455062727063137],[-75.79006861077772,-9.454705727687156],[-75.78978298519655,-9.454305977239017],[-75.78976873543877,-9.454020477562949],[-75.78979723585371,-9.453820602338908],[-75.78988298531146,-9.453734976987562],[-75.79012561070834,-9.453720602223939],[-75.79065386078702,-9.45363497687265],[-75.79106786009362,-9.453435102547871],[-75.79138198519041,-9.453063977520515],[-75.79206723531462,-9.452078852057355],[-75.79239561016925,-9.45163622732997],[-75.79242423558998,-9.451307852475338],[-75.79225286078088,-9.45105085231495],[-75.79186736009058,-9.45083672733307],[-75.79141061061114,-9.450508352478437],[-75.79128211008128,-9.45020860214521],[-75.79128211008128,-9.449937352226982],[-75.79136773543263,-9.449666102308754],[-75.7916674857658,-9.449409102148309],[-75.79239561016925,-9.449152101987863],[-75.79268123575036,-9.448937977005983],[-75.79268123575036,-9.448652352324132],[-75.79255273522051,-9.44845247710009],[-75.79225286078088,-9.448295477054558],[-75.79175323522361,-9.448152727666184],[-75.79145336078392,-9.447967102199982],[-75.79131061049623,-9.447824351912288],[-75.79133923501763,-9.447553101994004],[-75.79139623584757,-9.447224727139371],[-75.79156761065667,-9.446867851869797],[-75.79158186041451,-9.446510852493816],[-75.79148198530532,-9.44625385233337],[-75.79116786020853,-9.44603972735149],[-75.79101086016306,-9.44582560236961],[-75.79099648539943,-9.445411602163688],[-75.79081098583828,-9.445140352245403],[-75.79059673585061,-9.444983227194143],[-75.79038261086873,-9.444954727678521],[-75.78999711017843,-9.44484047690645],[-75.78984011013296,-9.444654977345294],[-75.78985436079006,-9.444512102051817],[-75.78985436079006,-9.444183727197185],[-75.78988298531146,-9.443783977648422],[-75.79008286053556,-9.44322722715475],[-75.79029698551744,-9.442813226948829],[-75.7905253602571,-9.442441976915632],[-75.79062536037202,-9.442070851888275],[-75.79062536037202,-9.441842352142771],[-75.79062536037202,-9.441499727530356],[-75.7907252354812,-9.441157102018622],[-75.79085373511174,-9.441014352630248],[-75.79106786009362,-9.440842976921829],[-75.79133923501763,-9.440671727118456],[-75.79141061061114,-9.440400477200228],[-75.79136773543263,-9.440129227281943],[-75.79128211008128,-9.439857977363715],[-75.7908966102903,-9.439201227654507],[-75.79063961012986,-9.438415977415389],[-75.7905253602571,-9.437716352527616],[-75.79038261086873,-9.436774102242964],[-75.79035411045379,-9.435917477309658],[-75.79038261086873,-9.435360727715363],[-75.79041123539014,-9.434718226864618],[-75.79031123527523,-9.434147227512483],[-75.79016848498753,-9.433476227146116],[-75.78994011024787,-9.432690976906997],[-75.78971161050237,-9.43201997743995],[-75.78971161050237,-9.431663102170376],[-75.78975448568093,-9.431434602424929],[-75.78994923566864,-9.431076602103474],[-75.79016498572548,-9.430907102380843],[-75.79078236041755,-9.430506601898117],[-75.79131061049623,-9.430192602706427],[-75.79146761054176,-9.429992727482329],[-75.79149623506316,-9.429692852143376],[-75.79136773543263,-9.429464477403656],[-75.79113936069291,-9.429250227415992],[-75.79076811065971,-9.429136102549023],[-75.79038261086873,-9.42912185189192],[-75.78998286042065,-9.428950477082822],[-75.78965448556602,-9.42860785247035],[-75.78938323564779,-9.42800822769749],[-75.78901211062038,-9.427337227331122],[-75.78851236005733,-9.426708977137537],[-75.7882553607962,-9.426380602282904],[-75.78786998511168,-9.425780977510044],[-75.78737023544795,-9.425124351907243],[-75.78671348573874,-9.424410477261688],[-75.78634236071133,-9.423796602730988],[-75.78609961030872,-9.423396852282849],[-75.7860711107931,-9.423125602364621],[-75.78612811072367,-9.422854352446336],[-75.78621386018148,-9.422411727719009],[-75.78621386018148,-9.422351352632745],[-75.78621386018148,-9.421997727513087],[-75.78621386018148,-9.42162647747989],[-75.78637086022695,-9.421255352452533],[-75.78652786027249,-9.420941227355684],[-75.78685623512712,-9.42042722703485],[-75.78719886063885,-9.420013227728248],[-75.78722748516026,-9.41964197769505],[-75.78697048499987,-9.419156601895622],[-75.78688236043257,-9.4190574777204],[-75.7866278603874,-9.418771102104643],[-75.78625661035426,-9.418571226880545],[-75.78597111067819,-9.418200101853188],[-75.7856998607599,-9.417686102431617],[-75.78558560998789,-9.417129351938001],[-75.78552848505149,-9.416543976922924],[-75.78538573566311,-9.41580160186237],[-75.78510023508773,-9.415159101911001],[-75.78474336071747,-9.414702227425835],[-75.78434361026933,-9.414388227334769],[-75.78408661010894,-9.41404547771657],[-75.7840723603511,-9.413702852204835],[-75.78408661010894,-9.413303102656016],[-75.78418648521807,-9.412989102565007],[-75.78440073520574,-9.41244647772271],[-75.78445773513636,-9.412275227020075],[-75.78472898505458,-9.411989727344007],[-75.7850717355721,-9.411575602132302],[-75.78514311026629,-9.41119022734705],[-75.78514311026629,-9.410590602574189],[-75.78514311026629,-9.409890977686416],[-75.78525723513326,-9.4093342271928],[-75.78537148500601,-9.40883447752907],[-75.78525723513326,-9.40800647711717],[-75.78538573566311,-9.407321226992963],[-75.78561423540862,-9.406578726926682],[-75.78592823549963,-9.40580785235045],[-75.78632798504844,-9.404979726932822],[-75.78678486043293,-9.404323102229341],[-75.78724173581742,-9.403908977017636],[-75.78775573523893,-9.40343785187531],[-75.7887264850392,-9.402909602695956],[-75.7888632350502,-9.402839477160114],[-75.78978298519655,-9.402367101960124],[-75.79045398556292,-9.40183885188145],[-75.79101086016306,-9.40122497735075],[-75.79195311044765,-9.400311227481097],[-75.79273836068677,-9.39972597747186],[-75.79356636019935,-9.399311852260155],[-75.79426586008134,-9.398840727117829],[-75.79487986051709,-9.398383977638389],[-75.79529386072306,-9.398255477108535],[-75.7958648600752,-9.398141227235783],[-75.7962789852869,-9.398169727650782],[-75.79675011042923,-9.39842672691185],[-75.79723548532934,-9.398840727117829],[-75.79802073556846,-9.399583227184166],[-75.79832048500236,-9.399697352051135],[-75.7988344853232,-9.39981160192383],[-75.79954836086813,-9.399679602131869],[-75.79991948499622,-9.399308352098728],[-75.800461985732,-9.398583851963167],[-75.80090461045938,-9.397755727444803],[-75.80140436012306,-9.396899102511497],[-75.801932485196,-9.396256727565856],[-75.80221211050048,-9.395874852042766],[-75.80237423578234,-9.395629227406857],[-75.80276398576927,-9.394820726994908],[-75.80311211063537,-9.394293476962332],[-75.80349136013814,-9.39416097714735],[-75.80379836080567,-9.394094477677982],[-75.804346610008,-9.394087352349402],[-75.80509948555277,-9.394061602061242],[-75.80613511064678,-9.393808102062223],[-75.807091735695,-9.393285352237172],[-75.80830061068457,-9.392480977015452],[-75.80913686057761,-9.391982602415112],[-75.80936511031155,-9.391694852635283],[-75.80970723580026,-9.391143727401072],[-75.81015798500295,-9.390735977483303],[-75.81047686031883,-9.390525852685926],[-75.8109403601095,-9.390393101960058],[-75.81152798522828,-9.390539602420688],[-75.81222161073873,-9.391443102716948],[-75.8129697351651,-9.392130977062891],[-75.81357523520887,-9.392500227003836],[-75.81454461084508,-9.392561227118904],[-75.81528511081916,-9.392461727027012],[-75.81582273543086,-9.392273727350585],[-75.81599036006702,-9.392172852195301],[-75.81619811065423,-9.391984602507364],[-75.81656036027238,-9.392456352678494],[-75.81677973549637,-9.392679852193396],[-75.81680386070957,-9.392756227118127],[-75.8168184854847,-9.392802602458119],[-75.81682098559997,-9.392840352400299],[-75.81684636087084,-9.393221601995265],[-75.81693023524213,-9.393459102155816],[-75.81695286038615,-9.393486727530387],[-75.81705586063941,-9.39361272704565],[-75.81737723517125,-9.393654602178117],[-75.8178799858726,-9.39386410194669],[-75.81820123539865,-9.394269227642667],[-75.81828511066931,-9.394604476915049],[-75.81835498529432,-9.395009477605242],[-75.81850861018415,-9.395330852137079],[-75.81888573548827,-9.39566597730294],[-75.81947236056095,-9.395931476956036],[-75.82004510999377,-9.396085101845927],[-75.82063173506646,-9.396154977370259],[-75.82114861051991,-9.396378351879378],[-75.82139998542095,-9.396853352200424],[-75.82137211003482,-9.397565727676124],[-75.82120448539865,-9.398110477616399],[-75.82119048565238,-9.398160852241517],[-75.82119048565238,-9.398264102506289],[-75.82119048565238,-9.398375852263712],[-75.82120448539865,-9.398543476899874],[-75.82126898567509,-9.39867260245859],[-75.82128823566353,-9.398711102435357],[-75.82153961056451,-9.39903235196141],[-75.82162348583518,-9.399107851845827],[-75.82181898585748,-9.39928372686245],[-75.82204248537238,-9.39939547751925],[-75.82211586015876,-9.399444352075136],[-75.82237773554402,-9.399507227276672],[-75.82268961053705,-9.399507227276672],[-75.82282473547315,-9.399507227276672],[-75.82317398539107,-9.399632977679744],[-75.82336948541337,-9.399898352327057],[-75.82339748580529,-9.400233602498702],[-75.82339748580529,-9.400600352324375],[-75.82348123517085,-9.40073647730651],[-75.82392823509991,-9.40094597707514],[-75.82447298504019,-9.40114147709744],[-75.82510148524528,-9.401309102632922],[-75.82540886003085,-9.401448851882947],[-75.82559036030682,-9.401574602286018],[-75.82574411020249,-9.401728227175909],[-75.82599548510353,-9.40202147720936],[-75.8261351102471,-9.402342727634732],[-75.82612123550655,-9.402761852177662],[-75.82610723576028,-9.403194852360514],[-75.82619098512583,-9.403474227653419],[-75.82634473502145,-9.403585977410899],[-75.82639386048822,-9.403583852312863],[-75.82666598544682,-9.40357197766457],[-75.82675948526202,-9.40353235263592],[-75.82702911010529,-9.403418351875416],[-75.8274062354094,-9.403376477642269],[-75.82761573517797,-9.403446227261554],[-75.82788123573039,-9.403711601908867],[-75.82828623552132,-9.404298351987336],[-75.82876111083658,-9.404787227048871],[-75.82931986052313,-9.405415727253967],[-75.82973898506606,-9.405974476940514],[-75.82991811023254,-9.4061767272741],[-75.83008810997825,-9.40640747712331],[-75.83043736079554,-9.40651922688079],[-75.8307586103216,-9.4065611020132],[-75.83130336026181,-9.40649135239397],[-75.83148661061853,-9.40647510254388],[-75.83177823557708,-9.406449352255777],[-75.83233698526362,-9.406449352255777],[-75.83258848517039,-9.406449352255777],[-75.83289573584949,-9.406547227272654],[-75.83313323511067,-9.406812601920024],[-75.83342648514412,-9.407580852274464],[-75.83366398530467,-9.408027852203588],[-75.833733860829,-9.408279227104629],[-75.83377573506209,-9.40847472712693],[-75.83384561058642,-9.408558602397534],[-75.83406898509554,-9.408684351901286],[-75.83451598502467,-9.408796102558028],[-75.8350048600862,-9.409047477459069],[-75.83534011025785,-9.40935472723885],[-75.83554961002642,-9.409773852681099],[-75.83571673553888,-9.410052227028586],[-75.83571723556196,-9.41005322707474],[-75.83587098545757,-9.410262726843314],[-75.83608048522615,-9.410374477500113],[-75.83618248543331,-9.410385727119547],[-75.83633186012719,-9.410402351986932],[-75.83663911080629,-9.410486227257536],[-75.83703023585667,-9.410681727279837],[-75.837365485129,-9.410891227048467],[-75.83749123553207,-9.411072852330221],[-75.83764486042196,-9.411449977634334],[-75.83768673555437,-9.411743352673568],[-75.83771473504697,-9.412288102613786],[-75.83777061082498,-9.412874727686471],[-75.83789636032873,-9.413461351859837],[-75.83820361010851,-9.413908352688281],[-75.83856673566629,-9.414383227104224],[-75.83881823557306,-9.414648727656584],[-75.83891598558421,-9.414983851923182],[-75.83923723511026,-9.41554260250905],[-75.83941886039207,-9.415877852680694],[-75.8394246106572,-9.415893477501925],[-75.83943273513256,-9.415905852173296],[-75.8394886100113,-9.415989602438174],[-75.83974011081744,-9.416227102598668],[-75.84002273536089,-9.416443727695821],[-75.84015911035465,-9.416548352124721],[-75.84026848500253,-9.416585602043881],[-75.8407737358192,-9.416757851893294],[-75.84123461048887,-9.416981352307516],[-75.84179336017542,-9.417302602732889],[-75.8419609857109,-9.417651852650806],[-75.84205886072778,-9.417966976894434],[-75.8420867352146,-9.418056852441737],[-75.84222636035821,-9.41843397684653],[-75.84225436075013,-9.418643602520206],[-75.8422683604964,-9.418922851908064],[-75.84243598513257,-9.419327977604041],[-75.842659360541,-9.419677227521959],[-75.84288286005591,-9.419984477301739],[-75.84317623509514,-9.420403477738262],[-75.84348348577419,-9.420822602281248],[-75.84351198528987,-9.42086172728682],[-75.84370698528909,-9.421129852060972],[-75.84405623520706,-9.421255602464043],[-75.84453111052227,-9.421283476950862],[-75.84511786060074,-9.421269602210316],[-75.8453614851444,-9.421192602256724],[-75.84564861079474,-9.421101977574153],[-75.84599286048211,-9.421070352015079],[-75.8461653603431,-9.421269602210316],[-75.84659836052589,-9.421842227536729],[-75.8471012353337,-9.422470851848288],[-75.84750636013035,-9.422903852031084],[-75.84772986054458,-9.423183227324046],[-75.8479393603132,-9.423490477103769],[-75.84827461048485,-9.423783852143004],[-75.84872161041397,-9.423951477678486],[-75.8491406108505,-9.424146977700786],[-75.84951773525523,-9.424524102105579],[-75.84969936053704,-9.424733601874209],[-75.84975461038692,-9.424794726995003],[-75.84996473518436,-9.425026976913387],[-75.85025811022359,-9.425096852437719],[-75.85056536000332,-9.425152727316458],[-75.85075811079815,-9.425158727593157],[-75.85101236083176,-9.425166602057004],[-75.85154311012639,-9.425208602195198],[-75.85185036080549,-9.425487852482377],[-75.85212973519907,-9.425892977279034],[-75.85241436073414,-9.426313101868118],[-75.8524231102383,-9.426325977461829],[-75.85281423528869,-9.426633352247336],[-75.85316336020088,-9.426744976999032],[-75.8534288607533,-9.426758977644681],[-75.85372211078675,-9.426661227633474],[-75.85403898511106,-9.426499977391984],[-75.85468598526995,-9.426270102583146],[-75.85552398524368,-9.425920977670955],[-75.85629223559818,-9.42554372736106],[-75.85687898567659,-9.425292352460076],[-75.85728398546752,-9.425040977559036],[-75.85768911026418,-9.424901227409691],[-75.85793248569564,-9.42478372738708],[-75.85830373572878,-9.424607977376183],[-75.85847123535916,-9.42446822722684],[-75.85850348504778,-9.424403976961912],[-75.85859973498975,-9.42421147707796],[-75.85861098550856,-9.424188851933934],[-75.85862011003002,-9.424156102222298],[-75.8586573608485,-9.424021727320792],[-75.85868086013357,-9.423937477032894],[-75.85869973510466,-9.423909102522998],[-75.85882048527714,-9.42372797726432],[-75.85896023542648,-9.423630102247387],[-75.85922561007379,-9.423574227368647],[-75.8595218602456,-9.423612477333904],[-75.85965861025664,-9.423630102247387],[-75.86007761069317,-9.42374185200481],[-75.86044073535163,-9.423769852396731],[-75.86074811013714,-9.423713977517991],[-75.86111123569492,-9.423448601971359],[-75.86161411050279,-9.423057476920974],[-75.86199123580684,-9.422819977659799],[-75.86234048572481,-9.422722227648649],[-75.86253186055689,-9.422714227279698],[-75.86259286067195,-9.422736227394921],[-75.86298298567618,-9.422736227394921],[-75.86347186073772,-9.422750102135467],[-75.86359723522418,-9.422773352308297],[-75.86384898514251,-9.422819977659799],[-75.86419823506048,-9.42291772767095],[-75.86439373508279,-9.423029477428372],[-75.86526748580576,-9.422665976853295],[-75.86723236058492,-9.421703102416188],[-75.87018748516425,-9.421415977665163],[-75.87076561074429,-9.421521477134434],[-75.87453511010722,-9.423185727439318],[-75.87540423561694,-9.423293101995],[-75.87616023540647,-9.423119102064845],[-75.87743361067254,-9.424091851957371],[-75.87854098547808,-9.424613227618295],[-75.88155273587,-9.42529297748888],[-75.88334573581699,-9.425343727131235],[-75.8841016106008,-9.425748101893362],[-75.88677148551562,-9.427759727029752],[-75.89089261080528,-9.431429727200111],[-75.89240236028064,-9.433152352499008],[-75.89368361001056,-9.43561910203988],[-75.89473635999497,-9.438664102166513],[-75.89607223544527,-9.440730477129762],[-75.8978203601215,-9.442454977515126],[-75.90147461046485,-9.444980477067304],[-75.90298436083953,-9.446701227279789],[-75.90374011061755,-9.447792977264044],[-75.90531248528293,-9.45100972721707],[-75.90723436077707,-9.453535102662784],[-75.90810348538753,-9.455144477235763],[-75.91339848585142,-9.463468727100008],[-75.91445898529389,-9.465052727301497],[-75.91657223562015,-9.466876976890944],[-75.91900798553007,-9.468410352455749],[-75.91945398541304,-9.468965601980926],[-75.91989398501937,-9.469335601956402],[-75.92039398559393,-9.470015602737817],[-75.92089398526917,-9.470515602413059],[-75.92224398547154,-9.471445602132803],[-75.92242398567834,-9.471625602339657],[-75.92276398516975,-9.471855602154278],[-75.92315398516826,-9.472245602152782],[-75.92350398512076,-9.472465602405578],[-75.92370398535058,-9.472645602612431],[-75.92431398560194,-9.472875602427052],[-75.92463398507033,-9.47317560187247],[-75.92469398513924,-9.473295602010353],[-75.92500398504586,-9.47346560265538],[-75.92538398548248,-9.47350560270138],[-75.92585398557293,-9.47344560263241],[-75.92619398506434,-9.473555602309148],[-75.92648398584726,-9.473885602238681],[-75.92728398586723,-9.475345602117784],[-75.92743111045735,-9.47549797695001],[-75.92756398528962,-9.475635602001375],[-75.9279839857723,-9.475975602392111],[-75.92856398553948,-9.47625560271382],[-75.92870398570034,-9.47637560195244],[-75.92899398558393,-9.476895602549973],[-75.9294439856514,-9.477515602363098],[-75.92985398567288,-9.477795602684864],[-75.93067398571583,-9.478065602545485],[-75.93091398509227,-9.478215602268165],[-75.93095398513827,-9.47828560189896],[-75.93097398516124,-9.478445602082843],[-75.93071398576177,-9.478995602265172],[-75.93051398553195,-9.479185602033851],[-75.93043398544006,-9.479405602286647],[-75.93035398534812,-9.479895602400063],[-75.93036398580927,-9.48019560184548],[-75.93042398497886,-9.480375602052334],[-75.93036398580927,-9.480905602211749],[-75.93043398544006,-9.481255602164254],[-75.93062398520874,-9.481675602646874],[-75.93087398504633,-9.482455602643881],[-75.93096398559942,-9.482885602688384],[-75.93106398571433,-9.48304560197289],[-75.93142398522872,-9.483345602317627],[-75.93207398552596,-9.483605602616421],[-75.93229398577876,-9.483965602130809],[-75.93232398536361,-9.484305602521488],[-75.93245398506332,-9.484525601874964],[-75.93253398515526,-9.484555602359137],[-75.93338398568238,-9.48467560249702],[-75.93358398501289,-9.484905602311642],[-75.93374398519671,-9.485295602310146],[-75.93434398498687,-9.485375602402087],[-75.9345139856319,-9.485435602471057],[-75.9346439853316,-9.48553560258597],[-75.93492398565337,-9.485605602216708],[-75.93631398500236,-9.48568560230865],[-75.93715398506833,-9.485875602077328],[-75.93738048562085,-9.485997602307464],[-75.93767398566587,-9.486155602399094],[-75.93854398531664,-9.487165602210723],[-75.93898398582223,-9.487215602717868],[-75.93959398517421,-9.487025602049869],[-75.93987398549598,-9.48700560202684],[-75.94063398547001,-9.487595602255169],[-75.94110398556046,-9.48771560239311],[-75.94194398562638,-9.487795602484994],[-75.94232398516374,-9.487965602230702],[-75.9433539849984,-9.488815601858505],[-75.94358398571234,-9.489115602203242],[-75.94418398550249,-9.489625602339629],[-75.94419398506432,-9.489815602108308],[-75.94413398499535,-9.489925602684366],[-75.94400398529564,-9.489995602315162],[-75.94326398534463,-9.4902556026139],[-75.94313398564486,-9.490395601875491],[-75.94310398516075,-9.490555602059317],[-75.94343398509028,-9.49098560210382],[-75.94356398568937,-9.491045602172733],[-75.94368398582725,-9.491165602310673],[-75.9439639852497,-9.491635602401061],[-75.94413398499535,-9.491745602077799],[-75.94497398506132,-9.492585602143777],[-75.94521398533709,-9.492865602465542],[-75.9453839850828,-9.493325602094842],[-75.94534361001956,-9.494060727720353],[-75.94532398501389,-9.494415601998412],[-75.94536398505983,-9.495015602687886],[-75.94566398540456,-9.496135602176253],[-75.94593398526519,-9.49651560261293],[-75.9464239853786,-9.496955602219202],[-75.94663173506649,-9.497021727570598],[-75.94663886039507,-9.49702397767436],[-75.94664223555071,-9.49702510272624],[-75.9466439856314,-9.497025601849998],[-75.94702786034742,-9.49690435255377],[-75.94764611007986,-9.496714101874261],[-75.94838023565933,-9.4964813519328],[-75.94862098507036,-9.496404977008012],[-75.9493701104422,-9.496214727227823],[-75.95009536061235,-9.496155352187714],[-75.95120111034294,-9.496167227735327],[-75.9517361107329,-9.496167227735327],[-75.95231873562113,-9.496083977493527],[-75.95305586043958,-9.495774852627278],[-75.95375736041382,-9.495239852237319],[-75.95436373549796,-9.494811727279341],[-75.95470848520841,-9.49438372732709],[-75.95497011058211,-9.494015227420789],[-75.9550414852763,-9.493717977202834],[-75.9550414852763,-9.493361226939044],[-75.95485123549611,-9.4928737269409],[-75.95476661019086,-9.492755351877918],[-75.95470998527753,-9.492519977714778],[-75.95471111032941,-9.492519477691701],[-75.9547158605485,-9.492516977576429],[-75.95486323515013,-9.492440102628564],[-75.95515148585235,-9.492370102098505],[-75.95540186070724,-9.49234610189103],[-75.95588048529612,-9.49234610189103],[-75.95607061007058,-9.492379727542357],[-75.95641048545548,-9.492440102628564],[-75.9566157350281,-9.49259397753002],[-75.95676948582309,-9.492833351877664],[-75.95683498524636,-9.492968602718804],[-75.95689773544211,-9.493098352407003],[-75.95690886005582,-9.493110227055297],[-75.95701723555692,-9.493209602141405],[-75.95729286067694,-9.493298227631044],[-75.95740336037676,-9.493363977065826],[-75.95750486056085,-9.49342435215209],[-75.95770623585406,-9.49354422728419],[-75.95800148508044,-9.493770601931715],[-75.95824748563291,-9.493996977478503],[-75.95849348528606,-9.494154352541273],[-75.95880848542322,-9.494361102183063],[-75.95917261012784,-9.494607102735529],[-75.95919161010471,-9.494618102343509],[-75.95945373550143,-9.494705351870437],[-75.95973586002191,-9.494739602550567],[-75.95988086041336,-9.494768602089266],[-75.9599799854879,-9.49478847710651],[-75.95999223515349,-9.494790852216],[-75.96010336078143,-9.494884977059996],[-75.96032561023867,-9.495149977589335],[-75.96052223531285,-9.49528672760033],[-75.96063423508184,-9.495332227000631],[-75.96069948539292,-9.495342727484854],[-75.96089948562275,-9.49531272700068],[-75.96129948518308,-9.495142727255029],[-75.96141811025757,-9.49505485269924],[-75.961565235747,-9.49497897689821],[-75.96172036070607,-9.494901351915814],[-75.96183873576899,-9.494842226887215],[-75.96212936068139,-9.494782352723348],[-75.96215448504142,-9.494782352723348],[-75.96232398566337,-9.494782352723348],[-75.96247986065703,-9.494782352723348],[-75.96277048556942,-9.49483360238878],[-75.96300723569533,-9.494905977129122],[-75.96315948552183,-9.49489272741738],[-75.96317336026232,-9.49489685260761],[-75.9634651102266,-9.494984852169125],[-75.9637048604909,-9.495104727301282],[-75.96411248540284,-9.495332477012141],[-75.9643402351137,-9.495488352005793],[-75.96457998537801,-9.495668227206863],[-75.96484373584968,-9.49583597684881],[-75.96514348528359,-9.495919977125197],[-75.96534723568635,-9.496003852395802],[-75.96567098532768,-9.496123727527959],[-75.96592273524601,-9.496147727735377],[-75.96618836080415,-9.496172602083846],[-75.96618961086182,-9.496172727089629],[-75.96619511021612,-9.49617385214151],[-75.9663494851406,-9.496202727573746],[-75.96642448500194,-9.496217727366172],[-75.96659298557779,-9.496309602106408],[-75.96716373581773,-9.4965064771921],[-75.96777398518122,-9.496693477721749],[-75.96871873558115,-9.496870601896717],[-75.9692361101583,-9.49701747737464],[-75.96944698499033,-9.497077227432044],[-75.97009648526455,-9.497293852529197],[-75.9705591100149,-9.497608727660634],[-75.97067823511242,-9.497701852458476],[-75.97110036069307,-9.49803185238801],[-75.97157273499369,-9.49859285217832],[-75.97216323524509,-9.4989077273097],[-75.97293086057073,-9.499212851991501],[-75.97356073583927,-9.499547477134342],[-75.97399373512275,-9.49980335224285],[-75.9743094852945,-9.500042727489813],[-75.97499273532645,-9.500564727280278],[-75.97566011052567,-9.500787102642619],[-75.97673211049846,-9.501070352214924],[-75.97748048583571,-9.501393976850522],[-75.9781478601356,-9.502061352049736],[-75.97855236080278,-9.50266810215112],[-75.97892661007495,-9.50305397695945],[-75.97919961007392,-9.503335602356117],[-75.98027148504099,-9.503881602354],[-75.98188961001745,-9.504245727058617],[-75.98385148555758,-9.504569352593478],[-75.98534811032698,-9.504811977091038],[-75.9865818605644,-9.50491310225783],[-75.98769423560043,-9.504933352292312],[-75.98941348574374,-9.504447977392203],[-75.99103148571447,-9.50430635215639],[-75.99289223518849,-9.504407477323184],[-75.99440910999238,-9.504589602628016],[-75.99616873519892,-9.505034477459105],[-75.99751323514766,-9.505153227539381],[-75.99754398566637,-9.505155852660437],[-75.9986362356737,-9.505135602625899],[-76.00001148524183,-9.505135602625899],[-76.00069711038327,-9.505138476859202],[-76.00200761056271,-9.505138476859202],[-76.00374786077509,-9.505509601886558],[-76.00478686012548,-9.505907977271306],[-76.00700761001315,-9.50703885226119],[-76.0100681108546,-9.50798810196926],[-76.01071848526982,-9.508109227159082],[-76.01134748549799,-9.508029102061357],[-76.01222836065028,-9.507667727483579],[-76.01493723556496,-9.506698976876237],[-76.01627711030034,-9.506378727396282],[-76.01628248554823,-9.506376352286793],[-76.0170486108047,-9.50602910246107],[-76.01745686074548,-9.505698977525753],[-76.01819711070806,-9.505478352244097],[-76.01920686050818,-9.505099351853573],[-76.01951736043782,-9.504859227471343],[-76.0197381107252,-9.504558352086235],[-76.0198083603675,-9.504208727150967],[-76.01978686027536,-9.50409935250309],[-76.01967748562743,-9.503988101869368],[-76.01944711079551,-9.503509602286272],[-76.01925761015053,-9.503288851998889],[-76.01913848505302,-9.502997852069143],[-76.01899786076262,-9.502448976938695],[-76.01899786076262,-9.502167727458584],[-76.01906811040493,-9.501859227621196],[-76.01916773550255,-9.501618977333862],[-76.0193787353403,-9.50136897749627],[-76.01972836027556,-9.501208727300877],[-76.02089823526529,-9.501038852560953],[-76.02226736045031,-9.501179476851348],[-76.02267748547752,-9.501138477658571],[-76.02282786021755,-9.501068102111162],[-76.02391773511533,-9.500208727051074],[-76.02456811042993,-9.499988102668738],[-76.02484648567673,-9.499896602046476],[-76.02511823561804,-9.499853476856401],[-76.02545498585886,-9.499685102185651],[-76.02642111044582,-9.499501852728258],[-76.02753698564334,-9.499268601864458],[-76.02835323551335,-9.49906872753968],[-76.02900273578757,-9.498952227563223],[-76.02968573580802,-9.49885222744831],[-76.02986886025968,-9.498818977713597],[-76.03018536046596,-9.498569101982412],[-76.03073498563106,-9.49825260267545],[-76.03111811031249,-9.497969477209551],[-76.03153448562796,-9.497503102286316],[-76.0318509858343,-9.497236602587066],[-76.03230073499088,-9.496903477513456],[-76.03261723519722,-9.496703602289358],[-76.03325011060406,-9.496470352324877],[-76.03404961060102,-9.496287226973891],[-76.03484911059792,-9.496203852625626],[-76.03541548563612,-9.496320477607924],[-76.03619823575991,-9.49665360268159],[-76.03679786053277,-9.496720227156686],[-76.03769736064464,-9.496670227548918],[-76.03814711070055,-9.496453727457492],[-76.03853011037626,-9.496070601876738],[-76.03911311028179,-9.495454352236493],[-76.03944623535546,-9.49508797742817],[-76.03991261027869,-9.494621602504878],[-76.0402957358595,-9.494138477708532],[-76.04072873514298,-9.493572227676111],[-76.04111186072373,-9.49307247711306],[-76.04141173516342,-9.492572852455112],[-76.0416614849895,-9.492156477139645],[-76.04179061054822,-9.491981227151882],[-76.04189473585336,-9.491839976933363],[-76.04202798570293,-9.491240352160503],[-76.04216123555256,-9.490407602428888],[-76.04231111026951,-9.489408227207889],[-76.04241186041901,-9.489005102503427],[-76.04247773575884,-9.488741977060556],[-76.04269423585026,-9.488142352287696],[-76.04292736080902,-9.487692602231789],[-76.04322723524865,-9.48729285268297],[-76.0436602354315,-9.48669322701079],[-76.04420998560232,-9.485976977255632],[-76.04465961065245,-9.4853939773501],[-76.0449261103517,-9.484877726925504],[-76.04514261044307,-9.484411352002269],[-76.04540911014226,-9.48406147705549],[-76.0458088605904,-9.483728351981824],[-76.0461753604045,-9.48346185228263],[-76.04679161004475,-9.48301222723245],[-76.04732461034246,-9.48249585270139],[-76.04762448568141,-9.482129351987965],[-76.04779098526569,-9.481646352197345],[-76.04790761024799,-9.481113351899637],[-76.04819073571383,-9.48039710214448],[-76.04840723580526,-9.479914102353916],[-76.04875711075204,-9.479381102056152],[-76.04925673540998,-9.478881477398204],[-76.04970648546589,-9.478564977191922],[-76.05032273510608,-9.47819847737776],[-76.05108898536832,-9.47801535202683],[-76.05223823530628,-9.47789872704459],[-76.0531709851528,-9.47789872704459],[-76.05378723569231,-9.477865352304093],[-76.05438686046517,-9.477765477194964],[-76.05486986025579,-9.477665477080052],[-76.05545286016132,-9.477548977103538],[-76.05601923519953,-9.477265727531233],[-76.05638561000785,-9.47689935272291],[-76.05678536045599,-9.476449602667003],[-76.05710186066233,-9.476016602484151],[-76.05761823519339,-9.475650102670045],[-76.05820111009314,-9.47540022693886],[-76.05900061009004,-9.475167101980105],[-76.05956698512824,-9.475067101865193],[-76.06016661080042,-9.475083852637624],[-76.06086611068241,-9.47526697708929],[-76.0615157350631,-9.475483602186443],[-76.06208211010124,-9.475750101885637],[-76.06283161049038,-9.475750101885637],[-76.06336461078814,-9.47570010227787],[-76.06398086042833,-9.475383602071531],[-76.06464711057566,-9.474800602165999],[-76.06539661006548,-9.47418435252581],[-76.06614623546034,-9.47370135273519],[-76.06651261026872,-9.473434852136677],[-76.06714561068134,-9.473368227661524],[-76.06822823524482,-9.473334852021765],[-76.06929423584029,-9.473334852021765],[-76.06997711085495,-9.473134977697043],[-76.07067661073694,-9.472685352646863],[-76.07104311055105,-9.47238547730791],[-76.0713928604921,-9.472052352234243],[-76.07160936058347,-9.471702602293192],[-76.07190923502316,-9.471519351936479],[-76.07220898535633,-9.47150272706915],[-76.07269211015273,-9.471619352051391],[-76.07322511045044,-9.471769227667664],[-76.07325023570979,-9.471779102223763],[-76.07369148537373,-9.471952477125058],[-76.07419111003168,-9.472118977608659],[-76.07497398516125,-9.472285602198724],[-76.07569023581567,-9.472302227066052],[-76.07655636028778,-9.472152352349156],[-76.0772724850371,-9.471885852649962],[-76.07793873518443,-9.471569352443623],[-76.0786383600722,-9.471486102201823],[-76.07937123559401,-9.471635976918776],[-76.08017073559091,-9.472185602083812],[-76.08087023547296,-9.472518727157478],[-76.08131998552886,-9.472452102682325],[-76.08183636005992,-9.472268852325612],[-76.08225273537539,-9.471969101992443],[-76.0826192351895,-9.471652602685424],[-76.08305223537235,-9.471369477219525],[-76.08360186053739,-9.471319477611758],[-76.08428486055783,-9.471436102593998],[-76.0848011100831,-9.471635976918776],[-76.08543411049578,-9.47186910187753],[-76.08595048502684,-9.472118977608659],[-76.08640011007697,-9.472152352349156],[-76.08714973547188,-9.47201910249953],[-76.08781598561922,-9.471719227160577],[-76.08908186053941,-9.471202852629517],[-76.0899812356455,-9.47081985205449],[-76.09068073552749,-9.470669852331753],[-76.09141361014997,-9.470686602204864],[-76.09226311065402,-9.47100297740542],[-76.09347898506707,-9.471635976918776],[-76.09427848506402,-9.472252227458284],[-76.09492811034397,-9.47261872727239],[-76.09554435998416,-9.472751977122016],[-76.09616073552951,-9.472785226856672],[-76.09702686000156,-9.472851852231145],[-76.0978596106325,-9.472935102472945],[-76.0986591106294,-9.473301602287052],[-76.09925873540226,-9.473967852434384],[-76.09974173519288,-9.474534102466805],[-76.09999161002474,-9.475033852130537],[-76.1002914853637,-9.475433602578676],[-76.10040798534021,-9.475633476903397],[-76.10041498566301,-9.475638352128215],[-76.10041987887428,-9.475645365940863],[-76.10042286012686,-9.475648977618164],[-76.10042836038048,-9.47565597704164],[-76.10073636019484,-9.47604510199983],[-76.10073748524673,-9.476073477408988],[-76.1007697358346,-9.476111727374246],[-76.10113611064293,-9.476661352539338],[-76.10163586030666,-9.477077726955486],[-76.10223548507952,-9.477527477011392],[-76.10291836009418,-9.477910602592203],[-76.10353461063374,-9.47832697700835],[-76.10435073549803,-9.478626852347304],[-76.1051336106276,-9.47895997742097],[-76.10589985999053,-9.479259726854877],[-76.10654936026475,-9.479492977718678],[-76.1071157353029,-9.479592851928544],[-76.10748211011128,-9.479576227061159],[-76.10768198533532,-9.479426352344262],[-76.10793186016718,-9.479093227270596],[-76.1079904851727,-9.478999352438109],[-76.10826498524085,-9.478560226972832],[-76.10859811031452,-9.477977227067356],[-76.10862061045276,-9.477945727413328],[-76.10893123538818,-9.477510852144064],[-76.10919773508738,-9.477260977312199],[-76.10959748553552,-9.477194351937726],[-76.10996398534962,-9.477227727577542],[-76.11056361012248,-9.47721097770443],[-76.11104661081242,-9.47721097770443],[-76.11137973498677,-9.477094477727917],[-76.11152961060299,-9.477027852353444],[-76.11184611080932,-9.476927852238532],[-76.11229586086523,-9.476777977521579],[-76.11276211078274,-9.476411477707472],[-76.11329511018113,-9.47604510199983],[-76.1138114856115,-9.475695352058779],[-76.11434448500995,-9.475545352336098],[-76.11524398512177,-9.475478726961626],[-76.11587686052866,-9.47552872746877],[-76.11710948571414,-9.47552872746877],[-76.11797561018625,-9.475578727076538],[-76.11874173544271,-9.475845227675052],[-76.11893686044772,-9.475911852150205],[-76.11942461045737,-9.476078352633806],[-76.12010761047782,-9.476278226958584],[-76.12065723564285,-9.476727977014491],[-76.12102361045123,-9.477177727070398],[-76.12158998548938,-9.477827352350403],[-76.12223961076938,-9.478443601990591],[-76.1226393603182,-9.478893352046498],[-76.12297248539187,-9.47940960247115],[-76.12323898509106,-9.47995935264197],[-76.12345548518243,-9.480375727058117],[-76.12368861014119,-9.480608852016871],[-76.124071735722,-9.480792102373584],[-76.12460473512039,-9.480808727240913],[-76.12545423562443,-9.480642227656631],[-76.12635361073052,-9.480392351925445],[-76.12686998526158,-9.480275726943205],[-76.12753623540891,-9.479975977509298],[-76.1281524850491,-9.479826101893025],[-76.12875211072128,-9.479809352019913],[-76.12950173521688,-9.479709476910784],[-76.12996811014011,-9.479659477303017],[-76.13073423539663,-9.479642852435632],[-76.13128386056167,-9.479459602078919],[-76.1315171105262,-9.479259726854877],[-76.13181686085943,-9.478993227155684],[-76.13198348544944,-9.47880997769829],[-76.13234986025782,-9.478493602497736],[-76.13264973559677,-9.47824372766587],[-76.13303286027826,-9.478027227574444],[-76.13353248583553,-9.477743977102818],[-76.13389898564964,-9.477427601902264],[-76.13422573542931,-9.47706797740517],[-76.1342321107233,-9.477061102088157],[-76.13441523517491,-9.476727977014491],[-76.1345818606643,-9.476228352356543],[-76.13468173577343,-9.475695352058779],[-76.13483173549616,-9.4752622268702],[-76.13509823519536,-9.47474585233914],[-76.13544798513635,-9.474379477530817],[-76.13547686056864,-9.474357227404084],[-76.1358809853192,-9.474046352457151],[-76.13633073537511,-9.473679852643045],[-76.13664723558139,-9.473380102309818],[-76.13677586021771,-9.473244227339194],[-76.1369469850153,-9.47306360210348],[-76.13728011008897,-9.47273047702987],[-76.1374982352553,-9.472527977584036],[-76.1375133600535,-9.472513976938444],[-76.13777986065202,-9.472297476847018],[-76.13801298561077,-9.472064226882537],[-76.13826286044264,-9.471747727575519],[-76.1383017354367,-9.47167435188976],[-76.13841273515953,-9.471464602109677],[-76.1386626099914,-9.47116485267577],[-76.13899573506507,-9.470731727487191],[-76.1393122352714,-9.470448602021293],[-76.13933698551341,-9.470431477130944],[-76.13984523556911,-9.470082102207186],[-76.14062798569296,-9.469865602115817],[-76.14139423505588,-9.469815727513776],[-76.1424602356513,-9.469815727513776],[-76.14317648540646,-9.469882351988929],[-76.14400923513807,-9.470381977546197],[-76.14462548567758,-9.470914976944584],[-76.14512523534131,-9.471447977242292],[-76.14550836002275,-9.47216422699745],[-76.1457414849815,-9.472780477536958],[-76.14592473533821,-9.473213477719753],[-76.14624123554455,-9.473479977419004],[-76.14669086059467,-9.473629977141684],[-76.14720723512573,-9.473713227383485],[-76.14762361044126,-9.473713227383485],[-76.1481899854794,-9.473513352159443],[-76.14867298527003,-9.473280102194906],[-76.14908936058549,-9.472980351861679],[-76.14933286012337,-9.47272335260061],[-76.14938923502513,-9.472680477422045],[-76.1497041101565,-9.472406227365468],[-76.14978636035221,-9.472334727665498],[-76.1499056104555,-9.472230852371865],[-76.15040523511345,-9.471797727183343],[-76.15085498516942,-9.471447977242292],[-76.15096111056675,-9.471356352513624],[-76.15122135997774,-9.47113147703601],[-76.15187098525774,-9.470898352077256],[-76.15252061053769,-9.47086497733676],[-76.15363661074093,-9.470914976944584],[-76.15433611062298,-9.471081477428186],[-76.15463598506261,-9.471114852168625],[-76.15531886007727,-9.471014852053713],[-76.15613498584088,-9.470848352469432],[-76.1569012352038,-9.470681726980047],[-76.15743423550151,-9.470481852655325],[-76.15810298576412,-9.47023310197602],[-76.15815036025089,-9.470215352056812],[-76.15873336015642,-9.469865602115817],[-76.15881048511574,-9.469815352496482],[-76.15911648573717,-9.469615852289678],[-76.15932011023489,-9.469534352128619],[-76.15961611039512,-9.469415977065637],[-76.16051561050699,-9.469232727608244],[-76.16108186053941,-9.469232727608244],[-76.16183136002923,-9.469499227307438],[-76.16273086014104,-9.47004885247253],[-76.16364698512024,-9.470548477130478],[-76.16434648500223,-9.470998227186385],[-76.16511273526447,-9.471431352374964],[-76.16563373500884,-9.471494602593793],[-76.16566236042956,-9.471497976850117],[-76.1662952358364,-9.471481226977005],[-76.16676161075969,-9.471381351867876],[-76.16749448538218,-9.471214727277811],[-76.16821073513728,-9.471181477543098],[-76.1691102352491,-9.471547852351478],[-76.16992636011338,-9.472114227389625],[-76.17065923563518,-9.47284710201211],[-76.17129211014276,-9.473529977026772],[-76.17177523583842,-9.473979727082678],[-76.17210836001277,-9.474346101891058],[-76.17262461043737,-9.474879102188766],[-76.1731243601011,-9.475328852244672],[-76.17345748517477,-9.475611977710571],[-76.17399048547247,-9.476194977616103],[-76.1746567356198,-9.477144352329958],[-76.17532298576714,-9.478027227574444],[-76.17582261042509,-9.478426977123263],[-76.17640561033062,-9.478893352046498],[-76.17707186047795,-9.47932635222935],[-76.17782136086709,-9.479859352527058],[-76.17830448566343,-9.480392351925445],[-76.17877086058672,-9.481108602579923],[-76.17933711061914,-9.481974727051977],[-76.17988673578418,-9.48272422744111],[-76.18041973518257,-9.483257227738818],[-76.18090273587251,-9.483573727045837],[-76.18143573527095,-9.483606977679813],[-76.18188548532686,-9.483606977679813],[-76.1824351104919,-9.48345710206354],[-76.18318473498749,-9.48354035230534],[-76.18390086063619,-9.483590351913165],[-76.18435061069209,-9.483690352028077],[-76.18478373498135,-9.484023477101744],[-76.18546660999601,-9.484856227732678],[-76.18586636044415,-9.48555585262045],[-76.18619948551782,-9.486172102260639],[-76.18629936062695,-9.486721727425731],[-76.18634936023477,-9.487271352590824],[-76.18644936034968,-9.488270726912447],[-76.18664923557373,-9.489120227416493],[-76.18683236002533,-9.489569977472456],[-76.18718223587143,-9.490019727528363],[-76.18758198542025,-9.490336102728918],[-76.18798173586839,-9.490585977560784],[-76.18824823556758,-9.490935727501778],[-76.18868123575038,-9.491202227200972],[-76.18923086001615,-9.491318852183213],[-76.1895307353551,-9.491502102539926],[-76.18983048568833,-9.49195185259589],[-76.19011373526064,-9.49260135197079],[-76.19058011018387,-9.493350852359924],[-76.19116298508368,-9.493883852657632],[-76.1914462355553,-9.494183727097266],[-76.19194586021325,-9.494483477430492],[-76.19226236041953,-9.494600102412733],[-76.1925122352514,-9.494616727280118],[-76.19289523582643,-9.494516852170932],[-76.19342823522481,-9.494433601929131],[-76.19396123552258,-9.494266977339066],[-76.19457761016855,-9.494350227580867],[-76.19529373581719,-9.494500227303604],[-76.19577686061359,-9.494766727002798],[-76.19632648577868,-9.495249727692737],[-76.19709261013583,-9.496082477424352],[-76.19774223541577,-9.49661547772206],[-76.19850848567802,-9.497098602518463],[-76.19927461003516,-9.497548227568586],[-76.19974098585777,-9.497648227683499],[-76.20015736027392,-9.497648227683499],[-76.20057386059517,-9.497498352067225],[-76.2009402354035,-9.497298476843184],[-76.20125673560983,-9.497115227385791],[-76.2015066104417,-9.497048602011319],[-76.20200623509965,-9.497081852645351],[-76.20248098540912,-9.497421227107907],[-76.20314723555646,-9.497983476955824],[-76.2037717355771,-9.498337352087106],[-76.2042506101775,-9.498649727103157],[-76.20450048500936,-9.498753727402573],[-76.20460873550468,-9.49882260198143],[-76.20469261077534,-9.498876102649945],[-76.20430961020031,-9.497978852641893],[-76.2032343600776,-9.496744102358377],[-76.20316798561402,-9.495773477563887],[-76.20345123518632,-9.493828101885356],[-76.20363286046808,-9.493261726847152],[-76.20383198565759,-9.492675727702647],[-76.20385348574973,-9.49215035185722],[-76.20365236046803,-9.491503852620667],[-76.20351761054923,-9.491072227501263],[-76.20333010999656,-9.490751977121988],[-76.20309961015886,-9.490398477008057],[-76.20292186005577,-9.490101602706773],[-76.20276173576548,-9.489763727414015],[-76.20262886003383,-9.489408352213616],[-76.20250386056466,-9.488980602272932],[-76.20238861064581,-9.48858985223984],[-76.20219136054283,-9.488144477385674],[-76.20199611053204,-9.487896477640277],[-76.20178323560782,-9.487726602001032],[-76.20161136077564,-9.487472601978936],[-76.2013047351254,-9.487187477320163],[-76.20091198500006,-9.486765602650394],[-76.20077748509283,-9.486507852455361],[-76.20074223526592,-9.486232477346903],[-76.20075973517362,-9.485859352227294],[-76.20075973517362,-9.485529352297704],[-76.20059373561236,-9.484830102427225],[-76.20058398516272,-9.484644476961023],[-76.20059573570461,-9.484337852210047],[-76.2006386099838,-9.484095727735621],[-76.20068161016815,-9.483790977171793],[-76.20071873508152,-9.483484352420874],[-76.20072848553116,-9.483304727231314],[-76.20076361035228,-9.48311322739346],[-76.20078911062893,-9.482882852561545],[-76.2008104857153,-9.48274997772927],[-76.20077535999485,-9.482623102274317],[-76.20075973517362,-9.48243560262091],[-76.200736359995,-9.482212852241275],[-76.20068948553131,-9.482017602230485],[-76.2006191099839,-9.481833976856478],[-76.20056836034149,-9.481568352197655],[-76.2005253601572,-9.481376977365585],[-76.20046873524387,-9.481144477435635],[-76.20041011023835,-9.48097072751699],[-76.20037298532498,-9.480785102050788],[-76.20029698541748,-9.480630852132094],[-76.20019123503744,-9.4804766022134],[-76.2000937350378,-9.480318352110203],[-76.20001948521104,-9.480164102191509],[-76.19999611003243,-9.479960977716928],[-76.19993161065526,-9.47945310267852],[-76.19992186020562,-9.479183601941656],[-76.19983011047117,-9.478140602406825],[-76.19966798518931,-9.476884727048457],[-76.19952735999965,-9.475933602253917],[-76.19913286069294,-9.475121102556784],[-76.19904111005917,-9.474494102420863],[-76.19929686016195,-9.473613227268572],[-76.19957423536266,-9.472892727317458],[-76.19996873556863,-9.471593727668335],[-76.20050386006506,-9.470271476947062],[-76.20094336054763,-9.468251977346824],[-76.20147848504399,-9.465999976917374],[-76.2014316105803,-9.464607602458841],[-76.20154686049915,-9.463099602164846],[-76.2017323600603,-9.460826227548296],[-76.20165623514708,-9.459564476919013],[-76.20152923558572,-9.458312477638685],[-76.20128123584033,-9.456226602675542],[-76.20098823581839,-9.454308602360072],[-76.20119723556394,-9.452804727256307],[-76.20152923558572,-9.451593852174483],[-76.20219923500667,-9.45021685252567],[-76.20324223544077,-9.448046852280356],[-76.20403511013217,-9.446710977729367],[-76.20495311019783,-9.445835976948729],[-76.2069141106976,-9.443748101893334],[-76.20787498504251,-9.442454977515126],[-76.20895898646802,-9.441037101880681],[-76.21025198673976,-9.439867226890954],[-76.21213086115029,-9.438740102074007],[-76.21334173623211,-9.437697227544959],[-76.21425973629778,-9.437029227316941],[-76.2158867366835,-9.436195352533446],[-76.21738861169501,-9.435902352511505],[-76.21905861136577,-9.435277352467779],[-76.22085161131275,-9.434486351963528],[-76.22252148597778,-9.433650352082054],[-76.22389848652591,-9.432982476859763],[-76.22527536116894,-9.432230477254677],[-76.22665236171707,-9.430896476890837],[-76.22744536141425,-9.429769477079674],[-76.22840423656623,-9.428724602458374],[-76.2299922360528,-9.427306602717522],[-76.23091011111268,-9.426013727451505],[-76.23157811134075,-9.424718727087566],[-76.23216211129238,-9.42334185244448],[-76.2329961110816,-9.421505852313203],[-76.2338476116779,-9.419937476932944],[-76.23477136110938,-9.419015602587933],[-76.23534573651648,-9.418208977262452],[-76.23528323633224,-9.417462852028962],[-76.23507611167315,-9.417205102733249],[-76.23504686122362,-9.416083977293681],[-76.23524411132667,-9.415136727677805],[-76.23516011105022,-9.415050727309165],[-76.23515236159216,-9.414363227081196],[-76.23433598671636,-9.412412102036853],[-76.23428323608243,-9.411837852534802],[-76.23393161105497,-9.410863227555865],[-76.23345898674279,-9.408453102029],[-76.23270511115192,-9.406617101897666],[-76.23264448605414,-9.406158227320304],[-76.23235348612445,-9.405355477173487],[-76.23228511156861,-9.404091852357055],[-76.23222261138437,-9.403171852199193],[-76.23222261138437,-9.4021972272202],[-76.23204886146573,-9.401222602241262],[-76.23194923636811,-9.399499976942309],[-76.2319784868177,-9.398867102434792],[-76.2319784868177,-9.397335976973693],[-76.23220111129223,-9.395822102308102],[-76.23219336183416,-9.394673852416304],[-76.23219336183416,-9.39416010210698],[-76.232185486471,-9.392492227534206],[-76.23202736137358,-9.391921852311611],[-76.23082811182786,-9.390183602191428],[-76.23011911150775,-9.38927935186058],[-76.22966798638845,-9.38892772773238],[-76.22905473598723,-9.388376977515463],[-76.22844336157186,-9.38741010199459],[-76.22805661172322,-9.386765601950913],[-76.22808786136568,-9.385249977204637],[-76.22808786136568,-9.384187477669911],[-76.22799223645251,-9.383316352067936],[-76.2278632367989,-9.382316352717453],[-76.22783011117065,-9.381445352121261],[-76.22770111151704,-9.380029352472604],[-76.22742673645467,-9.379673852266421],[-76.22691436120874,-9.378040852503318],[-76.2266448613712,-9.377720852135553],[-76.22660973655007,-9.377679227014653],[-76.22592448642587,-9.377184352575739],[-76.22527723625541,-9.37684160205822],[-76.22489648668346,-9.376575102359027],[-76.22449673623532,-9.376270602706086],[-76.22430648645513,-9.376023102084446],[-76.22419223658244,-9.375566227599279],[-76.22417936098867,-9.375546102570524],[-76.22402086177334,-9.375299727000765],[-76.22391811153159,-9.375217602710165],[-76.2237353611979,-9.375071352261045],[-76.22337373660861,-9.375071352261045],[-76.22285973628777,-9.375128477197393],[-76.2225742366117,-9.375128477197393],[-76.22230773601319,-9.375090352237919],[-76.22206023629082,-9.374842852515599],[-76.22173661165527,-9.374481227026934],[-76.22127973627079,-9.373853102738451],[-76.22097523661785,-9.373243852521739],[-76.22068961103668,-9.372539602420659],[-76.22034698642426,-9.372349227634686],[-76.21983298610337,-9.372311102675212],[-76.21939523660086,-9.372349227634686],[-76.21886223630315,-9.37261572733388],[-76.21844348677746,-9.372710852224031],[-76.21815786119629,-9.37265385229341],[-76.21783423656075,-9.372558602397532],[-76.21718711139602,-9.372273102721465],[-76.21667311107518,-9.371949477186604],[-76.2159497359915,-9.37149260270138],[-76.21535961165671,-9.371035727316894],[-76.21452211170606,-9.370635976868812],[-76.2137797366455,-9.370369477169561],[-76.21341798615111,-9.370007852580272],[-76.21290411173533,-9.369608102132133],[-76.21240911139137,-9.369246477542845],[-76.21176186122091,-9.368770477175758],[-76.2109243612702,-9.368561102412912],[-76.21041036184869,-9.368427852563286],[-76.20993448648733,-9.368161351964773],[-76.20934436125322,-9.36778072739861],[-76.20833548559415,-9.367457101863693],[-76.20772636038316,-9.367437976881092],[-76.2070791102127,-9.367342851990998],[-76.20652711083744,-9.367000227378526],[-76.20622248527945,-9.366600476930444],[-76.20576561079429,-9.365953227659304],[-76.20530886041553,-9.365286977511971],[-76.20496611079733,-9.364753977214207],[-76.20483286004844,-9.364201976939626],[-76.20490911086671,-9.363706977494985],[-76.2054229852825,-9.363040727347652],[-76.20572761084054,-9.362564851986292],[-76.20601311051661,-9.361993852634157],[-76.20633673515215,-9.361651227122366],[-76.20683161049038,-9.361517977272797],[-76.2074217357245,-9.36167022709924],[-76.2080308600361,-9.362107977501125],[-76.20862098527022,-9.362526852032545],[-76.20907786155402,-9.362450727119324],[-76.20936336123009,-9.362317477269698],[-76.20970611174761,-9.361955727674626],[-76.2099534864642,-9.361517977272797],[-76.2102199861634,-9.36106110188831],[-76.2101248612733,-9.36058522742627],[-76.20976311167823,-9.360261601891352],[-76.2090017366408,-9.360014102169032],[-76.20848773542059,-9.359785727429312],[-76.20808798587183,-9.359614352620213],[-76.20766923544682,-9.35946210189445],[-76.2072313600392,-9.359043227363031],[-76.20662223572754,-9.358415102175172],[-76.20603211049348,-9.35782497694106],[-76.2054801102189,-9.357272977565799],[-76.20471873518147,-9.356492477545771],[-76.20397636012086,-9.355654977595066],[-76.2035194856357,-9.355102852314758],[-76.20273898561567,-9.354455727150025],[-76.20193948561871,-9.354189227450831],[-76.20119711055816,-9.353922726852318],[-76.20032148564803,-9.353484852344025],[-76.19946486071473,-9.352970852023134],[-76.19938811077265,-9.352894102081109],[-76.19900798533024,-9.35251410254375],[-76.19811336044319,-9.351733602523666],[-76.19721861055041,-9.350819852654013],[-76.19641911055345,-9.350362977269526],[-76.19571486045243,-9.350305852333179],[-76.19506761028197,-9.350058477616585],[-76.19499148536869,-9.349753852058598],[-76.19510573524144,-9.349487352359404],[-76.19531511000429,-9.349411227446126],[-76.19571486045243,-9.349258977619684],[-76.19641911055345,-9.348973352038513],[-76.19681886010227,-9.348687852362445],[-76.19691410999815,-9.34834522685071],[-76.19683798508493,-9.348078727151517],[-76.19640011057658,-9.347678977602698],[-76.19586711027887,-9.34731735211409],[-76.19516273517206,-9.347012727455365],[-76.19440136013463,-9.346803352692518],[-76.19398261060894,-9.346574852047752],[-76.19379223582297,-9.346251352417937],[-76.19367798505095,-9.345623102224351],[-76.19360186013768,-9.34507110194977],[-76.19344961031123,-9.344728477337299],[-76.19320211058891,-9.344538102551326],[-76.192878485054,-9.344499977591852],[-76.19221223580598,-9.344538102551326],[-76.19122236012379,-9.344480977614978],[-76.19034673521361,-9.344347726866033],[-76.18964248511259,-9.34408122716684],[-76.18890011005197,-9.343491101932784],[-76.18846223554368,-9.34292010258065],[-76.18798636018232,-9.341987352734122],[-76.18773886046,-9.34139722750001],[-76.18751048572028,-9.340711977375804],[-76.18707261031267,-9.339893352396246],[-76.18629211029264,-9.339284227185317],[-76.18547361031881,-9.338827352700093],[-76.18436961066897,-9.33859897706111],[-76.18376036045225,-9.338351477338733],[-76.18347486077619,-9.33808497763954],[-76.18324648513715,-9.33787560197743],[-76.18299898541483,-9.337532977364958],[-76.18227561033109,-9.336657352454779],[-76.1813809854441,-9.335705477625652],[-76.18061948540088,-9.334886977651877],[-76.1799723602362,-9.333992351865504],[-76.17913473527977,-9.333287977658017],[-76.17829711032334,-9.332754977360253],[-76.17732636052307,-9.332412351848518],[-76.17662198541626,-9.332145852149324],[-76.1762413608501,-9.331765102577378],[-76.17606998514168,-9.331232102279671],[-76.17587961035571,-9.330622977068685],[-76.17580348544249,-9.330109102652898],[-76.17553698574324,-9.329518977418843],[-76.17506111038188,-9.329195351883925],[-76.17441386021142,-9.32908110201123],[-76.17365248517399,-9.329195351883925],[-76.17249123558202,-9.329176351907051],[-76.17182498543468,-9.329043102057483],[-76.17115873528735,-9.328700352439284],[-76.17047348516314,-9.328186477124177],[-76.16994048576476,-9.327634351843813],[-76.16931423566342,-9.327268102041216],[-76.16893161010569,-9.327044352514804],[-76.16822723499888,-9.326758726933633],[-76.16750398582025,-9.326435102298092],[-76.16695186053988,-9.326320977431124],[-76.1663047353752,-9.32613060264515],[-76.1654481104419,-9.325845102069763],[-76.1645914855086,-9.32540722756147],[-76.16409661017036,-9.325102602003426],[-76.16331611015033,-9.324588727587638],[-76.1624976101765,-9.32403660230733],[-76.16131736060765,-9.323237102310372],[-76.16038461076113,-9.322437602313471],[-76.15964223570057,-9.321828477102486],[-76.15901398550699,-9.321371602617319],[-76.15804323570671,-9.320648352539365],[-76.15724373570981,-9.320001102368906],[-76.15652036062608,-9.319125477458783],[-76.15600636030524,-9.318344977438699],[-76.15564473571595,-9.317621602355018],[-76.15511173541819,-9.316669852531618],[-76.15457873512048,-9.31609872727438],[-76.15389335999055,-9.315375477196483],[-76.15332236063841,-9.315051852560885],[-76.15242761074558,-9.31449972728052],[-76.15151398498239,-9.313795477179497],[-76.15061923508961,-9.313186351968511],[-76.14955323539345,-9.312424851925357],[-76.14917261082729,-9.311929977486443],[-76.14884898529237,-9.311492102078773],[-76.14822073509879,-9.310673602104998],[-76.14763073576978,-9.30991222706757],[-76.14709773547207,-9.30890322730204],[-76.14699779021583,-9.308457141084148],[-76.14683123577288,-9.30812397733962],[-76.14671461079064,-9.307840851873777],[-76.14646473505945,-9.307291227608005],[-76.1460483606433,-9.306658227195385],[-76.14561523545473,-9.306275227519677],[-76.1450489854223,-9.305858727198427],[-76.14431611079982,-9.305458977649664],[-76.1433333604462,-9.305242477558238],[-76.14285036065559,-9.305059227201525],[-76.14221736024297,-9.304642851886058],[-76.14178436006011,-9.304359727319536],[-76.14150123549359,-9.30402660224587],[-76.14105148543769,-9.30351022771481],[-76.1406183602491,-9.303043851892198],[-76.14015198532582,-9.302527477361139],[-76.13926923508711,-9.302244351895297],[-76.13846973509015,-9.302044477570519],[-76.13777023520817,-9.30182797747915],[-76.13745373500183,-9.30182797747915],[-76.13663761013754,-9.301877977086917],[-76.1356048601761,-9.301961227328718],[-76.13487198555367,-9.301994477063431],[-76.13395586057447,-9.301844602346478],[-76.13312311084286,-9.301628102255052],[-76.1320903599821,-9.30142822703101],[-76.13092448517682,-9.301294977181385],[-76.12955861014171,-9.30131160204877],[-76.12857598569315,-9.30131160204877],[-76.12782648530401,-9.30152810214014],[-76.12689373545749,-9.301894601954245],[-76.12579436012157,-9.302227727027912],[-76.12496161038996,-9.302444227119338],[-76.12369573546977,-9.302644102343379],[-76.1223632351751,-9.302827352700149],[-76.12126386073857,-9.302827352700149],[-76.12014786053527,-9.30294397768239],[-76.11946498552061,-9.302927226909958],[-76.118632235789,-9.302710727717852],[-76.11824911020824,-9.302627477476051],[-76.11739961060351,-9.302260977661945],[-76.11650023549743,-9.301961227328718],[-76.1159172355919,-9.301694727629524],[-76.11576736087494,-9.301661351989765],[-76.11535086055375,-9.301378227423186],[-76.11473461001418,-9.301011852614863],[-76.11400173539175,-9.300661977668085],[-76.11325223500262,-9.300395477069571],[-76.11288573518851,-9.300079101869017],[-76.11251936038013,-9.299595977072613],[-76.1119363604746,-9.298813226948823],[-76.1108537350118,-9.298013726951865],[-76.10960448585831,-9.297780476987384],[-76.10929061077303,-9.297752477494782],[-76.10848848565507,-9.297680601878255],[-76.10775561013327,-9.29754735202863],[-76.10723936060799,-9.297214226954964],[-76.10665636070246,-9.296847727140857],[-76.10607336079693,-9.296531226934519],[-76.1054238605227,-9.296381352217566],[-76.1049741104668,-9.296531226934519],[-76.10449111067618,-9.296781102665705],[-76.103891485004,-9.297180852214524],[-76.10332511086511,-9.297563976895958],[-76.10249236023418,-9.297747227252671],[-76.10155961038765,-9.297797101854712],[-76.10031036033484,-9.297797101854712],[-76.09871136034099,-9.297830477494472],[-76.09786186073626,-9.297563976895958],[-76.09702911010532,-9.297447351913718],[-76.09621286023525,-9.297197477081852],[-76.0958298605596,-9.29699760185781],[-76.09541336023835,-9.297014352630242],[-76.09511361080445,-9.297114227739371],[-76.09473048522369,-9.297347477703909],[-76.09436411041531,-9.297663852005144],[-76.09389773549208,-9.29803035271857],[-76.0933813600617,-9.298380102659564],[-76.09283173579593,-9.298679977099198],[-76.0922819856251,-9.298879852323296],[-76.09178236006784,-9.298996352299753],[-76.09128261040411,-9.29914635202249],[-76.09084961022131,-9.299362852113916],[-76.09034986055758,-9.299412852621003],[-76.08985023500031,-9.299479477096156],[-76.0891007355105,-9.299729226922238],[-76.08866761032192,-9.299895852411623],[-76.08823461013912,-9.300212352617905],[-76.08790148506546,-9.300578727426284],[-76.08760161062577,-9.301128352591377],[-76.08675211012172,-9.302111102045671],[-76.0860359853724,-9.30272735258518],[-76.08556961044911,-9.30291060204263],[-76.0850198602783,-9.303010602157542],[-76.08443698537855,-9.303210477381583],[-76.08362086051426,-9.303260351983624],[-76.08318773532568,-9.303227102248911],[-76.08273798526977,-9.302927226909958],[-76.0821051107622,-9.302577476968963],[-76.08155548559716,-9.302227727027912],[-76.08105573503411,-9.301994477063431],[-76.08048948500169,-9.301694727629524],[-76.07977323524659,-9.301494852405483],[-76.0793901105651,-9.301494852405483],[-76.07899036011696,-9.301361602555858],[-76.07877386002559,-9.301194977066473],[-76.07820748498739,-9.300628727034052],[-76.07782448531174,-9.300162352110817],[-76.07760786021453,-9.299779227429383],[-76.07744136063025,-9.29934622724653],[-76.07730811078068,-9.298829852715471],[-76.07730811078068,-9.298280227550435],[-76.07717486003173,-9.297880477102296],[-76.07670848510844,-9.297380727438565],[-76.0762921106923,-9.297314102064092],[-76.07595898561863,-9.297397352305893],[-76.07569248502011,-9.297463977680366],[-76.07554248529743,-9.297264102456325],[-76.07557586003787,-9.29703097749757],[-76.07575911039459,-9.296614602182103],[-76.07610886033558,-9.295964976902098],[-76.07665848550067,-9.29531535252147],[-76.07699161057434,-9.29471572684929],[-76.07697498570701,-9.294032852733892],[-76.07684173585739,-9.293399852321272],[-76.0764086106688,-9.292833602288852],[-76.07570911078682,-9.292383852232945],[-76.07474298530047,-9.292217352648663],[-76.07404348541849,-9.292133977401079],[-76.07392636041317,-9.29200422771288],[-76.07367236039107,-9.29181585211984],[-76.0733201103348,-9.291627352420335],[-76.07292686018639,-9.29160285218984],[-76.0723697355748,-9.291873227067754],[-76.07206661008593,-9.292192727412385],[-76.0718614855191,-9.292467102474745],[-76.07146173507095,-9.292533726949898],[-76.070962110413,-9.292567102589658],[-76.07037911050753,-9.292367227365617],[-76.06997936005939,-9.292017477424622],[-76.0695962353779,-9.291467727253746],[-76.06934636054609,-9.290851477613558],[-76.06934636054609,-9.29043510229809],[-76.06934636054609,-9.289935352634359],[-76.06949636026877,-9.289402352336651],[-76.06969623549281,-9.288786102696463],[-76.07021248501815,-9.288136602422242],[-76.07021248501815,-9.287803477348575],[-76.06999598582604,-9.287470352274909],[-76.06966286075237,-9.287220477443043],[-76.06919648582914,-9.28695397684453],[-76.06854686054913,-9.286887352369376],[-76.06798061051671,-9.286754102519751],[-76.06716448565243,-9.286570852163038],[-76.06651486037248,-9.286487601921237],[-76.06639823539024,-9.286404352578757],[-76.06628161040794,-9.286154476847571],[-76.06629836028105,-9.285904602015705],[-76.066448234998,-9.285504852466943],[-76.06663148535472,-9.28495522730185],[-76.06700498549162,-9.284410727373142],[-76.06724136060029,-9.284078352334063],[-76.0672782355021,-9.283613102462652],[-76.0671527351106,-9.283192101933935],[-76.0669533608089,-9.282955727724584],[-76.06637723532111,-9.282741601843384],[-76.06599323559931,-9.282630852132058],[-76.06582336085938,-9.282652977253065],[-76.06560173553163,-9.282652977253065],[-76.0653063604002,-9.282660352593155],[-76.06484111052879,-9.282645601912975],[-76.06450136014962,-9.28251260207486],[-76.06390311044015,-9.28223935206438],[-76.06336923510207,-9.282076977670329],[-76.06314073535663,-9.282343477369523],[-76.06266485999527,-9.282705226964595],[-76.06192248583403,-9.282933602603634],[-76.0611991107503,-9.282952602580508],[-76.06064711047571,-9.28314297736648],[-76.06038061077652,-9.283504726961553],[-76.06015211013175,-9.28375210257741],[-76.05971436062919,-9.283866352450161],[-76.05920036030835,-9.283923477386509],[-76.0586293600569,-9.283809227513814],[-76.05834373537505,-9.283637977710441],[-76.0581343606122,-9.283428477042548],[-76.05815336058907,-9.283219102279702],[-76.0582866104387,-9.283009727516855],[-76.05843898527093,-9.282819352730883],[-76.0584579852478,-9.2825909770919],[-76.0584008603114,-9.282400602305927],[-76.0582866104387,-9.282229227496828],[-76.05798211078576,-9.28194372692144],[-76.0576013603145,-9.281410727522996],[-76.05722061074255,-9.281087101988135],[-76.05783186015219,-9.279882852211813],[-76.05839648510965,-9.277873102161891],[-76.05880661013691,-9.276859352177325],[-76.059665985197,-9.275941352111658],[-76.06064648544691,-9.275421852436466],[-76.06208398518771,-9.274986352138399],[-76.06331448527521,-9.274595727111091],[-76.06442573525942,-9.27447847709999],[-76.06538286033071,-9.27445897710004],[-76.06610348528756,-9.274615227110985],[-76.06649411031492,-9.274732602127813],[-76.06785836027507,-9.27425372752748],[-76.06945348509021,-9.272851477613528],[-76.07025961039267,-9.271834602484887],[-76.07156661041068,-9.270739602350716],[-76.07231798498697,-9.270699102281696],[-76.07368611012583,-9.270714102074123],[-76.07534236006182,-9.270402852109896],[-76.07615086047377,-9.27017072719724],[-76.07676623507365,-9.269766852458247],[-76.07697661078191,-9.26923022699333],[-76.07685836072471,-9.26838835274026],[-76.07602798520332,-9.26779747747156],[-76.07458111003018,-9.267227602271987],[-76.07369311044863,-9.266655976991672],[-76.0727651108212,-9.265663352081958],[-76.07254936076436,-9.264381477323298],[-76.07270073555048,-9.263481352182623],[-76.07335211001185,-9.262254352256491],[-76.07423311016987,-9.260490601859715],[-76.07526986031576,-9.259243351899102],[-76.07570936079833,-9.258055226967087],[-76.0755334857817,-9.257251727685059],[-76.07497148504598,-9.256162351910973],[-76.07356136066824,-9.255018102203621],[-76.07313486078516,-9.254157977108889],[-76.07315248569864,-9.253621852566368],[-76.07330511054238,-9.253123727078275],[-76.07403536004381,-9.252451602559347],[-76.07537836082264,-9.250571602197624],[-76.07554961062601,-9.249881976871677],[-76.0754096104651,-9.248159727489394],[-76.07531998582863,-9.244044352464869],[-76.07485398502337,-9.242878102642294],[-76.07544448527472,-9.240617602720135],[-76.07607561060092,-9.239084352161058],[-76.0772854856366,-9.237779102223726],[-76.07822486078868,-9.23624485251787],[-76.07921723568683,-9.233121727385765],[-76.07986948518857,-9.232181852210658],[-76.08119598520653,-9.231239976943357],[-76.08244611029971,-9.230489602413172],[-76.08344398545154,-9.229204102487301],[-76.08399998501125,-9.228302727288963],[-76.08419048570232,-9.227593976980415],[-76.0843939851942,-9.224855977521315],[-76.08458386085647,-9.2239174774096],[-76.0847939856539,-9.223323476996825],[-76.08533011019637,-9.222230726966416],[-76.08636673533653,-9.221002476982676],[-76.08684548583045,-9.220082227712567],[-76.08717186059283,-9.219679352120352],[-76.08746048541303,-9.219563602178425],[-76.08811586005885,-9.219676476987786],[-76.08936823525579,-9.219730102662083],[-76.09004273578358,-9.219766352535089],[-76.09088948526147,-9.219457477680407],[-76.09152411074905,-9.219091852007296],[-76.092523360065,-9.21826572758124],[-76.09325448550607,-9.217918976879218],[-76.0944481106917,-9.217248977458269],[-76.09556761015705,-9.215604102147552],[-76.09631461043091,-9.214180602153021],[-76.09736648537495,-9.213244227139342],[-76.09821773506036,-9.212825227602139],[-76.09894011009794,-9.212823102504103],[-76.10090735998665,-9.213506102524548],[-76.10180661008695,-9.214623226880349],[-76.10273223550422,-9.214893102634505],[-76.10346911031115,-9.2148908525308],[-76.10419123533723,-9.214759476868323],[-76.10462311046814,-9.214255727020145],[-76.10515348564479,-9.212904477659492],[-76.10529510998128,-9.211956602115436],[-76.10526523540227,-9.211655227606627],[-76.10522048513724,-9.211210226870435],[-76.10519048555244,-9.210837102650146],[-76.1050589857835,-9.210378102167624],[-76.10468098543907,-9.209647102631607],[-76.10433136050386,-9.208729352577507],[-76.10431486064226,-9.208054602038203],[-76.10471823535823,-9.207680101855146],[-76.10571336038322,-9.207088477451236],[-76.1067247352583,-9.207042352122812],[-76.10724586000839,-9.207356602225389],[-76.10781161001773,-9.208086977631865],[-76.1082511105003,-9.210023727013322],[-76.10883373538854,-9.211529352197772],[-76.1093697358246,-9.211972726959743],[-76.11006411047026,-9.212243351849168],[-76.11126298499875,-9.21209610225327],[-76.1118114851119,-9.211907852565275],[-76.11209961080834,-9.211634102531775],[-76.11247386008051,-9.211202352406588],[-76.11263148515485,-9.210785477068043],[-76.11271636047161,-9.210167852364464],[-76.11278623509662,-9.209435476865735],[-76.11294311013637,-9.20877460196624],[-76.11321536010075,-9.208041602338028],[-76.11361698563536,-9.207107227416543],[-76.11374348517364,-9.20595835249594],[-76.11366836030652,-9.205068476928602],[-76.11366636021432,-9.204393727288618],[-76.11406911080076,-9.20381822772896],[-76.11454486025707,-9.203500852482307],[-76.11526686027736,-9.20336947771915],[-76.11681348555385,-9.203551352113152],[-76.11784036024437,-9.203892727567279],[-76.11892636086282,-9.20463585266242],[-76.1198376106172,-9.204934477044446],[-76.1220484850495,-9.204984977574611],[-76.1246086102991,-9.204961727401724],[-76.12764161077166,-9.204569477299515],[-76.13057811039147,-9.20412960269897],[-76.1333704855594,-9.203785852135297],[-76.13731523580947,-9.202385602313655],[-76.14125986015438,-9.200937477082846],[-76.14549498530528,-9.199966977294139],[-76.15040736021149,-9.199951352472908],[-76.15411586035862,-9.199987352334404],[-76.157149859978,-9.199929852380762],[-76.16148436021501,-9.199915852634433],[-76.16475836011017,-9.199618227399242],[-76.16870523545822,-9.198935477390307],[-76.17183485999078,-9.198685977575735],[-76.17405123557603,-9.198965976998181],[-76.17544973531699,-9.199535602186245],[-76.1771699855064,-9.201167726909034],[-76.17806273530692,-9.203382352413598],[-76.17860898531637,-9.204628602328114],[-76.17909936044708,-9.205372102440549],[-76.18001348533403,-9.205809101908471],[-76.18100823534172,-9.206066102068917],[-76.18236323577469,-9.205953977294143],[-76.18292323551884,-9.205871352081203],[-76.18356548545876,-9.206075727512768],[-76.18442523553614,-9.206485852540027],[-76.18510448538365,-9.206986477244072],[-76.18598273541488,-9.207486351913587],[-76.18654136009565,-9.20740697685045],[-76.18725548565209,-9.207104977312781],[-76.18804023586813,-9.206707351962677],[-76.18941073521722,-9.20582310255412],[-76.18995036082043,-9.205076102280259],[-76.18993636017484,-9.203603727729785],[-76.18994786070516,-9.201628602477967],[-76.19019873558312,-9.200990352722556],[-76.19066673558132,-9.200450102090485],[-76.19158948586602,-9.200035476855703],[-76.19241698535558,-9.19964522684569],[-76.193564360207,-9.199596602301312],[-76.19388036039027,-9.199541727468727],[-76.1941149854182,-9.199442102371108],[-76.1945116107222,-9.199171477481627],[-76.19532348539047,-9.198755852200748],[-76.19628111048485,-9.198725727610167],[-76.19700436056274,-9.198839977482919],[-76.19900486018611,-9.199919726913834],[-76.2000532358681,-9.199988102368991],[-76.20113648546038,-9.199706101954973],[-76.20248186044944,-9.199405352474969],[-76.20324186042347,-9.199734977387266],[-76.20461186064881,-9.201391352328983],[-76.20582648500425,-9.202536477076706],[-76.20715648518359,-9.203025852161318],[-76.20811473530676,-9.203184227270242],[-76.20902698600656,-9.20309135248391],[-76.20994586111254,-9.202262352025855],[-76.21026173629008,-9.202162476916726],[-76.21064136170946,-9.202215102544926],[-76.21113961130396,-9.202590476868977],[-76.21194673665252,-9.203458602332603],[-76.21245398666213,-9.203807102215933],[-76.21276723671855,-9.203764227037425],[-76.21390873629912,-9.203703226922357],[-76.21428623662047,-9.203703226922357],[-76.21453173625059,-9.203612727245513],[-76.21491923613382,-9.20346997695782],[-76.21500298639864,-9.203456102217274],[-76.21561873601581,-9.203353476981306],[-76.21618511105402,-9.203053602541672],[-76.21634886141078,-9.202918352599852],[-76.21656811162899,-9.202737102335334],[-76.21710111102743,-9.202354102659683],[-76.21755086108334,-9.201787727621479],[-76.21770073669961,-9.20147122741514],[-76.21810048624837,-9.200904977382777],[-76.21856686117167,-9.20008885251849],[-76.21911661134249,-9.199422602371158],[-76.2195996111331,-9.198939477574811],[-76.22041573599739,-9.19828997730059],[-76.22088211181995,-9.197940102353812],[-76.22124861163405,-9.197640352020585],[-76.22144848685815,-9.19739047718872],[-76.22163161130976,-9.19707397698238],[-76.22184823640697,-9.196757602681146],[-76.22213136187281,-9.196374477100392],[-76.22238123670468,-9.196074602660758],[-76.22263098653076,-9.195858102569332],[-76.22293086186971,-9.19530847740424],[-76.22328061181076,-9.194508977407338],[-76.22344723640077,-9.193792727652237],[-76.22356373637729,-9.193143102372233],[-76.22354711150996,-9.192760102696525],[-76.223397236793,-9.191960602699623],[-76.22316398682847,-9.190977852345952],[-76.22316398682847,-9.19009510210725],[-76.22323061130362,-9.189595352443519],[-76.22344723640077,-9.189045727278426],[-76.22389686145095,-9.188512726980719],[-76.22427998613239,-9.187996352449659],[-76.22454648673096,-9.187529977526367],[-76.22471311132097,-9.1870303519691],[-76.22492961141239,-9.186380727588471],[-76.22512948663643,-9.185447977741944],[-76.22532936186053,-9.184298726904672],[-76.22542923607034,-9.183332602317705],[-76.22561248642705,-9.182849602527085],[-76.22587898612625,-9.182583101928572],[-76.22656186114096,-9.18208335226484],[-76.2270282360642,-9.18160035247422],[-76.2275946111024,-9.180950727194272],[-76.22812761140011,-9.180417851902291],[-76.22869386143253,-9.179984727613032],[-76.22899373677149,-9.17961835190539],[-76.22919361109626,-9.17910197737433],[-76.22941011118763,-9.178302477377372],[-76.22967661178615,-9.177786101946992],[-76.23000973685981,-9.177236477681276],[-76.2304761117831,-9.176570227533944],[-76.23070936174759,-9.175687477295185],[-76.23099248631416,-9.174671352201074],[-76.23142548649696,-9.17392185271126],[-76.23200848640249,-9.173372227546224],[-76.23255811156758,-9.173072352207214],[-76.23320773684753,-9.172939102357645],[-76.23382398648772,-9.17275597700666],[-76.23418811119234,-9.172595727710643],[-76.23424036180319,-9.172572727549266],[-76.23450686150244,-9.1722396024756],[-76.23447361176773,-9.171739851912605],[-76.23424036180319,-9.171173601880184],[-76.23414048669406,-9.170490726865523],[-76.23405723645226,-9.169857727352166],[-76.23394061147002,-9.169424727169371],[-76.23362873647699,-9.1688007271718],[-76.23352423615455,-9.168591852431973],[-76.23297461098946,-9.167575852343646],[-76.23239161108393,-9.166593101990031],[-76.23182523604578,-9.165660352143504],[-76.23142548649696,-9.16479422767145],[-76.23127561178,-9.164344477615487],[-76.23128236119197,-9.164139477155118],[-76.23134223625516,-9.163528351851937],[-76.23150886174454,-9.16311197743579],[-76.2317419867033,-9.162778852362123],[-76.23179198631107,-9.162445727288457],[-76.23167536132883,-9.161912726990693],[-76.23155873634659,-9.16142972720013],[-76.23152598663495,-9.161379102563501],[-76.2311923615382,-9.160863352161925],[-76.2309972365332,-9.160257102083563],[-76.23096786107789,-9.159870852257995],[-76.23120111104242,-9.159208977312403],[-76.23102536103153,-9.158406227165585],[-76.23026948624778,-9.15680085187779],[-76.23014848606374,-9.155880852619191],[-76.22985936122052,-9.155365227223399],[-76.22962111102544,-9.154390602244462],[-76.22927923644755,-9.15381635184309],[-76.22927148609017,-9.153414102179],[-76.22909573607933,-9.1528983526768],[-76.22909573607933,-9.152152352449036],[-76.22891973605692,-9.151693351966571],[-76.22891973605692,-9.151173852291379],[-76.22897248669085,-9.149796852642567],[-76.22954486110643,-9.148300726996922],[-76.22951561155617,-9.148158227620058],[-76.22988861167005,-9.14778510250045],[-76.23081248610731,-9.1462871026676],[-76.23179098626497,-9.144962726848291],[-76.23230661166076,-9.143986352687989],[-76.23287886107056,-9.14243360212896],[-76.23359761184025,-9.14148247733442],[-76.23486323674894,-9.140273477339065],[-76.23512298613684,-9.140242227696604],[-76.23547461116436,-9.14041410252878],[-76.23639848650089,-9.141099602664497],[-76.23720511182643,-9.14149997724212],[-76.23854098637736,-9.142414102129067],[-76.23889261140488,-9.142755852600487],[-76.23964061172484,-9.14315622717811],[-76.24079886117846,-9.14401372715173],[-76.2412636110268,-9.144529352547522],[-76.24155473686159,-9.144642602374176],[-76.24236323637422,-9.145386727515415],[-76.24282811122833,-9.145671852174189],[-76.24416411168437,-9.146988227624547],[-76.24480473654933,-9.147962852603541],[-76.24509373638676,-9.148249852348783],[-76.24556048632735,-9.149224602333504],[-76.24689448669119,-9.151404352129077],[-76.24718548662088,-9.15208985226485],[-76.24812298668644,-9.154607477353125],[-76.2491777367631,-9.15671485240847],[-76.24973236125942,-9.158076227236052],[-76.2499003618122,-9.158492227534225],[-76.25009373673652,-9.159296851868191],[-76.25056623604291,-9.159824226906494],[-76.25098236134687,-9.16032222738886],[-76.25134161172593,-9.161156352183866],[-76.25178911167814,-9.16221685252566],[-76.25271873638053,-9.165679727137672],[-76.25314261114255,-9.169490227491963],[-76.25373636154382,-9.173470727591962],[-76.25449798659275,-9.178126852372316],[-76.25620511117688,-9.183130852007196],[-76.25649411101438,-9.184394477722947],[-76.25660348656163,-9.185855477648147],[-76.25675973657252,-9.187185476928164],[-76.25695898676781,-9.188160101907158],[-76.2570917365943,-9.188935602595961],[-76.25724598651306,-9.18942185253644],[-76.25760161172497,-9.189910102569115],[-76.25801561103157,-9.19030860206027],[-76.25824611176859,-9.190857477190775],[-76.2585448611564,-9.19164647760283],[-76.25883398599962,-9.192839851877636],[-76.25903323619485,-9.193648477295369],[-76.25956448641188,-9.194517601905773],[-76.26035348682393,-9.195544977518637],[-76.26088473614163,-9.196103477193674],[-76.26141211117994,-9.196632852324228],[-76.26210736176529,-9.197171851999315],[-76.262578110991,-9.197517602655182],[-76.26300198665234,-9.198085976886262],[-76.26320898630564,-9.198960977666957],[-76.26359961133295,-9.200378852402082],[-76.26409761181532,-9.201763727414061],[-76.26487698678346,-9.202898602588391],[-76.26576361130157,-9.204175727128074],[-76.26675586119399,-9.20538085194471],[-76.26778511099405,-9.20697660268803],[-76.2687422360653,-9.208431727342315],[-76.26892973661802,-9.208826227548343],[-76.26916986100025,-9.209240226854945],[-76.26946486111439,-9.209660102331839],[-76.26992186150466,-9.210312477738626],[-76.2701798617112,-9.21074410195871],[-76.27043161162953,-9.211373102186883],[-76.27054686154838,-9.21165035238181],[-76.2707597364726,-9.21187897713304],[-76.27106048685192,-9.212158227420218],[-76.27138473651632,-9.212621102182084],[-76.2715801115329,-9.212962852653504],[-76.27174798618057,-9.213330102502198],[-76.27203049111421,-9.213827856570276],[-76.27212511148468,-9.213756852396784],[-76.27241348629332,-9.213436477011783],[-76.27259648663852,-9.213236977704298],[-76.27277998610742,-9.213036727462963],[-76.27296323646414,-9.212636977014824],[-76.27313498629053,-9.212293352356255],[-76.27321298629022,-9.212137227351093],[-76.27334623613984,-9.211587602186057],[-76.27346286112208,-9.211071227654998],[-76.2736461114788,-9.210604852731706],[-76.27387923643755,-9.21017185254891],[-76.27412911126942,-9.20975535222766],[-76.27442898660843,-9.209105851953439],[-76.27474536180898,-9.208289602083426],[-76.27479536141675,-9.207723352051005],[-76.2747621116821,-9.20647410199814],[-76.2747392365265,-9.205940352565165],[-76.27471211117495,-9.205308227192859],[-76.27462886183247,-9.20402560239961],[-76.27472873604228,-9.202543227387991],[-76.27484536102457,-9.201577226907432],[-76.27502861138129,-9.200760977037419],[-76.27513986111563,-9.200346102690446],[-76.27521173673222,-9.200078102022758],[-76.27532761167987,-9.199721477664013],[-76.27542836182937,-9.199411851875425],[-76.27564486102148,-9.198995477459277],[-76.27589473675266,-9.19867897725294],[-76.27628236164162,-9.19817497739325],[-76.27639436141061,-9.198029351972991],[-76.27672748648428,-9.197662977164612],[-76.27717723654018,-9.197246601849145],[-76.27742698636627,-9.19678022692591],[-76.27762686159036,-9.196397102244418],[-76.27779348618043,-9.195930727321183],[-76.27781011104776,-9.195697477356646],[-76.27795998666403,-9.195331102548323],[-76.27809073639833,-9.195036977474501],[-76.2780932365136,-9.195031227209313],[-76.2784597363277,-9.194648227533605],[-76.27919261184951,-9.194265101952851],[-76.28002536158112,-9.194031851988314],[-76.28074161133628,-9.193815351896944],[-76.28154111133318,-9.193465601955893],[-76.28195748664865,-9.193348976973652],[-76.282440611445,-9.19316572751626],[-76.28322336156884,-9.192915977690177],[-76.28403961143886,-9.192516227242038],[-76.28467248684575,-9.192066477186131],[-76.28510561113501,-9.191716727245137],[-76.28530548635905,-9.19150022715371],[-76.28613823609066,-9.190584102174512],[-76.286804486238,-9.18978460217761],[-76.28740411101086,-9.189284852513879],[-76.28793711130862,-9.188868477198412],[-76.28820948627873,-9.188681727579592],[-76.2885201112141,-9.188468727649592],[-76.28891986166224,-9.188118977708598],[-76.28938623658553,-9.187619227145547],[-76.29008573646752,-9.186719852039516],[-76.29083598599192,-9.185703851951132],[-76.29088523646448,-9.185637227476036],[-76.29160148621958,-9.184737727364165],[-76.29218448612511,-9.18427135244093],[-76.29295061138157,-9.183871601992792],[-76.29381673675294,-9.183854977125463],[-76.29448298600096,-9.183854977125463],[-76.29528248599792,-9.18388822686012],[-76.2957156111865,-9.183904977632551],[-76.29623198661687,-9.183921602499936],[-76.29698148610669,-9.183821602385024],[-76.29754773613905,-9.183555102685773],[-76.29801411106234,-9.183271977219931],[-76.29815998649417,-9.18313197705902],[-76.29829736153397,-9.183038852261177],[-76.29883036183168,-9.182455852355645],[-76.29932998648962,-9.181622977618304],[-76.29962986182863,-9.180673602005072],[-76.3000296113774,-9.179657601916745],[-76.30036561158369,-9.179239727431423],[-76.30064586101764,-9.17889135255382],[-76.30152861125634,-9.178225102406486],[-76.30229473651286,-9.177692102108779],[-76.30334411134163,-9.177458977150025],[-76.30411036160388,-9.177392352674872],[-76.30489311172767,-9.177175852583503],[-76.30550948637364,-9.176942602618965],[-76.30660873670382,-9.17669272688778],[-76.30745823630855,-9.176459601929025],[-76.30809111171538,-9.176326352079457],[-76.30870748636136,-9.176276352471632],[-76.31000661101626,-9.176176477362503],[-76.31158898614274,-9.176076477247591],[-76.3123884861397,-9.17620972709716],[-76.3131879861366,-9.176526227303498],[-76.3139208616584,-9.176859352377164],[-76.31480361099779,-9.177009227094118],[-76.31492023598008,-9.17699260222679],[-76.31558648612742,-9.177342352167784],[-76.31670248633066,-9.178008602315117],[-76.31850136154856,-9.179141227385685],[-76.3203501113685,-9.18030722719675],[-76.32229898630914,-9.181356477019733],[-76.32346486111442,-9.18198947743241],[-76.32418111176884,-9.182422477615205],[-76.32544698668903,-9.183055477128505],[-76.32701261104313,-9.183954852234592],[-76.32832848647041,-9.184554477007453],[-76.32941111103389,-9.18475435223155],[-76.3307103615939,-9.185137476912985],[-76.33164311144043,-9.185337352137026],[-76.33244261143733,-9.18535397700441],[-76.33440798623951,-9.185104227178272],[-76.33624023619791,-9.18478772697199],[-76.33743948664295,-9.184637852255037],[-76.33820561100009,-9.184621102381925],[-76.3390217367637,-9.18490435195423],[-76.33955473616209,-9.18530410240237],[-76.34025436104986,-9.185886977302118],[-76.34105386104682,-9.186653227564364],[-76.34158686134452,-9.186969726871325],[-76.34207448634845,-9.187193352291331],[-76.34221973675142,-9.187336102579025],[-76.34253623605844,-9.187635977018658],[-76.34303598662143,-9.187769226868284],[-76.34373548650348,-9.187935727351885],[-76.34456836124082,-9.188218851918407],[-76.34505136103144,-9.18870197761413],[-76.345667611571,-9.189684602062698],[-76.34648373643523,-9.19090060238085],[-76.3471666114499,-9.191749976979793],[-76.34821598627872,-9.192649477091663],[-76.34888223642605,-9.193049227539746],[-76.34949848606624,-9.193298977365885],[-76.35001486149662,-9.193348976973652],[-76.35099761185029,-9.193132476882283],[-76.3518303615819,-9.193132476882283],[-76.35239673662005,-9.19318247738937],[-76.35327948685881,-9.193598852704838],[-76.35497848606826,-9.194648227533605],[-76.35641086147206,-9.195614227114845],[-76.35779336137449,-9.196447101852243],[-76.35860948623878,-9.19686347716771],[-76.35915911140381,-9.197063352391751],[-76.35995861140077,-9.197179977373992],[-76.36077486127078,-9.19716322750088],[-76.36155761139463,-9.196930102542126],[-76.3618907364683,-9.196713602450757],[-76.36210736156545,-9.196313852002618],[-76.36214311141543,-9.196240352210452],[-76.36244048663912,-9.195630851982173],[-76.36264036186316,-9.19523110243341],[-76.36294936172362,-9.194860227417507],[-76.3629734860375,-9.194831351985272],[-76.36328986123806,-9.194681477268318],[-76.36385623627626,-9.194631477660494],[-76.3643226111995,-9.194531602551365],[-76.36490561110503,-9.194165102737259],[-76.36578836134379,-9.193448977088565],[-76.36673773605764,-9.19276597706812],[-76.3672374866207,-9.192432977000237],[-76.36827011157635,-9.19209985192657],[-76.36918623655555,-9.191799977486937],[-76.36998573655245,-9.191650101870664],[-76.37071861117494,-9.19130035192967],[-76.37118836125381,-9.190980852484302],[-76.37155136180587,-9.190733976891465],[-76.3721343617114,-9.190200977493078],[-76.37261736150197,-9.18966797719537],[-76.3728506114665,-9.189134976897606],[-76.3729338617083,-9.188635352239658],[-76.37307348685192,-9.188278476970083],[-76.37308373642526,-9.188252227558223],[-76.37330023651668,-9.18798572695971],[-76.37375004053189,-9.187669266323553],[-76.37423298636321,-9.187436102693937],[-76.37486598677583,-9.1872028527294],[-76.37551561115652,-9.187186226962751],[-76.37619848617118,-9.187252852337224],[-76.37693136169293,-9.187386102186792],[-76.37741436148355,-9.187419351921505],[-76.3780473609969,-9.187236227469896],[-76.37899673661008,-9.187002977505358],[-76.3799294864566,-9.186370102098465],[-76.3808122366953,-9.185770477325605],[-76.38166173630003,-9.185154102679633],[-76.38267773638836,-9.184721102496837],[-76.38351061112576,-9.184521227272796],[-76.38417686127309,-9.184554477007453],[-76.3850096110047,-9.184687726857078],[-76.38572586165913,-9.185187477420072],[-76.38662523676521,-9.185970352549703],[-76.38762461108689,-9.186353352225353],[-76.38817436125771,-9.18650335194809],[-76.38894048651423,-9.186553227449451],[-76.38965673626933,-9.186419977599826],[-76.39065611149033,-9.186020227151687],[-76.39133898650499,-9.185703851951132],[-76.39242161106847,-9.185537227361124],[-76.39412061117724,-9.185403977511498],[-76.3956862364306,-9.185570602101564],[-76.3970353615926,-9.185737102585165],[-76.39845123623553,-9.185837102700077],[-76.39938398608206,-9.186220102375785],[-76.40028336118814,-9.187036352245798],[-76.4009662362028,-9.18770260239313],[-76.40149923650051,-9.188085602068838],[-76.40184911144729,-9.188168977316423],[-76.40228211163009,-9.188135602575926],[-76.40289836127033,-9.187835852242756],[-76.40333148645891,-9.187819102369644],[-76.40389773649133,-9.187902477617229],[-76.4045973613791,-9.188152227443311],[-76.40541348624333,-9.188202227051079],[-76.40614636176514,-9.188218851918407],[-76.40654611131396,-9.187935727351885],[-76.40702911110458,-9.187519352036418],[-76.40761211101005,-9.186886352523118],[-76.40816173617515,-9.186320102490697],[-76.40852823598925,-9.186003602284359],[-76.40884836136274,-9.185625351928422],[-76.40889461169695,-9.185570602101564],[-76.40914448652882,-9.185137476912985],[-76.40927773637839,-9.184554477007453],[-76.40931111111883,-9.184371352555843],[-76.40941098622801,-9.183921602499936],[-76.40947761160248,-9.182655727579743],[-76.4095776117174,-9.181739602600544],[-76.40962748631938,-9.181040102718498],[-76.40996061139305,-9.180240602721597],[-76.41021048622491,-9.179457727592023],[-76.41041036144901,-9.179074602011212],[-76.41066748661518,-9.178760351908693],[-76.41071023678796,-9.17870822720289],[-76.41115986183809,-9.17819185267183],[-76.41174286174362,-9.177658852374066],[-76.41232586164915,-9.177342352167784],[-76.41285886104754,-9.177225727185487],[-76.41344173684666,-9.177225727185487],[-76.41380823666077,-9.177325727300456],[-76.41455773615058,-9.177358977035112],[-76.41542386152196,-9.177525602524497],[-76.4169896117811,-9.178175226905125],[-76.41820548619421,-9.178574977353264],[-76.41903823682514,-9.178991352668731],[-76.4198211110554,-9.179174602126125],[-76.42108698687491,-9.179291102102638],[-76.42195311134697,-9.179374477350223],[-76.42300248617573,-9.179324476843078],[-76.42430161172996,-9.179107977651029],[-76.4257012365228,-9.178936601942553],[-76.42593398646426,-9.17890810242693],[-76.42731648636669,-9.178724852070218],[-76.42735411130315,-9.178722476960672],[-76.4286156110216,-9.178641602727737],[-76.42981486146664,-9.17867485246245],[-76.43109736125416,-9.179224477627486],[-76.43234661130703,-9.179924102515258],[-76.43327936115355,-9.180240602721597],[-76.4345618618404,-9.180407102305878],[-76.43587773636841,-9.180407102305878],[-76.43676048660711,-9.180490352547679],[-76.43809298600246,-9.180656977137744],[-76.43925898671284,-9.180940102603586],[-76.44060811187484,-9.181023351946067],[-76.44167411157093,-9.181040102718498],[-76.44298998609895,-9.181123352060979],[-76.44443898637007,-9.180923477736258],[-76.44565498668823,-9.18050710242079],[-76.446854236234,-9.179990726990411],[-76.4473704866586,-9.179724227291217],[-76.44826998677041,-9.179057977143884],[-76.44871973682638,-9.178741476937546],[-76.44956911142532,-9.178025227182445],[-76.45016873619818,-9.177642227506738],[-76.45075173610371,-9.177425602409585],[-76.45105161144267,-9.177309102433071],[-76.45183436156651,-9.177309102433071],[-76.45266723630385,-9.177325727300456],[-76.45348336116814,-9.177009227094118],[-76.4537748611209,-9.176800977383152],[-76.45386648674895,-9.17669272688778],[-76.45448273638914,-9.176159727489392],[-76.45486586107057,-9.175809977548397],[-76.45536548662784,-9.175127102533736],[-76.45595073663713,-9.174501977484226],[-76.45609836125033,-9.174344227404106],[-76.45633323628977,-9.173960977716888],[-76.45673136166295,-9.17331160244845],[-76.45711448634444,-9.172821977352328],[-76.45733098643586,-9.172545352186205],[-76.45777348615741,-9.171971852718798],[-76.45778073649177,-9.171962352280673],[-76.45778498668773,-9.17195897712503],[-76.45785773644536,-9.171900352119508],[-76.45829698601705,-9.171545976965206],[-76.4588799868219,-9.17121285189154],[-76.45972948642662,-9.170879727717193],[-76.4609786114737,-9.170380102159925],[-76.46177811147061,-9.169930352104018],[-76.4626942364498,-9.16951397768787],[-76.46329386122267,-9.169380726938925],[-76.46389348599553,-9.169280727723333],[-76.4642432368359,-9.169247477089357],[-76.46464298638466,-9.169247477089357],[-76.46525936103063,-9.169297477596444],[-76.46589223643753,-9.169547227422584],[-76.46650848607771,-9.169663852404824],[-76.4676744867881,-9.16961385189768],[-76.46860723663463,-9.169597227030351],[-76.46943998636624,-9.169747102646625],[-76.46998973653706,-9.169697227145264],[-76.4706059861773,-9.169763852519736],[-76.47120561184948,-9.169896977363578],[-76.47170523650743,-9.170130227328059],[-76.47208836118887,-9.170280102045012],[-76.47263798635396,-9.170313477684829],[-76.47323761112682,-9.170180226935884],[-76.47377061142453,-9.170130227328059],[-76.4741037364982,-9.170146852195444],[-76.47472011114417,-9.170446727534397],[-76.4756694867574,-9.170746476968304],[-76.4757126110481,-9.170756102412156],[-76.47656886186343,-9.170946352192345],[-76.47791811113188,-9.171196227024211],[-76.47886748674506,-9.171545976965206],[-76.47941711101083,-9.171795852696391],[-76.47986686106674,-9.171879102038872],[-76.48042923681976,-9.171811727529132],[-76.48015173661332,-9.17042022721165],[-76.47456836134074,-9.03977147687209],[-76.47452536115645,-9.037587851897797],[-76.4744531114219,-9.037494102071093],[-76.47408198639454,-9.028863227455929],[-76.47407611112357,-9.027599602639498],[-76.4740136118387,-9.02707810197279],[-76.47382811137823,-9.022941351861846],[-76.47380273610736,-9.021847602684659],[-76.47370111181681,-9.019992227559214],[-76.47369136136717,-9.017896477140653],[-76.47362498600427,-9.0165742273187],[-76.47355273626971,-9.01652935204794],[-76.47344298660448,-9.013955477063575],[-76.47406973672895,-9.012415852109825],[-76.47399086168889,-9.012291477669521],[-76.47359573645406,-9.01166885273534],[-76.47292948630673,-9.010636101874582],[-76.47249198681573,-9.010061102337943],[-76.4723464864012,-9.009869977517383],[-76.4717136109943,-9.009236977104763],[-76.47098073637187,-9.008787352054583],[-76.47009786112733,-9.008437477107861],[-76.46931511100354,-9.008370852632709],[-76.46849886113347,-9.008204352149107],[-76.46794923686775,-9.008054477432154],[-76.46716636173818,-9.007637977110903],[-76.46690273627223,-9.007397602717162],[-76.46660011170576,-9.007121727585627],[-76.46585061131663,-9.00648872717295],[-76.46533423678557,-9.005939102007915],[-76.46493448633743,-9.005622602700896],[-76.46470123637295,-9.005089602403189],[-76.46461798613109,-9.004506602497656],[-76.46440148603972,-9.004073602314861],[-76.46409398624843,-9.00387310206196],[-76.46401836135823,-9.003823727482995],[-76.46356861130232,-9.0033907273002],[-76.46306898664437,-9.002674477545042],[-76.46235273598995,-9.001725101931868],[-76.46138673640871,-9.000642352362604],[-76.46071886118648,-8.999988851903936],[-76.45951336135249,-8.999335102333077],[-76.45871998663802,-8.9986599776758],[-76.45853998643116,-8.998069977447472],[-76.45837998624734,-8.997079977658814],[-76.4582299865246,-8.996709977683281],[-76.45670998657658,-8.995779977064217],[-76.45610998678643,-8.995244977573634],[-76.45550998609696,-8.994709977183675],[-76.45513998612142,-8.994619977529908],[-76.45489998674498,-8.994639977552879],[-76.45472998609995,-8.994699977621849],[-76.45433998610144,-8.994969977482413],[-76.45345998598953,-8.995789977525419],[-76.45324998619787,-8.995899977202157],[-76.4523799865471,-8.996099977431982],[-76.4515999865501,-8.996099977431982],[-76.45087998662206,-8.99599997731707],[-76.45032998643967,-8.995859977156158],[-76.44961998607346,-8.995569977272567],[-76.44879998603051,-8.995039977113208],[-76.44721998601352,-8.994189977485405],[-76.4467499868224,-8.993619977280105],[-76.44627998673195,-8.99287997732904],[-76.44601998643321,-8.992119977355003],[-76.44567998604248,-8.991549977149702],[-76.4450217362641,-8.990971977474715],[-76.44491336166226,-8.990926977198171],[-76.44407373661363,-8.990430352678572],[-76.44325773675513,-8.98999272728247],[-76.44282023636475,-8.98955522689215],[-76.44250086102585,-8.989058477366768],[-76.44205148598724,-8.988632727518336],[-76.44141286121453,-8.988242477508265],[-76.44093986098574,-8.987946852365326],[-76.44049048684644,-8.987639352574035],[-76.44031311176064,-8.987331851883425],[-76.44012386112723,-8.987036227639749],[-76.43982823598424,-8.98666960192054],[-76.43939061148751,-8.986397601967724],[-76.43898736177727,-8.986219227735148],[-76.43877561100561,-8.986125602014852],[-76.43856523619667,-8.986044726882596],[-76.43777998685687,-8.985719977195117],[-76.43729998630528,-8.985599977057234],[-76.43531998672796,-8.985629977541407],[-76.43379998677995,-8.986109977193621],[-76.43275998648414,-8.986259976916358],[-76.43071998683786,-8.986309977423446],[-76.43001998603347,-8.986389977515387],[-76.4293199861284,-8.9863399770083],[-76.4281499861329,-8.986529977676298],[-76.42698998659858,-8.986409977538358],[-76.42610998648667,-8.986559977261095],[-76.42517998676692,-8.986599977307037],[-76.42430998621683,-8.98675997749092],[-76.4237199859885,-8.98681997755989],[-76.42231998617837,-8.986799977536862],[-76.42167998634227,-8.986729977006803],[-76.42103998650612,-8.986559977261095],[-76.4201699868554,-8.986399977077212],[-76.41922998667451,-8.986399977077212],[-76.418649986008,-8.98656997772224],[-76.41801998663306,-8.986889977190629],[-76.41767998624232,-8.987149977489423],[-76.41708998601399,-8.987759977740723],[-76.41665998686886,-8.987969977532373],[-76.41639998657007,-8.988149977739226],[-76.41620998680139,-8.988339977507906],[-76.41571998668798,-8.989049976974798],[-76.41474998602303,-8.989859977455922],[-76.41420998630178,-8.990539977338017],[-76.41386998681043,-8.991109977543374],[-76.41310998683639,-8.991959977171177],[-76.41170998612694,-8.993179977673776],[-76.41024998624783,-8.994249977554375],[-76.40874998632279,-8.995509977203653],[-76.40754998674248,-8.996619977130194],[-76.4060999864252,-8.997479977219143],[-76.405349986013,-8.997839977632793],[-76.4044699868004,-8.998429976961802],[-76.40417998601748,-8.998549977099742],[-76.4035999862503,-8.998689977260597],[-76.40305998652912,-8.998919977075218],[-76.40215998639422,-8.999822977348458],[-76.4018779859802,-9.000140227589384],[-76.40164886120596,-9.000404477184816],[-76.40126123631694,-9.000774602166132],[-76.40064436164795,-9.00123285261401],[-76.39971036174376,-9.001461977388317],[-76.39874098610761,-9.001884977109967],[-76.39805373679047,-9.002360727465543],[-76.39727823610167,-9.002924727394202],[-76.3967318610865,-9.003629602524086],[-76.39639711183719,-9.004211227366227],[-76.39593886138931,-9.005356727131186],[-76.395568736408,-9.006202727473863],[-76.39523386125364,-9.007136727377997],[-76.3948286114512,-9.00805322737449],[-76.39452898612376,-9.008493727003838],[-76.39391211145477,-9.009269227692641],[-76.39327761187224,-9.009938977102081],[-76.39273136186284,-9.010291352164131],[-76.39225548650148,-9.010538101851864],[-76.39172673639973,-9.010925852645926],[-76.39114523656337,-9.011542727314975],[-76.39051073608158,-9.012194727704468],[-76.38970011147092,-9.012846852200425],[-76.38911848662883,-9.013093601888158],[-76.38834311184507,-9.013040727147768],[-76.38762048679598,-9.012899726940816],[-76.3869331115738,-9.012705851993417],[-76.38642211139131,-9.012688227079991],[-76.38592861111647,-9.01300547732086],[-76.38539986101472,-9.013428352036783],[-76.38506511176547,-9.013657477710353],[-76.38458923640411,-9.013710352450744],[-76.38388423626844,-9.013569352243792],[-76.38307361165784,-9.013322727561786],[-76.3826858617631,-9.01305835206125],[-76.38201611145433,-9.012829227286943],[-76.38169898621919,-9.012846852200425],[-76.38143461161798,-9.012987852407434],[-76.38124073667063,-9.01319935226826],[-76.38125836158406,-9.013692727537318],[-76.38145223653146,-9.014468227326802],[-76.3817518618589,-9.015613727091761],[-76.38168136130577,-9.016494977261345],[-76.38134648615136,-9.017217477304712],[-76.38129361141102,-9.017569977372489],[-76.38118786103092,-9.017887227613414],[-76.38090586151628,-9.01822197686272],[-76.38055336144845,-9.018380601983154],[-76.38007761109282,-9.018486352363198],[-76.37930211130333,-9.018486352363198],[-76.37850911160615,-9.01845110253629],[-76.37757498669623,-9.01869785222408],[-76.37671148644591,-9.01887410225794],[-76.37627086181078,-9.019067977205339],[-76.37593598665643,-9.019385227446264],[-76.3755834865886,-9.019720102600616],[-76.3752042361865,-9.019972852565047],[-76.3750443610084,-9.020026227328458],[-76.37468898670733,-9.020126602460664],[-76.37426411099989,-9.020296602206372],[-76.37400148647936,-9.020466476946297],[-76.37391448606462,-9.02053835256288],[-76.37384698654915,-9.020636477591324],[-76.37380586145133,-9.020725727210504],[-76.37379473683762,-9.020794852700249],[-76.37379298675688,-9.020806352331249],[-76.3737852363995,-9.020991851892404],[-76.3737311116015,-9.021184977704536],[-76.37368161111743,-9.021240977589002],[-76.37361523665379,-9.02131622746191],[-76.37342211174104,-9.021432102409563],[-76.37327436122274,-9.021514227599482],[-76.37321361111924,-9.021547977357216],[-76.37291998606844,-9.021764227437075],[-76.37275173640347,-9.02188210247698],[-76.37235836124933,-9.022275477631126],[-76.3719002367065,-9.022892352300175],[-76.37151248681175,-9.023368102655752],[-76.37115998674398,-9.0238792269447],[-76.37098373671006,-9.024478477599587],[-76.37087798632996,-9.02500710269561],[-76.37066648646913,-9.025341976950642],[-76.36989111168543,-9.025623977364603],[-76.36872798610761,-9.025870727052393],[-76.36752948659648,-9.025923602692046],[-76.36673648599998,-9.025941227605529],[-76.3661548611579,-9.026046977086253],[-76.36529136180684,-9.025958852518954],[-76.36433961108412,-9.025782602485094],[-76.363546611387,-9.025694477018476],[-76.36285923616475,-9.025500602071077],[-76.36213673612144,-9.025289102210252],[-76.36123786103843,-9.02527147729677],[-76.36012761110032,-9.025289102210252],[-76.35936973622432,-9.025130477089817],[-76.35877061147448,-9.0249542270559],[-76.3581184860792,-9.024619476907276],[-76.35693773648728,-9.024425601959933],[-76.3556688614288,-9.024407977046451],[-76.35482286108612,-9.024372727219543],[-76.3538712362685,-9.024284602652244],[-76.35304286173863,-9.024178852272144],[-76.3526903616708,-9.023967352411319],[-76.35205598619478,-9.023667727083875],[-76.3512804864053,-9.023420977396142],[-76.35048748670812,-9.022998102680276],[-76.35017023646719,-9.022663227525868],[-76.34964148636544,-9.022275477631126],[-76.34876036120164,-9.021764352442858],[-76.3477911114706,-9.021341477726992],[-76.34705661177316,-9.02098822762457],[-76.34629298663197,-9.02090085219254],[-76.34537661164126,-9.020689352331715],[-76.3443544862705,-9.020636477591324],[-76.34363186122135,-9.020759851985531],[-76.34294448599917,-9.020742227072049],[-76.34236298616287,-9.020583601951614],[-76.34178136132073,-9.02028397752349],[-76.34097073671012,-9.019931477455657],[-76.34024811166097,-9.0193499776193],[-76.33938461141065,-9.018909352084904],[-76.33866198636156,-9.018821227517606],[-76.33762223607732,-9.018821227517606],[-76.33670573608083,-9.018821227517606],[-76.33577173617664,-9.01855685201707],[-76.33446761129119,-9.018081102560814],[-76.33295198654491,-9.017464226992445],[-76.33147161162555,-9.01682972740997],[-76.33020261156122,-9.016442102520955],[-76.32888086176234,-9.01642447760753],[-76.32805261133888,-9.016318727227429],[-76.32748861141027,-9.015966227159595],[-76.32727711154939,-9.015613727091761],[-76.32692461148162,-9.01504972716316],[-76.32651936167917,-9.014168601999359],[-76.32637836147217,-9.01319935226826],[-76.32618448652477,-9.01258247759921],[-76.32572623607689,-9.01230047718525],[-76.32477461125927,-9.012141852064758],[-76.32361136157505,-9.012036102584034],[-76.32262448603115,-9.012194727704468],[-76.32107361145796,-9.012423852478776],[-76.31991048677952,-9.012441477392201],[-76.3187648611094,-9.012124227151332],[-76.31786611103217,-9.011789351996924],[-76.31721398653622,-9.011260726900957],[-76.31672061126716,-9.010485227111474],[-76.31629761154551,-9.009921352188599],[-76.31605086185778,-9.009674602500866],[-76.31564548615023,-9.009286852606124],[-76.31469386133261,-9.008810977244764],[-76.31317823658634,-9.008370477615415],[-76.31205036173475,-9.008264727235314],[-76.31129248685875,-9.008299977062222],[-76.31062273654999,-9.008634727210847],[-76.30967111173237,-9.009057726932497],[-76.30877236165514,-9.00930447751955],[-76.30822598663991,-9.009251601879896],[-76.30771486145164,-9.008863851985154],[-76.30745048685043,-9.00845847717693],[-76.30686898611475,-9.007594976926612],[-76.30609348632527,-9.006678601935903],[-76.30519473624804,-9.005955976886753],[-76.3039258611895,-9.005391976958151],[-76.30306223683272,-9.00533910221776],[-76.30205773637539,-9.005391976958151],[-76.30117648620586,-9.005374352044669],[-76.3003658615952,-9.00523335273698],[-76.29978423675311,-9.00498672715571],[-76.29934361121866,-9.004598977260969],[-76.29906173670975,-9.004123101899609],[-76.29911448644435,-9.003805852558003],[-76.29927311156479,-9.003312477288944],[-76.29967848637301,-9.002607477153276],[-76.29980186166654,-9.002078727051583],[-76.29967848637301,-9.001550101955615],[-76.29914973627126,-9.001038977666667],[-76.29814523671325,-9.000439727011724],[-76.29711798610612,-8.999896227129113],[-76.29596873616822,-8.99884697730613],[-76.29521911167262,-8.998197352026125],[-76.29478611148983,-8.997830852212019],[-76.29448623615082,-8.997414476896552],[-76.29410323647517,-8.997064726955557],[-76.29358686104479,-8.996848226864131],[-76.29325373687044,-8.996864852630779],[-76.29292061179677,-8.996964727739964],[-76.29247086174081,-8.99724797731227],[-76.2923209861246,-8.99754772764544],[-76.2922876113841,-8.997964102061587],[-76.29233761099192,-8.998480477492024],[-76.29230436125721,-8.998680352716065],[-76.2921377366672,-8.99884697730613],[-76.29198786105093,-8.998913602680545],[-76.29157148663478,-8.998913602680545],[-76.2909384862221,-8.998913602680545],[-76.29028886184147,-8.998796977698305],[-76.29007236175005,-8.998746977191217],[-76.28910636126955,-8.998430476984879],[-76.28853998623134,-8.998163977285685],[-76.28787373608401,-8.997614352120593],[-76.28730748605159,-8.997197977704445],[-76.2867744866532,-8.996631602666298],[-76.28650036160235,-8.996428602298124],[-76.2863247365973,-8.996298477592632],[-76.28580836116691,-8.995982102392077],[-76.28517548665934,-8.995882102277164],[-76.28469248686872,-8.99583210266934],[-76.2844092363971,-8.995815476902692],[-76.2840594864561,-8.995682227053067],[-76.28355986179815,-8.995365726846785],[-76.28286023601106,-8.99526585263692],[-76.28224398637082,-8.99526585263692],[-76.28177761144758,-8.995399102486545],[-76.28146111124124,-8.99561560257797],[-76.28109473643292,-8.995982102392077],[-76.28077823622658,-8.996381851940896],[-76.28017861145372,-8.996748227648538],[-76.27974548626514,-8.996848226864131],[-76.27936248658943,-8.996848226864131],[-76.27879611155129,-8.996614976899593],[-76.27836311136844,-8.996331852333071],[-76.27787998657209,-8.995815476902692],[-76.27729711167234,-8.995182602395118],[-76.2768973612242,-8.994699477598772],[-76.27648086180227,-8.99423310267548],[-76.27613111186128,-8.993783477625357],[-76.27554811105642,-8.99333372756945],[-76.27524836162257,-8.99281735213907],[-76.27486523604176,-8.992151101991738],[-76.27448211136033,-8.991334977127451],[-76.27386586172008,-8.990685351847446],[-76.27336623616281,-8.990185727189498],[-76.27293311187356,-8.989852602115832],[-76.27273323664951,-8.989519477042165],[-76.27269998601548,-8.989202977735204],[-76.27266661127504,-8.988636602697],[-76.27269998601548,-8.988170226874445],[-76.27284986163176,-8.987520727499543],[-76.27289986123958,-8.986937727594011],[-76.27282986160878,-8.986385602313646],[-76.27259661164425,-8.98608585198042],[-76.27233348620138,-8.985938352373012],[-76.27203373676753,-8.9858383522581],[-76.2715506110718,-8.985788477656058],[-76.27091773656423,-8.985788477656058],[-76.27040136113385,-8.985588602432017],[-76.2701682361751,-8.985421976942632],[-76.27003498632553,-8.985305351960392],[-76.26985173686813,-8.985022227393813],[-76.26956861140224,-8.984489227096105],[-76.26935198630508,-8.984072852679958],[-76.26903561110453,-8.983706351966532],[-76.26876911140533,-8.983306602417713],[-76.26841923645856,-8.982690351878205],[-76.26813611099271,-8.981907477647951],[-76.2677363614439,-8.981357852482859],[-76.26733661099576,-8.98084147705248],[-76.26702011168874,-8.98014197717049],[-76.26690361171228,-8.97962560263943],[-76.26687023607252,-8.979125977082106],[-76.26700348682141,-8.97857635191707],[-76.2671867362788,-8.97805997738601],[-76.2673033612611,-8.977343727630853],[-76.267453235978,-8.976494227126807],[-76.26751986135247,-8.975844726852642],[-76.26741986123756,-8.97547822703848],[-76.26700348682141,-8.97526172694711],[-76.26622061169184,-8.974978602380531],[-76.26543786156805,-8.97477872715649],[-76.26490486127028,-8.974712102681337],[-76.26465498643842,-8.974712102681337],[-76.26398873629108,-8.974728727548666],[-76.2632892364091,-8.974811976891147],[-76.26293936146232,-8.974945227640092],[-76.26262298626176,-8.975095102357045],[-76.26230648605542,-8.975411602563383],[-76.26195673611443,-8.975844726852642],[-76.26134036146846,-8.97659422724172],[-76.26085736167784,-8.97716047727414],[-76.260224486271,-8.977660226937871],[-76.25959148675764,-8.977926727536385],[-76.25900848685217,-8.97805997738601],[-76.25872536138627,-8.978093227120667],[-76.25825898646303,-8.977993352011538],[-76.2579424862567,-8.977776851920112],[-76.25754273670788,-8.97746035261315],[-76.25702648628328,-8.977310476996877],[-76.25647673611246,-8.977177227147251],[-76.25606036169631,-8.977110602672155],[-76.2554941116639,-8.97716047727414],[-76.25441136119531,-8.977143852406812],[-76.25341198687363,-8.977110602672155],[-76.25274573672635,-8.97707722703234],[-76.25224611116903,-8.976893977574946],[-76.25174636150535,-8.97656085250128],[-76.25141323643169,-8.97607785271066],[-76.2513133613225,-8.975711477003017],[-76.25129673645517,-8.975428227430712],[-76.25127998658206,-8.975128477097485],[-76.25127998658206,-8.974845352530963],[-76.25139661156436,-8.974562102059338],[-76.25152986141393,-8.974162352510518],[-76.25174636150535,-8.973712727460338],[-76.25224611116903,-8.972779977613811],[-76.2523959867853,-8.972263602183432],[-76.25262923674984,-8.971613976903484],[-76.25269586122499,-8.971314227469577],[-76.25271248609232,-8.971064352637711],[-76.25271248609232,-8.970797852039198],[-76.25254586150226,-8.97056460207466],[-76.25237936101865,-8.970514727472676],[-76.25224611116903,-8.970531352340004],[-76.25209623645213,-8.970631227449132],[-76.25182973675294,-8.970897727148326],[-76.25147986180616,-8.971230852221993],[-76.2508636112666,-8.971897102369326],[-76.25054711106031,-8.971930477109765],[-76.2501473615115,-8.971847226867965],[-76.24949786123727,-8.971480727053859],[-76.2487982363495,-8.97108097750504],[-76.24829861169155,-8.970814476906526],[-76.24796548661789,-8.970697851924285],[-76.2474491111875,-8.970448102098203],[-76.24701598599893,-8.97034810198329],[-76.24621648600197,-8.970398102490378],[-76.24550036125265,-8.970597977714476],[-76.24471748612302,-8.97078122717187],[-76.2440678617424,-8.97086447741367],[-76.24356823618513,-8.970897727148326],[-76.24300186114692,-8.970764477298758],[-76.2423522367663,-8.970647977322244],[-76.2417193613594,-8.970364726850619],[-76.24140286115306,-8.969881727059999],[-76.24112023660962,-8.969573852251415],[-76.24080086127071,-8.969072477512782],[-76.24069823603475,-8.968627852693203],[-76.24075486184734,-8.968268727319867],[-76.24098436163894,-8.967851601969812],[-76.24141911100315,-8.967573977656912],[-76.24214011097729,-8.967282102686852],[-76.24296411120474,-8.966870102573125],[-76.24347911157173,-8.966458102459399],[-76.24365073639234,-8.966046102345672],[-76.24365073639234,-8.965650227076253],[-76.24365073639234,-8.965548351874872],[-76.24353061124867,-8.964810227010332],[-76.24311861113495,-8.96441535268633],[-76.24258648677693,-8.964226477070213],[-76.24198561104708,-8.964071977140009],[-76.24145348668901,-8.964071977140009],[-76.24093848632202,-8.963951851996342],[-76.24044073675054,-8.963402477742079],[-76.24009736120422,-8.96293897705209],[-76.23985698681048,-8.962527101944147],[-76.23956523684615,-8.96187472743668],[-76.23934461156455,-8.961453726907905],[-76.2388283611399,-8.96107060222647],[-76.23822873636703,-8.960554227695411],[-76.23729598652051,-8.959937977155846],[-76.23616336144994,-8.959155102026273],[-76.23553036103732,-8.95875535247751],[-76.23482961109761,-8.958432977000257],[-76.2346976113057,-8.9583722268967],[-76.23366486134421,-8.957922601846576],[-76.23323186116141,-8.957705977648686],[-76.23214911159221,-8.957656102147325],[-76.23083336117065,-8.957656102147325],[-76.23040023598207,-8.957622727406886],[-76.23016711102332,-8.957506102424645],[-76.23010048654817,-8.95737285257502],[-76.2299672366986,-8.957039727501353],[-76.22980061120921,-8.956689977560359],[-76.22978398634189,-8.956440102728493],[-76.22968398622692,-8.95610710266061],[-76.22958411111779,-8.95547410224799],[-76.22932086156845,-8.954973727555455],[-76.22924711176478,-8.954485852540017],[-76.22925898641307,-8.953739352289233],[-76.22927098606709,-8.953021477459174],[-76.22944161174092,-8.952231351995238],[-76.22966736135959,-8.95179310246965],[-76.22975061160139,-8.951210102564119],[-76.22981723607654,-8.950893602357837],[-76.22998386156593,-8.95056047728417],[-76.23012536179596,-8.950452227688118],[-76.23026698613245,-8.950343977192745],[-76.23078336156283,-8.949760977287212],[-76.23083048603809,-8.94972122725278],[-76.23090939075576,-8.94965459648239],[-76.23153286105264,-8.949128101880376],[-76.23208248621773,-8.948561727741492],[-76.2331318610465,-8.947778977617702],[-76.23346498612017,-8.947562352520492],[-76.2337814863265,-8.94749572714602],[-76.2341312362675,-8.94749572714602],[-76.23439773686601,-8.947512477019131],[-76.2348641117893,-8.947529101886516],[-76.23536386145298,-8.947462477411364],[-76.23571361139403,-8.94727922705465],[-76.23609673607547,-8.94689610237316],[-76.23621323605198,-8.946479727057692],[-76.2361966111846,-8.946013352134457],[-76.23598011109323,-8.945363726854453],[-76.23551373616993,-8.944614227364639],[-76.2349641110049,-8.943981351957802],[-76.23464761169788,-8.943864726975505],[-76.2344809862085,-8.943897977609538],[-76.23414786113483,-8.944064602199603],[-76.23358161110241,-8.94439772727327],[-76.23314848681315,-8.944580977629982],[-76.23293198672178,-8.944580977629982],[-76.23249898653899,-8.944497602382398],[-76.2321158618575,-8.944331101898797],[-76.23179936165116,-8.94399797772445],[-76.23161611129444,-8.943631477011024],[-76.23158286155979,-8.943331727577117],[-76.23131636186059,-8.94288197752121],[-76.23104986126202,-8.9424988519404],[-76.23079998643021,-8.942232352241206],[-76.2303169866396,-8.941999227282452],[-76.22993386105878,-8.941649477341457],[-76.22948411100288,-8.941249726893318],[-76.22901773607964,-8.94079997773673],[-76.22890123610313,-8.940566726872873],[-76.22878461112089,-8.94011710272207],[-76.22871798664573,-8.939633977026347],[-76.22871798664573,-8.939200976843551],[-76.2287013617784,-8.938434727480626],[-76.22861798653082,-8.937868477448205],[-76.22828486145715,-8.937235477035586],[-76.22773523629206,-8.936835727486766],[-76.22720223599435,-8.936352727696203],[-76.22663598686125,-8.936119602737449],[-76.2259531118466,-8.93560322730707],[-76.22538673680845,-8.935253477366018],[-76.22505361173478,-8.934687102327871],[-76.2249537366256,-8.934237352271964],[-76.2249869863603,-8.933737727614016],[-76.22512023620988,-8.933238102056691],[-76.22545336128354,-8.93292160185041],[-76.22588648647212,-8.932538477168919],[-76.2261696110387,-8.932371977584637],[-76.2262528612805,-8.932255352602397],[-76.22631948665497,-8.93140585209835],[-76.22630286178759,-8.931006102549532],[-76.22603636118907,-8.930573102366736],[-76.22566986137497,-8.930189977685302],[-76.22523686119217,-8.929890102346292],[-76.22462061155193,-8.929706976995362],[-76.22377111104788,-8.929357102048584],[-76.22315486140769,-8.929173977596918],[-76.22240523601278,-8.929057352614677],[-76.22210548657893,-8.928940727632437],[-76.22190561135483,-8.928690851901251],[-76.22175573663787,-8.928391102467344],[-76.22175573663787,-8.928141227635479],[-76.2218889864875,-8.927874727036965],[-76.22210548657893,-8.927574977603115],[-76.22222211156117,-8.927275102264105],[-76.22207211183843,-8.926941977190438],[-76.22175573663787,-8.926475602267203],[-76.2212393612075,-8.926142477193537],[-76.22100611124301,-8.925859352626958],[-76.22080623601892,-8.925392977703723],[-76.2206231115673,-8.924859977405958],[-76.2206231115673,-8.924426852217437],[-76.22067298616935,-8.924043852541729],[-76.2208896112665,-8.923460852636197],[-76.22098948637563,-8.923160977297243],[-76.22092286100121,-8.922811227356192],[-76.22068973604246,-8.922544727656998],[-76.22033986109568,-8.922394852040725],[-76.2198236115704,-8.922228227450717],[-76.219340486774,-8.922211602583332],[-76.21897411106636,-8.92244485254787],[-76.21870761136711,-8.922827852223577],[-76.21867423662667,-8.923394227261724],[-76.2186076112522,-8.923710727468062],[-76.21855773665021,-8.92421035212601],[-76.21832448668567,-8.924876602273343],[-76.21797473674468,-8.92529297758881],[-76.2174583613143,-8.925626102662477],[-76.21700861125834,-8.925676102270245],[-76.21660886170957,-8.925592852028444],[-76.21630911137635,-8.92544297731149],[-76.21612586101963,-8.925259726954778],[-76.2160092360374,-8.924976602388256],[-76.21592598669491,-8.92461010257415],[-76.21592598669491,-8.924276977500483],[-76.21602598680983,-8.923943852426817],[-76.21627573663591,-8.923544101978678],[-76.21640898648548,-8.923294227146812],[-76.21640898648548,-8.922877852730664],[-76.21635911098417,-8.922311602698244],[-76.21627573663591,-8.921695227152952],[-76.21632573624368,-8.921378851952397],[-76.21655898620821,-8.921062352645436],[-76.21709198650592,-8.920745852439097],[-76.21749173605474,-8.920362726858286],[-76.21762498680368,-8.920079602291764],[-76.2177248610135,-8.919779851958538],[-76.2177248610135,-8.91933010190263],[-76.21767486140567,-8.919013602595612],[-76.2173751110725,-8.918547227672377],[-76.2171086113733,-8.918164102091566],[-76.21699198639101,-8.917847726891011],[-76.21699198639101,-8.917547852451378],[-76.21707523663281,-8.91723135224504],[-76.21724186122287,-8.917064852660758],[-76.21764161167101,-8.916998227286285],[-76.21804136121983,-8.916998227286285],[-76.21887411185077,-8.916981602418957],[-76.21937386151444,-8.916731727587091],[-76.2199734862873,-8.916681727080004],[-76.22047311184457,-8.91664847734529],[-76.2210561117501,-8.916864977436717],[-76.2216224867883,-8.91704822689411],[-76.22228873603632,-8.917081477528143],[-76.22297161105098,-8.916964852545846],[-76.22355461185583,-8.916615102604851],[-76.22393761153148,-8.916165352548944],[-76.22398761113931,-8.915798977740565],[-76.22388773603018,-8.915515852274723],[-76.22370448657279,-8.915016102610991],[-76.22358786159049,-8.914366477331043],[-76.22338798636645,-8.91373360192415],[-76.22310486179987,-8.913367102110044],[-76.22267173661129,-8.913067352676137],[-76.2219722367293,-8.912667602227998],[-76.22138923682377,-8.91210122718985],[-76.22118936159973,-8.911868102231097],[-76.2209728615083,-8.911251852590851],[-76.22090623613383,-8.910652226918671],[-76.22095623664097,-8.910435727726622],[-76.22110611135793,-8.910135852387612],[-76.22138923682377,-8.909786102446617],[-76.22160573601587,-8.90941960263251],[-76.22175573663787,-8.908986602449716],[-76.22182236111303,-8.908237102060582],[-76.2219722367293,-8.907687351889706],[-76.22212211144625,-8.907404227323184],[-76.22262186110999,-8.906987852007717],[-76.22281276559664,-8.906832718954774],[-76.22315486140769,-8.906554727718458],[-76.22390436179683,-8.905771977594668],[-76.22430411134565,-8.905355477273417],[-76.22462061155193,-8.904789227240997],[-76.22483711164335,-8.904222852202793],[-76.22478711113621,-8.90377322715267],[-76.22465386128664,-8.903423352205891],[-76.22432073621297,-8.903056977397569],[-76.22352123621602,-8.902407352117564],[-76.22295498618365,-8.902240852533282],[-76.22228873603632,-8.90222410266017],[-76.22160573601587,-8.902307477008435],[-76.22112273622525,-8.902523977099804],[-76.22038986160277,-8.90274047719123],[-76.21972361145549,-8.902590602474277],[-76.219340486774,-8.90217422715881],[-76.2192572365322,-8.901524601878805],[-76.21929061127264,-8.90102485221513],[-76.21949048649674,-8.90065847740675],[-76.21967361184767,-8.900142101976371],[-76.21977361106326,-8.899625727445311],[-76.21985686130506,-8.899092727147604],[-76.21980691565659,-8.898543141552693],[-76.2198236115704,-8.898076727059276],[-76.21992348667953,-8.897676977510457],[-76.22007336139649,-8.897027352230452],[-76.22028998649364,-8.896161226859078],[-76.22033986109568,-8.895411727369265],[-76.22012336100426,-8.894828727463732],[-76.21967361184767,-8.894362352540497],[-76.21927386139953,-8.89406260220727],[-76.2186076112522,-8.893612852151364],[-76.21829123605164,-8.893279727077697],[-76.21810798659425,-8.892630102697012],[-76.21822461157655,-8.891913977048375],[-76.21847436140263,-8.891297602402403],[-76.21867423662667,-8.89106447744365],[-76.21894073632586,-8.890964477328737],[-76.21940711124915,-8.890947852461352],[-76.21965698608102,-8.891014476936505],[-76.21999011115469,-8.891131101918745],[-76.22050648658507,-8.891247726901042],[-76.22120598646706,-8.891314352275515],[-76.22180561123992,-8.8913642268775],[-76.22238861114545,-8.89118110242589],[-76.22277173672626,-8.89078135197775],[-76.22332136099197,-8.889532101924942],[-76.22382111155503,-8.888532727603263],[-76.22417086149602,-8.88789985219637],[-76.22430411134565,-8.887699976972328],[-76.22473711152844,-8.887533352382263],[-76.22507023660211,-8.887333477158222],[-76.22512023620988,-8.88698372721717],[-76.22502036110075,-8.88666722701089],[-76.22483711164335,-8.886367477576982],[-76.22430411134565,-8.88555122770697],[-76.22397098627198,-8.88518485199927],[-76.2236878617054,-8.88515147725883],[-76.2232713613842,-8.885234852506414],[-76.22293823631054,-8.885451352597784],[-76.2226884864844,-8.885517977072936],[-76.22253848676172,-8.885434727730456],[-76.22237198627812,-8.885218102633303],[-76.22218873682073,-8.88478510245045],[-76.22218873682073,-8.884252102152743],[-76.22226411169936,-8.883694227506567],[-76.22218061144605,-8.883443977657407],[-76.22200136127378,-8.883092352629944],[-76.2217186117245,-8.882899227717132],[-76.22128411147253,-8.882733727279629],[-76.22090486107044,-8.882692352170295],[-76.22035323671247,-8.88276822707195],[-76.22012898626366,-8.882822351870004],[-76.21995323625282,-8.882864727025492],[-76.21984286155879,-8.882871602342505],[-76.21968561150175,-8.882871602342505],[-76.21957373673854,-8.882852977382981],[-76.21924061166487,-8.882786352008509],[-76.21900736170033,-8.882719727533356],[-76.21879086160897,-8.882453226934842],[-76.21870761136711,-8.88198685201155],[-76.2187242362345,-8.881537101955644],[-76.218990736833,-8.88118735201465],[-76.21940711124915,-8.880954102050111],[-76.21995686141997,-8.880720977091357],[-76.22057311106016,-8.880604352109117],[-76.22115611186501,-8.880554352501292],[-76.22170573613079,-8.880587727241789],[-76.22198886159663,-8.88067097748359],[-76.22228873603632,-8.880854226940983],[-76.22265511174396,-8.881120727539496],[-76.22312148666725,-8.881487102347876],[-76.2235378610834,-8.88178697768683],[-76.22393761153148,-8.88190360266907],[-76.22435411185273,-8.881886851896638],[-76.22478711113621,-8.881736977179685],[-76.22523686119217,-8.881370602371362],[-76.22538673680845,-8.880954102050111],[-76.22555336139845,-8.88007135271073],[-76.22563661164025,-8.879221852206683],[-76.22570323611541,-8.878988727247929],[-76.22631948665497,-8.878922101873457],[-76.22678586157821,-8.878905477006128],[-76.22716898625964,-8.878772227156503],[-76.22748548646598,-8.87847235271687],[-76.22780186166653,-8.878055977401402],[-76.22786848614169,-8.877706227460408],[-76.22780186166653,-8.877406352121398],[-76.22745211172554,-8.877023227439963],[-76.2270523612774,-8.876606852124496],[-76.2265193609797,-8.876290351918158],[-76.22603636118907,-8.87627372705083],[-76.22535348617441,-8.87627372705083],[-76.22467048615397,-8.87647360227487],[-76.22400423600664,-8.876590227257111],[-76.22357123672316,-8.876573602389783],[-76.22335473663173,-8.876290351918158],[-76.22317148627502,-8.876007227351636],[-76.22308823603322,-8.875707477018409],[-76.22310486179987,-8.875507602693688],[-76.22355461185583,-8.875091102372437],[-76.22360448645787,-8.874941227655484],[-76.22392098666415,-8.874324977115975],[-76.22397098627198,-8.873808602584916],[-76.22397098627198,-8.873208976912736],[-76.22385436128968,-8.872342852440624],[-76.22393761153148,-8.871526727576395],[-76.2240376116464,-8.871176977635344],[-76.22440398645477,-8.87079385205459],[-76.2249037361185,-8.870593977729868],[-76.22535348617441,-8.870543977222724],[-76.2258031112246,-8.870560602090052],[-76.22656936148678,-8.870560602090052],[-76.22741886109151,-8.870577351963163],[-76.2283182361976,-8.870460726980923],[-76.22880123598821,-8.870244226889497],[-76.22900111121226,-8.869960977317191],[-76.22901773607964,-8.869411352152156],[-76.22906773658673,-8.868361977323332],[-76.22906773658673,-8.867345977235004],[-76.2290511117194,-8.86611347705525],[-76.22895111160449,-8.865863602223442],[-76.22868461100597,-8.86551385228239],[-76.22823498685511,-8.865147352468284],[-76.22775198616517,-8.865097476966923],[-76.22720223599435,-8.865164102341396],[-76.22656936148678,-8.865330601925677],[-76.22573648674944,-8.865297352191021],[-76.22535348617441,-8.865180727208724],[-76.22482048677603,-8.864864227002442],[-76.22437073672006,-8.86428122709691],[-76.22375448618055,-8.86359835208225],[-76.22307148616011,-8.86311535229163],[-76.22233861153768,-8.862765602350635],[-76.22180561123992,-8.862565727126537],[-76.22138923682377,-8.862265852686903],[-76.2210561117501,-8.862049352595477],[-76.22077298628426,-8.861699602654483],[-76.22075636141693,-8.861333101941057],[-76.22073961154382,-8.860900102657581],[-76.22095623664097,-8.860416976961858],[-76.22130598658197,-8.859983977678382],[-76.22165573652296,-8.85970085221254],[-76.22207211183843,-8.859550852489804],[-76.22245523651992,-8.859550852489804],[-76.22287161183539,-8.859667477472044],[-76.22318811114235,-8.85980072732167],[-76.22350461134869,-8.85980072732167],[-76.22398761113931,-8.859784102454341],[-76.22452061143701,-8.85980072732167],[-76.22512023620988,-8.859867352696142],[-76.22578648635721,-8.860150477262664],[-76.22621961154579,-8.860200476870489],[-76.22665261172858,-8.860167227135776],[-76.22695248616827,-8.86000060254571],[-76.22718561112703,-8.859484227115331],[-76.22718561112703,-8.858951227716943],[-76.22698573680225,-8.858351602044763],[-76.2266026112215,-8.857851977386815],[-76.22608636169622,-8.85750222744582],[-76.22532011143397,-8.85708572712457],[-76.22455398617745,-8.856969227148056],[-76.22377111104788,-8.856802602557991],[-76.22325473651682,-8.85671935231619],[-76.22270511135179,-8.856386227242524],[-76.22237198627812,-8.856019727428418],[-76.22222211156117,-8.855653352620095],[-76.22222211156117,-8.854970477605434],[-76.22227198616321,-8.854254226950957],[-76.22243861165259,-8.85368785191281],[-76.22290498657583,-8.853004976898092],[-76.2232381116495,-8.852421976992616],[-76.22335473663173,-8.851988977709084],[-76.22335473663173,-8.851455977411376],[-76.22325473651682,-8.850739727656276],[-76.22290498657583,-8.850073477508943],[-76.22265511174396,-8.849673727060804],[-76.22248861126036,-8.849273977511984],[-76.22247186138725,-8.84892422757099],[-76.22265511174396,-8.848474477515083],[-76.22295498618365,-8.848041477332288],[-76.22337136149912,-8.847758226860662],[-76.22367111183229,-8.84769160238551],[-76.22430411134565,-8.847575102408996],[-76.22437073672006,-8.847408476919611],[-76.22437073672006,-8.847191977727562],[-76.22417086149602,-8.846975477636136],[-76.22378773681459,-8.846775602412094],[-76.22325473651682,-8.84669222716451],[-76.22280498646091,-8.846708977037622],[-76.22208886171154,-8.847025352238177],[-76.22143923643159,-8.847425102686316],[-76.22083961165873,-8.84780822736775],[-76.22028998649364,-8.848058102199616],[-76.2198068616973,-8.848041477332288],[-76.21942386112227,-8.847791602500422],[-76.21920723602506,-8.847491727161412],[-76.21919061115773,-8.846975477636136],[-76.21924061166487,-8.84632585235613],[-76.21930723614003,-8.845509727491901],[-76.2192572365322,-8.84491010271904],[-76.21889086172388,-8.844377102421277],[-76.21832448668567,-8.843860726990897],[-76.21729186173002,-8.84332772759251],[-76.21650898660039,-8.843061226993996],[-76.21627573663591,-8.842778102427417],[-76.21585936132044,-8.842145102014797],[-76.21534298678938,-8.841478851867464],[-76.21497661108168,-8.841045852583989],[-76.21454348679242,-8.840812602619451],[-76.21406048610254,-8.84076272711809],[-76.21337761108782,-8.84076272711809],[-76.21259473685757,-8.840812602619451],[-76.21207186112747,-8.840847352423339],[-76.21166548627315,-8.840826977383074],[-76.21090636133948,-8.840223727443004],[-76.2096638615979,-8.839840102738492],[-76.20852311025328,-8.839685976926262],[-76.2067763606405,-8.839634102231969],[-76.20634223540583,-8.83927660193359],[-76.20605186050494,-8.838760727425608],[-76.20617961010089,-8.838085601869011],[-76.20671248539287,-8.83772497732582],[-76.20785086072863,-8.83713272699373],[-76.20871448508535,-8.836397727273265],[-76.20897236028617,-8.835808352073741],[-76.20899723553396,-8.8346167269803],[-76.20870686063307,-8.834057727282243],[-76.20812848504153,-8.833743727191234],[-76.20770973551583,-8.833716352727436],[-76.20706048525318,-8.833775851874009],[-76.20537248565165,-8.834010976925015],[-76.20459361070652,-8.834185851895484],[-76.20380161015612,-8.83474822764856],[-76.20332798579784,-8.835568102685727],[-76.20302573534934,-8.835827477056398],[-76.20256423565093,-8.83595810268423],[-76.20174086045233,-8.835745476872205],[-76.20124848522937,-8.835244477150866],[-76.20084186036354,-8.834484977199907],[-76.20068111014507,-8.833853851873698],[-76.20066423526623,-8.833092976859348],[-76.2009504858762,-8.832374226988918],[-76.20146823547066,-8.8317839776484],[-76.20203023530706,-8.831523727338094],[-76.20275173530428,-8.831449727522852],[-76.20376311017935,-8.831762227544743],[-76.20455598577007,-8.831458227015503],[-76.20478436050979,-8.83066797744516],[-76.2047242354351,-8.82995035262661],[-76.20394061027093,-8.82866072751051],[-76.20372123504694,-8.827756977202682],[-76.20386248526546,-8.826809102558002],[-76.20452386018798,-8.82603172768205],[-76.2066279850934,-8.825063102080435],[-76.20705911018973,-8.824473101852107],[-76.20697023558785,-8.82379860222369],[-76.20660748504736,-8.823182477589228],[-76.20615911005484,-8.822911102665216],[-76.20542286027677,-8.822856101927528],[-76.20445661068402,-8.823103227531874],[-76.20262836001075,-8.82454472745718],[-76.202110235399,-8.825005852138304],[-76.20156223530887,-8.825151102541327],[-76.20085498506944,-8.825153352645088],[-76.20018998497977,-8.824796602381241],[-76.19984098507337,-8.824008101992263],[-76.20019648527955,-8.822341602482936],[-76.20045186036504,-8.821005727032627],[-76.20026086055026,-8.819958352296055],[-76.19988273520005,-8.819040727247739],[-76.19990911051701,-8.818294101991171],[-76.20028248564813,-8.817689977010787],[-76.20155011064907,-8.816953727232658],[-76.20208273503016,-8.8165069773151],[-76.20225411073858,-8.815946602553595],[-76.20217961000094,-8.815228977735103],[-76.2017317350315,-8.815072477712647],[-76.20096686073202,-8.815103602349325],[-76.2000583602051,-8.815321852521436],[-76.19900761031295,-8.816229727120174],[-76.19827161054633,-8.816260727650388],[-76.19792448572639,-8.816032227005621],[-76.1977932350697,-8.815601851943882],[-76.1977628604676,-8.81511385192266],[-76.19794848503454,-8.814524727634023],[-76.19833011684136,-8.814097129678771],[-76.19855248500915,-8.813847977002467],[-76.19958911014925,-8.813055102311068],[-76.20036786008865,-8.81286597758276],[-76.20156623549332,-8.813005727732104],[-76.20230286028874,-8.81316135271419],[-76.20286523514244,-8.813001602541874],[-76.20332573569414,-8.812598101920798],[-76.20343798547464,-8.811592852328204],[-76.20343373527862,-8.810286477338991],[-76.2037198599835,-8.809524602278543],[-76.20373286058299,-8.809050852015162],[-76.2034999856358,-8.808477352547754],[-76.20290711027491,-8.808120352272397],[-76.20217123551407,-8.808165727566234],[-76.20078711053668,-8.808600851947688],[-76.19970523510847,-8.808762227194961],[-76.19855011079892,-8.808607977276267],[-76.19681598586902,-8.807924477232802],[-76.19612136031247,-8.807352351929467],[-76.19567186026808,-8.806707726880063],[-76.19543448511337,-8.80466997733754],[-76.19512748534515,-8.80346497752663],[-76.1941576105852,-8.802563602328348],[-76.19285798500795,-8.802323727058308],[-76.19190523513845,-8.802269227243016],[-76.19148598558974,-8.802040852503296],[-76.19126798542914,-8.801567852274502],[-76.19139611004243,-8.801036227040186],[-76.19199998501125,-8.800302227365876],[-76.19259098528568,-8.800070602476296],[-76.19341461049584,-8.800398227296284],[-76.19451386082596,-8.801141227385699],[-76.1950198607779,-8.801397977534577],[-76.19549611025724,-8.801410852229026],[-76.19584186001379,-8.801208726901166],[-76.19625911036962,-8.800819851954543],[-76.19667523567352,-8.800071977539687],[-76.19673086054075,-8.799411477657543],[-76.19662761027598,-8.798722602366183],[-76.19604811053182,-8.79800672762832],[-76.19523823505648,-8.797506727053758],[-76.1938523599984,-8.797367601933217],[-76.19132698545195,-8.7974761024401],[-76.19047473572044,-8.797249101864509],[-76.18983761011759,-8.796576352316777],[-76.18967686079844,-8.795945226990568],[-76.18987686012895,-8.795284227085347],[-76.19035111041535,-8.794665352324103],[-76.19118686028531,-8.794275102314089],[-76.1926592357351,-8.794356602475204],[-76.19392973586855,-8.79452485214017],[-76.19492548502308,-8.794478602705283],[-76.19583386054421,-8.794231727112447],[-76.19648136072618,-8.793612352328125],[-76.19676761043684,-8.792864852031244],[-76.19669123551205,-8.791544352289975],[-76.19636998508668,-8.79038247766914],[-76.19667048545449,-8.789591977187968],[-76.19750573530138,-8.7890293523227],[-76.19852873571256,-8.788494976961545],[-76.19898886034758,-8.787990977101856],[-76.19918911058892,-8.787416102571058],[-76.19889811065923,-8.786699226887777],[-76.19844936064942,-8.786284352540804],[-76.19765461087155,-8.785956727720759],[-76.1969901108049,-8.78574347687993],[-76.19672911046007,-8.78538535245201],[-76.1966684853623,-8.784481102121106],[-76.19676548533886,-8.783217477304675],[-76.1969649855456,-8.782427227734331],[-76.19725223530236,-8.782009977378493],[-76.19787236012127,-8.781850102200394],[-76.19891211040556,-8.782062102084296],[-76.1999531107474,-8.782676102520043],[-76.20099636029374,-8.783979227359396],[-76.20145936006139,-8.78433672765783],[-76.20197948566471,-8.784521602190125],[-76.20323448508339,-8.784359726919831],[-76.20382636039818,-8.78441522768054],[-76.20436111077657,-8.784657602166533],[-76.20470986067147,-8.785374351944768],[-76.20504498583739,-8.786378227373234],[-76.20550798560504,-8.786749977429452],[-76.20615798500296,-8.786920102180943],[-76.20709623510311,-8.786960227232669],[-76.20771773498547,-8.787274102317895],[-76.20790736063617,-8.78787635221181],[-76.20802423562992,-8.788335477700116],[-76.2078823603826,-8.7890824770746],[-76.20758098587373,-8.789614602331994],[-76.2073083599928,-8.790103602399313],[-76.20717948534491,-8.790391102167575],[-76.20718048539106,-8.79070697734511],[-76.2072964853445,-8.79087885217723],[-76.20747023526309,-8.791036227240056],[-76.20771548578102,-8.79102097743612],[-76.20800411060117,-8.791034477159371],[-76.2083209858248,-8.790832477736615],[-76.20906848522236,-8.789911227521088],[-76.20964298653456,-8.789048102288064],[-76.20998823626803,-8.788716727295082],[-76.2106232367729,-8.788729101966453],[-76.2130647360487,-8.789482102516956],[-76.21378648605747,-8.789949727497856],[-76.21462098676909,-8.790424726919582],[-76.2155779868346,-8.790556477599296],[-76.21673223610378,-8.790457102513244],[-76.21758284187462,-8.79044137516928],[-76.21788190512581,-8.791096453038847],[-76.21814620418394,-8.791492902975051],[-76.21854169634219,-8.791748584729362],[-76.2193445157368,-8.791659380975602],[-76.22023320060168,-8.79151906335403],[-76.2210751126263,-8.79100456121148],[-76.22187025181063,-8.791144881531011],[-76.22261861635604,-8.790911016430243],[-76.22477016970754,-8.79137874393382],[-76.22699394311593,-8.792604088208066],[-76.22813781600735,-8.793857707167433],[-76.22921359133414,-8.794559298872514],[-76.22982163825799,-8.795915713039676],[-76.2306635502826,-8.796804397005246],[-76.2316925545677,-8.79722535436656],[-76.23328283113773,-8.796851169845581],[-76.23482633576674,-8.79582216825844],[-76.23599565767341,-8.794418981250942],[-76.23711820673981,-8.793109339924058],[-76.23735207184063,-8.79170615561452],[-76.2372585252607,-8.790490060867569],[-76.23693111447932,-8.789741694523514],[-76.2361359761943,-8.789273965221298],[-76.23529406686765,-8.78698209424823],[-76.23440538020407,-8.784128949191597],[-76.23342315055794,-8.781743533437293],[-76.23259103215037,-8.780823824659706],[-76.23253446659231,-8.78076130289179],[-76.23028936845952,-8.783139632887696],[-76.22847798277263,-8.784447855983728],[-76.22626406683315,-8.785856711418035],[-76.22314445625159,-8.785454180266186],[-76.22113180678741,-8.784447855983728],[-76.21952168577712,-8.783642795478556],[-76.21808123625999,-8.780966351915538],[-76.21759298622732,-8.778790477298628],[-76.21617048627888,-8.777742352527525],[-76.21419761113083,-8.777533351882653],[-76.21133536133783,-8.777542477303427],[-76.20892511080518,-8.775971102684196],[-76.20379548577301,-8.773953727282617],[-76.19989086057473,-8.77140585259798],[-76.19858673568928,-8.76973510199332],[-76.19817461056977,-8.768731477475683],[-76.19807323539146,-8.767128727308886],[-76.19838111020005,-8.765620351997597],[-76.20010548557968,-8.763341727138936],[-76.20192848511147,-8.761828602507933],[-76.20451623573564,-8.758781602289048],[-76.20499273522648,-8.75736835186791],[-76.20452736034935,-8.75473785197022],[-76.20341648538243,-8.75332972768473],[-76.20189998559584,-8.752951727340303],[-76.20060173508199,-8.753099351953495],[-76.19949811044938,-8.75394035206557],[-76.1986138601415,-8.755689852704506],[-76.1979997355993,-8.759185102010804],[-76.19694673560332,-8.760815477552228],[-76.19541073581678,-8.761849227559765],[-76.19302948572215,-8.761808977502255],[-76.19148711064162,-8.760856727655835],[-76.18968843327451,-8.758685322669464],[-76.18854161060682,-8.757300852352387],[-76.186106860743,-8.755537851990255],[-76.18365336001449,-8.755449852428683],[-76.18113123561801,-8.75646260236715],[-76.17883848510797,-8.7581029774704],[-76.17852098575486,-8.758168101876379],[-76.17548686023036,-8.759231477350738],[-76.17500311040516,-8.75939885197539],[-76.17401973502274,-8.758925352622896],[-76.17167384177435,-8.757269229491328],[-76.17166923544681,-8.757265977542772],[-76.17093286066296,-8.756428852609417],[-76.17064948518555,-8.75635360273651],[-76.1703381102156,-8.756271602552374],[-76.1699121103556,-8.756156977662329],[-76.16955161081813,-8.756009477155601],[-76.16920748523722,-8.755878352404011],[-76.168830610844,-8.755861977548193],[-76.16848661026881,-8.755927476971465],[-76.16809323511467,-8.756255227696556],[-76.1675362355088,-8.75656660266651],[-76.16722486053885,-8.756615727233964],[-76.16704461032049,-8.756582977522328],[-76.16694636028626,-8.756500977338192],[-76.1668479852463,-8.756320727119828],[-76.1668479852463,-8.756025852011419],[-76.16686436010212,-8.755698102185647],[-76.1669791099979,-8.755321226893045],[-76.16719211082722,-8.754960727355638],[-76.1672739851063,-8.754436477461411],[-76.1672739851063,-8.75410872763564],[-76.16717573507208,-8.75337135190631],[-76.16673336035626,-8.75281422729472],[-76.16615985998953,-8.752126102037948],[-76.16593036019793,-8.75158535228212],[-76.16588123563048,-8.751060977382167],[-76.1658976104863,-8.750258102229566],[-76.16597961067043,-8.749684601862839],[-76.16602873523789,-8.74896372689443],[-76.16606148584884,-8.748783477575387],[-76.16617623574467,-8.748062477601195],[-76.16616409939365,-8.747637420230717],[-76.16615985998953,-8.747488977234468],[-76.16609423556048,-8.747112101941923],[-76.16596323581462,-8.746931852622879],[-76.16571736026793,-8.746899102011923],[-76.16537336059207,-8.74684997744447],[-76.16488173540375,-8.746456727296106],[-76.16412798571793,-8.745457227069323],[-76.16366923524697,-8.74475260195095],[-76.1633414854212,-8.744179102483542],[-76.16319398581373,-8.743605602116816],[-76.16306298516861,-8.743130477689363],[-76.16293186041696,-8.742819102719352],[-76.16294823527278,-8.742655227356806],[-76.16316123520278,-8.742458602282625],[-76.1633906099886,-8.74240947771517],[-76.16358723506283,-8.742474977138443],[-76.16389861003279,-8.742737227541],[-76.1641934851412,-8.742950227470999],[-76.16450486011115,-8.743064852360988],[-76.16501286015534,-8.742999352038396],[-76.1656846105563,-8.742589727034215],[-76.1662334856868,-8.74201410246883],[-76.16626986056559,-8.741948602146238],[-76.16641973528255,-8.741715477187483],[-76.16651973539746,-8.74144897748829],[-76.16653636026479,-8.741265727131577],[-76.16652161048393,-8.741206852114487],[-76.16650298552435,-8.741132477281951],[-76.16648573562816,-8.741103601849716],[-76.16645311002299,-8.74104922704015],[-76.16633648504069,-8.740949226925238],[-76.16614323512215,-8.740836602127445],[-76.16613661071597,-8.740832726948724],[-76.16573686026783,-8.740682727226044],[-76.16547336070698,-8.740607477353137],[-76.16512748504533,-8.740246601899116],[-76.16457036043374,-8.7398042271833],[-76.16388223517697,-8.739181602249118],[-76.16348898502861,-8.738706351916562],[-76.16322686053115,-8.738181977016552],[-76.1631776100586,-8.737313602440736],[-76.16327598509861,-8.736494352432373],[-76.16357086020702,-8.735625851951454],[-76.16404611053952,-8.734708351908864],[-76.16439011021538,-8.7338726020389],[-76.16447211039952,-8.73316810192631],[-76.16459190908927,-8.732634485592996],[-76.16465236061794,-8.732365227673085],[-76.16461961000698,-8.731840851873756],[-76.16437373535956,-8.731496727192166],[-76.1637674852812,-8.730890477113803],[-76.16325961024279,-8.73051360272052],[-76.16280073566537,-8.730136727427976],[-76.162260110016,-8.729563227061249],[-76.16203061022446,-8.72941572745384],[-76.16180123543865,-8.72948135188284],[-76.16175211087119,-8.729563227061249],[-76.16135886072283,-8.73023510246793],[-76.16104748575282,-8.730857727402167],[-76.16063786074864,-8.73146397748053],[-76.16011361085441,-8.732037476947937],[-76.15931061069608,-8.732528977130528],[-76.1584749858319,-8.733069726886356],[-76.15760661035677,-8.733495727645675],[-76.15701673513416,-8.733725227437276],[-76.1567708604868,-8.733708727575674],[-76.1566234849858,-8.733544977218855],[-76.15657423541262,-8.73316810192631],[-76.1566234849858,-8.732758476922129],[-76.15667261045257,-8.73251260227471],[-76.15657423541262,-8.732119352126347],[-76.1563448606268,-8.731840851873756],[-76.15586973530003,-8.731693352266348],[-76.15552561061838,-8.731447602624712],[-76.15529623583257,-8.731136227654758],[-76.15498486086261,-8.730611976861212],[-76.15478823578843,-8.730284227035384],[-76.15464073528165,-8.729907352642158],[-76.15457523585843,-8.729645227245385],[-76.1545588601033,-8.72926835195284],[-76.15446061006907,-8.72861285230124],[-76.15442773535165,-8.72805572768965],[-76.15426398499488,-8.727531476896104],[-76.15398536063583,-8.727203727070275],[-76.15352661016487,-8.727203727070275],[-76.1530513607317,-8.727220101926093],[-76.15293673584165,-8.727187352214514],[-76.15275648562329,-8.726990727140276],[-76.15274011076747,-8.72682685267705],[-76.15275648562329,-8.726564727280277],[-76.1530513607317,-8.726384477061913],[-76.15346098573588,-8.726253352310323],[-76.15375598585001,-8.72607310209196],[-76.15391986031324,-8.725827352450324],[-76.15395261002487,-8.725450477157722],[-76.15395261002487,-8.724989852499618],[-76.15393023579173,-8.724925477228965],[-76.15380473540017,-8.724643227702757],[-76.1536793600144,-8.72423560189145],[-76.1535069851592,-8.723890727175274],[-76.15349123533218,-8.723545852459097],[-76.15353823570098,-8.72329510258686],[-76.15377348575771,-8.723044227708897],[-76.15414961011635,-8.722777727110383],[-76.15422811013912,-8.722479851863625],[-76.15416536084268,-8.722213352164431],[-76.1539144850654,-8.721931227644006],[-76.15355398552799,-8.721884227275211],[-76.15317773526425,-8.721978227113425],[-76.15294261021324,-8.722166352694956],[-76.15275448553103,-8.722307477008428],[-76.15255061012255,-8.72226035253317],[-76.15231548507154,-8.721946852465237],[-76.15214311021634,-8.721460852536268],[-76.15208036002053,-8.720974977613082],[-76.15189223533832,-8.719908852011883],[-76.15189223533832,-8.719425852221264],[-76.15187161028655,-8.719240352660108],[-76.15180611086328,-8.71881435190079],[-76.15147836013819,-8.718257227289143],[-76.15101961056655,-8.71786397714078],[-76.15057723585073,-8.717667352066599],[-76.1500528600514,-8.717503477603373],[-76.14959411047977,-8.717470726992417],[-76.14915161075817,-8.717552727176553],[-76.14893861082817,-8.717700102677554],[-76.1487583606098,-8.717913102607554],[-76.14861098510886,-8.71807697707078],[-76.14834873560562,-8.718126102537553],[-76.14822486028902,-8.718018727082551],[-76.14814998543346,-8.717959977071246],[-76.14799998571073,-8.717639977602857],[-76.14756998566628,-8.716389977515405],[-76.1471499851836,-8.714969977682301],[-76.14685998530007,-8.71427997733906],[-76.14641998569374,-8.713459977296054],[-76.14558998518964,-8.71218997718563],[-76.1452699857212,-8.711439977672796],[-76.14524998569823,-8.711189976935827],[-76.14532998579017,-8.710909977513381],[-76.1456999857657,-8.710449976984819],[-76.14615998539495,-8.710249977654314],[-76.14670998557733,-8.710159977101227],[-76.14866998513168,-8.710239977193169],[-76.14924998579818,-8.71012997751643],[-76.14979998508119,-8.709949977309577],[-76.15024998514866,-8.709739977517927],[-76.15065998517014,-8.709439977173133],[-76.15085998539996,-8.709079977658803],[-76.15087998542293,-8.708649977614357],[-76.15077027352925,-8.708370707542088],[-76.1507699857462,-8.708369977292591],[-76.15048998542443,-8.707919977225117],[-76.1500899858641,-8.707569977272613],[-76.14948998517463,-8.707289976950847],[-76.14881998575368,-8.707059977136169],[-76.1477299858501,-8.706809977298576],[-76.14720998525257,-8.706629977091723],[-76.14677998520813,-8.706269977577335],[-76.14656998541648,-8.705909977163685],[-76.14648998532454,-8.705469977557357],[-76.14653998583162,-8.70501997748994],[-76.14710998513766,-8.703339977358041],[-76.14734998541348,-8.702469977707267],[-76.14735998587463,-8.702009977178648],[-76.14720998525257,-8.700879977229135],[-76.14736998543646,-8.6995099770038],[-76.1475799852281,-8.698349977469434],[-76.1475799852281,-8.697599977057223],[-76.14737998499828,-8.696789977475419],[-76.14659998500127,-8.69514997738952],[-76.14635998562483,-8.694759977391016],[-76.14581998500427,-8.6936599770263],[-76.14477998560778,-8.691989977355547],[-76.14449998528607,-8.691409977588364],[-76.14439998517116,-8.691079977658774],[-76.14436998558631,-8.690369977292562],[-76.14449998528607,-8.689839977133204],[-76.14468998505475,-8.689379977503904],[-76.14513998512217,-8.688619977529868],[-76.14541998544394,-8.687869977117714],[-76.14545998548988,-8.687459977096239],[-76.14542998500576,-8.68674997762929],[-76.1450799850532,-8.686209977008787],[-76.14441998519413,-8.685999977217136],[-76.14415998579466,-8.6858499774944],[-76.14396998512666,-8.68565997772572],[-76.14374998577318,-8.685099977082245],[-76.14349998503621,-8.6835999771572],[-76.14309998547589,-8.682559976861398],[-76.14298998579915,-8.68244997718466],[-76.14281998515418,-8.682049977624331],[-76.14270998547738,-8.681899977002274],[-76.14248998522459,-8.681739977717768],[-76.14206998564129,-8.681709977233595],[-76.14178998531952,-8.681869977417477],[-76.1412699856213,-8.682279977438952],[-76.14097998573772,-8.682269976977807],[-76.14081998555383,-8.682149977739243],[-76.14064998580818,-8.681729977256623],[-76.14036998548642,-8.6804599771462],[-76.139839985327,-8.678839977083214],[-76.13935998567479,-8.67781997770976],[-76.13913998542193,-8.677619977479935],[-76.1381999852411,-8.677039977712752],[-76.13771998558883,-8.676579977184133],[-76.13753998538198,-8.6762499772546],[-76.13748998577421,-8.676009976978833],[-76.13753998538198,-8.674829977421496],[-76.1373899856593,-8.674619977629845],[-76.13681998545394,-8.674319977285052],[-76.13652998557035,-8.674049977424488],[-76.13649998508623,-8.673639977403013],[-76.13653998513217,-8.673499977242102],[-76.13667998529303,-8.673319977035248],[-76.13704998526856,-8.673069977197656],[-76.13736998563627,-8.672969977082744],[-76.13782998526557,-8.672749977729268],[-76.13817998521813,-8.672399976877387],[-76.13865998576966,-8.671539977687758],[-76.13947998581267,-8.670269977577334],[-76.13969998516615,-8.669799977486946],[-76.1398499857882,-8.669279976889356],[-76.13985998535003,-8.668409977238639],[-76.13970998562729,-8.66714997758936],[-76.1394899853745,-8.666639977452974],[-76.13872998540046,-8.66572997685688],[-76.13829998535601,-8.665419976950318],[-76.1379599858646,-8.665279977688783],[-76.13755998540495,-8.665209977158668],[-76.13720998545244,-8.66524997720461],[-76.13694998515365,-8.665349977319579],[-76.13687998552285,-8.665479977019288],[-76.13655998515515,-8.665779977364025],[-76.13640998543246,-8.665829976971793],[-76.13626998527155,-8.665809976948822],[-76.13560998541249,-8.665349977319579],[-76.13404998541847,-8.663989977555389],[-76.13324998539849,-8.663369977742207],[-76.13292998503073,-8.663019976890382],[-76.13253998503222,-8.662409977538402],[-76.13222998512566,-8.662149977239608],[-76.13210998498778,-8.662159977700753],[-76.13198998574921,-8.66224997735452],[-76.13193998524207,-8.662419977100228],[-76.13192998568024,-8.66266997693782],[-76.13232998524057,-8.663849977394477],[-76.13236998528657,-8.664249976954807],[-76.13228998519463,-8.664419977599835],[-76.13202998579516,-8.664609977368514],[-76.13186998561133,-8.664649977414456],[-76.13174998547339,-8.664599976907368],[-76.13157998572774,-8.664419977599835],[-76.13140998508271,-8.664059977186128],[-76.1312099857522,-8.66379997688739],[-76.13101998508421,-8.663629977141682],[-76.13057998547794,-8.663409976888886],[-76.1302099855024,-8.663109977443469],[-76.13013998587161,-8.662779977513878],[-76.13027998513314,-8.662119977654811],[-76.13005998577967,-8.661199977496892],[-76.13006998534149,-8.660779977014272],[-76.13028998559435,-8.660329976946855],[-76.13050998584714,-8.660059977086235],[-76.13068998515467,-8.659929977386525],[-76.13095998501524,-8.659619977479906],[-76.13121998531403,-8.659199976997286],[-76.13146998515168,-8.658389977415482],[-76.1315299852206,-8.65782997767127],[-76.13144998512865,-8.657249977004767],[-76.13125998535997,-8.656789977375524],[-76.13092998543044,-8.656309977723254],[-76.13032998564029,-8.655559977311043],[-76.13002998529555,-8.65528997745048],[-76.12969998536602,-8.655219976920364],[-76.12924998529854,-8.655419977150189],[-76.12888998578416,-8.655699977471954],[-76.12840998523262,-8.656229977631313],[-76.12812998581018,-8.656479977468962],[-76.12778998541944,-8.656569977122672],[-76.12739998542094,-8.6565899771457],[-76.1262899854944,-8.656499977491933],[-76.12593998554183,-8.656369976892847],[-76.12566998568127,-8.65618997758537],[-76.12539998582065,-8.655939976848401],[-76.12516998510671,-8.65564997696481],[-76.12451998570873,-8.65442997736153],[-76.12416998575623,-8.653389977065729],[-76.1239699855264,-8.653019977090196],[-76.12384998538846,-8.652919976975284],[-76.1235799855279,-8.6528399768834],[-76.12345998538996,-8.652869977367516],[-76.12321998511419,-8.653089977620311],[-76.12300998532254,-8.653619976880407],[-76.12278998506974,-8.653929977686289],[-76.12225998580965,-8.653899977202116],[-76.12167998514315,-8.65373997701829],[-76.12140998528258,-8.653719976995319],[-76.12064998530855,-8.654029976901882],[-76.1204399855169,-8.654059977385998],[-76.11991998581863,-8.653879977179145],[-76.11985998574971,-8.65367997694932],[-76.11983998572674,-8.653109977643282],[-76.1197599856348,-8.652819976860371],[-76.11941998524406,-8.652339977208158],[-76.11923998503727,-8.65231997718513],[-76.11896998517665,-8.652409977738216],[-76.11863998524706,-8.65264997711472],[-76.11847998506323,-8.65285997690637],[-76.11833998580164,-8.653209976858875],[-76.11827998573273,-8.653729977456464],[-76.11851998510917,-8.654739977268093],[-76.11855998515517,-8.655139977727742],[-76.1184999850862,-8.655359977081218],[-76.11805998547993,-8.656119977055255],[-76.11759998585063,-8.656539977537875],[-76.11592998528056,-8.657569977372532],[-76.11566998498176,-8.657669977487444],[-76.11549998523611,-8.65767997704927],[-76.11505998562978,-8.657389977165678],[-76.1149699850767,-8.657139977328029],[-76.11488998498476,-8.656599977606845],[-76.11477998530802,-8.656299977262108],[-76.11468998565425,-8.656209977608341],[-76.11448998542443,-8.65618997758537],[-76.11426998517163,-8.656269977677255],[-76.11370998542742,-8.656699977721757],[-76.1133299849908,-8.656899977052262],[-76.11317998526806,-8.656919977075233],[-76.11305998513018,-8.65679997693735],[-76.11299998506121,-8.656429976961817],[-76.1130899856143,-8.656009977378517],[-76.1138699856113,-8.654869976967802],[-76.11400998577221,-8.654529977476443],[-76.11406998584113,-8.654169977062736],[-76.11405998537998,-8.653929977686289],[-76.11392998568027,-8.653649977364523],[-76.11365998581965,-8.653299977411962],[-76.11333998545194,-8.653059977136195],[-76.11265998556985,-8.653019977090196],[-76.11188998513467,-8.653179977274078],[-76.10973998581164,-8.654059977385998],[-76.10939998542096,-8.654059977385998],[-76.10918998562931,-8.653959977271086],[-76.10913998512217,-8.653809977548406],[-76.10909998507623,-8.653419977549902],[-76.109339985352,-8.65285997690637],[-76.10939998542096,-8.652529976976837],[-76.109379985398,-8.652269977577362],[-76.10927998528308,-8.651929977186626],[-76.10895998581464,-8.651389977465442],[-76.10847998526305,-8.650839977283056],[-76.10792998508072,-8.650389977215639],[-76.10750998549742,-8.649859977056224],[-76.10732998529056,-8.649489977080748],[-76.10712998506074,-8.648799977636827],[-76.10711998549891,-8.648279977039238],[-76.10745998499027,-8.645789977325535],[-76.10746998545142,-8.645089977420469],[-76.10732998529056,-8.644219976870374],[-76.10702998584514,-8.642999977267095],[-76.10699998536097,-8.64244997708471],[-76.10718986012392,-8.641599352428102],[-76.10728998524456,-8.641149977389489],[-76.10746336014591,-8.640706977644868],[-76.10746998545142,-8.64068997686087],[-76.10751011050314,-8.64063122684962],[-76.10759361075651,-8.640508727495728],[-76.10761536086017,-8.640476851925143],[-76.10761998517415,-8.640469977507394],[-76.10761998517415,-8.640464477253772],[-76.10761998517415,-8.640459977046248],[-76.10799811052436,-8.64015560239909],[-76.10817748570236,-8.640011227036439],[-76.10819011038524,-8.640000977463103],[-76.1083466104077,-8.639874977048521],[-76.10838998560934,-8.639839977233123],[-76.10850923571263,-8.639730602585189],[-76.10900586023223,-8.6392747272468],[-76.10960998521261,-8.638719976845437],[-76.10998998564929,-8.638459977445962],[-76.11036998518665,-8.638289977700254],[-76.1105799849783,-8.638289977700254],[-76.11089998534601,-8.638549977099728],[-76.11112523584092,-8.638992477720649],[-76.1111899852296,-8.639119977305086],[-76.1114399850672,-8.639419977649823],[-76.11162998573519,-8.63944997723462],[-76.1118399855269,-8.639379977603824],[-76.11214998543346,-8.638929977536407],[-76.1122081104159,-8.638761601966337],[-76.11274998522362,-8.637189977335538],[-76.11276111073664,-8.637163727024358],[-76.11298998549938,-8.63661997713018],[-76.11328998584412,-8.636159977500938],[-76.11368998540445,-8.635679976949348],[-76.11398998574919,-8.635409977088727],[-76.11440998533254,-8.635159977251078],[-76.11474998572322,-8.635019977090224],[-76.11509998567578,-8.634959977021254],[-76.11540998558235,-8.634959977021254],[-76.11559998535103,-8.635059977136166],[-76.11575998553485,-8.63529997741199],[-76.11603998585662,-8.636359977730763],[-76.11640998583215,-8.636999977566859],[-76.11687998502327,-8.637259976966334],[-76.11728998504475,-8.637309977473421],[-76.11753998578166,-8.637119977704742],[-76.1176899855044,-8.636939977497889],[-76.1178599852501,-8.636249977154648],[-76.11808998506473,-8.635809977548377],[-76.11882998501574,-8.635579977733755],[-76.11957998542795,-8.635479977618843],[-76.11987998577268,-8.635369977042785],[-76.12031998537896,-8.634989977505427],[-76.12060998526255,-8.634649977114691],[-76.12106998579117,-8.633759977440945],[-76.1212199855139,-8.633169977212617],[-76.12135998567476,-8.632009977678308],[-76.12134998521361,-8.631609977218602],[-76.12042998505575,-8.630359977131207],[-76.12022998572525,-8.629989977155674],[-76.12015998519513,-8.629749976879907],[-76.12015998519513,-8.629519977065229],[-76.12028998579416,-8.62875997709125],[-76.12051998560884,-8.62831997748492],[-76.12135998567476,-8.627699977671796],[-76.12187998537297,-8.627479977419],[-76.1224699856013,-8.62714997748941],[-76.12287998562277,-8.626839977582847],[-76.12322998557534,-8.626469977607314],[-76.12376998529652,-8.625759977241103],[-76.12417998531805,-8.624639976853416],[-76.12423998538696,-8.624249976854912],[-76.12419998534102,-8.624099977132175],[-76.12402998559531,-8.623839977732757],[-76.12386998541143,-8.623719977594817],[-76.1237099852276,-8.62366997708773],[-76.12329998520613,-8.623719977594817],[-76.12286998516163,-8.624039977063262],[-76.12249998518615,-8.624239977293087],[-76.12201998553388,-8.624249976854912],[-76.12172998565029,-8.623989977455437],[-76.12174998567326,-8.623649977064758],[-76.12195998546491,-8.62278997697581],[-76.12188998583412,-8.622039977462919],[-76.12166998558132,-8.621479977718764],[-76.12051998560884,-8.619689977010808],[-76.12032423557497,-8.619153727462503],[-76.12028998579416,-8.6190599776358],[-76.12026998577119,-8.618829976921859],[-76.12037998544793,-8.618399976877356],[-76.12051998560884,-8.618209977108734],[-76.12071998583866,-8.618059977385997],[-76.12162998553538,-8.617709977433492],[-76.12208998516462,-8.617479977618814],[-76.1222499853485,-8.617219977320076],[-76.12257998527804,-8.616469976907865],[-76.12278998506974,-8.616149977439477],[-76.12308998541448,-8.615839977532914],[-76.12322998557534,-8.615569977672294],[-76.12335998527504,-8.615019977489908],[-76.1232899856443,-8.614539976938318],[-76.12283998557683,-8.613959977171135],[-76.12202998509571,-8.613429977011776],[-76.12187998537297,-8.613249977704243],[-76.12164998555835,-8.612829977221622],[-76.12148998537447,-8.611739977318052],[-76.12127998558282,-8.611189977135666],[-76.12097998523808,-8.610709977483452],[-76.1208599851002,-8.610399977576833],[-76.12079998503123,-8.609539977487941],[-76.12090998560728,-8.609119977005264],[-76.12112998586014,-8.608759977490934],[-76.12130998516767,-8.608619977330022],[-76.12171998518915,-8.608469977607342],[-76.12214998523359,-8.608389977515401],[-76.12362998513566,-8.608669976937847],[-76.12377998575772,-8.608649976914876],[-76.1239599850652,-8.60851997721511],[-76.12402998559531,-8.608259976916372],[-76.12404998561829,-8.607929976986782],[-76.12388998543446,-8.607149976989774],[-76.12387998587263,-8.606629977291561],[-76.12397498575694,-8.60614997763929],[-76.12406998564131,-8.6056699770877],[-76.12416998575623,-8.605389977665311],[-76.12435998552485,-8.6050999768824],[-76.12450998524758,-8.604499977092246],[-76.12452998527056,-8.603569977372501],[-76.12439998557085,-8.602789977375494],[-76.12306998539145,-8.59973997701826],[-76.12293998569174,-8.598569977022748],[-76.12310998543745,-8.596989977005762],[-76.1230799858526,-8.595879977079221],[-76.12297998573769,-8.594579977384],[-76.12286998516163,-8.593969977132701],[-76.12188998583412,-8.592099977232124],[-76.1205699852166,-8.590599977307079],[-76.12053561043001,-8.590550227710821],[-76.12029998535598,-8.590209977308575],[-76.1201799852181,-8.58992997698681],[-76.12015998519513,-8.589559977011277],[-76.12033998540198,-8.589289977150656],[-76.12045998553987,-8.589189977035744],[-76.12094998565328,-8.589219977519917],[-76.12206998514165,-8.589479976919336],[-76.12262998578518,-8.589459976896364],[-76.12304998536848,-8.589329977196655],[-76.12368998520463,-8.588829977521414],[-76.12389998499629,-8.58837997745394],[-76.12412998571023,-8.587509976903846],[-76.12455998575467,-8.58667997729907],[-76.12489998524609,-8.58625997771577],[-76.12629998505622,-8.584869977467463],[-76.12688998528455,-8.584089977470455],[-76.12700998542243,-8.583699977471952],[-76.1270699854914,-8.583269977427449],[-76.12705998503026,-8.582479976969296],[-76.12718998562929,-8.581829977571374],[-76.12721998521408,-8.581679976949317],[-76.12742998500579,-8.581319977434987],[-76.128099985326,-8.580699977621805],[-76.12966998578116,-8.580059976886389],[-76.13012998541046,-8.579769977002798],[-76.13053998543194,-8.579369977442468],[-76.13093998499227,-8.578559976961344],[-76.13124998579815,-8.5780899768709],[-76.13193923520748,-8.577351226977498],[-76.13277998530805,-8.576449977684263],[-76.13387998567276,-8.574739977068248],[-76.1344499849788,-8.57347997741897],[-76.13467998569274,-8.572559977261108],[-76.13467998569274,-8.57190997696381],[-76.13454998509371,-8.571119977404976],[-76.13407998500327,-8.570009977478435],[-76.13403998585665,-8.569509976903873],[-76.13428998569424,-8.568939977597836],[-76.13470998527754,-8.568349977369508],[-76.13492998553039,-8.567909976863916],[-76.13501998518416,-8.56729997751188],[-76.1349899855993,-8.566419977400017],[-76.1348399849773,-8.566069977447455],[-76.13456998511668,-8.56544997763433],[-76.13434998576321,-8.565109977243594],[-76.13413998507224,-8.564649977614351],[-76.13367998544294,-8.563979977294082],[-76.13245998583966,-8.562449976884864],[-76.13197998528807,-8.561599977257117],[-76.13167998584265,-8.560599977007314],[-76.13144998512865,-8.559169977612328],[-76.13133198508302,-8.558870227279101],[-76.13094998545341,-8.557899977501904],[-76.13058998503976,-8.556859977206159],[-76.13035998522508,-8.555899977002298],[-76.13034998566326,-8.555219977120203],[-76.13046998580114,-8.554709976983816],[-76.13124998579815,-8.554229977331545],[-76.13171998498927,-8.55381997731007],[-76.1318899856343,-8.553509977403507],[-76.13198998215194,-8.553199988288782],[-76.13200998577219,-8.552819977060267],[-76.1318499855883,-8.552589977245589],[-76.1314599855898,-8.552569977222618],[-76.13124998579815,-8.552679976899356],[-76.13096998547638,-8.552929977636325],[-76.13055998545491,-8.5531499769898],[-76.13021998506423,-8.553179977473917],[-76.12982998506573,-8.552979977244092],[-76.12946998555134,-8.55253997763782],[-76.12918998522957,-8.55203997706326],[-76.12833998560183,-8.549709977533382],[-76.12799998521109,-8.54885997700626],[-76.12738998585911,-8.546899977451972],[-76.12697998583764,-8.546209977108731],[-76.12649998528605,-8.54570997743349],[-76.12639998517113,-8.545419977549898],[-76.12638998560931,-8.545069977597336],[-76.1264599852401,-8.54463997755289],[-76.12705998503026,-8.543259976866409],[-76.12729998530602,-8.542599977007285],[-76.12742998500579,-8.54178997742548],[-76.12742998500579,-8.541219977220123],[-76.12710998553734,-8.538989976905839],[-76.12710998553734,-8.538969976882868],[-76.12707998505323,-8.53822997693186],[-76.12721998521408,-8.537109977443436],[-76.12757998562779,-8.535759977241128],[-76.12797998518812,-8.533439977273076],[-76.12814998583315,-8.532929977136689],[-76.12841998569377,-8.532419977000302],[-76.12857998497827,-8.53227997773871],[-76.12884998573821,-8.531929976886886],[-76.12936998543643,-8.531479977718732],[-76.13025998511017,-8.531049977674286],[-76.13058998503976,-8.530749977329549],[-76.13083998577667,-8.530399977376987],[-76.13095998501524,-8.530129977516424],[-76.13107998515318,-8.529519977265068],[-76.13117998526809,-8.528459976946351],[-76.13114998568324,-8.52770997743346],[-76.1310699855913,-8.527479977618839],[-76.1308199857537,-8.52715997725113],[-76.13018998547943,-8.526639977552861],[-76.12903998550689,-8.52594997720962],[-76.12864998550839,-8.525649976864884],[-76.12827998553286,-8.525219977719757],[-76.1278799850732,-8.524539976938343],[-76.1277199857887,-8.524129976916868],[-76.12755998560482,-8.523479977518889],[-76.12745173510945,-8.522632227095585],[-76.1273299857902,-8.521679977249107],[-76.12736998583614,-8.520329977046742],[-76.12742998500579,-8.5198699774175],[-76.12741998544391,-8.519309977673288],[-76.12736998583614,-8.51898997730558],[-76.12725998526008,-8.51865997737599],[-76.12710998553734,-8.518389977515426],[-76.12646386041877,-8.517734976987526],[-76.12637998514816,-8.51764997756436],[-76.12616998535651,-8.51720997705877],[-76.12608998526457,-8.516939977198149],[-76.12601998563377,-8.51632997694685],[-76.1260699852416,-8.515639977502929],[-76.12623998498725,-8.514899977551863],[-76.12653998533204,-8.514019977439943],[-76.12659998540096,-8.51349997774173],[-76.12658998583913,-8.512949977559344],[-76.1264599852401,-8.51192997728657],[-76.12633361070755,-8.51136322723113],[-76.12612998531051,-8.510449977384496],[-76.12609998572572,-8.509469977157664],[-76.12630998551737,-8.50802997730159],[-76.1269399857917,-8.505849977494393],[-76.12708998551437,-8.505109977543384],[-76.1270699854914,-8.504319977085231],[-76.12677998560781,-8.503159977550865],[-76.12615998579469,-8.501309977673259],[-76.12592998508069,-8.499999977516893],[-76.12589998549589,-8.499779977264097],[-76.12590511073222,-8.49975947721805],[-76.12590486072071,-8.499756977102777],[-76.12590486072071,-8.49946847728836],[-76.1260406106856,-8.499163102595048],[-76.12624423518326,-8.49886610238866],[-76.12636298526354,-8.498611602343544],[-76.12637998514816,-8.498390977061888],[-76.12635448577089,-8.498110977639442],[-76.12623573569061,-8.497814102438838],[-76.12615936076583,-8.497542602509043],[-76.12615411052377,-8.497444102463305],[-76.12615936076583,-8.497321977227443],[-76.12616786025853,-8.496948602096268],[-76.12621023541402,-8.496668727679605],[-76.12632061010805,-8.49638872735784],[-76.12638848554013,-8.49621047723167],[-76.12642748553998,-8.496153727312617],[-76.12656261047607,-8.495957102238435],[-76.12657511015317,-8.495938977301932],[-76.12680411082101,-8.495709977533409],[-76.12705873587191,-8.49547235236713],[-76.1272477355945,-8.495319977534905],[-76.12730473552506,-8.495285726854775],[-76.1276017357315,-8.4950482275936],[-76.12790711042476,-8.494725727110563],[-76.12812773570641,-8.494462727572795],[-76.12825011005452,-8.49429960224478],[-76.12826998507171,-8.494229977631335],[-76.12827336022735,-8.494189352556532],[-76.12868548534681,-8.492214852333518],[-76.12889048580723,-8.489603477418484],[-76.12894136045537,-8.488783227364024],[-76.12904298564524,-8.487656102547021],[-76.12940236013077,-8.486632852124387],[-76.12924611011982,-8.485581977226445],[-76.12924611011982,-8.484781227171823],[-76.12928536013123,-8.484483976953925],[-76.12932036084595,-8.484218727312395],[-76.12947073558593,-8.483595727360864],[-76.12988086061318,-8.482609352739416],[-76.1302109855485,-8.480365227673076],[-76.1301172357218,-8.478513727726295],[-76.1301172357218,-8.476830102427243],[-76.13006836026659,-8.475665977702647],[-76.13028323528306,-8.474859352377166],[-76.13051948538589,-8.474242227696607],[-76.13048236047251,-8.473070352614627],[-76.13057611029922,-8.471632851974505],[-76.13025211064632,-8.470103477493467],[-76.13034373537505,-8.469453102178875],[-76.13062111057576,-8.468619102389596],[-76.13066798503945,-8.467876977340609],[-76.13044123537469,-8.46721110221057],[-76.1298632356997,-8.466689477437399],[-76.12864648534696,-8.465820351927675],[-76.12771873573104,-8.464951227317215],[-76.12766011072551,-8.464314477630978],[-76.12789261065541,-8.463734351958749],[-76.12824023549842,-8.462691352423917],[-76.12829886050395,-8.461707102001128],[-76.1281816104929,-8.460837852384941],[-76.12847261042259,-8.459273602194912],[-76.12847261042259,-8.458171852648832],[-76.12864648534696,-8.457101601857403],[-76.12806836066625,-8.45531247708908],[-76.12686911022121,-8.454171852548882],[-76.12641211073031,-8.45365622715309],[-76.12601173525331,-8.452857477190776],[-76.1259764854264,-8.451880852119587],[-76.125107360816,-8.450792977313995],[-76.12458798524727,-8.449874977248328],[-76.12349023498632,-8.4484981026053],[-76.12255861019167,-8.44758197672678],[-76.12111723527215,-8.446609350940719],[-76.12071298551581,-8.446439476200794],[-76.1189198605631,-8.444949226725385],[-76.11775973512363,-8.443746101101624],[-76.1174062350097,-8.443173851691881],[-76.11693161060532,-8.442177726620741],[-76.11704686052417,-8.440921851262374],[-76.11738861009621,-8.439779351635707],[-76.11778911057894,-8.438238226612839],[-76.11789648513462,-8.436705101059545],[-76.11824611006989,-8.435382726231808],[-76.11864448545458,-8.434011725960318],[-76.11875973537343,-8.432755851501327],[-76.1188203604712,-8.430412226343151],[-76.11811723542206,-8.428521476384958],[-76.11666986022584,-8.425998101031496],[-76.11505073520323,-8.423701226230548],[-76.11348636000747,-8.421984351196784],[-76.1110898601089,-8.419757851043926],[-76.10941010998857,-8.417787100993849],[-76.10871486030254,-8.4159902258682],[-76.10859761029144,-8.413962850904795],[-76.10929298498326,-8.409906225891575],[-76.10981448564996,-8.407763726015105],[-76.11010548557965,-8.40648822655038],[-76.11039448541715,-8.404865101343319],[-76.10998823556855,-8.40289647639122],[-76.10958398581226,-8.402083976694144],[-76.10883011022139,-8.401388851114518],[-76.10801936060494,-8.400693351416976],[-76.10794136060525,-8.400341851395297],[-76.10778711068656,-8.399013726302371],[-76.10790236060541,-8.397738225938326],[-76.10865623529696,-8.396117226728563],[-76.10946673580116,-8.394146476678486],[-76.10969923573111,-8.392814476406897],[-76.10998823556855,-8.391539101048636],[-76.11074223526589,-8.38991797593377],[-76.11143748585124,-8.388757851393677],[-76.1121913605428,-8.3878319759649],[-76.11282811022909,-8.386498101506106],[-76.11323436007763,-8.385224601234313],[-76.11323436007763,-8.384238226612808],[-76.11282811022909,-8.383486351114186],[-76.11195898561863,-8.382326226574037],[-76.1110898601089,-8.38145697605853],[-76.11020698576374,-8.380380850895506],[-76.1099119856496,-8.380136726328828],[-76.10916598542184,-8.37961322646919],[-76.11040286080333,-8.378455101121972],[-76.11113373533357,-8.377694601124915],[-76.1122203600815,-8.376552351509758],[-76.1130284854762,-8.375019850985268],[-76.11361348547393,-8.374211726489932],[-76.11458873548173,-8.37365447597324],[-76.11606548523395,-8.373125101742005],[-76.11744473498646,-8.373027600843045],[-76.11892361073603,-8.373061601511665],[-76.11979636051359,-8.372502225896937],[-76.12063023529709,-8.37157635136748],[-76.12117098505286,-8.370113851373105],[-76.12123936050807,-8.369929100947218],[-76.12217248537189,-8.368345351656615],[-76.12308186003975,-8.366801851524201],[-76.12473611078286,-8.365212226063363],[-76.12597273525347,-8.363803101731719],[-76.12656986081038,-8.363122600927227],[-76.12733036080749,-8.361180976320952],[-76.12756361077197,-8.360925476229681],[-76.12772223499309,-8.360751726311094],[-76.12822611074637,-8.360527725873794],[-76.12750335799353,-8.357525803273177],[-76.12467593714473,-8.355005709545821],[-76.12283196632217,-8.352178289596338],[-76.1212812904991,-8.35037501489495],[-76.11760738277445,-8.349227935021133],[-76.11625513876362,-8.348305949160192],[-76.11457416556527,-8.346892640283102],[-76.11318185315997,-8.344495076486567],[-76.11232133326286,-8.34240524450638],[-76.11180854073154,-8.340699265658543],[-76.1123554157698,-8.337410140065856],[-76.10918658349402,-8.334599101267486],[-76.10697381778743,-8.331771680418683],[-76.10451519002396,-8.331956076511688],[-76.10340880807001,-8.332201939467893],[-76.1010731122343,-8.332263404532455],[-76.09900191510627,-8.331734390030022],[-76.09627878863517,-8.33121848854239],[-76.0944962819778,-8.331095556614628],[-76.09276584157027,-8.329676793349279],[-76.08945186681018,-8.328524105303188],[-76.08579879008204,-8.328033265222984],[-76.08282391369261,-8.328956363545274],[-76.08051853849969,-8.329964964911142],[-76.07835725178569,-8.331838081861918],[-76.07363479031329,-8.333418015329073],[-76.0681271496482,-8.333567111233151],[-76.06442386017295,-8.33266010088289],[-76.06359373556239,-8.332152350850265],[-76.06290036006351,-8.33173822653788],[-76.06239261003088,-8.331275350876695],[-76.06156248542032,-8.330861351570093],[-76.06056248517052,-8.33055072663467],[-76.0592089857061,-8.32993747623351],[-76.05745511076469,-8.329568351298349],[-76.0563476100541,-8.329290976097639],[-76.05519336078493,-8.32961522666136],[-76.0539472358762,-8.330353476531684],[-76.05265423560445,-8.331599601440416],[-76.05110936040865,-8.333851600970547],[-76.0509941104898,-8.334369101452808],[-76.04938473501744,-8.337992226260212],[-76.04898048526115,-8.338898476683312],[-76.04861723559691,-8.339693351466963],[-76.04778911017928,-8.340503851071844],[-76.04727148559056,-8.34091797628355],[-76.04692761002116,-8.341142600850276],[-76.04644336017287,-8.341331976489471],[-76.04516798571393,-8.341435600872217],[-76.04361523515496,-8.341521476235073],[-76.04259573580453,-8.341591850883162],[-76.04233786060377,-8.341521476235073],[-76.04207811031648,-8.341384726224078],[-76.04140623580912,-8.34083197591491],[-76.04119923525644,-8.340124976586367],[-76.04118173534874,-8.33915822607122],[-76.04124998579817,-8.338244101184273],[-76.04166411011056,-8.336915976091404],[-76.04164648519708,-8.33617385104236],[-76.04138860999632,-8.335275225970861],[-76.0411308607006,-8.33456635155585],[-76.04032223528287,-8.332902351262476],[-76.03962498550464,-8.331927726283482],[-76.0380604853031,-8.330611351732443],[-76.03598048561088,-8.329410101195151],[-76.03470698533908,-8.329201226455382],[-76.0330624850456,-8.329281226547323],[-76.03138017365603,-8.328755144734089],[-76.0285505260859,-8.327491910223443],[-76.02652934925004,-8.326228673914102],[-76.02523636066945,-8.32501560088923],[-76.02479686018688,-8.324456976208467],[-76.0240976103164,-8.324037101630893],[-76.02355861064132,-8.323796851343559],[-76.02259961048361,-8.323537101056331],[-76.02234379023372,-8.323509765263395],[-76.02066793687572,-8.321428381514522],[-76.019606819599,-8.320518851263955],[-76.01824029075675,-8.320248015033826],[-76.01617081942771,-8.320114614997465],[-76.01354328999082,-8.319002969311555],[-76.010826165595,-8.317396515736561],[-76.01010729071885,-8.316931262267872],[-76.00869246648409,-8.314859556123565],[-76.00792779003547,-8.311353514952714],[-76.00682287847303,-8.309958203308383],[-76.0063476650127,-8.308853515677185],[-76.00619916535913,-8.306957015453861],[-76.00555964216369,-8.306067437562149],[-76.00444799557852,-8.305612674685165],[-76.00249416537338,-8.305226515691118],[-75.9999508781305,-8.305107378902392],[-75.99863711251271,-8.305107378902392],[-75.99750191538106,-8.305160140328155],[-75.99656540726767,-8.305663203094298],[-75.99600958307576,-8.306673791062565],[-75.99560534950723,-8.308745498106191],[-75.99525164254925,-8.311423555952274],[-75.9943926425064,-8.314101615597053],[-75.99429158299012,-8.316223849251173],[-75.99412498537976,-8.319234351384182],[-75.99256836054138,-8.320730476130507],[-75.99199611023226,-8.321078100973523]]'::jsonb
$$;

CREATE FUNCTION tingo_review.in_province(latitude numeric, longitude numeric)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
  WITH vertices AS (SELECT (v->>0)::double precision AS x,(v->>1)::double precision AS y,n
    FROM jsonb_array_elements(tingo_review.province_ring()) WITH ORDINALITY AS ring(v,n)),
  segments AS (SELECT x,y,lag(x) OVER(ORDER BY n) AS ax,lag(y) OVER(ORDER BY n) AS ay FROM vertices)
  SELECT coalesce(latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180 AND
    (coalesce(bool_or(abs((x-ax)*(latitude::double precision-ay)-(y-ay)*(longitude::double precision-ax))<=1.7763568394002505e-15
      AND longitude BETWEEN least(ax,x) AND greatest(ax,x) AND latitude BETWEEN least(ay,y) AND greatest(ay,y)),false) OR
    count(*) FILTER (WHERE CASE WHEN (ay>latitude)<>(y>latitude) THEN
      longitude < (x-ax)*(latitude::double precision-ay)/(y-ay)+ax ELSE false END)%2=1),false)
  FROM segments WHERE ax IS NOT NULL
$$;

CREATE FUNCTION tingo_review.safe_url(value text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
  SELECT value ~ '^https?://[A-Za-z0-9][A-Za-z0-9.-]*(:[0-9]{1,5})?(/[^[:space:]]*)?$'
    AND length(value)<=2048 AND value !~ '[[:cntrl:]]'
$$;

CREATE FUNCTION tingo_review.validate_content(request_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE member_row record; place_row public.place_revision_payloads%ROWTYPE;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.place_revisions WHERE change_request_id=request_id) AND
     NOT EXISTS(SELECT 1 FROM public.category_revisions WHERE change_request_id=request_id) AND
     NOT EXISTS(SELECT 1 FROM public.business_ownership_revisions WHERE change_request_id=request_id) THEN RAISE EXCEPTION 'empty_request'; END IF;
  PERFORM b.id FROM public.businesses b WHERE b.id IN (
    SELECT m.business_id FROM public.business_ownership_revisions m WHERE m.change_request_id=request_id
    UNION SELECT p.business_id FROM public.place_revision_payloads p JOIN public.place_revisions r ON r.id=p.id WHERE r.change_request_id=request_id)
    ORDER BY b.id FOR UPDATE;
  PERFORM b.business_id FROM public.business_payloads b WHERE b.business_id IN (
    SELECT m.business_id FROM public.business_ownership_revisions m WHERE m.change_request_id=request_id
    UNION SELECT p.business_id FROM public.place_revision_payloads p JOIN public.place_revisions r ON r.id=p.id WHERE r.change_request_id=request_id)
    ORDER BY b.business_id FOR UPDATE;
  IF EXISTS(SELECT 1 FROM public.business_ownership_revisions WHERE change_request_id=request_id) THEN PERFORM tingo_review.validate_ownership(request_id); END IF;
  PERFORM c.id FROM public.categories c JOIN public.category_revisions r ON r.category_id=c.id
    WHERE r.change_request_id=request_id ORDER BY c.id FOR UPDATE OF c;
  PERFORM p.id FROM public.places p JOIN public.place_revisions r ON r.place_id=p.id
    WHERE r.change_request_id=request_id ORDER BY p.id FOR UPDATE OF p;
  PERFORM a.id FROM public.media_asset_payloads a JOIN public.place_media m ON m.media_id=a.id
    JOIN public.place_revisions r ON r.id=m.place_revision_id WHERE r.change_request_id=request_id ORDER BY a.id FOR UPDATE OF a;
  PERFORM s.id FROM public.source_payloads s WHERE s.id IN (
    SELECT m.source_id FROM public.place_sources m JOIN public.place_revisions r ON r.id=m.place_revision_id WHERE r.change_request_id=request_id
    UNION SELECT q.source_id FROM public.price_quotes q JOIN public.place_revisions r ON r.id=q.place_revision_id WHERE r.change_request_id=request_id)
    ORDER BY s.id FOR UPDATE;
  IF EXISTS(SELECT 1 FROM public.place_revisions r JOIN public.places p ON p.id=r.place_id WHERE r.change_request_id=request_id AND p.head_version<>r.base_head_version) OR
     EXISTS(SELECT 1 FROM public.category_revisions r JOIN public.categories c ON c.id=r.category_id WHERE r.change_request_id=request_id AND c.head_version<>r.base_head_version) THEN RAISE EXCEPTION 'stale_public_base'; END IF;
  IF EXISTS(SELECT 1 FROM public.place_revisions r LEFT JOIN public.place_revision_payloads p ON p.id=r.id
      LEFT JOIN public.place_public_ids i ON i.place_id=r.place_id WHERE r.change_request_id=request_id AND (r.redacted_at IS NOT NULL OR p.id IS NULL OR i.place_id IS NULL)) OR
     EXISTS(SELECT 1 FROM public.category_revisions r LEFT JOIN public.category_revision_payloads p ON p.id=r.id
      LEFT JOIN public.category_public_ids i ON i.category_id=r.category_id WHERE r.change_request_id=request_id AND (r.redacted_at IS NOT NULL OR p.id IS NULL OR i.category_id IS NULL)) OR
     EXISTS(SELECT 1 FROM public.removal_targets t WHERE
      (t.resource_kind='place' AND EXISTS(SELECT 1 FROM public.place_revisions r WHERE r.change_request_id=request_id AND r.place_id=t.resource_id)) OR
      (t.resource_kind='category' AND EXISTS(SELECT 1 FROM public.category_revisions r WHERE r.change_request_id=request_id AND r.category_id=t.resource_id))) THEN RAISE EXCEPTION 'blocked_request'; END IF;
  IF EXISTS(SELECT 1 FROM public.place_revisions r JOIN public.places p ON p.id=r.place_id WHERE r.change_request_id=request_id AND r.action='withdraw' AND p.status<>'published') OR
     EXISTS(SELECT 1 FROM public.category_revisions r JOIN public.categories c ON c.id=r.category_id WHERE r.change_request_id=request_id AND r.action='withdraw' AND c.status<>'published') THEN RAISE EXCEPTION 'invalid_publication'; END IF;
  FOR member_row IN SELECT r.* FROM public.category_revisions r WHERE r.change_request_id=request_id AND r.action='upsert' LOOP
    IF NOT EXISTS(SELECT 1 FROM public.category_revision_payloads p JOIN public.category_translations t ON t.category_revision_id=p.id
       WHERE p.id=member_row.id AND t.locale='es' AND p.icon_key ~ '^[a-z][a-z0-9-]{0,63}$') THEN RAISE EXCEPTION 'invalid_publication'; END IF;
  END LOOP;
  -- Evaluate dependencies against the complete final set, including unchanged
  -- live places. A withdrawn category cannot strand an unaffected place.
  IF EXISTS(WITH final_places AS (
    SELECT p.id,coalesce(r.id,p.live_revision_id) AS revision_id,
      CASE WHEN r.action='upsert' THEN 'published' WHEN r.action='withdraw' THEN 'withdrawn' ELSE p.status END AS status
    FROM public.places p LEFT JOIN public.place_revisions r ON r.place_id=p.id AND r.change_request_id=request_id)
    SELECT 1 FROM final_places f JOIN public.place_revision_payloads p ON p.id=f.revision_id WHERE f.status='published' AND NOT EXISTS(
      SELECT 1 FROM public.categories c LEFT JOIN public.category_revisions proposed ON proposed.category_id=c.id AND proposed.change_request_id=request_id
      JOIN public.category_revisions head ON head.id=coalesce(proposed.id,c.live_revision_id)
      JOIN public.category_revision_payloads payload ON payload.id=head.id
      JOIN public.change_requests req ON req.id=head.change_request_id
      WHERE c.id=p.category_id AND head.redacted_at IS NULL AND
        (proposed.action='upsert' OR (proposed.id IS NULL AND c.status='published' AND req.state='approved')))) THEN RAISE EXCEPTION 'category_in_use'; END IF;
  FOR member_row IN SELECT r.* FROM public.place_revisions r WHERE r.change_request_id=request_id AND r.action='upsert' LOOP
    SELECT * INTO place_row FROM public.place_revision_payloads payload WHERE payload.id=member_row.id;
    IF place_row.verified_at IS NULL OR place_row.verified_at>clock_timestamp() OR place_row.source_checked_on IS NULL OR place_row.source_checked_on>current_date OR
      place_row.arrival_verified_at IS NULL OR place_row.arrival_verified_at>clock_timestamp() OR
      NOT tingo_review.in_province(place_row.latitude,place_row.longitude) OR NOT tingo_review.in_province(place_row.arrival_latitude,place_row.arrival_longitude) OR
      NOT EXISTS(SELECT 1 FROM public.place_translations t WHERE t.place_revision_id=member_row.id AND t.locale='es' AND t.description IS NOT NULL) OR
      (place_row.business_id IS NOT NULL AND (NOT EXISTS(SELECT 1 FROM public.business_payloads b WHERE b.business_id=place_row.business_id) OR
        (place_row.address IS NULL AND NOT EXISTS(SELECT 1 FROM public.place_translations t WHERE t.place_revision_id=member_row.id AND t.locale='es' AND t.access_text IS NOT NULL)))) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
    IF NOT EXISTS(SELECT 1 FROM public.place_media m JOIN public.media_asset_payloads a ON a.id=m.media_id
        WHERE m.place_revision_id=member_row.id AND m.is_primary AND a.width>=640 AND a.height>=360 AND greatest(a.width,a.height)<=1600) OR
      EXISTS(SELECT 1 FROM public.place_media m LEFT JOIN public.media_asset_payloads a ON a.id=m.media_id
        WHERE m.place_revision_id=member_row.id AND (a.id IS NULL OR a.rights_status<>'approved' OR a.rights_checked_at>clock_timestamp() OR
          (a.source_url IS NOT NULL AND NOT tingo_review.safe_url(a.source_url)) OR (a.license_url IS NOT NULL AND NOT tingo_review.safe_url(a.license_url)) OR
          NOT EXISTS(SELECT 1 FROM public.place_media_translations t WHERE t.place_revision_id=member_row.id AND t.media_id=m.media_id AND t.locale='es'))) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
    IF NOT EXISTS(SELECT 1 FROM public.place_sources s WHERE s.place_revision_id=member_row.id) OR
      EXISTS(SELECT 1 FROM public.place_sources s LEFT JOIN public.source_payloads source ON source.id=s.source_id WHERE s.place_revision_id=member_row.id AND
        (source.id IS NULL OR NOT tingo_review.safe_url(source.url) OR s.checked_on IS NULL OR s.checked_on>current_date)) OR
      EXISTS(SELECT 1 FROM public.price_quotes q WHERE q.place_revision_id=member_row.id AND q.price_kind IN ('exact','from','range') AND
        (q.checked_on IS NULL OR q.checked_on>current_date OR NOT EXISTS(SELECT 1 FROM public.place_sources s WHERE s.place_revision_id=member_row.id AND s.source_id=q.source_id))) OR
      EXISTS(SELECT 1 FROM public.price_quotes q WHERE q.place_revision_id=member_row.id AND NOT EXISTS(SELECT 1 FROM public.price_quote_translations t WHERE t.place_revision_id=member_row.id AND t.quote_id=q.id AND t.locale='es')) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
    IF EXISTS(SELECT 1 FROM public.price_items i WHERE i.place_revision_id=member_row.id AND
        (NOT EXISTS(SELECT 1 FROM public.price_item_translations t WHERE t.place_revision_id=member_row.id AND t.item_id=i.id AND t.locale='es') OR
         (i.kind<>'other' AND NOT ((place_row.kind='lodging' AND i.kind='room') OR (place_row.kind='restaurant' AND i.kind='dish') OR (place_row.kind='attraction' AND i.kind='admission'))))) OR
      EXISTS(SELECT 1 FROM public.place_features f WHERE f.place_revision_id=member_row.id AND NOT EXISTS(SELECT 1 FROM public.place_feature_translations t WHERE t.place_revision_id=member_row.id AND t.feature_id=f.id AND t.locale='es')) OR
      EXISTS(SELECT 1 FROM public.lodging_details l WHERE l.place_revision_id=member_row.id AND (place_row.kind<>'lodging' OR (l.booking_url IS NOT NULL AND NOT tingo_review.safe_url(l.booking_url)))) OR
      EXISTS(SELECT 1 FROM public.menu_sections m WHERE m.place_revision_id=member_row.id AND (place_row.kind<>'restaurant' OR NOT EXISTS(SELECT 1 FROM public.menu_section_translations t WHERE t.place_revision_id=member_row.id AND t.section_id=m.id AND t.locale='es'))) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
    IF place_row.kind='lodging' AND (NOT EXISTS(SELECT 1 FROM public.price_items i WHERE i.place_revision_id=member_row.id AND i.kind='room') OR
      EXISTS(SELECT 1 FROM public.price_items i WHERE i.place_revision_id=member_row.id AND i.kind='room' AND NOT EXISTS(SELECT 1 FROM public.price_quotes q
        WHERE q.place_revision_id=member_row.id AND q.item_id=i.id AND q.price_kind IN ('exact','from','range') AND q.charging_unit IN ('night','room_night')))) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
    IF place_row.kind='restaurant' AND (NOT EXISTS(SELECT 1 FROM public.price_items i WHERE i.place_revision_id=member_row.id AND i.kind='dish' AND i.is_featured) OR
      EXISTS(SELECT 1 FROM public.price_items i WHERE i.place_revision_id=member_row.id AND i.kind='dish' AND
        (NOT EXISTS(SELECT 1 FROM public.price_quotes q WHERE q.place_revision_id=member_row.id AND q.item_id=i.id AND q.price_kind IN ('exact','from','range') AND q.charging_unit='dish') OR
         NOT EXISTS(SELECT 1 FROM public.price_item_translations t WHERE t.place_revision_id=member_row.id AND t.item_id=i.id AND t.locale='es' AND t.features_text IS NOT NULL)))) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
    IF place_row.kind='attraction' AND (place_row.admission_mode IS NULL OR place_row.admission_mode='unknown' OR
      (place_row.admission_mode='paid' AND NOT EXISTS(SELECT 1 FROM public.price_items i JOIN public.price_quotes q ON q.place_revision_id=i.place_revision_id AND q.item_id=i.id
        WHERE i.place_revision_id=member_row.id AND i.kind='admission' AND q.price_kind IN ('exact','from','range') AND q.charging_unit IN ('person','visit')))) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
  END LOOP;
END $$;

CREATE FUNCTION tingo_review.submit_content(digest text, request_id uuid, expected_version bigint, audit_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor_id uuid; owners uuid[]; request public.change_requests%ROWTYPE;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);
  SELECT array_agg(m.owner_account_id) INTO owners FROM public.business_ownership_revisions m WHERE m.change_request_id=request_id;
  actor_id:=tingo_review.actor(digest,owners,false,coalesce(cardinality(owners)>0,false));
  IF request_id IS NULL OR expected_version IS NULL OR expected_version<1 OR audit_id IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  request:=tingo_review.content_lock(request_id,actor_id);
  IF request.state<>'draft' OR request.version<>expected_version THEN RAISE EXCEPTION 'conflict'; END IF;
  IF request.blocked_by_removal_id IS NOT NULL THEN RAISE EXCEPTION 'blocked_request'; END IF;
  PERFORM tingo_review.validate_content(request_id);
  UPDATE public.change_requests SET state='submitted',version=version+1,submitted_version=version+1,submitted_by=actor_id,
    submitted_at=clock_timestamp(),updated_at=clock_timestamp() WHERE id=request_id;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,change_request_id,resource_version)
    VALUES(audit_id,actor_id,'catalog.edit','request',request_id,request_id,request.version+1);
  RETURN tingo_review.content_projection(request_id);
END $$;

CREATE FUNCTION tingo_review.decide_content(digest text, request_id uuid, reviewed_version bigint, decision text, reason text, audit_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor_id uuid; owners uuid[]; request public.change_requests%ROWTYPE; revision bigint; moment timestamptz;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);
  SELECT array_agg(m.owner_account_id) INTO owners FROM public.business_ownership_revisions m WHERE m.change_request_id=request_id;
  actor_id:=tingo_review.actor(digest,owners,true,true);
  IF request_id IS NULL OR reviewed_version IS NULL OR reviewed_version<1 OR audit_id IS NULL OR decision IS NULL OR decision NOT IN ('approved','rejected') OR
    (decision='approved' AND reason IS NOT NULL) OR (decision='rejected' AND (reason IS NULL OR reason NOT IN ('content_invalid','source_missing','conflict','other'))) THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF decision='approved' THEN PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE; END IF;
  request:=tingo_review.content_lock(request_id,actor_id);
  IF request.submitted_version IS DISTINCT FROM reviewed_version THEN RAISE EXCEPTION 'conflict'; END IF;
  IF request.state IN ('approved','rejected') THEN
    IF request.state=decision AND request.rejection_reason_code IS NOT DISTINCT FROM reason THEN RETURN tingo_review.content_projection(request_id); END IF;
    RAISE EXCEPTION 'conflict';
  END IF;
  IF request.state<>'submitted' OR request.version<>reviewed_version THEN RAISE EXCEPTION 'conflict'; END IF;
  IF decision='approved' THEN
    IF request.blocked_by_removal_id IS NOT NULL THEN RAISE EXCEPTION 'blocked_request'; END IF;
    PERFORM tingo_review.validate_content(request_id);
    moment:=clock_timestamp();
    UPDATE public.categories c SET live_revision_id=r.id,head_version=head_version+1,
      status=CASE WHEN r.action='upsert' THEN 'published' ELSE 'withdrawn' END,first_published_at=coalesce(first_published_at,moment)
      FROM public.category_revisions r WHERE r.change_request_id=request_id AND c.id=r.category_id;
    UPDATE public.places p SET live_revision_id=r.id,head_version=head_version+1,
      status=CASE WHEN r.action='upsert' THEN 'published' ELSE 'withdrawn' END,first_published_at=coalesce(first_published_at,moment)
      FROM public.place_revisions r WHERE r.change_request_id=request_id AND p.id=r.place_id;
    DELETE FROM public.business_owners o USING public.business_ownership_revisions m WHERE m.change_request_id=request_id AND o.business_id=m.business_id;
    INSERT INTO public.business_owners(business_id,account_id,assigned_by,approved_by,assignment_revision_id,assigned_at)
      SELECT m.business_id,m.owner_account_id,request.submitted_by,actor_id,m.id,moment FROM public.business_ownership_revisions m
      WHERE m.change_request_id=request_id AND m.owner_account_id IS NOT NULL;
    UPDATE public.businesses b SET version=version+1,updated_at=moment FROM public.business_ownership_revisions m WHERE m.change_request_id=request_id AND b.id=m.business_id;
    UPDATE public.catalog_state SET revision=catalog_state.revision+1,updated_at=moment WHERE singleton;
  END IF;
  SELECT c.revision INTO revision FROM public.catalog_state c WHERE singleton;
  UPDATE public.change_requests SET state=decision,version=version+1,decided_by=actor_id,decided_at=clock_timestamp(),
    rejection_reason_code=reason,updated_at=clock_timestamp() WHERE id=request_id;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,change_request_id,catalog_revision,resource_version)
    VALUES(audit_id,actor_id,'review.decision','request',request_id,request_id,revision,request.version+1);
  RETURN tingo_review.content_projection(request_id);
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tingo_review FROM PUBLIC;

CREATE SCHEMA tingo_public;
REVOKE ALL ON SCHEMA tingo_public FROM PUBLIC;

CREATE VIEW tingo_public.eligible_places AS
  WITH approved_categories AS (
    SELECT c.id,i.public_id,p.icon_key,r.id AS revision_id
    FROM public.categories c JOIN public.category_public_ids i ON i.category_id=c.id
    JOIN public.category_revisions r ON r.id=c.live_revision_id AND r.category_id=c.id
    JOIN public.category_revision_payloads p ON p.id=r.id
    JOIN public.change_requests req ON req.id=r.change_request_id
    WHERE c.status='published' AND req.state='approved' AND r.redacted_at IS NULL
      AND EXISTS(SELECT 1 FROM public.category_translations t WHERE t.category_revision_id=r.id AND t.locale='es')
  )
SELECT p.*,i.public_id,h.head_version,c.public_id AS public_category_id
    FROM public.places h JOIN public.place_public_ids i ON i.place_id=h.id
    JOIN public.place_revisions r ON r.id=h.live_revision_id AND r.place_id=h.id
    JOIN public.place_revision_payloads p ON p.id=r.id
    JOIN public.change_requests req ON req.id=r.change_request_id
    JOIN approved_categories c ON c.id=p.category_id
    WHERE h.status='published' AND req.state='approved' AND r.redacted_at IS NULL
      AND EXISTS(SELECT 1 FROM public.place_translations t WHERE t.place_revision_id=r.id AND t.locale='es' AND t.description IS NOT NULL)
      AND EXISTS(SELECT 1 FROM public.place_media m JOIN public.media_asset_payloads a ON a.id=m.media_id
        WHERE m.place_revision_id=r.id AND m.is_primary AND a.rights_status='approved')
      AND NOT EXISTS(SELECT 1 FROM public.place_media m LEFT JOIN public.media_asset_payloads a ON a.id=m.media_id
        WHERE m.place_revision_id=r.id AND (a.id IS NULL OR a.rights_status<>'approved'))
      AND NOT EXISTS(SELECT 1 FROM public.place_sources s LEFT JOIN public.source_payloads payload ON payload.id=s.source_id
        WHERE s.place_revision_id=r.id AND payload.id IS NULL);

CREATE FUNCTION tingo_public.catalog() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  WITH approved_categories AS (
    SELECT c.id,i.public_id,p.icon_key,r.id AS revision_id
    FROM public.categories c JOIN public.category_public_ids i ON i.category_id=c.id
    JOIN public.category_revisions r ON r.id=c.live_revision_id AND r.category_id=c.id
    JOIN public.category_revision_payloads p ON p.id=r.id
    JOIN public.change_requests req ON req.id=r.change_request_id
    WHERE c.status='published' AND req.state='approved' AND r.redacted_at IS NULL
      AND EXISTS(SELECT 1 FROM public.category_translations t WHERE t.category_revision_id=r.id AND t.locale='es')
  ), approved_places AS (SELECT * FROM tingo_public.eligible_places)
  SELECT jsonb_build_object('revision',(SELECT revision::text FROM public.catalog_state WHERE singleton),
    'categories',coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.public_id,'icon',c.icon_key,
      'es',(SELECT name FROM public.category_translations WHERE category_revision_id=c.revision_id AND locale='es'),
      'en',coalesce((SELECT name FROM public.category_translations WHERE category_revision_id=c.revision_id AND locale='en'),
        (SELECT name FROM public.category_translations WHERE category_revision_id=c.revision_id AND locale='es'))) ORDER BY c.public_id)
      FROM approved_categories c),'[]'::jsonb),
    'details',coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id',p.public_id,'version',p.head_version::text,'categoryId',p.public_category_id,'kind',p.kind,
      'latitude',p.latitude,'longitude',p.longitude,'arrivalLatitude',p.arrival_latitude,'arrivalLongitude',p.arrival_longitude,
      'address',p.address,'admissionMode',p.admission_mode,'sourceCheckedOn',p.source_checked_on,'verifiedAt',p.verified_at,
      'texts',coalesce((SELECT jsonb_agg(jsonb_build_object('locale',t.locale,'name',t.name,'description',t.description,
        'visitNotes',t.visit_notes,'access',t.access_text,'hours',t.hours_text,'admission',t.admission_text,
        'stayNote',(SELECT stay_note FROM public.lodging_translations WHERE place_revision_id=p.id AND locale=t.locale)) ORDER BY t.locale)
        FROM public.place_translations t WHERE t.place_revision_id=p.id),'[]'::jsonb),
      'contacts',coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'type',c.channel,'number',c.number,'order',c.display_order) ORDER BY c.display_order,c.id)
        FROM public.place_contacts c WHERE c.place_revision_id=p.id),'[]'::jsonb),
      'images',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'src','/media/'||a.id||'/',
        'width',a.width,'height',a.height,'credit',a.credit,'sourceUrl',a.source_url,'licenseUrl',a.license_url,'primary',m.is_primary,
        'alt',coalesce((SELECT jsonb_object_agg(t.locale,t.alt_text) FROM public.place_media_translations t WHERE t.place_revision_id=p.id AND t.media_id=a.id),'{}'::jsonb))
        ORDER BY m.display_order,a.id) FROM public.place_media m JOIN public.media_asset_payloads a ON a.id=m.media_id WHERE m.place_revision_id=p.id),'[]'::jsonb),
      'sources',coalesce((SELECT jsonb_agg(jsonb_build_object('title',s.title,'url',s.url) ORDER BY ps.display_order,s.id)
        FROM public.place_sources ps JOIN public.source_payloads s ON s.id=ps.source_id WHERE ps.place_revision_id=p.id),'[]'::jsonb),
      'bookingUrl',(SELECT booking_url FROM public.lodging_details WHERE place_revision_id=p.id),
      'menuSections',coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.id,'names',coalesce((SELECT jsonb_object_agg(t.locale,t.name)
        FROM public.menu_section_translations t WHERE t.place_revision_id=p.id AND t.section_id=m.id),'{}'::jsonb)) ORDER BY m.display_order,m.id)
        FROM public.menu_sections m WHERE m.place_revision_id=p.id),'[]'::jsonb),
      'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.id,'kind',i.kind,'sectionId',i.menu_section_id,'featured',i.is_featured,'guests',i.guests,
        'texts',coalesce((SELECT jsonb_agg(jsonb_build_object('locale',t.locale,'name',t.name,'features',t.features_text) ORDER BY t.locale)
          FROM public.price_item_translations t WHERE t.place_revision_id=p.id AND t.item_id=i.id),'[]'::jsonb),
        'quotes',coalesce((SELECT jsonb_agg(jsonb_build_object('id',q.id,'kind',q.price_kind,'min',q.amount_min::text,'max',q.amount_max::text,
          'currency',q.currency_code,'unit',q.charging_unit,'checkedOn',q.checked_on,'validFrom',q.valid_from,'validUntil',q.valid_until,
          'audience',coalesce((SELECT jsonb_object_agg(t.locale,t.audience_label) FROM public.price_quote_translations t WHERE t.place_revision_id=p.id AND t.quote_id=q.id),'{}'::jsonb))
          ORDER BY q.display_order,q.id) FROM public.price_quotes q WHERE q.place_revision_id=p.id AND q.item_id=i.id),'[]'::jsonb)) ORDER BY i.display_order,i.id)
        FROM public.price_items i WHERE i.place_revision_id=p.id),'[]'::jsonb),
      'features',coalesce((SELECT jsonb_agg(coalesce((SELECT jsonb_object_agg(t.locale,t.description)
        FROM public.place_feature_translations t WHERE t.place_revision_id=p.id AND t.feature_id=f.id),'{}'::jsonb) ORDER BY f.display_order,f.id)
        FROM public.place_features f WHERE f.place_revision_id=p.id),'[]'::jsonb)) ORDER BY p.public_id) FROM approved_places p),'[]'::jsonb))
$$;

-- Server-only locator, separate from public DTOs. Recheck publication/rights on
-- every media request, including requests carrying a previously valid ETag.
CREATE FUNCTION tingo_public.media(asset_id uuid)
RETURNS TABLE(storage_key text,width integer,height integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT a.storage_key,a.width,a.height FROM public.media_asset_payloads a WHERE a.id=asset_id AND a.rights_status='approved'
    AND EXISTS(SELECT 1 FROM public.place_media m JOIN tingo_public.eligible_places p ON p.id=m.place_revision_id
      WHERE m.media_id=a.id)
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tingo_public FROM PUBLIC;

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

CREATE FUNCTION tingo_review.report_actor(digest text, staff boolean, touch boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE context record;
BEGIN
  IF touch THEN PERFORM pg_advisory_xact_lock(846207,1); END IF;
  SELECT * INTO context FROM tingo_identity.session_context(digest,touch);
  IF NOT FOUND THEN RAISE EXCEPTION 'session_required'; END IF;
  IF context.restricted THEN RAISE EXCEPTION 'password_change_required'; END IF;
  IF (staff AND context.role_code NOT IN ('administrator','operator')) OR
    (NOT staff AND context.role_code<>'business_owner') THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN context.account_id;
END $$;

CREATE FUNCTION tingo_review.report_projection(report_id uuid) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT jsonb_build_object('id',r.id,'businessId',r.business_id,'placeId',r.place_id,
    'baseRevisionId',r.base_revision_id,'baseHeadVersion',r.base_head_version::text,
    'status',r.status_code,'state',r.state,'version',r.version::text,'createdAt',r.created_at,
    'followupRequestId',r.followup_request_id,'publicId',e.public_id,'name',t.name,
    'currentHeadVersion',e.head_version::text,
    'staleReason',CASE WHEN e.id IS NULL THEN 'unavailable' WHEN e.business_id IS DISTINCT FROM r.business_id
      THEN 'association_changed' WHEN e.id<>r.base_revision_id OR e.head_version<>r.base_head_version THEN 'new_revision' ELSE NULL END)
  FROM public.owner_price_reports r LEFT JOIN tingo_public.eligible_places e ON e.place_id=r.place_id
  LEFT JOIN public.place_translations t ON t.place_revision_id=e.id AND t.locale='es' WHERE r.id=report_id
$$;

CREATE FUNCTION tingo_review.owner_price_context(digest text, public_id text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor uuid; place record; details jsonb;
BEGIN
  actor:=tingo_review.report_actor(digest,false,false);
  SELECT e.* INTO place FROM tingo_public.eligible_places e JOIN public.business_owners o ON o.business_id=e.business_id
    WHERE e.public_id=$2 AND o.account_id=actor;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  SELECT d INTO details FROM jsonb_array_elements(tingo_public.catalog()->'details') d WHERE d->>'id'=place.public_id;
  RETURN jsonb_build_object('businessId',place.business_id,'placeId',place.place_id,'baseRevisionId',place.id,
    'baseHeadVersion',place.head_version::text,'publicId',place.public_id,
    'name',(SELECT name FROM public.place_translations WHERE place_revision_id=place.id AND locale='es'),
    'items',details->'items');
END $$;

CREATE FUNCTION tingo_review.create_price_report(digest text, report_id uuid, business_id uuid, place_id uuid,
  base_revision_id uuid, base_head_version bigint, status_code text, audit_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor uuid; previous public.owner_price_reports%ROWTYPE;
BEGIN
  actor:=tingo_review.report_actor(digest,false,true);
  IF report_id IS NULL OR business_id IS NULL OR place_id IS NULL OR base_revision_id IS NULL OR
    base_head_version IS NULL OR base_head_version<1 OR status_code IS NULL OR status_code NOT IN ('changed','unchanged') OR audit_id IS NULL
    THEN RAISE EXCEPTION 'invalid_input'; END IF;
  PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  PERFORM b.id FROM public.businesses b WHERE b.id=$3 FOR UPDATE;
  IF NOT EXISTS(SELECT 1 FROM public.business_owners o WHERE o.business_id=$3 AND o.account_id=actor)
    THEN RAISE EXCEPTION 'not_found'; END IF;
  PERFORM p.id FROM public.places p WHERE p.id=$4 FOR UPDATE;
  SELECT * INTO previous FROM public.owner_price_reports r WHERE r.id=report_id FOR UPDATE;
  IF FOUND THEN
    IF previous.owner_account_id<>actor THEN RAISE EXCEPTION 'not_found'; END IF;
    IF previous.business_id<>$3 OR previous.place_id<>$4 OR previous.base_revision_id<>$5 OR
      previous.base_head_version<>$6 OR previous.status_code<>$7 THEN RAISE EXCEPTION 'conflict'; END IF;
    RETURN jsonb_build_object('report',tingo_review.report_projection(report_id),'replayed',true);
  END IF;
  IF NOT EXISTS(SELECT 1 FROM tingo_public.eligible_places e WHERE e.place_id=$4 AND e.business_id=$3
    AND e.id=$5 AND e.head_version=$6) THEN RAISE EXCEPTION 'stale_public_base'; END IF;
  IF (SELECT count(*) FROM public.owner_price_reports r WHERE r.owner_account_id=actor AND
    r.created_at>clock_timestamp()-interval '1 hour')>=20 THEN RAISE EXCEPTION 'quota_exceeded'; END IF;
  INSERT INTO public.owner_price_reports(id,owner_account_id,business_id,place_id,base_revision_id,base_head_version,status_code)
    VALUES(report_id,actor,$3,$4,$5,$6,$7);
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,resource_version)
    VALUES(audit_id,actor,'report.create','report',report_id,1);
  RETURN jsonb_build_object('report',tingo_review.report_projection(report_id),'replayed',false);
END $$;

CREATE FUNCTION tingo_review.list_price_reports(digest text, staff boolean, state_filter text, after_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor uuid; anchor public.owner_price_reports%ROWTYPE; result jsonb;
BEGIN
  actor:=tingo_review.report_actor(digest,staff,false);
  IF staff AND (state_filter IS NULL OR state_filter NOT IN ('pending','closed')) OR
    NOT staff AND state_filter IS NOT NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF after_id IS NOT NULL THEN
    SELECT r.* INTO anchor FROM public.owner_price_reports r WHERE r.id=after_id AND
      (staff AND r.state=state_filter OR NOT staff AND r.owner_account_id=actor AND
        EXISTS(SELECT 1 FROM public.business_owners o WHERE o.business_id=r.business_id AND o.account_id=actor));
    IF NOT FOUND THEN RAISE EXCEPTION 'invalid_input'; END IF;
  END IF;
  WITH matching AS (
    SELECT r.id,r.created_at FROM public.owner_price_reports r WHERE
      (staff AND r.state=state_filter OR NOT staff AND r.owner_account_id=actor AND
        EXISTS(SELECT 1 FROM public.business_owners o WHERE o.business_id=r.business_id AND o.account_id=actor)) AND
      (after_id IS NULL OR (r.created_at,r.id)<(anchor.created_at,anchor.id))
    ORDER BY r.created_at DESC,r.id DESC LIMIT 21
  ), page AS (SELECT * FROM matching ORDER BY created_at DESC,id DESC LIMIT 20)
  SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(tingo_review.report_projection(p.id) ORDER BY p.created_at DESC,p.id DESC) FROM page p),'[]'::jsonb),
    'nextCursor',CASE WHEN (SELECT count(*) FROM matching)>20 THEN (SELECT id::text FROM page ORDER BY created_at,id LIMIT 1) ELSE NULL END) INTO result;
  RETURN result;
END $$;

CREATE FUNCTION tingo_review.review_price_report(digest text, report_id uuid, review_id uuid, expected_version bigint,
  outcome text, followup_request_id uuid, audit_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor uuid; report public.owner_price_reports%ROWTYPE; previous public.price_report_reviews%ROWTYPE; proposal public.change_requests%ROWTYPE;
BEGIN
  actor:=tingo_review.report_actor(digest,true,true);
  IF report_id IS NULL OR review_id IS NULL OR expected_version IS NULL OR expected_version<1 OR audit_id IS NULL OR
    outcome IS NULL OR outcome NOT IN ('acknowledged','dismissed','proposal_created') OR
    (outcome='proposal_created')<>(followup_request_id IS NOT NULL) THEN RAISE EXCEPTION 'invalid_input'; END IF;
  PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  IF followup_request_id IS NOT NULL THEN
    SELECT * INTO proposal FROM public.change_requests c WHERE c.id=$6 FOR UPDATE;
    IF NOT FOUND OR proposal.author_id<>actor AND NOT EXISTS(SELECT 1 FROM public.accounts WHERE id=actor AND role_code='administrator')
      THEN RAISE EXCEPTION 'not_found'; END IF;
  END IF;
  -- All report writers share the catalog lock, following existing account/catalog order.
  SELECT * INTO report FROM public.owner_price_reports r WHERE r.id=report_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  SELECT * INTO previous FROM public.price_report_reviews v WHERE v.id=review_id;
  IF FOUND THEN
    IF previous.actor_id<>actor THEN RAISE EXCEPTION 'not_found'; END IF;
    IF previous.report_id<>report_id OR previous.expected_report_version<>expected_version OR previous.outcome<>outcome OR
      previous.followup_request_id IS DISTINCT FROM followup_request_id THEN RAISE EXCEPTION 'conflict'; END IF;
    RETURN jsonb_build_object('report',tingo_review.report_projection(report_id),'replayed',true);
  END IF;
  IF report.version<>expected_version OR report.state<>'pending' THEN RAISE EXCEPTION 'conflict'; END IF;
  IF outcome='proposal_created' THEN
    IF tingo_review.report_projection(report_id)->>'staleReason' IS NOT NULL THEN RAISE EXCEPTION 'stale_public_base'; END IF;
    IF proposal.state<>'draft' OR proposal.blocked_by_removal_id IS NOT NULL OR NOT EXISTS(
      SELECT 1 FROM public.place_revisions r JOIN public.place_revision_payloads p ON p.id=r.id WHERE r.change_request_id=$6 AND
        r.place_id=report.place_id AND r.base_head_version=report.base_head_version AND r.action='upsert' AND r.redacted_at IS NULL AND
        p.business_id=report.business_id) THEN RAISE EXCEPTION 'conflict'; END IF;
  END IF;
  INSERT INTO public.price_report_reviews(id,report_id,actor_id,expected_report_version,outcome,followup_request_id)
    VALUES(review_id,report_id,actor,expected_version,outcome,$6);
  UPDATE public.owner_price_reports r SET state=CASE WHEN outcome='proposal_created' THEN 'pending' ELSE 'closed' END,
    version=r.version+1,followup_request_id=coalesce($6,r.followup_request_id) WHERE r.id=report_id;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,resource_version)
    VALUES(audit_id,actor,'report.review','report',report_id,expected_version+1);
  RETURN jsonb_build_object('report',tingo_review.report_projection(report_id),'replayed',false);
END $$;

REVOKE ALL ON FUNCTION tingo_review.report_actor(text,boolean,boolean),tingo_review.report_projection(uuid),
  tingo_review.owner_price_context(text,text),tingo_review.create_price_report(text,uuid,uuid,uuid,uuid,bigint,text,uuid),
  tingo_review.list_price_reports(text,boolean,text,uuid),tingo_review.review_price_report(text,uuid,uuid,bigint,text,uuid,uuid) FROM PUBLIC;

CREATE TABLE tingo_public.metric_collection (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  started_at timestamptz,
  minute_at timestamptz,
  minute_count integer NOT NULL DEFAULT 0 CHECK(minute_count BETWEEN 0 AND 600)
);
INSERT INTO tingo_public.metric_collection(singleton) VALUES(true);
REVOKE ALL ON tingo_public.metric_collection FROM PUBLIC;

CREATE FUNCTION tingo_public.record_page_view(kind text, public_id text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE place uuid; route uuid; moment timestamptz; bucket date; state record;
BEGIN
  IF kind NOT IN ('discovery','place') OR kind IS NULL OR
    (kind='discovery' AND public_id IS NOT NULL) OR
    (kind='place' AND (public_id IS NULL OR public_id !~ '^[a-z0-9][a-z0-9-]{0,127}$')) THEN
    RAISE EXCEPTION 'invalid_input';
  END IF;
  -- Same lock order as publication/removal; no transport or visitor data stored.
  PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  IF kind='place' THEN
    SELECT e.place_id INTO place FROM tingo_public.eligible_places e WHERE e.public_id=$2;
    IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  END IF;
  SELECT * INTO state FROM tingo_public.metric_collection WHERE singleton FOR UPDATE;
  moment:=clock_timestamp(); bucket:=(moment AT TIME ZONE 'UTC')::date;
  IF state.minute_at=date_trunc('minute',moment) AND state.minute_count>=600 THEN RAISE EXCEPTION 'rate_limited'; END IF;
  UPDATE tingo_public.metric_collection SET started_at=coalesce(started_at,moment),minute_at=date_trunc('minute',moment),
    minute_count=CASE WHEN minute_at=date_trunc('minute',moment) THEN minute_count+1 ELSE 1 END WHERE singleton;
  SELECT m.id INTO route FROM public.metric_routes m WHERE m.route_kind=kind AND m.place_id IS NOT DISTINCT FROM place;
  IF route IS NULL THEN
    route:=gen_random_uuid(); INSERT INTO public.metric_routes(id,route_kind,place_id) VALUES(route,kind,place);
  END IF;
  INSERT INTO public.daily_page_views(route_id,utc_date,view_count) VALUES(route,bucket,1)
    ON CONFLICT(route_id,utc_date) DO UPDATE SET view_count=public.daily_page_views.view_count+1;
  DELETE FROM public.daily_page_views WHERE utc_date<bucket-89;
END $$;

CREATE FUNCTION tingo_review.dashboard_actor(digest text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE context record;
BEGIN
  SELECT * INTO context FROM tingo_identity.session_context(digest,false);
  IF NOT FOUND THEN RAISE EXCEPTION 'session_required'; END IF;
  IF context.restricted THEN RAISE EXCEPTION 'password_change_required'; END IF;
  IF context.role_code<>'administrator' THEN RAISE EXCEPTION 'forbidden'; END IF;
END $$;

CREATE FUNCTION tingo_review.dashboard_catalog(digest text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  PERFORM tingo_review.dashboard_actor(digest);
  RETURN (SELECT jsonb_build_object('published',jsonb_build_object(
    'attraction',(SELECT count(*)::text FROM tingo_public.eligible_places WHERE kind='attraction'),
    'restaurant',(SELECT count(*)::text FROM tingo_public.eligible_places WHERE kind='restaurant'),
    'hotel',(SELECT count(*)::text FROM tingo_public.eligible_places WHERE kind='lodging')),
    'draftRequests',(SELECT count(*)::text FROM public.change_requests WHERE state='draft' AND blocked_by_removal_id IS NULL),
    'pendingReviews',(SELECT count(*)::text FROM public.change_requests WHERE state='submitted' AND blocked_by_removal_id IS NULL),
    'updatedAt',clock_timestamp()));
END $$;

CREATE FUNCTION tingo_review.dashboard_metrics(digest text, from_day date, to_day date) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE started timestamptz; today date:=(clock_timestamp() AT TIME ZONE 'UTC')::date; result jsonb;
BEGIN
  PERFORM tingo_review.dashboard_actor(digest);
  IF from_day IS NULL OR to_day IS NULL OR from_day>to_day OR to_day>today OR from_day<today-89 OR to_day-from_day>89 THEN
    RAISE EXCEPTION 'invalid_input';
  END IF;
  SELECT started_at INTO started FROM tingo_public.metric_collection WHERE singleton;
  WITH days AS (
    SELECT d::date AS day,CASE WHEN started IS NULL OR d::date<(started AT TIME ZONE 'UTC')::date THEN NULL
      ELSE coalesce((SELECT sum(v.view_count) FROM public.daily_page_views v WHERE v.utc_date=d::date),0)::text END AS views
    FROM generate_series(from_day::timestamp,to_day::timestamp,interval '1 day') d
  ), ranked AS (
    SELECT e.public_id,t.name,sum(v.view_count)::text AS views,sum(v.view_count) AS ranking
    FROM public.daily_page_views v JOIN public.metric_routes m ON m.id=v.route_id
    JOIN tingo_public.eligible_places e ON e.place_id=m.place_id
    JOIN public.place_translations t ON t.place_revision_id=e.id AND t.locale='es'
    WHERE v.utc_date BETWEEN greatest(from_day,(started AT TIME ZONE 'UTC')::date) AND to_day AND started IS NOT NULL
    GROUP BY e.public_id,t.name ORDER BY ranking DESC,e.public_id LIMIT 10
  ) SELECT jsonb_build_object('status','available','timezone','UTC','from',from_day,'to',to_day,
    'updatedAt',clock_timestamp(),'collectionStartedAt',started,
    'total',(SELECT sum(views::numeric)::text FROM days),
    'days',(SELECT jsonb_agg(jsonb_build_object('date',day,'views',views) ORDER BY day) FROM days),
    'topPlaces',coalesce((SELECT jsonb_agg(jsonb_build_object('publicId',public_id,'name',name,'views',views) ORDER BY ranking DESC,public_id) FROM ranked),'[]'::jsonb)) INTO result;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION tingo_public.record_page_view(text,text),tingo_review.dashboard_actor(text),
  tingo_review.dashboard_catalog(text),tingo_review.dashboard_metrics(text,date,date) FROM PUBLIC;

CREATE TABLE tingo_review.removal_dataset (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  dataset_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid()
);
INSERT INTO tingo_review.removal_dataset(singleton) VALUES(true);
CREATE TABLE tingo_review.removal_exports (
  operation_id uuid PRIMARY KEY REFERENCES public.removal_operations(id) ON DELETE RESTRICT,
  target_count bigint NOT NULL CHECK(target_count>=0),
  exported_at timestamptz NOT NULL
);

CREATE FUNCTION tingo_review.removal_manifest() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT jsonb_build_object('format',1,'datasetId',(SELECT dataset_id FROM tingo_review.removal_dataset WHERE singleton),
    'operations',coalesce((SELECT jsonb_agg(jsonb_build_object('id',o.id,'actorId',o.actor_id,'reasonCode',o.reason_code,
      'createdAt',to_char(o.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'targets',coalesce((SELECT jsonb_agg(jsonb_build_object('resourceKind',t.resource_kind,'resourceId',t.resource_id,
        'revisionId',t.revision_id,'fieldCode',t.field_code) ORDER BY t.resource_kind,t.resource_id,t.revision_id,t.field_code)
        FROM public.removal_targets t WHERE t.operation_id=o.id),'[]'::jsonb)) ORDER BY o.id)
      FROM public.removal_operations o),'[]'::jsonb))
$$;

CREATE FUNCTION tingo_review.acknowledge_removal_manifest(snapshot jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE moment timestamptz:=clock_timestamp();
BEGIN
  PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  LOCK TABLE public.removal_operations,public.removal_targets IN SHARE ROW EXCLUSIVE MODE;
  IF snapshot IS NULL OR snapshot IS DISTINCT FROM tingo_review.removal_manifest() THEN RAISE EXCEPTION 'manifest_changed'; END IF;
  INSERT INTO tingo_review.removal_exports(operation_id,target_count,exported_at)
    SELECT o.id,(SELECT count(*) FROM public.removal_targets t WHERE t.operation_id=o.id),moment FROM public.removal_operations o
    ON CONFLICT(operation_id) DO UPDATE SET target_count=EXCLUDED.target_count,exported_at=EXCLUDED.exported_at;
  UPDATE public.removal_operations SET manifest_acknowledged_at=moment WHERE manifest_acknowledged_at IS NULL;
END $$;

CREATE FUNCTION tingo_review.removal_target_absent(target public.removal_targets) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT CASE
    WHEN ($1).resource_kind='place' AND ($1).field_code='public_id' THEN
      EXISTS(SELECT 1 FROM public.places p WHERE p.id=($1).resource_id) AND
      NOT EXISTS(SELECT 1 FROM public.place_public_ids p WHERE p.place_id=($1).resource_id)
    WHEN ($1).resource_kind='category' AND ($1).field_code='public_id' THEN
      EXISTS(SELECT 1 FROM public.categories p WHERE p.id=($1).resource_id) AND
      NOT EXISTS(SELECT 1 FROM public.category_public_ids p WHERE p.category_id=($1).resource_id)
    WHEN ($1).resource_kind='place' AND ($1).field_code='all_content' THEN
      EXISTS(SELECT 1 FROM public.place_revisions r WHERE r.id=($1).revision_id AND r.place_id=($1).resource_id
        AND r.redacted_at IS NOT NULL AND r.removal_operation_id=($1).operation_id) AND
      NOT EXISTS(SELECT 1 FROM public.place_revision_payloads p WHERE p.id=($1).revision_id)
    WHEN ($1).resource_kind='category' AND ($1).field_code='all_content' THEN
      EXISTS(SELECT 1 FROM public.category_revisions r WHERE r.id=($1).revision_id AND r.category_id=($1).resource_id
        AND r.redacted_at IS NOT NULL AND r.removal_operation_id=($1).operation_id) AND
      NOT EXISTS(SELECT 1 FROM public.category_revision_payloads p WHERE p.id=($1).revision_id)
    WHEN ($1).resource_kind='business' AND ($1).field_code IN ('all_content','name') THEN
      EXISTS(SELECT 1 FROM public.businesses p WHERE p.id=($1).resource_id) AND
      NOT EXISTS(SELECT 1 FROM public.business_payloads p WHERE p.business_id=($1).resource_id)
    WHEN ($1).resource_kind='media' AND ($1).field_code='all_content' THEN
      EXISTS(SELECT 1 FROM public.media_assets p WHERE p.id=($1).resource_id) AND
      NOT EXISTS(SELECT 1 FROM public.media_asset_payloads p WHERE p.id=($1).resource_id) AND
      NOT EXISTS(SELECT 1 FROM tingo_review.media_uploads p WHERE p.media_id=($1).resource_id)
    WHEN ($1).resource_kind='source' AND ($1).field_code='all_content' THEN
      EXISTS(SELECT 1 FROM public.sources p WHERE p.id=($1).resource_id) AND
      NOT EXISTS(SELECT 1 FROM public.source_payloads p WHERE p.id=($1).resource_id)
    WHEN ($1).resource_kind='request' AND ($1).field_code='review_note' THEN
      EXISTS(SELECT 1 FROM public.change_requests p WHERE p.id=($1).resource_id) AND
      NOT EXISTS(SELECT 1 FROM public.request_review_notes p WHERE p.change_request_id=($1).resource_id)
    ELSE false END
$$;

CREATE FUNCTION tingo_review.guard_removal_completion() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  IF TG_OP='UPDATE' AND (NEW.id IS DISTINCT FROM OLD.id OR NEW.actor_id IS DISTINCT FROM OLD.actor_id OR
    NEW.reason_code IS DISTINCT FROM OLD.reason_code OR NEW.created_at IS DISTINCT FROM OLD.created_at) THEN
    RAISE EXCEPTION 'Removal identity metadata is immutable' USING ERRCODE='23514';
  END IF;
  IF TG_OP='UPDATE' AND OLD.state='complete' AND (NEW.state<>'complete' OR NEW.completed_at IS DISTINCT FROM OLD.completed_at OR
    NEW.manifest_acknowledged_at IS DISTINCT FROM OLD.manifest_acknowledged_at) THEN
    RAISE EXCEPTION 'Completed removal is immutable' USING ERRCODE='23514';
  END IF;
  IF NEW.state='complete' AND (NEW.manifest_acknowledged_at IS NULL OR
    NOT EXISTS(SELECT 1 FROM tingo_review.removal_exports e WHERE e.operation_id=NEW.id AND
      e.target_count=(SELECT count(*) FROM public.removal_targets t WHERE t.operation_id=NEW.id)) OR
    NOT EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=NEW.id) OR
    EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=NEW.id AND NOT tingo_review.removal_target_absent(t)) OR
    EXISTS(SELECT 1 FROM public.cleanup_tasks t WHERE t.operation_id=NEW.id AND t.state<>'complete') OR
    EXISTS(SELECT 1 FROM public.cleanup_tasks t JOIN public.cleanup_locators l ON l.object_id=t.object_id WHERE t.operation_id=NEW.id)) THEN
    RAISE EXCEPTION 'Removal requires exported manifest and complete cleanup' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER removal_completion BEFORE INSERT OR UPDATE ON public.removal_operations
  FOR EACH ROW EXECUTE FUNCTION tingo_review.guard_removal_completion();

CREATE FUNCTION tingo_review.guard_removal_children() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE operation uuid; operation_state text;
BEGIN
  IF TG_TABLE_NAME='removal_targets' AND TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Removal targets are append-only' USING ERRCODE='23514'; END IF;
  operation:=CASE WHEN TG_OP='DELETE' THEN OLD.operation_id ELSE NEW.operation_id END;
  SELECT state INTO operation_state FROM public.removal_operations WHERE id=operation FOR UPDATE;
  IF operation_state='complete' OR
    (TG_OP='UPDATE' AND NEW.operation_id IS DISTINCT FROM OLD.operation_id) THEN
    RAISE EXCEPTION 'Completed removal children are immutable' USING ERRCODE='23514';
  END IF;
  IF TG_TABLE_NAME='removal_targets' THEN
    UPDATE public.removal_operations SET manifest_acknowledged_at=NULL WHERE id=operation;
    DELETE FROM tingo_review.removal_exports WHERE operation_id=operation;
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
CREATE TRIGGER removal_target_coverage BEFORE INSERT OR UPDATE OR DELETE ON public.removal_targets
  FOR EACH ROW EXECUTE FUNCTION tingo_review.guard_removal_children();
CREATE TRIGGER removal_cleanup_state BEFORE INSERT OR UPDATE OR DELETE ON public.cleanup_tasks
  FOR EACH ROW EXECUTE FUNCTION tingo_review.guard_removal_children();

-- True only when the independently stored coverage agrees and each covered
-- value is absent. Unsupported partial-field proofs fail closed for later work.
CREATE FUNCTION tingo_review.removal_restore_matches(snapshot jsonb) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT snapshot IS NOT NULL AND snapshot=tingo_review.removal_manifest() AND NOT EXISTS(
    SELECT 1 FROM public.removal_operations o WHERE o.manifest_acknowledged_at IS NULL OR
      NOT EXISTS(SELECT 1 FROM tingo_review.removal_exports e WHERE e.operation_id=o.id AND
        e.target_count=(SELECT count(*) FROM public.removal_targets t WHERE t.operation_id=o.id)) OR
      NOT EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=o.id)
  ) AND NOT EXISTS(SELECT 1 FROM public.removal_targets t WHERE NOT tingo_review.removal_target_absent(t))
$$;

CREATE FUNCTION tingo_review.removal_status(digest text, operation uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
  PERFORM tingo_review.dashboard_actor(digest);
  SELECT jsonb_build_object('id',o.id,'actorId',o.actor_id,'reasonCode',o.reason_code,'state',o.state,
    'version',o.version::text,'createdAt',o.created_at,'completedAt',o.completed_at,'manifestAcknowledgedAt',o.manifest_acknowledged_at,
    'targetCount',(SELECT count(*)::text FROM public.removal_targets t WHERE t.operation_id=o.id),
    'cleanup',jsonb_build_object('pending',(SELECT count(*)::text FROM public.cleanup_tasks t WHERE t.operation_id=o.id AND t.state='pending'),
      'failed',(SELECT count(*)::text FROM public.cleanup_tasks t WHERE t.operation_id=o.id AND t.state='failed'),
      'complete',(SELECT count(*)::text FROM public.cleanup_tasks t WHERE t.operation_id=o.id AND t.state='complete')))
    INTO result FROM public.removal_operations o WHERE o.id=operation;
  IF result IS NULL THEN RAISE EXCEPTION 'not_found'; END IF;
  RETURN result;
END $$;
REVOKE ALL ON TABLE tingo_review.removal_dataset,tingo_review.removal_exports FROM PUBLIC;
REVOKE ALL ON FUNCTION tingo_review.removal_manifest(),tingo_review.acknowledge_removal_manifest(jsonb),
  tingo_review.removal_target_absent(public.removal_targets),tingo_review.guard_removal_completion(),tingo_review.guard_removal_children(),
  tingo_review.removal_restore_matches(jsonb),tingo_review.removal_status(text,uuid) FROM PUBLIC;

ALTER TABLE tingo_review.removal_dataset ADD COLUMN maintenance boolean NOT NULL DEFAULT false;
ALTER TABLE tingo_review.removal_dataset ADD COLUMN restore_pending boolean NOT NULL DEFAULT false;
ALTER TABLE tingo_review.removal_dataset ADD COLUMN media_reconciled boolean NOT NULL DEFAULT false;
CREATE TABLE tingo_review.place_removal_plans (
  operation_id uuid PRIMARY KEY REFERENCES public.removal_operations(id),
  request_id uuid NOT NULL UNIQUE REFERENCES public.change_requests(id),
  place_id uuid NOT NULL REFERENCES public.places(id),
  head_version bigint NOT NULL,
  applied_at timestamptz
);
CREATE TABLE tingo_review.cleanup_leases (
  task_id uuid PRIMARY KEY REFERENCES public.cleanup_tasks(id),
  token uuid NOT NULL, expires_at timestamptz NOT NULL
);
CREATE TABLE tingo_review.removal_replays (
  id uuid PRIMARY KEY, completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  operation_count integer NOT NULL CHECK(operation_count>=0),
  removed_file_count integer NOT NULL CHECK(removed_file_count>=0)
);

CREATE FUNCTION tingo_review.removal_runtime_available() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT NOT maintenance AND NOT restore_pending FROM tingo_review.removal_dataset WHERE singleton
$$;
ALTER FUNCTION tingo_review.removal_restore_matches(jsonb) RENAME TO removal_coverage_matches;
REVOKE ALL ON FUNCTION tingo_review.removal_coverage_matches(jsonb) FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tingo_runtime') THEN
    REVOKE ALL ON FUNCTION tingo_review.removal_coverage_matches(jsonb) FROM tingo_runtime;
  END IF;
END $$;
CREATE FUNCTION tingo_review.removal_restore_matches(snapshot jsonb) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT tingo_review.removal_coverage_matches(snapshot) AND NOT restore_pending
    FROM tingo_review.removal_dataset WHERE singleton
$$;

CREATE OR REPLACE FUNCTION tingo_review.removal_target_absent(target public.removal_targets) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT CASE
    WHEN ($1).resource_kind='place' AND ($1).field_code='public_id' THEN
      NOT EXISTS(SELECT 1 FROM public.place_public_ids WHERE place_id=($1).resource_id)
    WHEN ($1).resource_kind='category' AND ($1).field_code='public_id' THEN
      NOT EXISTS(SELECT 1 FROM public.category_public_ids WHERE category_id=($1).resource_id)
    WHEN ($1).resource_kind='place' AND ($1).field_code='all_content' THEN
      NOT EXISTS(SELECT 1 FROM public.place_revision_payloads WHERE id=($1).revision_id) AND
      NOT EXISTS(SELECT 1 FROM public.place_revisions WHERE id=($1).revision_id AND
        (place_id<>($1).resource_id OR redacted_at IS NULL OR removal_operation_id<>($1).operation_id))
    WHEN ($1).resource_kind='category' AND ($1).field_code='all_content' THEN
      NOT EXISTS(SELECT 1 FROM public.category_revision_payloads WHERE id=($1).revision_id) AND
      NOT EXISTS(SELECT 1 FROM public.category_revisions WHERE id=($1).revision_id AND
        (category_id<>($1).resource_id OR redacted_at IS NULL OR removal_operation_id<>($1).operation_id))
    WHEN ($1).resource_kind='business' AND ($1).field_code IN ('all_content','name') THEN
      NOT EXISTS(SELECT 1 FROM public.business_payloads WHERE business_id=($1).resource_id)
    WHEN ($1).resource_kind='media' AND ($1).field_code='all_content' THEN
      NOT EXISTS(SELECT 1 FROM public.media_asset_payloads WHERE id=($1).resource_id) AND
      NOT EXISTS(SELECT 1 FROM tingo_review.media_uploads WHERE media_id=($1).resource_id)
    WHEN ($1).resource_kind='source' AND ($1).field_code='all_content' THEN
      NOT EXISTS(SELECT 1 FROM public.source_payloads WHERE id=($1).resource_id)
    WHEN ($1).resource_kind='request' AND ($1).field_code='review_note' THEN
      NOT EXISTS(SELECT 1 FROM public.request_review_notes WHERE change_request_id=($1).resource_id)
    ELSE false END
$$;

CREATE FUNCTION tingo_review.place_removal_scope(request_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE place uuid; head bigint; result jsonb;
BEGIN
  SELECT r.place_id,p.head_version INTO place,head FROM public.place_revisions r
    JOIN public.change_requests q ON q.id=r.change_request_id
    JOIN public.accounts a ON a.id=q.decided_by
    JOIN public.places p ON p.id=r.place_id AND p.live_revision_id=r.id
    WHERE q.id=request_id AND q.state='approved' AND r.action='withdraw' AND p.status='withdrawn'
      AND a.status='active' AND a.role_code='administrator' AND NOT a.password_change_required;
  IF NOT FOUND OR (SELECT count(*) FROM public.place_revisions WHERE change_request_id=request_id)<>1 OR
    EXISTS(SELECT 1 FROM public.category_revisions WHERE change_request_id=request_id) OR
    EXISTS(SELECT 1 FROM public.business_ownership_revisions WHERE change_request_id=request_id) THEN
    RAISE EXCEPTION 'reviewed_withdrawal_required';
  END IF;
  WITH revisions AS (SELECT id,change_request_id FROM public.place_revisions WHERE place_id=place),
  businesses AS (SELECT DISTINCT p.business_id AS id FROM public.place_revision_payloads p JOIN revisions r ON r.id=p.id WHERE p.business_id IS NOT NULL),
  media AS (SELECT DISTINCT m.media_id AS id FROM public.place_media m JOIN revisions r ON r.id=m.place_revision_id),
  sources AS (SELECT s.source_id AS id FROM public.place_sources s JOIN revisions r ON r.id=s.place_revision_id
    UNION SELECT q.source_id FROM public.price_quotes q JOIN revisions r ON r.id=q.place_revision_id WHERE q.source_id IS NOT NULL),
  requests AS (SELECT change_request_id AS id FROM revisions UNION SELECT r.change_request_id FROM public.business_ownership_revisions r JOIN businesses b ON b.id=r.business_id),
  targets AS (
    SELECT 'place'::text AS kind,place AS resource,id AS revision,'all_content'::text AS field FROM revisions
    UNION SELECT 'place',place,p.live_revision_id,'public_id' FROM public.places p WHERE p.id=place
    UNION SELECT 'business',id,id,'all_content' FROM businesses
    UNION SELECT 'media',id,id,'all_content' FROM media
    UNION SELECT 'source',id,id,'all_content' FROM sources
    UNION SELECT 'request',id,id,'review_note' FROM requests
  ) SELECT jsonb_build_object('placeId',place,'headVersion',head::text,'targets',jsonb_agg(jsonb_build_object(
    'resourceKind',kind,'resourceId',resource,'revisionId',revision,'fieldCode',field) ORDER BY kind,resource,revision,field)) INTO result FROM targets;
  RETURN result;
END $$;

CREATE FUNCTION tingo_review.validate_removal_scope(operation uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  -- Every linked copy, including old/draft snapshots, counts as shared usage.
  IF EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.place_media m ON m.media_id=t.resource_id
      JOIN public.place_revisions r ON r.id=m.place_revision_id WHERE t.operation_id=operation AND t.resource_kind='media'
      AND NOT EXISTS(SELECT 1 FROM public.removal_targets p WHERE p.operation_id=operation AND p.resource_kind='place' AND p.resource_id=r.place_id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.place_revision_payloads p ON p.category_id=t.resource_id
      WHERE t.operation_id=operation AND t.resource_kind='category' AND NOT EXISTS(
        SELECT 1 FROM public.removal_targets covered WHERE covered.operation_id=operation AND covered.resource_kind='place' AND covered.resource_id=p.place_id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.place_sources s ON s.source_id=t.resource_id
      JOIN public.place_revisions r ON r.id=s.place_revision_id WHERE t.operation_id=operation AND t.resource_kind='source'
      AND NOT EXISTS(SELECT 1 FROM public.removal_targets p WHERE p.operation_id=operation AND p.resource_kind='place' AND p.resource_id=r.place_id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.price_quotes q ON q.source_id=t.resource_id
      JOIN public.place_revisions r ON r.id=q.place_revision_id WHERE t.operation_id=operation AND t.resource_kind='source'
      AND NOT EXISTS(SELECT 1 FROM public.removal_targets p WHERE p.operation_id=operation AND p.resource_kind='place' AND p.resource_id=r.place_id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.place_revision_payloads p ON p.business_id=t.resource_id
      WHERE t.operation_id=operation AND t.resource_kind='business' AND NOT EXISTS(
        SELECT 1 FROM public.removal_targets covered WHERE covered.operation_id=operation AND covered.resource_kind='place' AND covered.resource_id=p.place_id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.media_asset_payloads a ON a.id=t.resource_id
      JOIN public.media_asset_payloads other ON other.storage_key=a.storage_key AND other.id<>a.id
      WHERE t.operation_id=operation AND t.resource_kind='media' AND NOT EXISTS(
        SELECT 1 FROM public.removal_targets covered WHERE covered.operation_id=operation AND covered.resource_kind='media' AND covered.resource_id=other.id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.place_revisions r ON r.place_id=t.resource_id
      WHERE t.operation_id=operation AND t.resource_kind='place' AND NOT EXISTS(
        SELECT 1 FROM public.removal_targets covered WHERE covered.operation_id=operation AND covered.resource_kind='place' AND covered.revision_id=r.id AND covered.field_code='all_content')) THEN
    RAISE EXCEPTION 'removal_plan_required';
  END IF;
END $$;

CREATE FUNCTION tingo_review.prepare_place_removal(operation uuid, request_id uuid, reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE scope jsonb; actor uuid; existing record;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);
  PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  IF operation IS NULL OR reason IS NULL OR reason NOT IN ('owner_request','privacy','rights','editorial') THEN RAISE EXCEPTION 'invalid_input'; END IF;
  SELECT p.*,o.reason_code INTO existing FROM tingo_review.place_removal_plans p JOIN public.removal_operations o ON o.id=p.operation_id WHERE p.operation_id=operation;
  IF FOUND THEN
    IF existing.request_id<>request_id OR existing.reason_code<>reason THEN RAISE EXCEPTION 'conflict'; END IF;
    RETURN jsonb_build_object('id',operation,'placeId',existing.place_id,'prepared',true);
  END IF;
  scope:=tingo_review.place_removal_scope(request_id);
  IF EXISTS(SELECT 1 FROM public.removal_targets WHERE resource_kind='place' AND resource_id=(scope->>'placeId')::uuid) THEN RAISE EXCEPTION 'conflict'; END IF;
  SELECT decided_by INTO actor FROM public.change_requests WHERE id=request_id;
  INSERT INTO public.removal_operations(id,actor_id,reason_code) VALUES(operation,actor,reason);
  INSERT INTO tingo_review.place_removal_plans(operation_id,request_id,place_id,head_version)
    VALUES(operation,request_id,(scope->>'placeId')::uuid,(scope->>'headVersion')::bigint);
  INSERT INTO public.removal_targets(operation_id,resource_kind,resource_id,revision_id,field_code)
    SELECT operation,t."resourceKind",t."resourceId",t."revisionId",t."fieldCode" FROM jsonb_to_recordset(scope->'targets')
      AS t("resourceKind" text,"resourceId" uuid,"revisionId" uuid,"fieldCode" text);
  PERFORM tingo_review.validate_removal_scope(operation);
  UPDATE public.change_requests q SET blocked_by_removal_id=operation WHERE q.state IN ('draft','submitted') AND
    EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='request' AND t.resource_id=q.id);
  RETURN jsonb_build_object('id',operation,'placeId',scope->>'placeId','prepared',true);
END $$;

CREATE FUNCTION tingo_review.erase_removal_payloads(operation uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE route uuid; item record; finished boolean;
BEGIN
  PERFORM tingo_review.validate_removal_scope(operation);
  SELECT state='complete' INTO finished FROM public.removal_operations WHERE id=operation FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  IF NOT finished THEN
    FOR item IN SELECT a.id,a.storage_key FROM public.removal_targets t JOIN public.media_asset_payloads a ON a.id=t.resource_id
      WHERE t.operation_id=operation AND t.resource_kind='media' ORDER BY a.id LOOP
      IF EXISTS(SELECT 1 FROM public.cleanup_locators WHERE object_id=item.id AND (backend_kind<>'media' OR private_locator<>item.storage_key)) THEN RAISE EXCEPTION 'conflict'; END IF;
      INSERT INTO public.cleanup_locators(object_id,backend_kind,private_locator) VALUES(item.id,'media',item.storage_key) ON CONFLICT(object_id) DO NOTHING;
      INSERT INTO public.cleanup_tasks(id,operation_id,object_id,backend_kind) VALUES(gen_random_uuid(),operation,item.id,'media') ON CONFLICT(operation_id,backend_kind,object_id) DO NOTHING;
    END LOOP;
  END IF;
  DELETE FROM public.place_revision_payloads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='place' AND t.field_code='all_content' AND p.id=t.revision_id;
  UPDATE public.place_revisions r SET redacted_at=clock_timestamp(),removal_operation_id=operation FROM public.removal_targets t
    WHERE t.operation_id=operation AND t.resource_kind='place' AND t.field_code='all_content' AND r.id=t.revision_id AND r.redacted_at IS NULL;
  DELETE FROM public.category_revision_payloads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='category' AND t.field_code='all_content' AND p.id=t.revision_id;
  UPDATE public.category_revisions r SET redacted_at=clock_timestamp(),removal_operation_id=operation FROM public.removal_targets t
    WHERE t.operation_id=operation AND t.resource_kind='category' AND t.field_code='all_content' AND r.id=t.revision_id AND r.redacted_at IS NULL;
  DELETE FROM public.place_public_ids p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='place' AND t.field_code='public_id' AND p.place_id=t.resource_id;
  DELETE FROM public.category_public_ids p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='category' AND t.field_code='public_id' AND p.category_id=t.resource_id;
  UPDATE public.places p SET status='withdrawn',head_version=head_version+1 FROM public.removal_targets t
    WHERE t.operation_id=operation AND t.resource_kind='place' AND p.id=t.resource_id AND p.status='published';
  UPDATE public.categories p SET status='withdrawn',head_version=head_version+1 FROM public.removal_targets t
    WHERE t.operation_id=operation AND t.resource_kind='category' AND p.id=t.resource_id AND p.status='published';
  DELETE FROM public.business_payloads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='business' AND p.business_id=t.resource_id;
  DELETE FROM tingo_review.media_uploads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='media' AND p.media_id=t.resource_id;
  DELETE FROM public.media_asset_payloads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='media' AND p.id=t.resource_id;
  DELETE FROM public.source_payloads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='source' AND p.id=t.resource_id;
  DELETE FROM public.request_review_notes p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='request' AND t.field_code='review_note' AND p.change_request_id=t.resource_id;
  UPDATE public.change_requests q SET blocked_by_removal_id=coalesce(blocked_by_removal_id,operation) WHERE q.state IN ('draft','submitted') AND
    EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='request' AND t.resource_id=q.id);
  IF EXISTS(SELECT 1 FROM public.metric_routes m JOIN public.removal_targets t ON t.resource_id=m.place_id WHERE t.operation_id=operation AND t.resource_kind='place') THEN
    INSERT INTO public.metric_routes(id,route_kind) VALUES(gen_random_uuid(),'removed_place') ON CONFLICT(route_kind) WHERE route_kind<>'place' DO NOTHING;
    SELECT id INTO route FROM public.metric_routes WHERE route_kind='removed_place';
    INSERT INTO public.daily_page_views(route_id,utc_date,view_count)
      SELECT route,v.utc_date,sum(v.view_count) FROM public.daily_page_views v JOIN public.metric_routes m ON m.id=v.route_id
      WHERE EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='place' AND t.resource_id=m.place_id)
      GROUP BY v.utc_date ON CONFLICT(route_id,utc_date) DO UPDATE SET view_count=public.daily_page_views.view_count+EXCLUDED.view_count;
    DELETE FROM public.daily_page_views v USING public.metric_routes m WHERE v.route_id=m.id AND EXISTS(
      SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='place' AND t.resource_id=m.place_id);
    DELETE FROM public.metric_routes m WHERE EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='place' AND t.resource_id=m.place_id);
  END IF;
END $$;

CREATE FUNCTION tingo_review.execute_place_removal(operation uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE plan record;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);
  PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  SELECT p.*,q.state AS request_state,h.head_version AS current_head,h.status INTO plan FROM tingo_review.place_removal_plans p
    JOIN public.change_requests q ON q.id=p.request_id JOIN public.places h ON h.id=p.place_id WHERE p.operation_id=operation FOR UPDATE OF p;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  IF plan.applied_at IS NOT NULL THEN RETURN; END IF;
  IF plan.request_state<>'approved' OR plan.current_head<>plan.head_version OR plan.status<>'withdrawn' THEN RAISE EXCEPTION 'conflict'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.removal_operations o JOIN tingo_review.removal_exports e ON e.operation_id=o.id
    WHERE o.id=operation AND o.manifest_acknowledged_at IS NOT NULL AND e.target_count=(SELECT count(*) FROM public.removal_targets t WHERE t.operation_id=operation)) THEN RAISE EXCEPTION 'manifest_export_required'; END IF;
  PERFORM tingo_review.erase_removal_payloads(operation);
  UPDATE tingo_review.place_removal_plans SET applied_at=clock_timestamp() WHERE operation_id=operation;
  UPDATE public.removal_operations SET version=version+1 WHERE id=operation;
  UPDATE public.catalog_state SET revision=revision+1,updated_at=clock_timestamp() WHERE singleton;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,catalog_revision)
    SELECT operation,o.actor_id,'content.redact','removal',operation,c.revision FROM public.removal_operations o CROSS JOIN public.catalog_state c WHERE o.id=operation AND c.singleton;
END $$;

CREATE FUNCTION tingo_review.claim_removal_cleanup() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE task record; nonce uuid:=gen_random_uuid();
BEGIN
  SELECT t.*,l.private_locator INTO task FROM public.cleanup_tasks t JOIN public.cleanup_locators l ON l.object_id=t.object_id
    LEFT JOIN tingo_review.cleanup_leases lease ON lease.task_id=t.id
    WHERE t.state<>'complete' AND t.backend_kind='media' AND t.next_attempt_at<=clock_timestamp()
      AND (lease.task_id IS NULL OR lease.expires_at<=clock_timestamp()) ORDER BY t.id FOR UPDATE OF t SKIP LOCKED LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;
  INSERT INTO tingo_review.cleanup_leases(task_id,token,expires_at) VALUES(task.id,nonce,clock_timestamp()+interval '1 minute')
    ON CONFLICT(task_id) DO UPDATE SET token=EXCLUDED.token,expires_at=EXCLUDED.expires_at;
  UPDATE public.cleanup_tasks SET attempt_count=attempt_count+1 WHERE id=task.id;
  RETURN jsonb_build_object('id',task.id,'objectId',task.object_id,'key',task.private_locator,'lease',nonce);
END $$;
CREATE FUNCTION tingo_review.finish_removal_cleanup(cleanup_id uuid, nonce uuid, success boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE item record;
BEGIN
  SELECT t.* INTO item FROM public.cleanup_tasks t JOIN tingo_review.cleanup_leases l ON l.task_id=t.id
    WHERE t.id=cleanup_id AND l.token=nonce FOR UPDATE OF t;
  IF NOT FOUND THEN RAISE EXCEPTION 'cleanup_lease_lost'; END IF;
  IF success THEN
    DELETE FROM public.cleanup_locators WHERE object_id=item.object_id;
    UPDATE public.cleanup_tasks SET state='complete',completed_at=clock_timestamp() WHERE id=cleanup_id;
  ELSE
    UPDATE public.cleanup_tasks SET state='failed',next_attempt_at=clock_timestamp()+interval '1 minute' WHERE id=cleanup_id;
  END IF;
  DELETE FROM tingo_review.cleanup_leases WHERE cleanup_leases.task_id=cleanup_id AND token=nonce;
END $$;
CREATE FUNCTION tingo_review.complete_ready_removals() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE operation record; completed integer:=0;
BEGIN
  FOR operation IN SELECT o.id FROM public.removal_operations o JOIN tingo_review.removal_exports e ON e.operation_id=o.id
    WHERE o.state<>'complete' AND o.manifest_acknowledged_at IS NOT NULL
      AND e.target_count=(SELECT count(*) FROM public.removal_targets t WHERE t.operation_id=o.id)
      AND EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=o.id)
      AND NOT EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=o.id AND NOT tingo_review.removal_target_absent(t))
      AND NOT EXISTS(SELECT 1 FROM public.cleanup_tasks t WHERE t.operation_id=o.id AND t.state<>'complete')
      AND NOT EXISTS(SELECT 1 FROM public.cleanup_tasks t JOIN public.cleanup_locators l ON l.object_id=t.object_id WHERE t.operation_id=o.id)
      ORDER BY o.id FOR UPDATE OF o LOOP
    UPDATE public.removal_operations SET state='complete',version=version+1,completed_at=clock_timestamp() WHERE id=operation.id;
    completed:=completed+1;
  END LOOP;
  RETURN completed;
END $$;

CREATE FUNCTION tingo_review.begin_removal_maintenance(snapshot jsonb, replay boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  IF (snapshot->>'datasetId')::uuid IS DISTINCT FROM (SELECT dataset_id FROM tingo_review.removal_dataset WHERE singleton) THEN RAISE EXCEPTION 'foreign_manifest'; END IF;
  IF NOT replay AND (SELECT restore_pending FROM tingo_review.removal_dataset WHERE singleton) THEN RAISE EXCEPTION 'restore_replay_required'; END IF;
  UPDATE tingo_review.removal_dataset SET maintenance=true,restore_pending=restore_pending OR replay,
    media_reconciled=CASE WHEN replay THEN false ELSE media_reconciled END WHERE singleton;
END $$;
CREATE FUNCTION tingo_review.replay_removal_manifest(snapshot jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE entry jsonb; current jsonb; item jsonb; operation uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  IF NOT (SELECT maintenance AND restore_pending FROM tingo_review.removal_dataset WHERE singleton) THEN RAISE EXCEPTION 'maintenance_required'; END IF;
  IF (snapshot->>'datasetId')::uuid IS DISTINCT FROM (SELECT dataset_id FROM tingo_review.removal_dataset WHERE singleton) THEN RAISE EXCEPTION 'foreign_manifest'; END IF;
  current:=tingo_review.removal_manifest();
  FOR entry IN SELECT value FROM jsonb_array_elements(current->'operations') LOOP
    IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(snapshot->'operations') external WHERE external->>'id'=entry->>'id'
      AND external-'targets'=entry-'targets' AND (external->'targets') @> (entry->'targets')) THEN RAISE EXCEPTION 'unexported_removal'; END IF;
  END LOOP;
  FOR entry IN SELECT value FROM jsonb_array_elements(snapshot->'operations') LOOP
    operation:=(entry->>'id')::uuid;
    IF NOT EXISTS(SELECT 1 FROM public.accounts WHERE id=(entry->>'actorId')::uuid) THEN RAISE EXCEPTION 'restore_actor_required'; END IF;
    INSERT INTO public.removal_operations(id,actor_id,reason_code,created_at)
      VALUES(operation,(entry->>'actorId')::uuid,entry->>'reasonCode',(entry->>'createdAt')::timestamptz) ON CONFLICT(id) DO NOTHING;
    FOR item IN SELECT value FROM jsonb_array_elements(entry->'targets') LOOP
      IF NOT EXISTS(SELECT 1 FROM public.removal_targets WHERE operation_id=operation AND resource_kind=item->>'resourceKind'
        AND resource_id=(item->>'resourceId')::uuid AND revision_id=(item->>'revisionId')::uuid AND field_code=item->>'fieldCode') THEN
        INSERT INTO public.removal_targets(operation_id,resource_kind,resource_id,revision_id,field_code)
          VALUES(operation,item->>'resourceKind',(item->>'resourceId')::uuid,(item->>'revisionId')::uuid,item->>'fieldCode');
      END IF;
    END LOOP;
    IF EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND
      NOT ((t.resource_kind IN ('place','category') AND t.field_code IN ('all_content','public_id')) OR
        (t.resource_kind IN ('business','media','source') AND t.field_code='all_content') OR (t.resource_kind='request' AND t.field_code='review_note'))) THEN RAISE EXCEPTION 'unsupported_replay_target'; END IF;
    PERFORM tingo_review.erase_removal_payloads(operation);
    IF EXISTS(SELECT 1 FROM public.audit_events WHERE id=operation AND (resource_type<>'removal' OR resource_id<>operation)) THEN RAISE EXCEPTION 'conflict'; END IF;
    INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,catalog_revision)
      SELECT operation,(entry->>'actorId')::uuid,'content.redact','removal',operation,revision FROM public.catalog_state WHERE singleton ON CONFLICT(id) DO NOTHING;
  END LOOP;
  PERFORM tingo_review.acknowledge_removal_manifest(snapshot);
  UPDATE public.catalog_state SET revision=revision+1,updated_at=clock_timestamp() WHERE singleton;
END $$;
CREATE FUNCTION tingo_review.record_media_reconciliation(snapshot jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  IF NOT tingo_review.removal_coverage_matches(snapshot) OR NOT (SELECT maintenance AND restore_pending FROM tingo_review.removal_dataset WHERE singleton) THEN
    RAISE EXCEPTION 'reconciliation_required'; END IF;
  UPDATE tingo_review.removal_dataset SET media_reconciled=true WHERE singleton;
END $$;
CREATE FUNCTION tingo_review.finish_removal_maintenance(snapshot jsonb, removed_files integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  IF removed_files IS NULL OR removed_files<0 OR NOT tingo_review.removal_coverage_matches(snapshot) OR
    EXISTS(SELECT 1 FROM public.removal_operations WHERE state<>'complete') OR
    EXISTS(SELECT 1 FROM tingo_review.removal_dataset WHERE singleton AND restore_pending AND NOT media_reconciled) THEN RAISE EXCEPTION 'removal_incomplete'; END IF;
  INSERT INTO tingo_review.removal_replays(id,operation_count,removed_file_count) VALUES(gen_random_uuid(),jsonb_array_length(snapshot->'operations'),removed_files);
  UPDATE tingo_review.removal_dataset SET maintenance=false,restore_pending=false WHERE singleton;
END $$;
CREATE FUNCTION tingo_review.removal_media_inventory() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT jsonb_build_object('datasetId',(SELECT dataset_id FROM tingo_review.removal_dataset WHERE singleton),
    'keys',coalesce((SELECT jsonb_agg(storage_key ORDER BY storage_key) FROM public.media_asset_payloads),'[]'::jsonb))
$$;

CREATE FUNCTION tingo_review.guard_removed_resource() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE resource uuid; kind text;
BEGIN
  CASE TG_TABLE_NAME
    WHEN 'place_revision_payloads' THEN resource:=NEW.place_id;kind:='place';
    WHEN 'category_revision_payloads' THEN SELECT category_id INTO resource FROM public.category_revisions WHERE id=NEW.id;kind:='category';
    WHEN 'place_public_ids' THEN resource:=NEW.place_id;kind:='place';
    WHEN 'category_public_ids' THEN resource:=NEW.category_id;kind:='category';
    WHEN 'business_payloads' THEN resource:=NEW.business_id;kind:='business';
    WHEN 'media_asset_payloads' THEN resource:=NEW.id;kind:='media';
    WHEN 'media_uploads' THEN resource:=NEW.media_id;kind:='media';
    WHEN 'source_payloads' THEN resource:=NEW.id;kind:='source';
    WHEN 'place_media' THEN resource:=NEW.media_id;kind:='media';
    WHEN 'place_sources' THEN resource:=NEW.source_id;kind:='source';
    WHEN 'price_quotes' THEN resource:=NEW.source_id;kind:='source';
    WHEN 'request_review_notes' THEN resource:=NEW.change_request_id;kind:='request';
  END CASE;
  IF EXISTS(SELECT 1 FROM public.removal_targets WHERE resource_kind=kind AND resource_id=resource) THEN
    RAISE EXCEPTION 'Removed resource cannot receive content' USING ERRCODE='23514';
  END IF;
  IF TG_TABLE_NAME='place_revision_payloads' THEN
    IF EXISTS(SELECT 1 FROM public.removal_targets WHERE resource_kind='business' AND resource_id=NEW.business_id) THEN
      RAISE EXCEPTION 'Removed resource cannot receive content' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DO $$ DECLARE name text; BEGIN
  FOREACH name IN ARRAY ARRAY['place_revision_payloads','category_revision_payloads','place_public_ids','category_public_ids','business_payloads',
    'media_asset_payloads','source_payloads','place_media','place_sources','price_quotes','request_review_notes'] LOOP
    EXECUTE format('CREATE TRIGGER removed_resource_guard BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION tingo_review.guard_removed_resource()',name);
  END LOOP;
END $$;
CREATE TRIGGER removed_resource_guard BEFORE INSERT OR UPDATE ON tingo_review.media_uploads FOR EACH ROW EXECUTE FUNCTION tingo_review.guard_removed_resource();
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tingo_review FROM PUBLIC;
REVOKE ALL ON TABLE tingo_review.place_removal_plans,tingo_review.cleanup_leases,tingo_review.removal_replays FROM PUBLIC;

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

CREATE TABLE tingo_review.resource_removal_plans (
  operation_id uuid PRIMARY KEY REFERENCES public.removal_operations(id),
  request_id uuid NOT NULL REFERENCES public.change_requests(id),
  resource_kind text NOT NULL CHECK(resource_kind IN ('media','source','business')),
  resource_id uuid NOT NULL,
  applied_at timestamptz
);

CREATE FUNCTION tingo_review.resource_removal_revisions(target_kind text, target_resource uuid)
RETURNS TABLE(revision_id uuid, place_id uuid, request_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT r.id,r.place_id,r.change_request_id FROM public.place_revisions r
  JOIN public.place_revision_payloads p ON p.id=r.id
  WHERE (target_kind='business' AND p.business_id=target_resource)
    OR (target_kind='media' AND EXISTS(SELECT 1 FROM public.place_media m WHERE m.place_revision_id=r.id AND m.media_id=target_resource))
    OR (target_kind='source' AND (EXISTS(SELECT 1 FROM public.place_sources s WHERE s.place_revision_id=r.id AND s.source_id=target_resource)
      OR EXISTS(SELECT 1 FROM public.price_quotes q WHERE q.place_revision_id=r.id AND q.source_id=target_resource)))
$$;

CREATE FUNCTION tingo_review.resource_removal_scope(review_request uuid, target_kind text, target_resource uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
  IF target_kind IS NULL OR target_kind NOT IN ('media','source','business') OR target_resource IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.change_requests q JOIN public.accounts a ON a.id=q.decided_by
    WHERE q.id=review_request AND q.state='approved' AND a.status='active' AND a.role_code='administrator'
      AND NOT a.password_change_required) THEN RAISE EXCEPTION 'reviewed_replacement_required'; END IF;
  -- All affected identities must have their current head in the reviewed group.
  -- Historical/draft copies are derived in SQL, never supplied by the operator.
  IF NOT EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource)) OR
    EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) old
      JOIN public.places p ON p.id=old.place_id JOIN public.place_revisions live ON live.id=p.live_revision_id
      WHERE live.change_request_id<>review_request OR live.redacted_at IS NOT NULL
        OR p.status NOT IN ('published','withdrawn')
        OR (p.status='withdrawn' AND live.action<>'withdraw')
        OR (p.status='published' AND (live.action<>'upsert' OR EXISTS(
          SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) used WHERE used.revision_id=live.id)))) OR
    EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) old
      JOIN public.places p ON p.id=old.place_id WHERE p.live_revision_id IS NULL) THEN
    RAISE EXCEPTION 'reviewed_replacement_required';
  END IF;
  WITH revisions AS (SELECT * FROM tingo_review.resource_removal_revisions(target_kind,target_resource)),
  requests AS (SELECT request_id AS id FROM revisions UNION
    SELECT change_request_id FROM public.business_ownership_revisions WHERE target_kind='business' AND business_id=target_resource),
  targets AS (
    SELECT 'place'::text AS kind,place_id AS resource,revision_id AS revision,'all_content'::text AS field FROM revisions
    UNION SELECT target_kind,target_resource,target_resource,'all_content'
    UNION SELECT 'request',id,id,'review_note' FROM requests
  ) SELECT jsonb_build_object('resourceKind',target_kind,'resourceId',target_resource,'targets',jsonb_agg(jsonb_build_object(
    'resourceKind',t.kind,'resourceId',t.resource,'revisionId',t.revision,'fieldCode',t.field)
    ORDER BY t.kind,t.resource,t.revision,t.field)) INTO result FROM targets t;
  RETURN result;
END $$;

CREATE FUNCTION tingo_review.prepare_resource_removal(operation uuid, review_request uuid, reason text, kind text, resource uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE scope jsonb; existing record;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);
  PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  IF operation IS NULL OR reason IS NULL OR reason NOT IN ('owner_request','privacy','rights','editorial') THEN RAISE EXCEPTION 'invalid_input'; END IF;
  SELECT p.*,o.reason_code INTO existing FROM tingo_review.resource_removal_plans p
    JOIN public.removal_operations o ON o.id=p.operation_id WHERE p.operation_id=operation;
  IF FOUND THEN
    IF existing.request_id IS DISTINCT FROM review_request OR existing.reason_code IS DISTINCT FROM reason OR
      existing.resource_kind IS DISTINCT FROM kind OR existing.resource_id IS DISTINCT FROM resource THEN RAISE EXCEPTION 'conflict'; END IF;
    RETURN jsonb_build_object('id',operation,'prepared',true);
  END IF;
  scope:=tingo_review.resource_removal_scope(review_request,kind,resource);
  IF jsonb_array_length(scope->'targets')+(SELECT count(*) FROM public.removal_targets)>100000 OR
    (SELECT count(*) FROM public.removal_operations)>=10000 THEN RAISE EXCEPTION 'removal_scope_limit'; END IF;
  -- Never assign a second redaction owner to the same revision/resource.
  IF EXISTS(SELECT 1 FROM public.removal_targets old JOIN jsonb_to_recordset(scope->'targets')
    AS t("resourceKind" text,"resourceId" uuid,"revisionId" uuid,"fieldCode" text)
    ON old.resource_kind=t."resourceKind" AND old.resource_id=t."resourceId" AND old.revision_id=t."revisionId"
      AND old.field_code=t."fieldCode" WHERE old.resource_kind<>'request') THEN RAISE EXCEPTION 'conflict'; END IF;
  INSERT INTO public.removal_operations(id,actor_id,reason_code)
    SELECT operation,decided_by,reason FROM public.change_requests WHERE id=review_request;
  INSERT INTO tingo_review.resource_removal_plans(operation_id,request_id,resource_kind,resource_id)
    VALUES(operation,review_request,kind,resource);
  INSERT INTO public.removal_targets(operation_id,resource_kind,resource_id,revision_id,field_code)
    SELECT operation,t."resourceKind",t."resourceId",t."revisionId",t."fieldCode" FROM jsonb_to_recordset(scope->'targets')
      AS t("resourceKind" text,"resourceId" uuid,"revisionId" uuid,"fieldCode" text);
  PERFORM tingo_review.validate_removal_scope(operation);
  UPDATE public.change_requests q SET blocked_by_removal_id=coalesce(blocked_by_removal_id,operation)
    WHERE q.state IN ('draft','submitted') AND EXISTS(SELECT 1 FROM public.removal_targets t
      WHERE t.operation_id=operation AND t.resource_kind='request' AND t.resource_id=q.id);
  RETURN jsonb_build_object('id',operation,'prepared',true);
END $$;

CREATE FUNCTION tingo_review.execute_resource_removal(operation uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE plan record; scope jsonb;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);
  PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  SELECT * INTO plan FROM tingo_review.resource_removal_plans WHERE operation_id=operation FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  IF plan.applied_at IS NOT NULL THEN RETURN; END IF;
  scope:=tingo_review.resource_removal_scope(plan.request_id,plan.resource_kind,plan.resource_id);
  IF scope->'targets' IS DISTINCT FROM (SELECT jsonb_agg(jsonb_build_object(
    'resourceKind',t.resource_kind,'resourceId',t.resource_id,'revisionId',t.revision_id,'fieldCode',t.field_code)
    ORDER BY t.resource_kind,t.resource_id,t.revision_id,t.field_code)
    FROM public.removal_targets t WHERE t.operation_id=operation) THEN RAISE EXCEPTION 'removal_plan_required'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.removal_operations o JOIN tingo_review.removal_exports e ON e.operation_id=o.id
    WHERE o.id=operation AND o.manifest_acknowledged_at IS NOT NULL
      AND e.target_count=(SELECT count(*) FROM public.removal_targets t WHERE t.operation_id=operation)) THEN RAISE EXCEPTION 'manifest_export_required'; END IF;
  PERFORM tingo_review.erase_removal_payloads(operation);
  UPDATE tingo_review.resource_removal_plans SET applied_at=clock_timestamp() WHERE operation_id=operation;
  UPDATE public.removal_operations SET version=version+1 WHERE id=operation;
  UPDATE public.catalog_state SET revision=revision+1,updated_at=clock_timestamp() WHERE singleton;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,catalog_revision)
    SELECT operation,o.actor_id,'content.redact','removal',operation,c.revision FROM public.removal_operations o
      CROSS JOIN public.catalog_state c WHERE o.id=operation AND c.singleton;
END $$;

CREATE OR REPLACE FUNCTION tingo_review.validate_removal_scope(operation uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  -- Resource erasure requires every exact referencing revision in coverage.
  IF EXISTS(SELECT 1 FROM public.removal_targets t
    CROSS JOIN LATERAL tingo_review.resource_removal_revisions(t.resource_kind,t.resource_id) r
    WHERE t.operation_id=operation AND t.resource_kind IN ('media','source','business')
      AND NOT EXISTS(SELECT 1 FROM public.removal_targets p WHERE p.operation_id=operation
        AND p.resource_kind='place' AND p.field_code='all_content' AND p.resource_id=r.place_id AND p.revision_id=r.revision_id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.media_asset_payloads a ON a.id=t.resource_id
      JOIN public.media_asset_payloads other ON other.storage_key=a.storage_key AND other.id<>a.id
      WHERE t.operation_id=operation AND t.resource_kind='media' AND NOT EXISTS(
        SELECT 1 FROM public.removal_targets covered WHERE covered.operation_id=operation
          AND covered.resource_kind='media' AND covered.resource_id=other.id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.place_revision_payloads p ON p.category_id=t.resource_id
      WHERE t.operation_id=operation AND t.resource_kind='category' AND NOT EXISTS(
        SELECT 1 FROM public.removal_targets covered WHERE covered.operation_id=operation
          AND covered.resource_kind='place' AND covered.field_code='all_content' AND covered.revision_id=p.id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.place_revisions r ON r.place_id=t.resource_id
      WHERE t.operation_id=operation AND t.resource_kind='place' AND t.field_code='public_id' AND NOT EXISTS(
        SELECT 1 FROM public.removal_targets covered WHERE covered.operation_id=operation
          AND covered.resource_kind='place' AND covered.revision_id=r.id AND covered.field_code='all_content')) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.place_revisions r ON r.id=t.revision_id
      WHERE t.operation_id=operation AND t.resource_kind='place' AND t.field_code='all_content' AND
        (r.place_id<>t.resource_id OR (r.redacted_at IS NOT NULL AND r.removal_operation_id<>operation AND NOT EXISTS(
          SELECT 1 FROM public.removal_targets prior WHERE prior.operation_id=r.removal_operation_id
            AND prior.resource_kind='place' AND prior.resource_id=r.place_id AND prior.revision_id=r.id AND prior.field_code='all_content')))) THEN
    RAISE EXCEPTION 'removal_plan_required';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION tingo_review.erase_removal_payloads(operation uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE route uuid; item record; finished boolean;
BEGIN
  PERFORM tingo_review.validate_removal_scope(operation);
  SELECT state='complete' INTO finished FROM public.removal_operations WHERE id=operation FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  IF NOT finished THEN
    FOR item IN SELECT a.id,a.storage_key FROM public.removal_targets t JOIN public.media_asset_payloads a ON a.id=t.resource_id
      WHERE t.operation_id=operation AND t.resource_kind='media' ORDER BY a.id LOOP
      IF EXISTS(SELECT 1 FROM public.cleanup_locators WHERE object_id=item.id AND (backend_kind<>'media' OR private_locator<>item.storage_key)) THEN RAISE EXCEPTION 'conflict'; END IF;
      INSERT INTO public.cleanup_locators(object_id,backend_kind,private_locator) VALUES(item.id,'media',item.storage_key) ON CONFLICT(object_id) DO NOTHING;
      INSERT INTO public.cleanup_tasks(id,operation_id,object_id,backend_kind) VALUES(gen_random_uuid(),operation,item.id,'media') ON CONFLICT(operation_id,backend_kind,object_id) DO NOTHING;
    END LOOP;
  END IF;
  DELETE FROM public.place_revision_payloads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='place' AND t.field_code='all_content' AND p.id=t.revision_id;
  UPDATE public.place_revisions r SET redacted_at=clock_timestamp(),removal_operation_id=operation FROM public.removal_targets t
    WHERE t.operation_id=operation AND t.resource_kind='place' AND t.field_code='all_content' AND r.id=t.revision_id AND r.redacted_at IS NULL;
  DELETE FROM public.category_revision_payloads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='category' AND t.field_code='all_content' AND p.id=t.revision_id;
  UPDATE public.category_revisions r SET redacted_at=clock_timestamp(),removal_operation_id=operation FROM public.removal_targets t
    WHERE t.operation_id=operation AND t.resource_kind='category' AND t.field_code='all_content' AND r.id=t.revision_id AND r.redacted_at IS NULL;
  DELETE FROM public.place_public_ids p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='place' AND t.field_code='public_id' AND p.place_id=t.resource_id;
  DELETE FROM public.category_public_ids p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='category' AND t.field_code='public_id' AND p.category_id=t.resource_id;
  UPDATE public.places p SET status='withdrawn',head_version=head_version+1 FROM public.removal_targets t
    WHERE t.operation_id=operation AND t.resource_kind='place' AND p.id=t.resource_id AND p.status='published'
      AND (t.field_code='public_id' OR (t.field_code='all_content' AND p.live_revision_id=t.revision_id));
  UPDATE public.categories p SET status='withdrawn',head_version=head_version+1 FROM public.removal_targets t
    WHERE t.operation_id=operation AND t.resource_kind='category' AND p.id=t.resource_id AND p.status='published';
  DELETE FROM public.business_payloads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='business' AND p.business_id=t.resource_id;
  DELETE FROM tingo_review.media_uploads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='media' AND p.media_id=t.resource_id;
  DELETE FROM public.media_asset_payloads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='media' AND p.id=t.resource_id;
  DELETE FROM public.source_payloads p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='source' AND p.id=t.resource_id;
  DELETE FROM public.request_review_notes p USING public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='request' AND t.field_code='review_note' AND p.change_request_id=t.resource_id;
  UPDATE public.change_requests q SET blocked_by_removal_id=coalesce(blocked_by_removal_id,operation) WHERE q.state IN ('draft','submitted') AND
    EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='request' AND t.resource_id=q.id);
  IF EXISTS(SELECT 1 FROM public.metric_routes m JOIN public.removal_targets t ON t.resource_id=m.place_id WHERE t.operation_id=operation AND t.resource_kind='place' AND
        (t.field_code='public_id' OR EXISTS(SELECT 1 FROM public.places p WHERE p.id=t.resource_id AND p.status='withdrawn' AND p.live_revision_id=t.revision_id))) THEN
    INSERT INTO public.metric_routes(id,route_kind) VALUES(gen_random_uuid(),'removed_place') ON CONFLICT(route_kind) WHERE route_kind<>'place' DO NOTHING;
    SELECT id INTO route FROM public.metric_routes WHERE route_kind='removed_place';
    INSERT INTO public.daily_page_views(route_id,utc_date,view_count)
      SELECT route,v.utc_date,sum(v.view_count) FROM public.daily_page_views v JOIN public.metric_routes m ON m.id=v.route_id
      WHERE EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='place' AND
        (t.field_code='public_id' OR EXISTS(SELECT 1 FROM public.places p WHERE p.id=t.resource_id AND p.status='withdrawn' AND p.live_revision_id=t.revision_id)) AND t.resource_id=m.place_id)
      GROUP BY v.utc_date ON CONFLICT(route_id,utc_date) DO UPDATE SET view_count=public.daily_page_views.view_count+EXCLUDED.view_count;
    DELETE FROM public.daily_page_views v USING public.metric_routes m WHERE v.route_id=m.id AND EXISTS(
      SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='place' AND
        (t.field_code='public_id' OR EXISTS(SELECT 1 FROM public.places p WHERE p.id=t.resource_id AND p.status='withdrawn' AND p.live_revision_id=t.revision_id)) AND t.resource_id=m.place_id);
    DELETE FROM public.metric_routes m WHERE EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='place' AND
        (t.field_code='public_id' OR EXISTS(SELECT 1 FROM public.places p WHERE p.id=t.resource_id AND p.status='withdrawn' AND p.live_revision_id=t.revision_id)) AND t.resource_id=m.place_id);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION tingo_review.guard_removed_resource() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE resource uuid; kind text;
BEGIN
  CASE TG_TABLE_NAME
    WHEN 'place_revision_payloads' THEN resource:=NEW.place_id;kind:='place';
    WHEN 'category_revision_payloads' THEN SELECT category_id INTO resource FROM public.category_revisions WHERE id=NEW.id;kind:='category';
    WHEN 'place_public_ids' THEN resource:=NEW.place_id;kind:='place';
    WHEN 'category_public_ids' THEN resource:=NEW.category_id;kind:='category';
    WHEN 'business_payloads' THEN resource:=NEW.business_id;kind:='business';
    WHEN 'media_asset_payloads' THEN resource:=NEW.id;kind:='media';
    WHEN 'media_uploads' THEN resource:=NEW.media_id;kind:='media';
    WHEN 'source_payloads' THEN resource:=NEW.id;kind:='source';
    WHEN 'place_media' THEN resource:=NEW.media_id;kind:='media';
    WHEN 'place_sources' THEN resource:=NEW.source_id;kind:='source';
    WHEN 'price_quotes' THEN resource:=NEW.source_id;kind:='source';
    WHEN 'request_review_notes' THEN resource:=NEW.change_request_id;kind:='request';
  END CASE;
  IF EXISTS(SELECT 1 FROM public.removal_targets WHERE resource_kind=kind AND resource_id=resource
    AND (kind<>'place' OR field_code='public_id' OR (TG_TABLE_NAME='place_revision_payloads' AND revision_id=(to_jsonb(NEW)->>'id')::uuid))) THEN
    RAISE EXCEPTION 'Removed resource cannot receive content' USING ERRCODE='23514';
  END IF;
  IF TG_TABLE_NAME='place_revision_payloads' THEN
    IF EXISTS(SELECT 1 FROM public.removal_targets WHERE resource_kind='business' AND resource_id=NEW.business_id) THEN
      RAISE EXCEPTION 'Removed resource cannot receive content' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION tingo_review.validate_content(request_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE member_row record; place_row public.place_revision_payloads%ROWTYPE;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.place_revisions WHERE change_request_id=request_id) AND
     NOT EXISTS(SELECT 1 FROM public.category_revisions WHERE change_request_id=request_id) AND
     NOT EXISTS(SELECT 1 FROM public.business_ownership_revisions WHERE change_request_id=request_id) THEN RAISE EXCEPTION 'empty_request'; END IF;
  PERFORM b.id FROM public.businesses b WHERE b.id IN (
    SELECT m.business_id FROM public.business_ownership_revisions m WHERE m.change_request_id=request_id
    UNION SELECT p.business_id FROM public.place_revision_payloads p JOIN public.place_revisions r ON r.id=p.id WHERE r.change_request_id=request_id)
    ORDER BY b.id FOR UPDATE;
  PERFORM b.business_id FROM public.business_payloads b WHERE b.business_id IN (
    SELECT m.business_id FROM public.business_ownership_revisions m WHERE m.change_request_id=request_id
    UNION SELECT p.business_id FROM public.place_revision_payloads p JOIN public.place_revisions r ON r.id=p.id WHERE r.change_request_id=request_id)
    ORDER BY b.business_id FOR UPDATE;
  IF EXISTS(SELECT 1 FROM public.business_ownership_revisions WHERE change_request_id=request_id) THEN PERFORM tingo_review.validate_ownership(request_id); END IF;
  PERFORM c.id FROM public.categories c JOIN public.category_revisions r ON r.category_id=c.id
    WHERE r.change_request_id=request_id ORDER BY c.id FOR UPDATE OF c;
  PERFORM p.id FROM public.places p JOIN public.place_revisions r ON r.place_id=p.id
    WHERE r.change_request_id=request_id ORDER BY p.id FOR UPDATE OF p;
  PERFORM a.id FROM public.media_asset_payloads a JOIN public.place_media m ON m.media_id=a.id
    JOIN public.place_revisions r ON r.id=m.place_revision_id WHERE r.change_request_id=request_id ORDER BY a.id FOR UPDATE OF a;
  PERFORM s.id FROM public.source_payloads s WHERE s.id IN (
    SELECT m.source_id FROM public.place_sources m JOIN public.place_revisions r ON r.id=m.place_revision_id WHERE r.change_request_id=request_id
    UNION SELECT q.source_id FROM public.price_quotes q JOIN public.place_revisions r ON r.id=q.place_revision_id WHERE r.change_request_id=request_id)
    ORDER BY s.id FOR UPDATE;
  IF EXISTS(SELECT 1 FROM public.place_revisions r JOIN public.places p ON p.id=r.place_id WHERE r.change_request_id=request_id AND p.head_version<>r.base_head_version) OR
     EXISTS(SELECT 1 FROM public.category_revisions r JOIN public.categories c ON c.id=r.category_id WHERE r.change_request_id=request_id AND c.head_version<>r.base_head_version) THEN RAISE EXCEPTION 'stale_public_base'; END IF;
  IF EXISTS(SELECT 1 FROM public.place_revisions r LEFT JOIN public.place_revision_payloads p ON p.id=r.id
      LEFT JOIN public.place_public_ids i ON i.place_id=r.place_id WHERE r.change_request_id=request_id AND (r.redacted_at IS NOT NULL OR p.id IS NULL OR i.place_id IS NULL)) OR
     EXISTS(SELECT 1 FROM public.category_revisions r LEFT JOIN public.category_revision_payloads p ON p.id=r.id
      LEFT JOIN public.category_public_ids i ON i.category_id=r.category_id WHERE r.change_request_id=request_id AND (r.redacted_at IS NOT NULL OR p.id IS NULL OR i.category_id IS NULL)) OR
     EXISTS(SELECT 1 FROM public.removal_targets t WHERE
      (t.resource_kind='place' AND EXISTS(SELECT 1 FROM public.place_revisions r WHERE r.change_request_id=request_id AND r.place_id=t.resource_id
        AND (t.field_code='public_id' OR (t.field_code='all_content' AND t.revision_id=r.id)))) OR
      (t.resource_kind='category' AND EXISTS(SELECT 1 FROM public.category_revisions r WHERE r.change_request_id=request_id AND r.category_id=t.resource_id))) THEN RAISE EXCEPTION 'blocked_request'; END IF;
  IF EXISTS(SELECT 1 FROM public.place_revisions r JOIN public.places p ON p.id=r.place_id WHERE r.change_request_id=request_id AND r.action='withdraw' AND p.status<>'published') OR
     EXISTS(SELECT 1 FROM public.category_revisions r JOIN public.categories c ON c.id=r.category_id WHERE r.change_request_id=request_id AND r.action='withdraw' AND c.status<>'published') THEN RAISE EXCEPTION 'invalid_publication'; END IF;
  FOR member_row IN SELECT r.* FROM public.category_revisions r WHERE r.change_request_id=request_id AND r.action='upsert' LOOP
    IF NOT EXISTS(SELECT 1 FROM public.category_revision_payloads p JOIN public.category_translations t ON t.category_revision_id=p.id
       WHERE p.id=member_row.id AND t.locale='es' AND p.icon_key ~ '^[a-z][a-z0-9-]{0,63}$') THEN RAISE EXCEPTION 'invalid_publication'; END IF;
  END LOOP;
  -- Evaluate dependencies against the complete final set, including unchanged
  -- live places. A withdrawn category cannot strand an unaffected place.
  IF EXISTS(WITH final_places AS (
    SELECT p.id,coalesce(r.id,p.live_revision_id) AS revision_id,
      CASE WHEN r.action='upsert' THEN 'published' WHEN r.action='withdraw' THEN 'withdrawn' ELSE p.status END AS status
    FROM public.places p LEFT JOIN public.place_revisions r ON r.place_id=p.id AND r.change_request_id=request_id)
    SELECT 1 FROM final_places f JOIN public.place_revision_payloads p ON p.id=f.revision_id WHERE f.status='published' AND NOT EXISTS(
      SELECT 1 FROM public.categories c LEFT JOIN public.category_revisions proposed ON proposed.category_id=c.id AND proposed.change_request_id=request_id
      JOIN public.category_revisions head ON head.id=coalesce(proposed.id,c.live_revision_id)
      JOIN public.category_revision_payloads payload ON payload.id=head.id
      JOIN public.change_requests req ON req.id=head.change_request_id
      WHERE c.id=p.category_id AND head.redacted_at IS NULL AND
        (proposed.action='upsert' OR (proposed.id IS NULL AND c.status='published' AND req.state='approved')))) THEN RAISE EXCEPTION 'category_in_use'; END IF;
  FOR member_row IN SELECT r.* FROM public.place_revisions r WHERE r.change_request_id=request_id AND r.action='upsert' LOOP
    SELECT * INTO place_row FROM public.place_revision_payloads payload WHERE payload.id=member_row.id;
    IF place_row.verified_at IS NULL OR place_row.verified_at>clock_timestamp() OR place_row.source_checked_on IS NULL OR place_row.source_checked_on>current_date OR
      place_row.arrival_verified_at IS NULL OR place_row.arrival_verified_at>clock_timestamp() OR
      NOT tingo_review.in_province(place_row.latitude,place_row.longitude) OR NOT tingo_review.in_province(place_row.arrival_latitude,place_row.arrival_longitude) OR
      NOT EXISTS(SELECT 1 FROM public.place_translations t WHERE t.place_revision_id=member_row.id AND t.locale='es' AND t.description IS NOT NULL) OR
      (place_row.business_id IS NOT NULL AND (NOT EXISTS(SELECT 1 FROM public.business_payloads b WHERE b.business_id=place_row.business_id) OR
        (place_row.address IS NULL AND NOT EXISTS(SELECT 1 FROM public.place_translations t WHERE t.place_revision_id=member_row.id AND t.locale='es' AND t.access_text IS NOT NULL)))) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
    IF NOT EXISTS(SELECT 1 FROM public.place_media m JOIN public.media_asset_payloads a ON a.id=m.media_id
        WHERE m.place_revision_id=member_row.id AND m.is_primary AND a.width>=640 AND a.height>=360 AND greatest(a.width,a.height)<=1600) OR
      EXISTS(SELECT 1 FROM public.place_media m LEFT JOIN public.media_asset_payloads a ON a.id=m.media_id
        WHERE m.place_revision_id=member_row.id AND (a.id IS NULL OR a.rights_status<>'approved' OR a.rights_checked_at>clock_timestamp() OR
          (a.source_url IS NOT NULL AND NOT tingo_review.safe_url(a.source_url)) OR (a.license_url IS NOT NULL AND NOT tingo_review.safe_url(a.license_url)) OR
          NOT EXISTS(SELECT 1 FROM public.place_media_translations t WHERE t.place_revision_id=member_row.id AND t.media_id=m.media_id AND t.locale='es'))) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
    IF NOT EXISTS(SELECT 1 FROM public.place_sources s WHERE s.place_revision_id=member_row.id) OR
      EXISTS(SELECT 1 FROM public.place_sources s LEFT JOIN public.source_payloads source ON source.id=s.source_id WHERE s.place_revision_id=member_row.id AND
        (source.id IS NULL OR NOT tingo_review.safe_url(source.url) OR s.checked_on IS NULL OR s.checked_on>current_date)) OR
      EXISTS(SELECT 1 FROM public.price_quotes q WHERE q.place_revision_id=member_row.id AND q.price_kind IN ('exact','from','range') AND
        (q.checked_on IS NULL OR q.checked_on>current_date OR NOT EXISTS(SELECT 1 FROM public.place_sources s WHERE s.place_revision_id=member_row.id AND s.source_id=q.source_id))) OR
      EXISTS(SELECT 1 FROM public.price_quotes q WHERE q.place_revision_id=member_row.id AND NOT EXISTS(SELECT 1 FROM public.price_quote_translations t WHERE t.place_revision_id=member_row.id AND t.quote_id=q.id AND t.locale='es')) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
    IF EXISTS(SELECT 1 FROM public.price_items i WHERE i.place_revision_id=member_row.id AND
        (NOT EXISTS(SELECT 1 FROM public.price_item_translations t WHERE t.place_revision_id=member_row.id AND t.item_id=i.id AND t.locale='es') OR
         (i.kind<>'other' AND NOT ((place_row.kind='lodging' AND i.kind='room') OR (place_row.kind='restaurant' AND i.kind='dish') OR (place_row.kind='attraction' AND i.kind='admission'))))) OR
      EXISTS(SELECT 1 FROM public.place_features f WHERE f.place_revision_id=member_row.id AND NOT EXISTS(SELECT 1 FROM public.place_feature_translations t WHERE t.place_revision_id=member_row.id AND t.feature_id=f.id AND t.locale='es')) OR
      EXISTS(SELECT 1 FROM public.lodging_details l WHERE l.place_revision_id=member_row.id AND (place_row.kind<>'lodging' OR (l.booking_url IS NOT NULL AND NOT tingo_review.safe_url(l.booking_url)))) OR
      EXISTS(SELECT 1 FROM public.menu_sections m WHERE m.place_revision_id=member_row.id AND (place_row.kind<>'restaurant' OR NOT EXISTS(SELECT 1 FROM public.menu_section_translations t WHERE t.place_revision_id=member_row.id AND t.section_id=m.id AND t.locale='es'))) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
    IF place_row.kind='lodging' AND (NOT EXISTS(SELECT 1 FROM public.price_items i WHERE i.place_revision_id=member_row.id AND i.kind='room') OR
      EXISTS(SELECT 1 FROM public.price_items i WHERE i.place_revision_id=member_row.id AND i.kind='room' AND NOT EXISTS(SELECT 1 FROM public.price_quotes q
        WHERE q.place_revision_id=member_row.id AND q.item_id=i.id AND q.price_kind IN ('exact','from','range') AND q.charging_unit IN ('night','room_night')))) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
    IF place_row.kind='restaurant' AND (NOT EXISTS(SELECT 1 FROM public.price_items i WHERE i.place_revision_id=member_row.id AND i.kind='dish' AND i.is_featured) OR
      EXISTS(SELECT 1 FROM public.price_items i WHERE i.place_revision_id=member_row.id AND i.kind='dish' AND
        (NOT EXISTS(SELECT 1 FROM public.price_quotes q WHERE q.place_revision_id=member_row.id AND q.item_id=i.id AND q.price_kind IN ('exact','from','range') AND q.charging_unit='dish') OR
         NOT EXISTS(SELECT 1 FROM public.price_item_translations t WHERE t.place_revision_id=member_row.id AND t.item_id=i.id AND t.locale='es' AND t.features_text IS NOT NULL)))) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
    IF place_row.kind='attraction' AND (place_row.admission_mode IS NULL OR place_row.admission_mode='unknown' OR
      (place_row.admission_mode='paid' AND NOT EXISTS(SELECT 1 FROM public.price_items i JOIN public.price_quotes q ON q.place_revision_id=i.place_revision_id AND q.item_id=i.id
        WHERE i.place_revision_id=member_row.id AND i.kind='admission' AND q.price_kind IN ('exact','from','range') AND q.charging_unit IN ('person','visit')))) THEN RAISE EXCEPTION 'invalid_publication'; END IF;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION tingo_review.prepare_place_removal(operation uuid, request_id uuid, reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE scope jsonb; actor uuid; existing record;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);
  PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  IF operation IS NULL OR reason IS NULL OR reason NOT IN ('owner_request','privacy','rights','editorial') THEN RAISE EXCEPTION 'invalid_input'; END IF;
  SELECT p.*,o.reason_code INTO existing FROM tingo_review.place_removal_plans p JOIN public.removal_operations o ON o.id=p.operation_id WHERE p.operation_id=operation;
  IF FOUND THEN
    IF existing.request_id<>request_id OR existing.reason_code<>reason THEN RAISE EXCEPTION 'conflict'; END IF;
    RETURN jsonb_build_object('id',operation,'placeId',existing.place_id,'prepared',true);
  END IF;
  scope:=tingo_review.place_removal_scope(request_id);
  IF EXISTS(SELECT 1 FROM public.removal_targets WHERE resource_kind='place' AND field_code='public_id' AND resource_id=(scope->>'placeId')::uuid) THEN RAISE EXCEPTION 'conflict'; END IF;
  SELECT decided_by INTO actor FROM public.change_requests WHERE id=request_id;
  INSERT INTO public.removal_operations(id,actor_id,reason_code) VALUES(operation,actor,reason);
  INSERT INTO tingo_review.place_removal_plans(operation_id,request_id,place_id,head_version)
    VALUES(operation,request_id,(scope->>'placeId')::uuid,(scope->>'headVersion')::bigint);
  INSERT INTO public.removal_targets(operation_id,resource_kind,resource_id,revision_id,field_code)
    SELECT operation,t."resourceKind",t."resourceId",t."revisionId",t."fieldCode" FROM jsonb_to_recordset(scope->'targets')
      AS t("resourceKind" text,"resourceId" uuid,"revisionId" uuid,"fieldCode" text);
  PERFORM tingo_review.validate_removal_scope(operation);
  UPDATE public.change_requests q SET blocked_by_removal_id=operation WHERE q.state IN ('draft','submitted') AND
    EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND t.resource_kind='request' AND t.resource_id=q.id);
  RETURN jsonb_build_object('id',operation,'placeId',scope->>'placeId','prepared',true);
END $$;

CREATE OR REPLACE FUNCTION tingo_review.removal_target_absent(target public.removal_targets) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT CASE
    WHEN ($1).resource_kind='place' AND ($1).field_code='public_id' THEN
      NOT EXISTS(SELECT 1 FROM public.place_public_ids WHERE place_id=($1).resource_id)
    WHEN ($1).resource_kind='category' AND ($1).field_code='public_id' THEN
      NOT EXISTS(SELECT 1 FROM public.category_public_ids WHERE category_id=($1).resource_id)
    WHEN ($1).resource_kind='place' AND ($1).field_code='all_content' THEN
      NOT EXISTS(SELECT 1 FROM public.place_revision_payloads WHERE id=($1).revision_id) AND
      NOT EXISTS(SELECT 1 FROM public.place_revisions WHERE id=($1).revision_id AND
        (place_id<>($1).resource_id OR redacted_at IS NULL OR (removal_operation_id<>($1).operation_id AND NOT EXISTS(
          SELECT 1 FROM public.removal_targets prior WHERE prior.operation_id=removal_operation_id
            AND prior.resource_kind='place' AND prior.resource_id=($1).resource_id
            AND prior.revision_id=($1).revision_id AND prior.field_code='all_content'))))
    WHEN ($1).resource_kind='category' AND ($1).field_code='all_content' THEN
      NOT EXISTS(SELECT 1 FROM public.category_revision_payloads WHERE id=($1).revision_id) AND
      NOT EXISTS(SELECT 1 FROM public.category_revisions WHERE id=($1).revision_id AND
        (category_id<>($1).resource_id OR redacted_at IS NULL OR removal_operation_id<>($1).operation_id))
    WHEN ($1).resource_kind='business' AND ($1).field_code IN ('all_content','name') THEN
      NOT EXISTS(SELECT 1 FROM public.business_payloads WHERE business_id=($1).resource_id)
    WHEN ($1).resource_kind='media' AND ($1).field_code='all_content' THEN
      NOT EXISTS(SELECT 1 FROM public.media_asset_payloads WHERE id=($1).resource_id) AND
      NOT EXISTS(SELECT 1 FROM tingo_review.media_uploads WHERE media_id=($1).resource_id)
    WHEN ($1).resource_kind='source' AND ($1).field_code='all_content' THEN
      NOT EXISTS(SELECT 1 FROM public.source_payloads WHERE id=($1).resource_id)
    WHEN ($1).resource_kind='request' AND ($1).field_code='review_note' THEN
      NOT EXISTS(SELECT 1 FROM public.request_review_notes WHERE change_request_id=($1).resource_id)
    ELSE false END
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tingo_review FROM PUBLIC;
REVOKE ALL ON TABLE tingo_review.resource_removal_plans FROM PUBLIC;

ALTER TABLE tingo_review.resource_removal_plans DROP CONSTRAINT resource_removal_plans_resource_kind_check;
ALTER TABLE tingo_review.resource_removal_plans ADD CHECK(resource_kind IN ('media','source','business','category','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text'));

ALTER TABLE public.removal_targets DROP CONSTRAINT removal_targets_field_code_check;
ALTER TABLE public.removal_targets ADD CHECK(field_code IN ('all_content','name','contact','price','menu','media','source','public_id','review_note','scalar_scope','coverage_revision'));

-- Scalar values are read transiently; neither values nor hashes enter the ledger.
CREATE FUNCTION tingo_review.removal_scalar_value(revision uuid, selector text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT CASE WHEN selector='address' THEN (SELECT address FROM public.place_revision_payloads WHERE id=revision)
    WHEN selector ~ '^(es|en)\.(name|description|visit_notes|access_text|hours_text|admission_text)$' THEN
      (SELECT to_jsonb(t)->>split_part(selector,'.',2) FROM public.place_translations t
        WHERE t.place_revision_id=revision AND t.locale=split_part(selector,'.',1)) END
$$;

CREATE OR REPLACE FUNCTION tingo_review.resource_removal_revisions(target_kind text, target_resource uuid)
RETURNS TABLE(revision_id uuid, place_id uuid, request_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT r.id,r.place_id,r.change_request_id FROM public.place_revisions r
  JOIN public.place_revision_payloads p ON p.id=r.id
  WHERE (target_kind='business' AND p.business_id=target_resource)
    OR (target_kind='category' AND p.category_id=target_resource)
    OR (target_kind='media' AND EXISTS(SELECT 1 FROM public.place_media m WHERE m.place_revision_id=r.id AND m.media_id=target_resource))
    OR (target_kind='source' AND (EXISTS(SELECT 1 FROM public.place_sources s WHERE s.place_revision_id=r.id AND s.source_id=target_resource)
      OR EXISTS(SELECT 1 FROM public.price_quotes q WHERE q.place_revision_id=r.id AND q.source_id=target_resource)))
    OR (target_kind IN ('address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text') AND r.place_id=(SELECT place_id FROM public.place_revisions WHERE id=target_resource)
      AND tingo_review.removal_scalar_value(r.id,target_kind)=tingo_review.removal_scalar_value(target_resource,target_kind))
$$;

CREATE OR REPLACE FUNCTION tingo_review.resource_removal_scope(review_request uuid, target_kind text, target_resource uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
  IF target_kind IS NULL OR target_kind NOT IN ('media','source','business','category','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text') OR target_resource IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.change_requests q JOIN public.accounts a ON a.id=q.decided_by
    WHERE q.id=review_request AND q.state='approved' AND a.status='active' AND a.role_code='administrator'
      AND NOT a.password_change_required) THEN RAISE EXCEPTION 'reviewed_replacement_required'; END IF;
  IF target_kind='category' AND NOT EXISTS(SELECT 1 FROM public.categories c
    JOIN public.category_revisions r ON r.id=c.live_revision_id WHERE c.id=target_resource
      AND c.status='withdrawn' AND r.action='withdraw' AND r.change_request_id=review_request AND r.redacted_at IS NULL) THEN
    RAISE EXCEPTION 'reviewed_category_withdrawal_required';
  END IF;
  -- All affected identities must have their current head in the reviewed group.
  -- Historical/draft copies are derived in SQL, never supplied by the operator.
  IF (target_kind<>'category' AND NOT EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource))) OR
    EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) old
      JOIN public.places p ON p.id=old.place_id JOIN public.place_revisions live ON live.id=p.live_revision_id
      WHERE live.change_request_id<>review_request OR live.redacted_at IS NOT NULL
        OR p.status NOT IN ('published','withdrawn')
        OR (p.status='withdrawn' AND live.action<>'withdraw')
        OR (p.status='published' AND (live.action<>'upsert' OR EXISTS(
          SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) used WHERE used.revision_id=live.id)))) OR
    EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) old
      JOIN public.places p ON p.id=old.place_id WHERE p.live_revision_id IS NULL) THEN
    RAISE EXCEPTION 'reviewed_replacement_required';
  END IF;
  WITH revisions AS (SELECT * FROM tingo_review.resource_removal_revisions(target_kind,target_resource)),
  requests AS (SELECT request_id AS id FROM revisions UNION
    SELECT change_request_id FROM public.category_revisions WHERE target_kind='category' AND category_id=target_resource UNION
    SELECT change_request_id FROM public.business_ownership_revisions WHERE target_kind='business' AND business_id=target_resource),
  targets AS (
    SELECT 'place'::text AS kind,place_id AS resource,revision_id AS revision,'all_content'::text AS field FROM revisions
    UNION SELECT target_kind,target_resource,target_resource,'all_content' WHERE target_kind IN ('media','source','business')
    UNION SELECT 'category',target_resource,id,'all_content' FROM public.category_revisions WHERE target_kind='category' AND category_id=target_resource
    UNION SELECT 'category',target_resource,target_resource,'public_id' WHERE target_kind='category'
    UNION SELECT 'place',p.id,p.live_revision_id,'scalar_scope' FROM public.places p
      JOIN public.place_revisions seed ON seed.place_id=p.id WHERE seed.id=target_resource AND target_kind IN ('address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text')
    UNION SELECT 'place',r.place_id,r.id,'coverage_revision' FROM public.place_revisions r
      JOIN public.place_revisions seed ON seed.place_id=r.place_id WHERE seed.id=target_resource AND target_kind IN ('address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text')
      AND NOT EXISTS(SELECT 1 FROM revisions erased WHERE erased.revision_id=r.id)
    UNION SELECT 'request',id,id,'review_note' FROM requests
  ) SELECT jsonb_build_object('resourceKind',target_kind,'resourceId',target_resource,'targets',jsonb_agg(jsonb_build_object(
    'resourceKind',t.kind,'resourceId',t.resource,'revisionId',t.revision,'fieldCode',t.field)
    ORDER BY t.kind,t.resource,t.revision,t.field)) INTO result FROM targets t;
  RETURN result;
END $$;

CREATE OR REPLACE FUNCTION tingo_review.guard_removed_resource() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE resource uuid; kind text;
BEGIN
  CASE TG_TABLE_NAME
    WHEN 'place_revision_payloads' THEN resource:=NEW.place_id;kind:='place';
    WHEN 'category_revision_payloads' THEN SELECT category_id INTO resource FROM public.category_revisions WHERE id=NEW.id;kind:='category';
    WHEN 'place_public_ids' THEN resource:=NEW.place_id;kind:='place';
    WHEN 'category_public_ids' THEN resource:=NEW.category_id;kind:='category';
    WHEN 'business_payloads' THEN resource:=NEW.business_id;kind:='business';
    WHEN 'media_asset_payloads' THEN resource:=NEW.id;kind:='media';
    WHEN 'media_uploads' THEN resource:=NEW.media_id;kind:='media';
    WHEN 'source_payloads' THEN resource:=NEW.id;kind:='source';
    WHEN 'place_media' THEN resource:=NEW.media_id;kind:='media';
    WHEN 'place_sources' THEN resource:=NEW.source_id;kind:='source';
    WHEN 'price_quotes' THEN resource:=NEW.source_id;kind:='source';
    WHEN 'request_review_notes' THEN resource:=NEW.change_request_id;kind:='request';
  END CASE;
  IF EXISTS(SELECT 1 FROM public.removal_targets WHERE resource_kind=kind AND resource_id=resource
    AND (kind<>'place' OR field_code='public_id' OR (TG_TABLE_NAME='place_revision_payloads' AND field_code='all_content' AND revision_id=(to_jsonb(NEW)->>'id')::uuid))) THEN
    RAISE EXCEPTION 'Removed resource cannot receive content' USING ERRCODE='23514';
  END IF;
  IF TG_TABLE_NAME='place_revision_payloads' THEN
    IF EXISTS(SELECT 1 FROM public.removal_targets WHERE (resource_kind='business' AND resource_id=NEW.business_id) OR (resource_kind='category' AND resource_id=NEW.category_id)) THEN
      RAISE EXCEPTION 'Removed resource cannot receive content' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;


-- Unknown older draft identities cannot be trusted merely because their current
-- versions disappeared before preparation. Retain opaque coverage, not values.
CREATE FUNCTION tingo_review.scalar_removal_coverage_valid(operation uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT NOT EXISTS(SELECT 1 FROM public.removal_targets scope
    LEFT JOIN public.place_revisions anchor ON anchor.id=scope.revision_id
    JOIN public.place_revisions r ON r.place_id=scope.resource_id
    JOIN public.place_revision_payloads p ON p.id=r.id
    WHERE scope.operation_id=operation AND scope.resource_kind='place' AND scope.field_code='scalar_scope'
      AND ((anchor.id IS NOT NULL AND anchor.place_id<>scope.resource_id) OR
        ((anchor.id IS NULL OR r.base_head_version<=anchor.base_head_version)
          AND NOT EXISTS(SELECT 1 FROM public.removal_targets covered
            WHERE covered.operation_id=operation AND covered.resource_kind='place'
              AND covered.resource_id=r.place_id AND covered.revision_id=r.id
              AND covered.field_code IN ('all_content','coverage_revision')))))
$$;


CREATE OR REPLACE FUNCTION tingo_review.validate_removal_scope(operation uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  IF NOT tingo_review.scalar_removal_coverage_valid(operation) THEN RAISE EXCEPTION 'removal_plan_required'; END IF;
  -- Resource erasure requires every exact referencing revision in coverage.
  IF EXISTS(SELECT 1 FROM public.removal_targets t
    CROSS JOIN LATERAL tingo_review.resource_removal_revisions(t.resource_kind,t.resource_id) r
    WHERE t.operation_id=operation AND t.resource_kind IN ('media','source','business')
      AND NOT EXISTS(SELECT 1 FROM public.removal_targets p WHERE p.operation_id=operation
        AND p.resource_kind='place' AND p.field_code='all_content' AND p.resource_id=r.place_id AND p.revision_id=r.revision_id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.media_asset_payloads a ON a.id=t.resource_id
      JOIN public.media_asset_payloads other ON other.storage_key=a.storage_key AND other.id<>a.id
      WHERE t.operation_id=operation AND t.resource_kind='media' AND NOT EXISTS(
        SELECT 1 FROM public.removal_targets covered WHERE covered.operation_id=operation
          AND covered.resource_kind='media' AND covered.resource_id=other.id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.place_revision_payloads p ON p.category_id=t.resource_id
      WHERE t.operation_id=operation AND t.resource_kind='category' AND NOT EXISTS(
        SELECT 1 FROM public.removal_targets covered WHERE covered.operation_id=operation
          AND covered.resource_kind='place' AND covered.field_code='all_content' AND covered.revision_id=p.id)) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.place_revisions r ON r.place_id=t.resource_id
      WHERE t.operation_id=operation AND t.resource_kind='place' AND t.field_code='public_id' AND NOT EXISTS(
        SELECT 1 FROM public.removal_targets covered WHERE covered.operation_id=operation
          AND covered.resource_kind='place' AND covered.revision_id=r.id AND covered.field_code='all_content')) OR
    EXISTS(SELECT 1 FROM public.removal_targets t JOIN public.place_revisions r ON r.id=t.revision_id
      WHERE t.operation_id=operation AND t.resource_kind='place' AND t.field_code='all_content' AND
        (r.place_id<>t.resource_id OR (r.redacted_at IS NOT NULL AND r.removal_operation_id<>operation AND NOT EXISTS(
          SELECT 1 FROM public.removal_targets prior WHERE prior.operation_id=r.removal_operation_id
            AND prior.resource_kind='place' AND prior.resource_id=r.place_id AND prior.revision_id=r.id AND prior.field_code='all_content')))) THEN
    RAISE EXCEPTION 'removal_plan_required';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION tingo_review.prepare_resource_removal(operation uuid, review_request uuid, reason text, kind text, resource uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE scope jsonb; existing record;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);
  PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  IF operation IS NULL OR reason IS NULL OR reason NOT IN ('owner_request','privacy','rights','editorial') THEN RAISE EXCEPTION 'invalid_input'; END IF;
  SELECT p.*,o.reason_code INTO existing FROM tingo_review.resource_removal_plans p
    JOIN public.removal_operations o ON o.id=p.operation_id WHERE p.operation_id=operation;
  IF FOUND THEN
    IF existing.request_id IS DISTINCT FROM review_request OR existing.reason_code IS DISTINCT FROM reason OR
      existing.resource_kind IS DISTINCT FROM kind OR existing.resource_id IS DISTINCT FROM resource THEN RAISE EXCEPTION 'conflict'; END IF;
    RETURN jsonb_build_object('id',operation,'prepared',true);
  END IF;
  scope:=tingo_review.resource_removal_scope(review_request,kind,resource);
  IF jsonb_array_length(scope->'targets')+(SELECT count(*) FROM public.removal_targets)>100000 OR
    (SELECT count(*) FROM public.removal_operations)>=10000 THEN RAISE EXCEPTION 'removal_scope_limit'; END IF;
  -- Never assign a second redaction owner to the same revision/resource.
  IF EXISTS(SELECT 1 FROM public.removal_targets old JOIN jsonb_to_recordset(scope->'targets')
    AS t("resourceKind" text,"resourceId" uuid,"revisionId" uuid,"fieldCode" text)
    ON old.resource_kind=t."resourceKind" AND old.resource_id=t."resourceId" AND old.revision_id=t."revisionId"
      AND old.field_code=t."fieldCode" WHERE old.resource_kind<>'request' AND old.field_code NOT IN ('scalar_scope','coverage_revision')) THEN RAISE EXCEPTION 'conflict'; END IF;
  INSERT INTO public.removal_operations(id,actor_id,reason_code)
    SELECT operation,decided_by,reason FROM public.change_requests WHERE id=review_request;
  INSERT INTO tingo_review.resource_removal_plans(operation_id,request_id,resource_kind,resource_id)
    VALUES(operation,review_request,kind,resource);
  INSERT INTO public.removal_targets(operation_id,resource_kind,resource_id,revision_id,field_code)
    SELECT operation,t."resourceKind",t."resourceId",t."revisionId",t."fieldCode" FROM jsonb_to_recordset(scope->'targets')
      AS t("resourceKind" text,"resourceId" uuid,"revisionId" uuid,"fieldCode" text);
  PERFORM tingo_review.validate_removal_scope(operation);
  UPDATE public.change_requests q SET blocked_by_removal_id=coalesce(blocked_by_removal_id,operation)
    WHERE q.state IN ('draft','submitted') AND EXISTS(SELECT 1 FROM public.removal_targets t
      WHERE t.operation_id=operation AND t.resource_kind='request' AND t.resource_id=q.id);
  RETURN jsonb_build_object('id',operation,'prepared',true);
END $$;

CREATE OR REPLACE FUNCTION tingo_review.removal_target_absent(target public.removal_targets) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT CASE
    WHEN ($1).resource_kind='place' AND ($1).field_code='scalar_scope' THEN
      tingo_review.scalar_removal_coverage_valid(($1).operation_id) AND
      NOT EXISTS(SELECT 1 FROM public.place_revisions WHERE id=($1).revision_id AND place_id<>($1).resource_id)
    WHEN ($1).resource_kind='place' AND ($1).field_code='coverage_revision' THEN
      NOT EXISTS(SELECT 1 FROM public.place_revisions WHERE id=($1).revision_id AND place_id<>($1).resource_id)
    WHEN ($1).resource_kind='place' AND ($1).field_code='public_id' THEN
      NOT EXISTS(SELECT 1 FROM public.place_public_ids WHERE place_id=($1).resource_id)
    WHEN ($1).resource_kind='category' AND ($1).field_code='public_id' THEN
      NOT EXISTS(SELECT 1 FROM public.category_public_ids WHERE category_id=($1).resource_id)
    WHEN ($1).resource_kind='place' AND ($1).field_code='all_content' THEN
      NOT EXISTS(SELECT 1 FROM public.place_revision_payloads WHERE id=($1).revision_id) AND
      NOT EXISTS(SELECT 1 FROM public.place_revisions WHERE id=($1).revision_id AND
        (place_id<>($1).resource_id OR redacted_at IS NULL OR (removal_operation_id<>($1).operation_id AND NOT EXISTS(
          SELECT 1 FROM public.removal_targets prior WHERE prior.operation_id=removal_operation_id
            AND prior.resource_kind='place' AND prior.resource_id=($1).resource_id
            AND prior.revision_id=($1).revision_id AND prior.field_code='all_content'))))
    WHEN ($1).resource_kind='category' AND ($1).field_code='all_content' THEN
      NOT EXISTS(SELECT 1 FROM public.category_revision_payloads WHERE id=($1).revision_id) AND
      NOT EXISTS(SELECT 1 FROM public.category_revisions WHERE id=($1).revision_id AND
        (category_id<>($1).resource_id OR redacted_at IS NULL OR removal_operation_id<>($1).operation_id))
    WHEN ($1).resource_kind='business' AND ($1).field_code IN ('all_content','name') THEN
      NOT EXISTS(SELECT 1 FROM public.business_payloads WHERE business_id=($1).resource_id)
    WHEN ($1).resource_kind='media' AND ($1).field_code='all_content' THEN
      NOT EXISTS(SELECT 1 FROM public.media_asset_payloads WHERE id=($1).resource_id) AND
      NOT EXISTS(SELECT 1 FROM tingo_review.media_uploads WHERE media_id=($1).resource_id)
    WHEN ($1).resource_kind='source' AND ($1).field_code='all_content' THEN
      NOT EXISTS(SELECT 1 FROM public.source_payloads WHERE id=($1).resource_id)
    WHEN ($1).resource_kind='request' AND ($1).field_code='review_note' THEN
      NOT EXISTS(SELECT 1 FROM public.request_review_notes WHERE change_request_id=($1).resource_id)
    ELSE false END
$$;

CREATE OR REPLACE FUNCTION tingo_review.replay_removal_manifest(snapshot jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE entry jsonb; current jsonb; item jsonb; operation uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  IF NOT (SELECT maintenance AND restore_pending FROM tingo_review.removal_dataset WHERE singleton) THEN RAISE EXCEPTION 'maintenance_required'; END IF;
  IF (snapshot->>'datasetId')::uuid IS DISTINCT FROM (SELECT dataset_id FROM tingo_review.removal_dataset WHERE singleton) THEN RAISE EXCEPTION 'foreign_manifest'; END IF;
  current:=tingo_review.removal_manifest();
  FOR entry IN SELECT value FROM jsonb_array_elements(current->'operations') LOOP
    IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(snapshot->'operations') external WHERE external->>'id'=entry->>'id'
      AND external-'targets'=entry-'targets' AND (external->'targets') @> (entry->'targets')) THEN RAISE EXCEPTION 'unexported_removal'; END IF;
  END LOOP;
  FOR entry IN SELECT value FROM jsonb_array_elements(snapshot->'operations') LOOP
    operation:=(entry->>'id')::uuid;
    IF NOT EXISTS(SELECT 1 FROM public.accounts WHERE id=(entry->>'actorId')::uuid) THEN RAISE EXCEPTION 'restore_actor_required'; END IF;
    INSERT INTO public.removal_operations(id,actor_id,reason_code,created_at)
      VALUES(operation,(entry->>'actorId')::uuid,entry->>'reasonCode',(entry->>'createdAt')::timestamptz) ON CONFLICT(id) DO NOTHING;
    FOR item IN SELECT value FROM jsonb_array_elements(entry->'targets') LOOP
      IF NOT EXISTS(SELECT 1 FROM public.removal_targets WHERE operation_id=operation AND resource_kind=item->>'resourceKind'
        AND resource_id=(item->>'resourceId')::uuid AND revision_id=(item->>'revisionId')::uuid AND field_code=item->>'fieldCode') THEN
        INSERT INTO public.removal_targets(operation_id,resource_kind,resource_id,revision_id,field_code)
          VALUES(operation,item->>'resourceKind',(item->>'resourceId')::uuid,(item->>'revisionId')::uuid,item->>'fieldCode');
      END IF;
    END LOOP;
    IF EXISTS(SELECT 1 FROM public.removal_targets t WHERE t.operation_id=operation AND
      NOT ((t.resource_kind IN ('place','category') AND t.field_code IN ('all_content','public_id')) OR
        (t.resource_kind='place' AND t.field_code IN ('scalar_scope','coverage_revision')) OR
        (t.resource_kind IN ('business','media','source') AND t.field_code='all_content') OR (t.resource_kind='request' AND t.field_code='review_note'))) THEN RAISE EXCEPTION 'unsupported_replay_target'; END IF;
    PERFORM tingo_review.erase_removal_payloads(operation);
    IF EXISTS(SELECT 1 FROM public.audit_events WHERE id=operation AND (resource_type<>'removal' OR resource_id<>operation)) THEN RAISE EXCEPTION 'conflict'; END IF;
    INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,catalog_revision)
      SELECT operation,(entry->>'actorId')::uuid,'content.redact','removal',operation,revision FROM public.catalog_state WHERE singleton ON CONFLICT(id) DO NOTHING;
  END LOOP;
  PERFORM tingo_review.acknowledge_removal_manifest(snapshot);
  UPDATE public.catalog_state SET revision=revision+1,updated_at=clock_timestamp() WHERE singleton;
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tingo_review FROM PUBLIC;

ALTER TABLE tingo_review.resource_removal_plans DROP CONSTRAINT resource_removal_plans_resource_kind_check;
ALTER TABLE tingo_review.resource_removal_plans ADD CHECK(resource_kind IN ('media','source','business','category','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text','contacts.phone','contacts.whatsapp'));

CREATE FUNCTION tingo_review.removal_snapshot_matches(candidate uuid, seed uuid, selector text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT CASE WHEN selector IN ('contacts.phone','contacts.whatsapp') THEN
    EXISTS(SELECT 1 FROM public.place_contacts original JOIN public.place_contacts copied
      ON copied.number=original.number
      WHERE original.place_revision_id=seed AND original.channel=split_part(selector,'.',2)
        AND copied.place_revision_id=candidate)
    ELSE coalesce(tingo_review.removal_scalar_value(candidate,selector)=tingo_review.removal_scalar_value(seed,selector),false) END
$$;

CREATE OR REPLACE FUNCTION tingo_review.resource_removal_revisions(target_kind text, target_resource uuid)
RETURNS TABLE(revision_id uuid, place_id uuid, request_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT r.id,r.place_id,r.change_request_id FROM public.place_revisions r
  JOIN public.place_revision_payloads p ON p.id=r.id
  WHERE (target_kind='business' AND p.business_id=target_resource)
    OR (target_kind='category' AND p.category_id=target_resource)
    OR (target_kind='media' AND EXISTS(SELECT 1 FROM public.place_media m WHERE m.place_revision_id=r.id AND m.media_id=target_resource))
    OR (target_kind='source' AND (EXISTS(SELECT 1 FROM public.place_sources s WHERE s.place_revision_id=r.id AND s.source_id=target_resource)
      OR EXISTS(SELECT 1 FROM public.price_quotes q WHERE q.place_revision_id=r.id AND q.source_id=target_resource)))
    OR (target_kind IN ('contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text') AND r.place_id=(SELECT place_id FROM public.place_revisions WHERE id=target_resource)
      AND tingo_review.removal_snapshot_matches(r.id,target_resource,target_kind))
$$;

CREATE OR REPLACE FUNCTION tingo_review.resource_removal_scope(review_request uuid, target_kind text, target_resource uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
  IF target_kind IS NULL OR target_kind NOT IN ('media','source','business','category','contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text') OR target_resource IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.change_requests q JOIN public.accounts a ON a.id=q.decided_by
    WHERE q.id=review_request AND q.state='approved' AND a.status='active' AND a.role_code='administrator'
      AND NOT a.password_change_required) THEN RAISE EXCEPTION 'reviewed_replacement_required'; END IF;
  IF target_kind='category' AND NOT EXISTS(SELECT 1 FROM public.categories c
    JOIN public.category_revisions r ON r.id=c.live_revision_id WHERE c.id=target_resource
      AND c.status='withdrawn' AND r.action='withdraw' AND r.change_request_id=review_request AND r.redacted_at IS NULL) THEN
    RAISE EXCEPTION 'reviewed_category_withdrawal_required';
  END IF;
  -- All affected identities must have their current head in the reviewed group.
  -- Historical/draft copies are derived in SQL, never supplied by the operator.
  IF (target_kind<>'category' AND NOT EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource))) OR
    EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) old
      JOIN public.places p ON p.id=old.place_id JOIN public.place_revisions live ON live.id=p.live_revision_id
      WHERE live.change_request_id<>review_request OR live.redacted_at IS NOT NULL
        OR p.status NOT IN ('published','withdrawn')
        OR (p.status='withdrawn' AND live.action<>'withdraw')
        OR (p.status='published' AND (live.action<>'upsert' OR EXISTS(
          SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) used WHERE used.revision_id=live.id)))) OR
    EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) old
      JOIN public.places p ON p.id=old.place_id WHERE p.live_revision_id IS NULL) THEN
    RAISE EXCEPTION 'reviewed_replacement_required';
  END IF;
  WITH revisions AS (SELECT * FROM tingo_review.resource_removal_revisions(target_kind,target_resource)),
  requests AS (SELECT request_id AS id FROM revisions UNION
    SELECT change_request_id FROM public.category_revisions WHERE target_kind='category' AND category_id=target_resource UNION
    SELECT change_request_id FROM public.business_ownership_revisions WHERE target_kind='business' AND business_id=target_resource),
  targets AS (
    SELECT 'place'::text AS kind,place_id AS resource,revision_id AS revision,'all_content'::text AS field FROM revisions
    UNION SELECT target_kind,target_resource,target_resource,'all_content' WHERE target_kind IN ('media','source','business')
    UNION SELECT 'category',target_resource,id,'all_content' FROM public.category_revisions WHERE target_kind='category' AND category_id=target_resource
    UNION SELECT 'category',target_resource,target_resource,'public_id' WHERE target_kind='category'
    UNION SELECT 'place',p.id,p.live_revision_id,'scalar_scope' FROM public.places p
      JOIN public.place_revisions seed ON seed.place_id=p.id WHERE seed.id=target_resource AND target_kind IN ('contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text')
    UNION SELECT 'place',r.place_id,r.id,'coverage_revision' FROM public.place_revisions r
      JOIN public.place_revisions seed ON seed.place_id=r.place_id WHERE seed.id=target_resource AND target_kind IN ('contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text')
      AND NOT EXISTS(SELECT 1 FROM revisions erased WHERE erased.revision_id=r.id)
    UNION SELECT 'request',id,id,'review_note' FROM requests
  ) SELECT jsonb_build_object('resourceKind',target_kind,'resourceId',target_resource,'targets',jsonb_agg(jsonb_build_object(
    'resourceKind',t.kind,'resourceId',t.resource,'revisionId',t.revision,'fieldCode',t.field)
    ORDER BY t.kind,t.resource,t.revision,t.field)) INTO result FROM targets t;
  RETURN result;
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tingo_review FROM PUBLIC;

ALTER TABLE tingo_review.resource_removal_plans DROP CONSTRAINT resource_removal_plans_resource_kind_check;
ALTER TABLE tingo_review.resource_removal_plans ADD CHECK(resource_kind IN ('media','source','business','category','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text','contacts.phone','contacts.whatsapp','prices.PEN','prices.USD'));

CREATE OR REPLACE FUNCTION tingo_review.removal_snapshot_matches(candidate uuid, seed uuid, selector text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT CASE WHEN selector IN ('contacts.phone','contacts.whatsapp') THEN
    EXISTS(SELECT 1 FROM public.place_contacts original JOIN public.place_contacts copied
      ON copied.number=original.number
      WHERE original.place_revision_id=seed AND original.channel=split_part(selector,'.',2)
        AND copied.place_revision_id=candidate)
    WHEN selector IN ('prices.PEN','prices.USD') THEN
      EXISTS(SELECT 1 FROM public.price_quotes original JOIN public.price_quotes copied
        ON copied.currency_code=original.currency_code AND copied.charging_unit=original.charging_unit
          AND (copied.amount_min=original.amount_min OR copied.amount_min=original.amount_max
            OR copied.amount_max=original.amount_min OR copied.amount_max=original.amount_max)
        WHERE original.place_revision_id=seed AND original.currency_code=split_part(selector,'.',2)
          AND copied.place_revision_id=candidate)
    ELSE coalesce(tingo_review.removal_scalar_value(candidate,selector)=tingo_review.removal_scalar_value(seed,selector),false) END
$$;

CREATE OR REPLACE FUNCTION tingo_review.resource_removal_revisions(target_kind text, target_resource uuid)
RETURNS TABLE(revision_id uuid, place_id uuid, request_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT r.id,r.place_id,r.change_request_id FROM public.place_revisions r
  JOIN public.place_revision_payloads p ON p.id=r.id
  WHERE (target_kind='business' AND p.business_id=target_resource)
    OR (target_kind='category' AND p.category_id=target_resource)
    OR (target_kind='media' AND EXISTS(SELECT 1 FROM public.place_media m WHERE m.place_revision_id=r.id AND m.media_id=target_resource))
    OR (target_kind='source' AND (EXISTS(SELECT 1 FROM public.place_sources s WHERE s.place_revision_id=r.id AND s.source_id=target_resource)
      OR EXISTS(SELECT 1 FROM public.price_quotes q WHERE q.place_revision_id=r.id AND q.source_id=target_resource)))
    OR (target_kind IN ('prices.PEN','prices.USD','contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text') AND r.place_id=(SELECT place_id FROM public.place_revisions WHERE id=target_resource)
      AND tingo_review.removal_snapshot_matches(r.id,target_resource,target_kind))
$$;

CREATE OR REPLACE FUNCTION tingo_review.resource_removal_scope(review_request uuid, target_kind text, target_resource uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
  IF target_kind IS NULL OR target_kind NOT IN ('media','source','business','category','prices.PEN','prices.USD','contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text') OR target_resource IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.change_requests q JOIN public.accounts a ON a.id=q.decided_by
    WHERE q.id=review_request AND q.state='approved' AND a.status='active' AND a.role_code='administrator'
      AND NOT a.password_change_required) THEN RAISE EXCEPTION 'reviewed_replacement_required'; END IF;
  IF target_kind='category' AND NOT EXISTS(SELECT 1 FROM public.categories c
    JOIN public.category_revisions r ON r.id=c.live_revision_id WHERE c.id=target_resource
      AND c.status='withdrawn' AND r.action='withdraw' AND r.change_request_id=review_request AND r.redacted_at IS NULL) THEN
    RAISE EXCEPTION 'reviewed_category_withdrawal_required';
  END IF;
  -- All affected identities must have their current head in the reviewed group.
  -- Historical/draft copies are derived in SQL, never supplied by the operator.
  IF (target_kind<>'category' AND NOT EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource))) OR
    EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) old
      JOIN public.places p ON p.id=old.place_id JOIN public.place_revisions live ON live.id=p.live_revision_id
      WHERE live.change_request_id<>review_request OR live.redacted_at IS NOT NULL
        OR p.status NOT IN ('published','withdrawn')
        OR (p.status='withdrawn' AND live.action<>'withdraw')
        OR (p.status='published' AND (live.action<>'upsert' OR EXISTS(
          SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) used WHERE used.revision_id=live.id)))) OR
    EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) old
      JOIN public.places p ON p.id=old.place_id WHERE p.live_revision_id IS NULL) THEN
    RAISE EXCEPTION 'reviewed_replacement_required';
  END IF;
  WITH revisions AS (SELECT * FROM tingo_review.resource_removal_revisions(target_kind,target_resource)),
  requests AS (SELECT request_id AS id FROM revisions UNION
    SELECT change_request_id FROM public.category_revisions WHERE target_kind='category' AND category_id=target_resource UNION
    SELECT change_request_id FROM public.business_ownership_revisions WHERE target_kind='business' AND business_id=target_resource),
  targets AS (
    SELECT 'place'::text AS kind,place_id AS resource,revision_id AS revision,'all_content'::text AS field FROM revisions
    UNION SELECT target_kind,target_resource,target_resource,'all_content' WHERE target_kind IN ('media','source','business')
    UNION SELECT 'category',target_resource,id,'all_content' FROM public.category_revisions WHERE target_kind='category' AND category_id=target_resource
    UNION SELECT 'category',target_resource,target_resource,'public_id' WHERE target_kind='category'
    UNION SELECT 'place',p.id,p.live_revision_id,'scalar_scope' FROM public.places p
      JOIN public.place_revisions seed ON seed.place_id=p.id WHERE seed.id=target_resource AND target_kind IN ('prices.PEN','prices.USD','contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text')
    UNION SELECT 'place',r.place_id,r.id,'coverage_revision' FROM public.place_revisions r
      JOIN public.place_revisions seed ON seed.place_id=r.place_id WHERE seed.id=target_resource AND target_kind IN ('prices.PEN','prices.USD','contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text')
      AND NOT EXISTS(SELECT 1 FROM revisions erased WHERE erased.revision_id=r.id)
    UNION SELECT 'request',id,id,'review_note' FROM requests
  ) SELECT jsonb_build_object('resourceKind',target_kind,'resourceId',target_resource,'targets',jsonb_agg(jsonb_build_object(
    'resourceKind',t.kind,'resourceId',t.resource,'revisionId',t.revision,'fieldCode',t.field)
    ORDER BY t.kind,t.resource,t.revision,t.field)) INTO result FROM targets t;
  RETURN result;
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tingo_review FROM PUBLIC;

ALTER TABLE tingo_review.resource_removal_plans DROP CONSTRAINT resource_removal_plans_resource_kind_check;
ALTER TABLE tingo_review.resource_removal_plans ADD CHECK(resource_kind IN ('media','source','business','category','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text','contacts.phone','contacts.whatsapp','prices.PEN','prices.USD','menu'));

CREATE FUNCTION tingo_review.removal_menu_text(revision uuid) RETURNS TABLE(locale text, content text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT t.locale,t.name FROM public.menu_section_translations t WHERE t.place_revision_id=revision
  UNION SELECT t.locale,v.content FROM public.price_item_translations t
    JOIN public.price_items i ON i.place_revision_id=t.place_revision_id AND i.id=t.item_id
    CROSS JOIN LATERAL (VALUES(t.name),(t.features_text)) v(content)
    WHERE t.place_revision_id=revision AND i.kind='dish' AND v.content IS NOT NULL
$$;

CREATE FUNCTION tingo_review.removal_menu_matches(candidate uuid, seed uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT EXISTS(SELECT 1 FROM public.menu_sections original JOIN public.menu_sections copied ON copied.id=original.id
      WHERE original.place_revision_id=seed AND copied.place_revision_id=candidate)
    OR EXISTS(SELECT 1 FROM public.price_items original JOIN public.price_items copied ON copied.id=original.id
      WHERE original.place_revision_id=seed AND original.kind='dish' AND copied.place_revision_id=candidate)
    OR EXISTS(SELECT 1 FROM public.price_quotes original JOIN public.price_items item
      ON item.place_revision_id=original.place_revision_id AND item.id=original.item_id AND item.kind='dish'
      JOIN public.price_quotes copied ON copied.id=original.id
      WHERE original.place_revision_id=seed AND copied.place_revision_id=candidate)
    OR EXISTS(SELECT 1 FROM tingo_review.removal_menu_text(seed) original
      JOIN tingo_review.removal_menu_text(candidate) copied ON copied.content=original.content)
$$;

CREATE OR REPLACE FUNCTION tingo_review.removal_snapshot_matches(candidate uuid, seed uuid, selector text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT CASE WHEN selector IN ('contacts.phone','contacts.whatsapp') THEN
    EXISTS(SELECT 1 FROM public.place_contacts original JOIN public.place_contacts copied
      ON copied.number=original.number
      WHERE original.place_revision_id=seed AND original.channel=split_part(selector,'.',2)
        AND copied.place_revision_id=candidate)
    WHEN selector IN ('prices.PEN','prices.USD') THEN
      EXISTS(SELECT 1 FROM public.price_quotes original JOIN public.price_quotes copied
        ON copied.currency_code=original.currency_code AND copied.charging_unit=original.charging_unit
          AND (copied.amount_min=original.amount_min OR copied.amount_min=original.amount_max
            OR copied.amount_max=original.amount_min OR copied.amount_max=original.amount_max)
        WHERE original.place_revision_id=seed AND original.currency_code=split_part(selector,'.',2)
          AND copied.place_revision_id=candidate)
    WHEN selector='menu' THEN tingo_review.removal_menu_matches(candidate,seed)
    ELSE coalesce(tingo_review.removal_scalar_value(candidate,selector)=tingo_review.removal_scalar_value(seed,selector),false) END
$$;

CREATE OR REPLACE FUNCTION tingo_review.resource_removal_revisions(target_kind text, target_resource uuid)
RETURNS TABLE(revision_id uuid, place_id uuid, request_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT r.id,r.place_id,r.change_request_id FROM public.place_revisions r
  JOIN public.place_revision_payloads p ON p.id=r.id
  WHERE (target_kind='business' AND p.business_id=target_resource)
    OR (target_kind='category' AND p.category_id=target_resource)
    OR (target_kind='media' AND EXISTS(SELECT 1 FROM public.place_media m WHERE m.place_revision_id=r.id AND m.media_id=target_resource))
    OR (target_kind='source' AND (EXISTS(SELECT 1 FROM public.place_sources s WHERE s.place_revision_id=r.id AND s.source_id=target_resource)
      OR EXISTS(SELECT 1 FROM public.price_quotes q WHERE q.place_revision_id=r.id AND q.source_id=target_resource)))
    OR (target_kind IN ('menu','prices.PEN','prices.USD','contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text') AND r.place_id=(SELECT place_id FROM public.place_revisions WHERE id=target_resource)
      AND tingo_review.removal_snapshot_matches(r.id,target_resource,target_kind))
$$;

CREATE OR REPLACE FUNCTION tingo_review.resource_removal_scope(review_request uuid, target_kind text, target_resource uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
  IF target_kind IS NULL OR target_kind NOT IN ('media','source','business','category','menu','prices.PEN','prices.USD','contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text') OR target_resource IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.change_requests q JOIN public.accounts a ON a.id=q.decided_by
    WHERE q.id=review_request AND q.state='approved' AND a.status='active' AND a.role_code='administrator'
      AND NOT a.password_change_required) THEN RAISE EXCEPTION 'reviewed_replacement_required'; END IF;
  IF target_kind='category' AND NOT EXISTS(SELECT 1 FROM public.categories c
    JOIN public.category_revisions r ON r.id=c.live_revision_id WHERE c.id=target_resource
      AND c.status='withdrawn' AND r.action='withdraw' AND r.change_request_id=review_request AND r.redacted_at IS NULL) THEN
    RAISE EXCEPTION 'reviewed_category_withdrawal_required';
  END IF;
  -- All affected identities must have their current head in the reviewed group.
  -- Historical/draft copies are derived in SQL, never supplied by the operator.
  IF (target_kind<>'category' AND NOT EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource))) OR
    EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) old
      JOIN public.places p ON p.id=old.place_id JOIN public.place_revisions live ON live.id=p.live_revision_id
      WHERE live.change_request_id<>review_request OR live.redacted_at IS NOT NULL
        OR p.status NOT IN ('published','withdrawn')
        OR (p.status='withdrawn' AND live.action<>'withdraw')
        OR (p.status='published' AND (live.action<>'upsert' OR EXISTS(
          SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) used WHERE used.revision_id=live.id)))) OR
    EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) old
      JOIN public.places p ON p.id=old.place_id WHERE p.live_revision_id IS NULL) THEN
    RAISE EXCEPTION 'reviewed_replacement_required';
  END IF;
  WITH revisions AS (SELECT * FROM tingo_review.resource_removal_revisions(target_kind,target_resource)),
  requests AS (SELECT request_id AS id FROM revisions UNION
    SELECT change_request_id FROM public.category_revisions WHERE target_kind='category' AND category_id=target_resource UNION
    SELECT change_request_id FROM public.business_ownership_revisions WHERE target_kind='business' AND business_id=target_resource),
  targets AS (
    SELECT 'place'::text AS kind,place_id AS resource,revision_id AS revision,'all_content'::text AS field FROM revisions
    UNION SELECT target_kind,target_resource,target_resource,'all_content' WHERE target_kind IN ('media','source','business')
    UNION SELECT 'category',target_resource,id,'all_content' FROM public.category_revisions WHERE target_kind='category' AND category_id=target_resource
    UNION SELECT 'category',target_resource,target_resource,'public_id' WHERE target_kind='category'
    UNION SELECT 'place',p.id,p.live_revision_id,'scalar_scope' FROM public.places p
      JOIN public.place_revisions seed ON seed.place_id=p.id WHERE seed.id=target_resource AND target_kind IN ('menu','prices.PEN','prices.USD','contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text')
    UNION SELECT 'place',r.place_id,r.id,'coverage_revision' FROM public.place_revisions r
      JOIN public.place_revisions seed ON seed.place_id=r.place_id WHERE seed.id=target_resource AND target_kind IN ('menu','prices.PEN','prices.USD','contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text')
      AND NOT EXISTS(SELECT 1 FROM revisions erased WHERE erased.revision_id=r.id)
    UNION SELECT 'request',id,id,'review_note' FROM requests
  ) SELECT jsonb_build_object('resourceKind',target_kind,'resourceId',target_resource,'targets',jsonb_agg(jsonb_build_object(
    'resourceKind',t.kind,'resourceId',t.resource,'revisionId',t.revision,'fieldCode',t.field)
    ORDER BY t.kind,t.resource,t.revision,t.field)) INTO result FROM targets t;
  RETURN result;
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tingo_review FROM PUBLIC;

CREATE FUNCTION tingo_review.is_literal_removal_selector(selector text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
  SELECT coalesce(char_length(selector)<=512 AND selector ~ '^(literal|literal-group):/([a-z][a-z0-9_]{0,63}|0|[1-9][0-9]{0,5})(/([a-z][a-z0-9_]{0,63}|0|[1-9][0-9]{0,5})){0,11}$',false)
$$;

CREATE FUNCTION tingo_review.removal_literal_source(revision uuid, selector text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  WITH selected AS (SELECT tingo_review.place_snapshot(revision) #>
    string_to_array(substr(split_part(selector,':',2),2),'/') AS value
    WHERE tingo_review.is_literal_removal_selector(selector))
  SELECT value #>> '{}' FROM selected WHERE jsonb_typeof(value)='string'
    AND char_length(value #>> '{}') BETWEEN 1 AND 10000
$$;

CREATE FUNCTION tingo_review.removal_literal_occurs(document jsonb, needle text) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE child jsonb;
BEGIN
  IF document IS NULL OR needle IS NULL OR needle='' THEN RETURN false; END IF;
  CASE jsonb_typeof(document)
    WHEN 'string' THEN RETURN strpos(document #>> '{}',needle)>0;
    WHEN 'object' THEN
      FOR child IN SELECT value FROM jsonb_each(document) LOOP
        IF tingo_review.removal_literal_occurs(child,needle) THEN RETURN true; END IF;
      END LOOP;
    WHEN 'array' THEN
      FOR child IN SELECT value FROM jsonb_array_elements(document) LOOP
        IF tingo_review.removal_literal_occurs(child,needle) THEN RETURN true; END IF;
      END LOOP;
    ELSE RETURN false;
  END CASE;
  RETURN false;
END $$;

ALTER TABLE tingo_review.resource_removal_plans DROP CONSTRAINT resource_removal_plans_resource_kind_check;
ALTER TABLE tingo_review.resource_removal_plans ADD CHECK(resource_kind IN ('media','source','business','category','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text','contacts.phone','contacts.whatsapp','prices.PEN','prices.USD','menu') OR tingo_review.is_literal_removal_selector(resource_kind));

CREATE OR REPLACE FUNCTION tingo_review.removal_snapshot_matches(candidate uuid, seed uuid, selector text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT CASE WHEN selector IN ('contacts.phone','contacts.whatsapp') THEN
    EXISTS(SELECT 1 FROM public.place_contacts original JOIN public.place_contacts copied
      ON copied.number=original.number
      WHERE original.place_revision_id=seed AND original.channel=split_part(selector,'.',2)
        AND copied.place_revision_id=candidate)
    WHEN selector IN ('prices.PEN','prices.USD') THEN
      EXISTS(SELECT 1 FROM public.price_quotes original JOIN public.price_quotes copied
        ON copied.currency_code=original.currency_code AND copied.charging_unit=original.charging_unit
          AND (copied.amount_min=original.amount_min OR copied.amount_min=original.amount_max
            OR copied.amount_max=original.amount_min OR copied.amount_max=original.amount_max)
        WHERE original.place_revision_id=seed AND original.currency_code=split_part(selector,'.',2)
          AND copied.place_revision_id=candidate)
    WHEN selector='menu' THEN tingo_review.removal_menu_matches(candidate,seed)
    WHEN tingo_review.is_literal_removal_selector(selector) THEN
      tingo_review.removal_literal_occurs(tingo_review.place_snapshot(candidate),tingo_review.removal_literal_source(seed,selector))
    ELSE coalesce(tingo_review.removal_scalar_value(candidate,selector)=tingo_review.removal_scalar_value(seed,selector),false) END
$$;

CREATE OR REPLACE FUNCTION tingo_review.resource_removal_revisions(target_kind text, target_resource uuid)
RETURNS TABLE(revision_id uuid, place_id uuid, request_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT r.id,r.place_id,r.change_request_id FROM public.place_revisions r
  JOIN public.place_revision_payloads p ON p.id=r.id
  WHERE (target_kind='business' AND p.business_id=target_resource)
    OR (target_kind='category' AND p.category_id=target_resource)
    OR (target_kind='media' AND EXISTS(SELECT 1 FROM public.place_media m WHERE m.place_revision_id=r.id AND m.media_id=target_resource))
    OR (target_kind='source' AND (EXISTS(SELECT 1 FROM public.place_sources s WHERE s.place_revision_id=r.id AND s.source_id=target_resource)
      OR EXISTS(SELECT 1 FROM public.price_quotes q WHERE q.place_revision_id=r.id AND q.source_id=target_resource)))
    OR (target_kind IN ('menu','prices.PEN','prices.USD','contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text') AND r.place_id=(SELECT place_id FROM public.place_revisions WHERE id=target_resource)
      AND tingo_review.removal_snapshot_matches(r.id,target_resource,target_kind))
    OR (tingo_review.is_literal_removal_selector(target_kind)
      AND (left(target_kind,14)='literal-group:' OR r.place_id=(SELECT place_id FROM public.place_revisions WHERE id=target_resource))
      AND tingo_review.removal_snapshot_matches(r.id,target_resource,target_kind))
$$;

CREATE OR REPLACE FUNCTION tingo_review.resource_removal_scope(review_request uuid, target_kind text, target_resource uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
  IF target_kind IS NULL OR (NOT tingo_review.is_literal_removal_selector(target_kind) AND target_kind NOT IN ('media','source','business','category','menu','prices.PEN','prices.USD','contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text')) OR target_resource IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.change_requests q JOIN public.accounts a ON a.id=q.decided_by
    WHERE q.id=review_request AND q.state='approved' AND a.status='active' AND a.role_code='administrator'
      AND NOT a.password_change_required) THEN RAISE EXCEPTION 'reviewed_replacement_required'; END IF;
  IF target_kind='category' AND NOT EXISTS(SELECT 1 FROM public.categories c
    JOIN public.category_revisions r ON r.id=c.live_revision_id WHERE c.id=target_resource
      AND c.status='withdrawn' AND r.action='withdraw' AND r.change_request_id=review_request AND r.redacted_at IS NULL) THEN
    RAISE EXCEPTION 'reviewed_category_withdrawal_required';
  END IF;
  IF tingo_review.is_literal_removal_selector(target_kind) AND EXISTS(
    SELECT 1 FROM public.place_public_ids route
    WHERE (left(target_kind,14)='literal-group:' OR route.place_id=(SELECT place_id FROM public.place_revisions WHERE id=target_resource))
      AND strpos(route.public_id,tingo_review.removal_literal_source(target_resource,target_kind))>0) THEN
    RAISE EXCEPTION 'removal_plan_required';
  END IF;
  -- All affected identities must have their current head in the reviewed group.
  -- Historical/draft copies are derived in SQL, never supplied by the operator.
  IF (target_kind<>'category' AND NOT EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource))) OR
    EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) old
      JOIN public.places p ON p.id=old.place_id JOIN public.place_revisions live ON live.id=p.live_revision_id
      WHERE live.change_request_id<>review_request OR live.redacted_at IS NOT NULL
        OR p.status NOT IN ('published','withdrawn')
        OR (p.status='withdrawn' AND live.action<>'withdraw')
        OR (p.status='published' AND (live.action<>'upsert' OR EXISTS(
          SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) used WHERE used.revision_id=live.id)))) OR
    EXISTS(SELECT 1 FROM tingo_review.resource_removal_revisions(target_kind,target_resource) old
      JOIN public.places p ON p.id=old.place_id WHERE p.live_revision_id IS NULL) THEN
    RAISE EXCEPTION 'reviewed_replacement_required';
  END IF;
  WITH revisions AS (SELECT * FROM tingo_review.resource_removal_revisions(target_kind,target_resource)),
  requests AS (SELECT request_id AS id FROM revisions UNION
    SELECT change_request_id FROM public.category_revisions WHERE target_kind='category' AND category_id=target_resource UNION
    SELECT change_request_id FROM public.business_ownership_revisions WHERE target_kind='business' AND business_id=target_resource),
  targets AS (
    SELECT 'place'::text AS kind,place_id AS resource,revision_id AS revision,'all_content'::text AS field FROM revisions
    UNION SELECT target_kind,target_resource,target_resource,'all_content' WHERE target_kind IN ('media','source','business')
    UNION SELECT 'category',target_resource,id,'all_content' FROM public.category_revisions WHERE target_kind='category' AND category_id=target_resource
    UNION SELECT 'category',target_resource,target_resource,'public_id' WHERE target_kind='category'
    UNION SELECT 'place',p.id,p.live_revision_id,'scalar_scope' FROM public.places p
      JOIN public.place_revisions seed ON seed.place_id=p.id WHERE seed.id=target_resource AND target_kind IN ('menu','prices.PEN','prices.USD','contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text')
    UNION SELECT 'place',r.place_id,r.id,'coverage_revision' FROM public.place_revisions r
      JOIN public.place_revisions seed ON seed.place_id=r.place_id WHERE seed.id=target_resource AND target_kind IN ('menu','prices.PEN','prices.USD','contacts.phone','contacts.whatsapp','address','es.name','en.name','es.description','en.description','es.visit_notes','en.visit_notes','es.access_text','en.access_text','es.hours_text','en.hours_text','es.admission_text','en.admission_text')
      AND NOT EXISTS(SELECT 1 FROM revisions erased WHERE erased.revision_id=r.id)
    UNION SELECT 'place',p.id,p.live_revision_id,'scalar_scope' FROM public.places p
      WHERE tingo_review.is_literal_removal_selector(target_kind)
        AND EXISTS(SELECT 1 FROM revisions affected WHERE affected.place_id=p.id)
    UNION SELECT 'place',r.place_id,r.id,'coverage_revision' FROM public.place_revisions r
      WHERE tingo_review.is_literal_removal_selector(target_kind)
        AND EXISTS(SELECT 1 FROM revisions affected WHERE affected.place_id=r.place_id)
        AND NOT EXISTS(SELECT 1 FROM revisions erased WHERE erased.revision_id=r.id)
    UNION SELECT 'request',id,id,'review_note' FROM requests
  ) SELECT jsonb_build_object('resourceKind',target_kind,'resourceId',target_resource,'targets',jsonb_agg(jsonb_build_object(
    'resourceKind',t.kind,'resourceId',t.resource,'revisionId',t.revision,'fieldCode',t.field)
    ORDER BY t.kind,t.resource,t.revision,t.field)) INTO result FROM targets t;
  RETURN result;
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tingo_review FROM PUBLIC;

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

-- A discarded draft is kept for audit and identity reservation; it is never submitted, decided or deleted.
ALTER TABLE public.change_requests
  DROP CONSTRAINT change_requests_state_check,
  DROP CONSTRAINT change_requests_check1,
  DROP CONSTRAINT change_requests_check2;
ALTER TABLE public.change_requests
  ADD CONSTRAINT change_requests_state_check CHECK (state IN ('draft', 'submitted', 'approved', 'rejected', 'discarded')),
  ADD CONSTRAINT change_requests_submission_check CHECK (
    (state IN ('draft', 'discarded') AND submitted_version IS NULL AND submitted_by IS NULL AND submitted_at IS NULL) OR
    (state NOT IN ('draft', 'discarded') AND submitted_version IS NOT NULL AND submitted_version > 0
      AND submitted_version <= version AND submitted_by IS NOT NULL AND submitted_at IS NOT NULL
      AND submitted_at >= created_at)
  ),
  ADD CONSTRAINT change_requests_decision_check CHECK (
    (state IN ('draft', 'submitted', 'discarded') AND decided_by IS NULL AND decided_at IS NULL AND rejection_reason_code IS NULL) OR
    (state = 'approved' AND decided_by IS NOT NULL AND decided_at IS NOT NULL
      AND decided_at >= submitted_at AND rejection_reason_code IS NULL) OR
    (state = 'rejected' AND decided_by IS NOT NULL AND decided_at IS NOT NULL
      AND decided_at >= submitted_at AND rejection_reason_code IS NOT NULL)
  );

-- The proposal title shares the erasable explanatory-text row with the reviewer's note, so the reviewed
-- review_note removal scope already covers both and no removal function changes.
ALTER TABLE public.request_review_notes DROP CONSTRAINT request_review_notes_note_check;
ALTER TABLE public.request_review_notes ALTER COLUMN note DROP NOT NULL;
ALTER TABLE public.request_review_notes ADD COLUMN title text;
ALTER TABLE public.request_review_notes ADD CONSTRAINT request_review_notes_text_check CHECK (
  (note IS NOT NULL OR title IS NOT NULL) AND
  (note IS NULL OR (note = btrim(note) AND length(note) BETWEEN 1 AND 500)) AND
  (title IS NULL OR (title = btrim(title) AND length(title) BETWEEN 1 AND 120 AND title !~ '[[:cntrl:]]'))
);

CREATE OR REPLACE FUNCTION tingo_review.content_projection(request_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT tingo_review.projection(request_id)||jsonb_build_object(
    'categories',coalesce((SELECT jsonb_agg(jsonb_build_object('entityId',r.category_id,'revisionId',r.id,
      'publicId',ids.public_id,'baseHeadVersion',r.base_head_version::text,'currentHeadVersion',c.head_version::text,
      'action',r.action,'redacted',r.redacted_at IS NOT NULL,'snapshot',tingo_review.category_snapshot(r.id)) ORDER BY r.category_id)
      FROM public.category_revisions r JOIN public.categories c ON c.id=r.category_id
      LEFT JOIN public.category_public_ids ids ON ids.category_id=c.id WHERE r.change_request_id=request_id),'[]'::jsonb),
    'places',coalesce((SELECT jsonb_agg(jsonb_build_object('entityId',r.place_id,'revisionId',r.id,
      'publicId',ids.public_id,'baseHeadVersion',r.base_head_version::text,'currentHeadVersion',p.head_version::text,
      'action',r.action,'redacted',r.redacted_at IS NOT NULL,'snapshot',tingo_review.place_snapshot(r.id)) ORDER BY r.place_id)
      FROM public.place_revisions r JOIN public.places p ON p.id=r.place_id
      LEFT JOIN public.place_public_ids ids ON ids.place_id=p.id WHERE r.change_request_id=request_id),'[]'::jsonb))
  ||(SELECT jsonb_build_object('title',n.title,'reviewNote',n.note)
      FROM (SELECT 1) one LEFT JOIN public.request_review_notes n ON n.change_request_id=request_id)
  ||(SELECT jsonb_build_object('authorEmail',a.email,'submittedByEmail',s.email,'decidedByEmail',d.email)
      FROM public.change_requests r JOIN public.accounts a ON a.id=r.author_id
      LEFT JOIN public.accounts s ON s.id=r.submitted_by LEFT JOIN public.accounts d ON d.id=r.decided_by WHERE r.id=request_id)
$$;

-- Saves the members through the reviewed save function, then sets or clears the title in the same transaction.
CREATE FUNCTION tingo_review.save_content_titled(digest text, request_id uuid, expected_version bigint, content jsonb, proposal_title text, audit_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  IF proposal_title IS NOT NULL AND (proposal_title<>btrim(proposal_title) OR length(proposal_title) NOT BETWEEN 1 AND 120 OR
    proposal_title ~ '[[:cntrl:]]') THEN RAISE EXCEPTION 'invalid_input'; END IF;
  PERFORM tingo_review.save_content(digest,request_id,expected_version,content,audit_id);
  IF proposal_title IS NULL THEN
    DELETE FROM public.request_review_notes n WHERE n.change_request_id=request_id AND n.note IS NULL;
    UPDATE public.request_review_notes n SET title=NULL WHERE n.change_request_id=request_id;
  ELSE
    INSERT INTO public.request_review_notes(change_request_id,title) VALUES(request_id,proposal_title)
      ON CONFLICT (change_request_id) DO UPDATE SET title=EXCLUDED.title;
  END IF;
  RETURN tingo_review.content_projection(request_id);
END $$;

-- Decides through the reviewed decision function, then keeps the reviewer's note; a retried decision keeps the first note.
CREATE FUNCTION tingo_review.decide_content_noted(digest text, request_id uuid, reviewed_version bigint, decision text, reason text, review_note text, audit_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  IF review_note IS NOT NULL AND (review_note<>btrim(review_note) OR length(review_note) NOT BETWEEN 1 AND 500 OR
    review_note ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]') THEN RAISE EXCEPTION 'invalid_input'; END IF;
  PERFORM tingo_review.decide_content(digest,request_id,reviewed_version,decision,reason,audit_id);
  IF review_note IS NOT NULL THEN
    INSERT INTO public.request_review_notes(change_request_id,note) VALUES(request_id,review_note)
      ON CONFLICT (change_request_id) DO UPDATE SET note=coalesce(public.request_review_notes.note,EXCLUDED.note);
  END IF;
  RETURN tingo_review.content_projection(request_id);
END $$;

-- Only a draft can be discarded, by its author or an administrator; an ownership proposal has its own flow.
CREATE FUNCTION tingo_review.discard_content(digest text, request_id uuid, expected_version bigint, audit_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor_id uuid; request public.change_requests%ROWTYPE;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);
  actor_id:=tingo_review.actor(digest,ARRAY[]::uuid[],false,false);
  IF request_id IS NULL OR expected_version IS NULL OR expected_version<1 OR audit_id IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  request:=tingo_review.content_lock(request_id,actor_id);
  IF EXISTS (SELECT 1 FROM public.business_ownership_revisions m WHERE m.change_request_id=request_id) THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF request.state='discarded' THEN RETURN tingo_review.content_projection(request_id); END IF;
  IF request.state<>'draft' OR request.version<>expected_version THEN RAISE EXCEPTION 'conflict'; END IF;
  UPDATE public.change_requests SET state='discarded',version=version+1,updated_at=clock_timestamp() WHERE id=request_id;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,change_request_id,resource_version)
    VALUES(audit_id,actor_id,'catalog.edit','request',request_id,request_id,request.version+1);
  RETURN tingo_review.content_projection(request_id);
END $$;

-- The catalog list names a proposal by its title, else its first named place or category, else not at all (the
-- interface words the gap); it also reports who wrote it and when it was sent and decided. Discarded drafts sort last.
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
    SELECT req.id,req.state,req.version::text,req.updated_at AS "updatedAt",n.title,a.email AS "authorEmail",
      req.submitted_at AS "submittedAt",req.decided_at AS "decidedAt",req.rejection_reason_code AS "rejectionReason",
      (SELECT count(*) FROM public.place_revisions r WHERE r.change_request_id=req.id)+
        (SELECT count(*) FROM public.category_revisions r WHERE r.change_request_id=req.id) AS "memberCount",
      coalesce(n.title,
        (SELECT t.name FROM public.place_revisions r JOIN public.place_translations t ON t.place_revision_id=r.id
          WHERE r.change_request_id=req.id AND t.locale='es' ORDER BY r.id LIMIT 1),
        (SELECT t.name FROM public.category_revisions r JOIN public.category_translations t ON t.category_revision_id=r.id
          WHERE r.change_request_id=req.id AND t.locale='es' ORDER BY r.id LIMIT 1)) AS name
    FROM public.change_requests req JOIN public.accounts a ON a.id=req.author_id
    LEFT JOIN public.request_review_notes n ON n.change_request_id=req.id
    WHERE (administrator OR req.author_id=actor_id)
      AND NOT EXISTS(SELECT 1 FROM public.business_ownership_revisions m WHERE m.change_request_id=req.id)
  ), matching_requests AS (
    SELECT * FROM request_rows WHERE strpos(lower(coalesce(name,'')),lower(search_text))>0
      ORDER BY state='discarded',"updatedAt" DESC,id LIMIT 101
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

REVOKE ALL ON FUNCTION tingo_review.save_content_titled(text,uuid,bigint,jsonb,text,uuid),
  tingo_review.decide_content_noted(text,uuid,bigint,text,text,text,uuid),
  tingo_review.discard_content(text,uuid,bigint,uuid) FROM PUBLIC;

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

COMMIT;
