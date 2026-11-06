# Price inbox, aggregate metrics and content removal

Implementation continuation, 2026-10-24: [owner reports](../../features/FEAT-010-price-reports/records/price-reports-http-ui.md)
and [administrator dashboard/aggregate metrics](../../features/FEAT-012-admin-dashboard/records/dashboard-http-ui.md)
are implemented locally. Their linked contracts record executable limits and
verification. [Removal status, independent export and restore verification](../05-delivery/runbooks/removal-manifest-runbook.md)
are now implemented as prerequisites. Erasure execution/cleanup/replay remain
proposed; the dated design below is preserved as its broader baseline.

Subsequent owner-authorized continuation: [offline whole-place erasure, physical
cleanup and restore replay](../05-delivery/runbooks/removal-execution-runbook.md) are now
implemented. This conservative operational slice starts after a normal approved
withdrawal, with a separate explicit permanent-removal intent. It does not add a
browser erase endpoint or generic scalar-field removal. The 2026-10-25 continuation
adds reviewed shared media/source/business replacement and erasure, including
historical/draft snapshot redaction and actual older-backup replay. Its runbook
supersedes design-only statements below for that delivered scope.

Status: reviewable design continuation, 2026-10-22. Applies PLATFORM-FR-017–021
and PLATFORM-QR-010/014–016. This is a proposed logical model and HTTP contract,
not executable SQL, an implemented endpoint or a migration authorization.
Owner-confirmed rules are in [the requirements extension](landing-dashboard-alerts.md).
The optional report note is excluded from this initial contract. Analytics scope,
retention defaults and staff triage below remain engineering proposals.

## Data model and invariants

PostgreSQL remains the selected store. Existing UUID/text identity conventions,
decimal-string versions and UTC timestamps follow [the base contract](../03-design/data-platform/api-contract.md).
Retain stable identity and revision envelopes; move removable values into typed
payload tables. No generic JSON snapshot or old/new-value audit copy is added.

Legacy public text IDs may themselves contain a removed name. Before enabling
removal, give each identity an internal opaque UUID and have retained envelopes,
audit and removal manifests reference that UUID. Public ID mappings are operational
data, outside the retained audit; erase a mapping when its text is in removal scope.
An old erased URL then resolves unavailable. Preserving URLs for surviving places
does not authorize retaining a removed name in an allegedly opaque identifier.
The FK names below describe relationships; the SQL revision must resolve this
internal/public-ID split explicitly before claiming metadata-only compliance.

```mermaid
erDiagram
  BUSINESS ||--o{ PRICE_REPORT : receives
  ACCOUNT ||--o{ PRICE_REPORT : submits
  PLACE_REVISION_ENVELOPE ||--o{ PRICE_REPORT : inspected_base
  PRICE_REPORT ||--o{ REPORT_REVIEW : reviewed
  PRICE_REPORT }o--o| CHANGE_REQUEST : optional_followup
  PLACE_REVISION_ENVELOPE ||--o| PLACE_REVISION_PAYLOAD : erasable
  CATEGORY_REVISION_ENVELOPE ||--o| CATEGORY_REVISION_PAYLOAD : erasable
  REMOVAL_OPERATION ||--|{ REMOVAL_TARGET : covers
  REMOVAL_OPERATION ||--o{ CLEANUP_TASK : schedules
  METRIC_ROUTE ||--o{ DAILY_PAGE_VIEW : aggregates
```

