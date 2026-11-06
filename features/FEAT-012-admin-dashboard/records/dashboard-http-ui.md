# Administrator overview and aggregate page views

Status: implemented locally, 2026-10-24. Applies PLATFORM-FR-018 from the
[requirements](../../../docs/02-requirements/landing-dashboard-alerts.md) and
[metrics design](../../../docs/02-requirements/reports-metrics-removal-design.md).

## Scope and implementation plan

Unrestricted administrators see the overview in `/workspace/`. Operators and
owners cannot render it or read its endpoint. HTTP and SQL repeat current
session/role checks. Reads are passive, do not require recent password
reauthentication, and return no-store responses. Public entry remains unchanged.

The increment follows the existing application/store/server/UI split: additive
SQL and grants; bounded service and HTTP; administrator overview and anonymous
signals; HTTP tests; disposable PostgreSQL and Chromium journeys. No new
dependencies, real accounts, passwords or catalog changes are required.

## HTTP contract

`GET /api/v1/admin/dashboard/?from=YYYY-MM-DD&to=YYYY-MM-DD` requires exactly
these two parameters once each. Inclusive UTC dates must be ordered and within
the latest 90 calendar days, ending today or earlier. Invalid query shape returns
400; invalid dates/ranges 422; missing session 401; wrong/restricted role 403;
catalog failure 503. It returns `{catalog,metrics}`:

- `catalog`: `published:{attraction,restaurant,hotel}`, `draftRequests`,
  `pendingReviews`, `updatedAt`. Counts are decimal strings. Published counts use
  current public eligibility; hotels correspond to `lodging`. Draft/review counts
  are unblocked change requests, including ownership requests, not places.
  These are live summaries, not historical catalog counts.
- `metrics`: `{status:"unavailable"}` on metrics-only infrastructure failure.
  Authorization failures deny the whole request. Available metrics contain
  `status`, `timezone:"UTC"`, `from`, `to`, `updatedAt`, `collectionStartedAt`,
  `total`, `days:[{date,views}]`, `topPlaces:[{publicId,name,views}]`.
  Counts are decimal strings. Precollection days and totals without available
  history are null, never fabricated zeros. The first collection day is partial;
  subsequent days with no signals are zero-filled. Top places are capped at ten,
  use only current eligible names/URLs and sort by count then public ID.

`POST /api/v1/public/page-views/` accepts exactly `{routeKind:"discovery"}` or
`{routeKind:"place",placeId:<public ID>}`. It requires matching Origin, direct
same-origin transport, JSON, at most 512 bytes and a three-second body deadline.
It rejects queries, unknown fields, private routes, timestamps and unpublished
IDs. Statuses: 204 counted; 400 malformed; 403 origin/proxy; 404 unavailable place;
405 method; 413 size; 415 content type; 422 shape; 429 bounds; 503 outage.
It creates and requires no authentication or CSRF cookies.

## Collection, privacy and storage

Connected discovery and eligible public detail documents send one best-effort
signal. Successful modal detail navigations also send a signal; prefetches,
failed/cancelled loads, filters and private pages do not. The client omits cookies
and referrer, cancels after three seconds and never retries or persists signals.
Static builds do not enable collection. Reloads/bots may add views; blocked or
lost signals may omit them. Page views are not unique visitors or human attendance.

Migration fourteen `1792627200013_dashboard_metrics.sql` adds collection start
and a global minute budget, with three narrow runtime EXECUTE grants. Raw tables
and the internal actor helper remain denied. Previous thirteen hashes are
unchanged. No IP, user agent, query, locale, visitor/session ID or raw event is
stored. Collection atomically validates eligibility and increments route/day
buckets under the catalog lock, compatible with publication/removal lock order.
The global limit is 600 signals per UTC minute across workers, plus four concurrent
HTTP bodies per process. This bound may drop legitimate traffic during abuse;
it is not per-person bot detection or evidence of measured production capacity.

The first accepted signal establishes collection start. Collection purges buckets
older than 90 UTC days; reads reject dates outside that window. Physical expiry
during prolonged inactivity needs operational scheduled maintenance, not delivered
here. Historical totals include unavailable/removed buckets without labels;
rankings exclude unavailable places immediately. Actual erasure still requires
the separate reviewed rebucketing/removal, cleanup and restore workflows.
Proxy/access-log minimization, trusted ingress, capacity and real-device acceptance
remain separate gates. Installed migrations are forward-only; use a corrective
migration rather than destructive rollback.

## Verification

Passed TypeScript, 154 default tests, eight database artifact tests, migration
verification, connected build and two static release tests. The disposable
PostgreSQL/Chromium workspace suite passes its previous content/image/owner/report
journeys and the new dashboard cases: restricted grants, admin-only SQL, concurrent
increments, no precollection history, route eligibility, retention, quota and
independent metrics outage. Chromium checks actual login/signaling, 30-day
reporting, 320/360/1440px reflow, refresh/recovery and password/logout privacy.
Screenshots are under `.cache/content-workspace-integration/dashboard-*.png`.
Production/device/accessibility acceptance is not implied.

The complete disposable PostgreSQL suite also passes: 96 SQL cases, two storage
races, eight migration lifecycle, 16 role, 12 identity, 12 account, 17 ownership,
18 content, seven public database/HTTP and 24 private HTTP cases. Evidence:
`.cache/postgres-migrations/report.json`. Owned test servers/containers were removed.
The mechanical UI detector reported no findings; mobile/desktop screenshots were
inspected, including the expanded daily table at 320px.

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run db:verify
npm.cmd run test:database-tools
npm.cmd run build:server
node --test tests/postgres/content-workspace.test.mjs
npm.cmd run test:release
python tests/postgres/validate.py --image postgres@sha256:83148c0bc09eac4d598b70a61e1404d0212b76c95c504bfd6c81a4c59ec91792 --migration-node-image tingo-build-review:security-remediation
```
