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

COMMIT;