| Proposed table | Key and fields | Integrity, ownership and lifetime |
| --- | --- | --- |
| `owner_price_reports` | UUID `id`; required `owner_account_id`, `business_id`, `place_id`, `base_revision_id`, `base_head_version`; `status_code` changed/unchanged; `state` pending/closed; positive bigint `version`; server `created_at`; nullable `followup_request_id` | Account/business/place/envelope FKs restrict deletion. Composite revision/place FK prevents a foreign base. Require active assignment, published place-business association and matching current head transactionally. Immutable report intent; no prices, name, note, contact or attachment payload. |
| `price_report_reviews` | UUID `id`; required `report_id`, `actor_id`, `expected_report_version`, controlled `outcome` acknowledged/proposal_created/dismissed, server timestamp; nullable `followup_request_id` | Report FK restricts deletion. Unique `(report_id, expected_report_version)` makes competing decisions conflict. proposal_created requires a request ID; other outcomes prohibit it. No free-text reason or copied values. |
| `place_revision_envelopes`, `category_revision_envelopes` | Existing revision IDs, identity/request/base/action, authorship and creation/submission metadata; nullable `redacted_at`, `removal_operation_id` | Move content out of existing revision rows. Preserve envelope identity and monotonic head versions. An envelope may have zero payloads after redaction; public activation requires an intact payload. |
| Typed revision payloads and children | Revision PK/FK plus the existing typed content, translations, menu/price/contact/media/source associations | Envelope 1:0..1 root payload; child FKs cascade from payload, never from identity/envelope. Redaction removes payload and children. Apply the same separation to any private business name, request reason or source/media evidence that contains targeted removed values. |
| `removal_operations` | UUID `id`; required actor, controlled `reason_code`, state processing/complete/failed, positive version, server timestamps | Metadata only. No old values, route labels, user-written explanation or content hashes. Complete means all required cleanup acknowledgements recorded, not merely database commit. |
| `removal_targets` | Composite `(operation_id, resource_kind, resource_id, revision_id, field_code)`; controlled kind/field codes | Typed target validation prevents arbitrary table/column selection. Records opaque IDs for restore replay, not erased strings or storage URLs. Append-only target coverage; expand through a new audited operation when needed. |
| `cleanup_tasks` | UUID; operation ID, private opaque object ID, controlled backend kind, state, retry count/time | Idempotent database outbox for media/cache cleanup. Store no deleted title, URL, object key or arbitrary job body. Backend resolves opaque IDs through a restricted locator store, whose entries are removed after cleanup; cleanup receipts retain metadata only. |
| `metric_routes` | Opaque UUID; allowlisted route kind and nullable place ID | Fixed discovery/place kinds only. No query, locale, name, full URL, session or visitor identity. On removal transfer counts to a fixed removed-place bucket and delete the identifying route row. |
| `daily_page_views` | PK `(route_id, utc_date)`; nonnegative bigint count | FK to metric_routes restricts deletion until counts are transferred. Server chooses UTC date; atomic increment. Proposed 90-day retention, direct aggregation without raw events. |

Ownership changes do not transfer old reports to the new owner. Private owner
reads require both original authorship and a current assignment; staff can still
review metadata after reassignment. Reports remain staff records, never public.
`stale` is derived from current published revision/association and redaction,
separately from pending/closed. A stale report can be dismissed or acknowledged
as historical information; it cannot confirm or generate a proposal against the
current tariff without a fresh owner report or explicit staff verification.
This conservative first version uses the complete place head as the price base:
even a non-price publication requires rechecking; no price-only version is invented.

Expected workloads are assumed: recent pending/stale staff reports, assigned-owner
report status, day-range metric totals and removal cleanup queue. Proposed indexes:
reports `(state, created_at, id)` and `(owner_account_id, created_at, id)`, reviews
`(report_id, id)`, cleanup `(state, next_attempt_at, id)`, metrics `(utc_date, route_id)`.
Validate plans on synthetic data before claiming efficiency; no traffic estimate
or new service capacity is established by these choices.

## Transactions, retries and races

Use the existing principal locks and catalog-before-request/business/place/media
order from [revision design](../03-design/data-platform/revision-design.md). For the initial implementation,
report create/review and removal also acquire the catalog singleton after principal
checks, then the relevant request/business/place locks in the existing order, then
reports by UUID. Recheck authorization after locks. This intentionally serializes
these low-volume writes with publication; reduce contention only with evidence.

- Report creation: validate UUID/body, lock, recheck active account/assignment and
  current published head/business, then insert intent and metadata audit in one
  transaction. An identical UUID retry by its still-authorized original author
  returns the existing receipt before revalidating the original head. Different
  immutable input returns 409; a foreign UUID returns 404 without existence detail.
  Lost assignment denies retries too. Reassignment/publication therefore cannot
  race a new report into an invalid association.
- Staff review: require expected report version; unique review ID and report
  version prevent duplicate/conflicting action. Optional linked proposal must be
  an accessible draft for the same place/business/base; saving the link increments
  report version atomically but never submits/approves the request. Operator may
  link only their own draft; administrator may link any eligible draft. Closing a
  report has no public effect. Identical authorized decision retries return the
  saved receipt; changed input returns 409. Staff account is derived server-side.
- Metrics: validate a typed, bounded route identifier against current published
  allowlist; choose date server-side and increment bucket atomically. Serialize
  route validation/count transfer with removal using catalog lock, then route/day
  locks in a stable order. Expired buckets cannot be repopulated using client time.
  This is an initial design with potential singleton contention to measure.
- Removal: resolve the approved withdrawal or explicit administrator-approved
  removal plan, lock catalog and affected requests/identities, then all affected
  report/route rows. Never accept a free-form SQL target or rely on client lists
  as the complete set. Invalidate affected drafts/submissions for publication via
  a separate blocked marker; do not rewrite their historical decision state.
  Every save/submission/approval rechecks this marker and redacted bases.

