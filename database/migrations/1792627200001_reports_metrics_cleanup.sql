-- Forward-only baseline; see database/README.md and ADR-013.
-- Up Migration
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

-- Down Migration
DO $$
BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration; never restore erased values'
    USING ERRCODE = '0A000';
END $$;