Removal resolves all targeted copies across revision payloads, draft snapshots,
rejection text, report-related material, source/media metadata and projections.
If a surviving publication needs the value being erased, require a separately
reviewed replacement or withdraw that publication in the same transaction. Never
cascade-delete content used by an unrelated valid place; shared assets require
usage checks and explicit coverage/replacement before physical removal.
Ordinary withdrawal alone is not proof of erasure. Approval executes the validated
database removal plan and records operation/targets, head/catalog version changes,
metric rebucketing and cleanup tasks atomically. Readers return only unavailable
or replacement content as soon as that transaction commits. Old private snapshot
DTOs return `content: null`, `redacted: true` with metadata only.

External media/cache deletion is asynchronous and retried from the outbox; never
perform network calls while holding database locks. Public media delivery must
deny removed objects immediately through the controlled serving boundary. If a
static host/CDN cannot enforce that denial, it is a deployment blocker for this
removal policy. Do not label cleanup complete while public copies remain served.
Backups expire under the separate proposed seven-daily-snapshot policy; restoration
must replay a current, independently durable removal manifest before enabling any
read or worker. A database-restored manifest alone may predate the removal and is
insufficient. Manifest export acknowledgement is required before completion.
Physical backup expiry and third-party/browser copies are not instant deletion.

## Proposed HTTP extension

Same-origin `/api/v1`; use the base contract's session/CSRF, decimal-string version,
error and no-store rules. Owner/staff accounts must have completed temporary
password change. Every private operation rechecks current capabilities. Responses
contain allowlisted DTOs, not table rows. Unknown properties are rejected.

| Operation / consumer | Request | Success | Failure / recovery |
| --- | --- | --- | --- |
| `POST /owner/price-reports`, assigned owner | `{id,businessId,placeId,baseRevisionId,baseHeadVersion,status:"changed"\|"unchanged"}` | 201 receipt `{id,state,version,createdAt}`; identical retry 200 | 400 malformed; 401 session; 403 role/CSRF; 404 inaccessible ID; 409 stale base or conflicting retry; 422 invalid status; 429 throttle; 503 retry same ID |
| `GET /owner/price-reports`, original owner with current assignment | Bounded cursor/limit, optional assigned business ID | 200 `{items,nextCursor}` with receipt, opaque references and derived stale flag | 400 query; 401/403; 404 explicitly requested inaccessible business; 503; no reports belonging to another owner |
| `GET /manage/price-reports`, operator/admin | state pending/closed, cursor/limit | 200 `{items,nextCursor}` including base/current metadata and derived stale reason | 400/401/403/503; no owner credentials/contact or analytics |
| `POST /manage/price-reports/{id}/reviews`, operator/admin | `{id,version,outcome,followupRequestId?}` | 201 review receipt + new report version; identical retry 200 | 400/401/403/404/409/422/503; stale proposal linkage rejected; closure never publishes |
| `POST /public/page-views`, anonymous public client | `{routeKind:"discovery"\|"place",placeId?}` | 204 after aggregate increment | 400 malformed/oversized; 403 origin; 404 unknown/unpublished route; 422 shape; 429 throttle; 503 unavailable; client drops failed signal without blocking UI |
| `GET /admin/dashboard`, administrator only | `from=YYYY-MM-DD&to=YYYY-MM-DD` inclusive UTC days | 200 catalog counts + metric totals/trend/top places, range/timezone, availability and updatedAt | 400 malformed/range over proposed 90 days; 401/403; 503 catalog failure. Metrics outage returns metrics unavailable, never fabricated zero |
| `GET /admin/removals/{id}`, administrator only | Operation UUID | 200 metadata state and cleanup summary only | 401/403/404/503; no erased values or locator keys |

Paths in this table are relative to `/api/v1`. Private list default 20, maximum 100
are proposed bounds. Cursor encodes a validated scope and `(created_at,id)` sort
position for reports; lists are ordered descending and are not frozen snapshots.
Concurrent new reports appear on refresh. Do not include filter secrets in URLs.
No owner ID, actor ID, client timestamp, note or replacement price is accepted on
report creation. Receipts contain only IDs, enum states and timestamps. A closed
report still exposes its stale flag independently.

Review outcomes acknowledged/dismissed close the report; proposal_created links a
draft and keeps it pending until a later staff closure. A second proposal link
requires an explicit versioned review; no hidden overwriting. Initial removal has
no direct DELETE/erase endpoint: administrator approval of a reviewed change uses
the existing decision endpoint and an approved server-side removal plan. That
decision response gains `removalOperationId` when relevant. If a partial-field
removal cannot be resolved safely, approval fails with 409 `removal_plan_required`;
do not claim a generic field-redaction editor is already designed.

Metrics signals are deliberately best effort, without retry IDs, cookies or a
persistent deduplication identity. Reloads and duplicate sends can add counts;
network loss can omit them. Return page-view labels, never unique visitors.
The UI sends one signal per completed public page navigation and does not retry
uncertain responses. Ignore all query/referrer/visitor metadata as analytics data;
proxy/access-log configuration remains an operational requirement.

Dashboard read uses a consistent catalog snapshot; metrics freshness is separate.
Return `metrics:{status:"unavailable"}` on metrics-only failure; successful metrics
include `timezone:"UTC"`, `from`, `to`, `updatedAt`, zero-filled day buckets and
`collectionStartedAt`. Dates before enablement are unavailable history, not zeros.
Cap top places at 10; withdrawn/removed labels never leak through historical ranks.
Catalog counts are live summaries; do not mislabel them as historical daily counts.

## Mobile and direct-entry acceptance flows

Shared link -> public place immediately, preserving locale and target across
anonymous/valid/expired sessions. No welcome, dashboard redirect or automatic GPS.
Unavailable place -> localized unavailable state and discovery action; no draft
data. Any later sign-in is explicit and retains a same-origin allowlisted return
target, never an arbitrary redirect URL.

Owner -> assigned businesses -> displayed current tariff -> changed/unchanged ->
send -> receipt. Disable duplicate taps while pending; preserve intent and UUID on
timeout for safe retry. If 409 stale, show current prices and require reconfirmation
with a new report ID. Never display success before the server receipt. If assignment
is lost, explain access loss without exposing a former/new owner's private records.

Staff -> inbox -> current/base context -> acknowledge, dismiss or prepare draft ->
receipt. Show stale state and pending/closed separately. A draft still follows
submission and administrator review. Mobile operator catalog remains category ->
place -> typed fields/images -> save draft -> review errors -> submit. Interrupted
uploads retain only acknowledged draft associations; retry must not duplicate media.
Detailed screen composition and upload transport remain a subsequent UX/API slice.

## Migration, compatibility and verification

1. Add new stores/envelopes and nullable blocked/redaction markers in a versioned,
   isolated migration; preserve all stable IDs, existing heads and public URL/DTOs.
   No fabricated metric history or real catalog import is part of this design.
2. Backfill typed payloads from existing revision content; verify row counts,
   parent/child ownership and publication equivalence on synthetic fixtures first.
3. Switch all writers/readers to envelope/payload boundaries together under a
   controlled cutover; remove old retained payload columns, stale DTOs and caches.
   Schema permissions must prevent old code from repopulating erased data.
4. Enable removal only after the manifest, serving denial, outbox and restore gate
   work. Before erasure, rollback can restore the old application/schema while
   preserving additive data; after erasure, rollback must never restore removed
   values. Forward repair and removal-manifest replay replace a data-restoring down
   migration. Test both clean install and upgrade; do not run on a real database.

| Acceptance target | Planned checks |
| --- | --- |
| FR-017 direct entry | Anonymous, each role, expired session, both locales, unknown/withdrawn IDs; no welcome or automatic GPS; existing detail response/URL compatibility |
| FR-020 report isolation/retries | Foreign business/place/base, disabled account, reassignment race, lost-assignment retry, identical/conflicting/foreign UUID, stale publication, double tap and uncertain timeout |
| FR-020 staff review | Operator/admin access, owner denial, foreign draft linkage, version race, duplicate review, historical acknowledgement, proposal link without publication |
| FR-018 aggregates | UTC boundaries, malformed/secret/query/unknown inputs, concurrent increments and removal, unavailable versus zero, pre-enable dates, admin-only read and bounded range/cursor |
| FR-021 erasure | All payload descendants, request free text, shared-media usage, blocked submissions, metadata-only previews/audit/retry receipts, cache/media failure and outbox retry; no erased strings in logs |
| QR-015 restore | Backup predating erasure plus newer independent manifest; access blocked until replay; no erased object readable; cleanup receipts and expiry evidence |

The storage subset is now implemented in the draft SQL and validated by 96 SQL
cases plus C01/C02 concurrent storage tests; see [the evidence](../05-delivery/validation.md).
Physical `place_revisions`/`category_revisions` keep their names as envelopes;
`*_revision_payloads` hold erasable typed content. Public IDs use separate mappings.
`cleanup_locators` is explicitly transient operational data, not retained audit.
Rejected decisions use a controlled reason code plus an erasable optional note;
the future HTTP decision DTO must distinguish these rather than copy free text
into the envelope. These are draft-contract changes, not shipped API migrations.

The table above remains the broader acceptance plan: storage keys/guards and two
races do not establish backend authorization, HTTP retries, atomic approval,
all-copy redaction, real media cleanup, upgrade migration or restore correctness.
[ADR-013](../decisions/ADR-0013-connected-platform-stack.md) now selects runtime, driver
and migration tooling; the [versioned migration runbook](../../database/README.md)
and [validation](../05-delivery/validation.md) add clean/staged installation and failure tests.
Next: implement a synthetic transactional slice with restricted grants and complete
screen flows. Object-serving topology, independent manifest storage and backup
operator remain environment inputs; no storage vendor or real deletion is chosen.
