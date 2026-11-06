# HTTP and frontend integration contract

2026-10-24: [Management lists/search](../../../features/FEAT-013-management-directories/records/management-lists-search.md) adds private
GET collections for administrator accounts, businesses, eligible owners and assignment
proposals. The linked contract owns parameters, DTOs, 25-item UUID pages,
passive/recent-auth rules and tested error semantics; existing POSTs are preserved.

Implementation checkpoint, 2026-10-23: [connected public runtime](../catalog/connected-server.md)
implements approved catalog/detail/HTML/media/readiness. The opt-in
[HTTP identity backend](../../../features/FEAT-004-identity-login/records/http-identity.md) implements the six auth operations below
for direct Node connections. The [login UI](../../../features/FEAT-004-identity-login/records/login-ui.md) and
[administrator account HTTP/UI](../../../features/FEAT-005-accounts/records/account-http-ui.md) are implemented
locally, together with [ownership proposals/review](../../../features/FEAT-001-ownership/records/ownership-http-ui.md).
The later [catalog workspace](../../../features/FEAT-002-content-review/records/content-http-ui.md), full-page role entry,
[assigned-business lookup](../../../features/FEAT-001-ownership/records/owner-business-http-ui.md), private media and
[owner reports/staff inbox](../../../features/FEAT-010-price-reports/records/price-reports-http-ui.md) are implemented locally.
The report contract defines current-base inspection, immutable retries and separate
versioned triage without public activation. This mixed implementation/design
inventory is not OpenAPI-validated; erasure mutations remain proposed. The
[metadata-only removal status contract](../../05-delivery/runbooks/removal-manifest-runbook.md)
is implemented. The
[dashboard and aggregate metrics contract](../../../features/FEAT-012-admin-dashboard/records/dashboard-http-ui.md)
now records the implemented metric routes, date bounds and availability semantics.

Historical design baseline: reviewable contract draft, 2026-10-21.
Revision-aware continuation: all operator content writes now target draft
change requests. Submission freezes the reviewed set; only administrator decision
can activate it. See [review mechanics](revision-design.md). This replaces earlier
immediate-edit/delete/publication routes, which were never implemented.
Same-origin JSON `/api/v1`, UTF-8. Existing stable place HTML paths remain
`/{es|en}/places/{id}/`. No browser/database connection or ORM entities in responses.

## Latest contract extension

[PLATFORM-FR-017–021](../../02-requirements/landing-dashboard-alerts.md) adds common landing/admin
dashboard/mobile operator journeys, scoped owner price-status reports and
metadata-only removal. The inventory below is the earlier catalog contract;
The [report, metrics and removal extension](../../02-requirements/reports-metrics-removal-design.md)
proposes those operations and permission/retry/error tests. Do not expose a raw analytics event stream or allow
an owner report to mutate catalog content. Prior owner read-only statements now
mean no direct catalog editing, not prohibition of price-status reports.
Owner confirmation, 2026-10-22: shared links open the public place directly without
a welcome/login gate; price reports use an internal staff inbox. An optional note
remains a proposal and is excluded from the initial report DTO. The extension is
a reviewable contract proposal, not implemented endpoints or validated OpenAPI.

## Shared rules and types

Public responses allowlist published data. Private/session responses are no-store.
Authenticated mutations require a validated session cookie, same-origin/CSRF
protection and capability checks. Implemented identity cookie: `__Host-tingo_session`, Secure,
HttpOnly, Path=/, SameSite=Lax, no Domain. The [selected identity/session policy](../../02-requirements/owner-decisions.md)
defines 30-minute idle/8-hour absolute expiry, recent reauthentication, temporary
password changes, revocation and throttling. Login/logout also validate origin/CSRF.
Server time/principal determines all activity and authorization fields; clients
cannot extend sessions or assign their own roles. Restricted first-login sessions
can inspect their session, change their own password or log out.
Enabled auth mutations require JSON, exact Origin and `X-CSRF-Token` matching the
signed HttpOnly CSRF cookie from `GET /api/v1/auth/csrf/`. Bodies are limited to
8 KiB/five seconds; 408/413/415 report timeout/size/type failures respectively.
All auth endpoints reject queries and forwarded-peer headers. See the identity
runbook for opt-in configuration and direct-connection restriction.

`PlaceId`/`CategoryId` in public URLs/DTOs are existing immutable nonblank strings.
Persistence uses separate internal UUIDs and erasable public-ID mappings; resolve
those mappings at the service boundary, not by exposing database entities.
New public IDs use an
allowlisted safe format while preserving all legacy IDs. Account/business/item/
quote IDs are UUIDs. `Version`/`Revision` are decimal strings for PostgreSQL bigint.
Dates use ISO calendar dates, timestamps use UTC RFC3339. Locale is es/en initially;
unsupported public locale resolves through the existing documented fallback.
URLs must be parsed and scheme/credential-validated, not merely regex-tested.

Proposed error shape: `{ "error": { "code": "validation_failed", "fields":
{ "latitude": "outside_region" } } }`. Clients localize stable codes. No SQL,
stack trace, passwords, tokens, owner email or existence-revealing auth detail.

| Status | Meaning / recovery |
| --- | --- |
| 400 | Malformed JSON/query or missing concurrency precondition; correct request |
| 401 | Missing/expired/revoked session or invalid credentials; authenticate; generic login feedback |
| 403 | Valid principal lacks capability or CSRF/origin validation fails |
| 404 | Unknown/unpublished public resource or inaccessible private object; public recovery to discovery |
| 409 | Version mismatch, reused resource ID or referenced deletion; refresh/review conflict |
| 422 | Field/domain validation; preserve form and correct errors |
| 429 | Configured login/request throttle; respect Retry-After |
| 503 | Temporary backend/database unavailability; retry without treating failure as empty results |

## Operation inventory

Implemented ownership continuation: the dedicated operations below use the same
security/private-response rules and the existing ownership transactions. They
refine the earlier generic request proposal; generic content/member routes in
the larger inventory remain planned. Initial set size is 25 members under the
8 KiB/five-second reader limit. See the [ownership contract plan](../../../features/FEAT-001-ownership/records/ownership-http-ui-plan.md).

| Method and path | Request | Authority / result |
| --- | --- | --- |
| `POST /api/v1/manage/businesses/` | `{name}`; service-generated ID | Operator/admin; 201 `{business:{id,name,version}}`, unassigned reservation only |
| `POST /api/v1/manage/ownership-requests/` | `{}`; service-generated ID | Operator/admin; 201 `{request}` and Location |
| `GET /api/v1/manage/ownership-requests/{id}/` | No query/body | Author/operator or admin; 200 `{request}`; other operator 403, unknown ID 404 |
| `PUT /api/v1/manage/ownership-requests/{id}/members/` | `{version,members:[{businessId,baseBusinessVersion,ownerAccountId}]}` | Draft author/admin; 200 `{request}`; full replacement, null owner proposes unassignment |
| `POST /api/v1/manage/ownership-requests/{id}/submission/` | `{version}` | Operator author or administrator; 200 `{request}`, frozen set with separate author/submission attribution |
| `POST /api/v1/manage/ownership-requests/{id}/decision/` | `{version,submittedVersion,outcome,reasonCode}` | Admin/recent reauth; 200 `{request}`; approve/reject, controlled reason for rejection/null for approval |

`request` allowlists request identity/author/state/version, submission/decision
attribution and timestamps, controlled rejection/removal/catalog metadata, plus
members with revision/business/base/proposed-owner and current business/name/owner
context. No SQL/private credential fields. These routes use 401/403/404/409/422/503
for auth, capability, lookup, version/base, validation and service failures;
400/408/413/415 retain shared malformed-body/timeout/size/type meanings. All methods
and unknown fields are allowlisted. No direct activation route exists.

| Method and path | Consumer / authorization | Request | Success and important failures |
| --- | --- | --- | --- |
| `GET /catalog.json` | Existing anonymous client | Existing no-query request | 200 original `Place[]` allowlist, 304 with validator; 503. Keep array contract during transition. |
| `GET /api/v1/public/catalog` | New anonymous discovery | Optional `If-None-Match` | 200 `{revision,categories,places}`, ETag; 304 or 503. All provincial published records initially, no visitor location input. |
| `GET /api/v1/public/places/{id}?locale=es` | Public article/client | Stable ID and locale | 200 public detail DTO; 404 for absent/withdrawn/draft, 503. Same projection as HTML. |
| `GET /{locale}/places/{id}/` | Public visitor or business owner | Existing URL | 200 readable article HTML without map JS; existing unknown/withdrawn recovery, 404/503. No automatic geolocation. |
| `GET /api/v1/auth/csrf` | Browser, optional session | No query/body | 200 `{csrfToken}` and signed CSRF cookie; no-store |
| `POST /api/v1/auth/login` | Account browser; origin/CSRF policy | `{email,password}` | 200 `{account:{id,role,passwordChangeRequired},csrfToken}` and rotated Set-Cookie; 400/401/403/422/429/503. Never return hash or token in JSON. |
| `POST /api/v1/auth/password` | Authenticated account, including password-change-required session; current password/CSRF | `{currentPassword,newPassword}` | 200 `{account:{id,role,passwordChangeRequired},csrfToken}` + rotated Set-Cookie, revoke other sessions; clears temporary restriction only after success; 400/401/403/422/429/503 |
| `POST /api/v1/auth/reauthenticate` | Active nonrestricted account, CSRF | `{password}` | 204 updated server-side assurance time; absolute session deadline unchanged; 400/401/403/429/503 |
| `POST /api/v1/admin/accounts` | Administrator, CSRF, recent reauthentication | `{email,role}` operator/business_owner initially; server generates ID | Implemented: 201 `{account,temporaryPassword,temporaryPasswordExpiresAt}` and Location; one-time no-store secret for manual private delivery; 400/401/403/409/422/429/503 |
| `GET /api/v1/admin/accounts/{id}` | Administrator, recent reauthentication; passive read | UUID; no query | Implemented: 200 `{account}` allowlist; 401/403/404/503; no-store |
| `PATCH /api/v1/admin/accounts/{id}` | Administrator, CSRF, recent reauthentication | Complete `{version,status,role}` | Implemented: 200 `{account}`; protect last admin, revoke sessions and refuse unresolved assignment conflicts; 400/401/403/404/409/422/503 |
| `POST /api/v1/admin/accounts/{id}/password-reset` | Administrator, CSRF, recent reauthentication | `{version}` | Implemented: 200 `{account,temporaryPassword,temporaryPasswordExpiresAt}`; revoke all target sessions and require change; 400/401/403/404/409/422/429/503 |
| `GET /api/v1/auth/session` | Account browser | Cookie | 200 current `{account:{id,role,passwordChangeRequired}}`, passive read; 401/503; no-store |
| `POST /api/v1/auth/logout` | Account browser; origin/CSRF | Cookie and JSON `{}` | 204 revoke if present and expire both cookies; idempotent for already absent session; 403/503 |
| `GET /api/v1/owner/businesses/` | Business owner; admin for own assigned lookup; passive session | Optional `after=<business UUID>`; no client owner ID | Implemented: 200 `{items:[{id,name,places:[{publicId,name}],placesTruncated}],nextCursor}`; 20 businesses/100 eligible pages each; no-store; 400/401/403/422/503 |
| `GET /api/v1/manage/places` | Operator/admin | Bounded cursor/filter query | 200 `{items,nextCursor}` identity/public-head summaries; private proposals are explicitly separate; 400/401/403/503 |
| `GET /api/v1/manage/places/{id}` | Operator/admin | Stable ID | 200 approved management snapshot/headVersion or never-published identity; 401/403/404/503 |
| `POST /api/v1/manage/change-requests` | Operator/admin author | `{id}` client UUID | 201 `{id,state:"draft",version:"1"}` and Location; 400/401/403/409/422/503; no public change |
| `GET /api/v1/manage/change-requests` | Operator own requests; admin all | Bounded cursor/state filter | 200 `{items,nextCursor}`; 400/401/403/503 |
| `GET /api/v1/manage/change-requests/{id}` | Operator author; admin | Request ID | 200 request state/version/submittedVersion, members, bases, proposed snapshots and decision if present; 401/403/404/503 |
| `PUT /api/v1/manage/change-requests/{id}/places/{placeId}` | Operator author or administrator (including another author's draft); audited version check | `{version,revisionId,baseHeadVersion,action,content}` complete typed place snapshot | 200 `{version,revisionId}`; reserves new identity on first addition; replaces only draft member; 400/401/403/404/409/422/503 |
| `PUT /api/v1/manage/change-requests/{id}/categories/{categoryId}` | Same draft author policy | `{version,revisionId,baseHeadVersion,action,content:{iconKey,translations}}` | 200 `{version,revisionId}`; draft only; 400/401/403/404/409/422/503 |
| `DELETE /api/v1/manage/change-requests/{id}/places/{placeId}` | Same draft author policy | Quoted request-version `If-Match` | 200 `{version}`; removes draft member only, never withdraws public place; 400/401/403/404/409/503 |
| `DELETE /api/v1/manage/change-requests/{id}/categories/{categoryId}` | Same draft author policy | Quoted request-version `If-Match` | 200 `{version}`; draft membership only; 400/401/403/404/409/503 |
| `PUT /api/v1/manage/change-requests/{id}/ownership/{businessId}` | Operator author or administrator; recent reauth at activation | `{version,revisionId,baseBusinessVersion,ownerAccountId}`; nullable owner means unassignment | 200 `{version,revisionId}`; draft only, target must be an active business_owner; no account creation or live mapping change; 400/401/403/404/409/422/503 |
| `DELETE /api/v1/manage/change-requests/{id}/ownership/{businessId}` | Same draft policy | Quoted request-version `If-Match` | 200 `{version}`; removes proposed member only; 400/401/403/404/409/503 |
| `POST /api/v1/manage/businesses` | Operator/admin | Implemented `{name}`; server-generated ID | 201 `{business}` unassigned identity/version; identity reservation only, relationships need approval; 400/401/403/409/422/503 |
| `GET /api/v1/manage/owner-candidates` | Operator/admin assignment task | Bounded cursor/search | 200 `{items:[{id,email}],nextCursor}` active owner-role accounts only; private no-store, no unrelated role/hash/session fields; 400/401/403/503 |
| `POST /api/v1/manage/change-requests/{id}/submission` | Request author with operator or administrator role | `{version}` | 200 `{state:"submitted",version,submittedVersion}` after nonempty-set validation; 400/401/403/404/409/422/503 |
| `POST /api/v1/manage/change-requests/{id}/decision` | Administrator reviewer; self-approval allowed with attribution | `{version,submittedVersion,outcome:"approved"\|"rejected",reasonCode?,reason?}` | 200 `{state,version,submittedVersion,decision,catalogRevision,removalOperationId?}` after atomic decision; 400/401/403/404/409/422/503; rejection requires controlled reasonCode; reason is optional erasable text |

Private list default/proposed maximum limits are deployment settings to choose
before implementation; enforce finite positive capped values and opaque cursor
scope, ordered by immutable ID. New public catalog stays unpaginated for the
current local-filtering contract until a measured replacement is designed.
Owner response derives IDs from account/business joins. Other businesses' public
pages remain publicly accessible; this is not a secrecy rule for published HTML.
The [implemented assigned-business contract](../../../features/FEAT-001-ownership/records/owner-business-http-ui.md)
supersedes the proposed `/owner/pages` projection: it also represents assigned
businesses with no public page and constructs existing bilingual paths in the UI.
Report submission/base-revision receipts remain a separate pending contract.

Administrator-owned drafts follow the same submission/base/decision checks;
author and reviewer may be the same administrator, but all actor fields are derived
server-side. Retention is owner-confirmed: no automatic request deletion, TTL or
hard-delete endpoint. Existing member DELETE routes edit draft membership only.

The first administrator is provisioned offline directly in the database, not
through a public bootstrap endpoint or a credential-bearing schema migration.
Administrators provision operators/owners; full administrator authority also
includes promoting eligible accounts through the audited role-change route.
Account creation/reset responses are the explicit one-time temporary-password
exception to normal secret-free DTOs; exclude them from caches, logs and telemetry.
No public registration or automated email delivery is introduced. Temporary
credentials expire after 24 hours and cannot authorize management before change.

Operators reserve internal business identities and propose business-owner and
place-business associations, but cannot provision accounts or grant roles. A
business has at most one approved owner; one owner may have multiple businesses.
Approval rechecks active owner-role targets and both head/business base versions.
Pending reassignment must not expose business records or pages to the new owner.

## Payload boundaries

Public catalog v1:

```json
{
  "revision": "12",
  "categories": [{"id":"example-category","es":"Ejemplo","en":"Example","icon":"nature"}],
  "places": [{"id":"example-place","name":"Example place","latitude":-9.3,"longitude":-76.0,"categoryId":"example-category","status":"published"}]
}
```

This is a synthetic schema example, not a tourism record or seed. Categories are
runtime data; `parseCatalog` must validate records against these definitions.
The compatibility `Place` projection preserves `nameEn`, descriptions, visit
notes, sources, sourceCheckedOn and contacts `{id,type,number,order}` when present.
No account, business ownership, audit or media-rights-evidence fields appear.

Draft place `content` contains categoryId, businessId, kind, coordinates,
optional arrival/address/review facts, es/en translations, contacts, media with
localized alt text, source associations, pricing items/quotes, lodging and features.
Each PUT replaces that complete member snapshot atomically: omitted optional
collections become empty and required fields cannot be omitted. IDs identify
children, never array positions. Reuse existing draft revisionId when replacing
that member; a new request/member uses a new UUID. Existing logical item/quote/
feature IDs retain place ownership across history. Reject unknown fields.
Null clears nullable values only. Frozen requests reject every content mutation.

Operator/admin draft content may propose place-business reassignment; it becomes
effective only with administrator approval. A separate ownership member proposes
which account owns a business. Neither path changes account role. Preserve these
distinct relationships and include affected-owner context in administrator review. First identity reservation uses
baseHeadVersion "0". Existing members capture the reviewed current head version.
Withdrawal content is the exact current head snapshot, copied server-side and
checked against the base; clients omit `content` for withdrawal. Never-published
withdrawal fails. No hard-delete, immediate pricing/publication or live-edit route.
Category withdrawal must include dependent reassignments or fail final-graph checks.

Public detail DTO extends public place data with localized access/hours/admission,
approved media descriptors `{url,width,height,alt,credit,sourceUrl,licenseUrl?}`,
features, lodging/room references, explicit attraction admission mode and
restaurant menu sections/dishes with highlighted flags. Rendering hides unavailable media with
the current fallback. Detail handlers never serialize `rightsEvidenceRef`.

Pricing item: `{id,kind,guests?,menuSectionId?,isFeatured,translations:{es:{name,features?},en?:{...}},quotes:[]}`.
Kinds are admission/room/dish/other. A dish requires a same-snapshot menu section;
only dishes may be featured. `menuSections:[{id,order,translations:{...}}]` is
part of complete place content. Names/descriptions remain text, never executable
HTML; no menu-ordering or payment contract is introduced.
Quote: `{id,audienceCode,priceKind,amountMin?,amountMax?,currencyCode?,chargingUnit,
validFrom?,validUntil?,checkedOn?,sourceId?,translations:{...}}`. Money is a decimal
string (e.g. `"120.00"`), never a binary-float calculation. Exact/from use one
amount; range requires two ordered amounts; unknown/on_request have neither
amount nor currency. Currency allowlist is PEN/USD in SQL and application validation; language never
implies conversion. `dish` is an explicit additional charging unit. Required
published room/dish/paid-admission quotes must be numeric and sourced; unknown/
on_request remain draft or optional-extra states.
Admission prose may be retained during import but must not conflict with active
structured quotes used for display.

## Concurrency, caching and compatibility

Management reads distinguish request `version`, immutable `submittedVersion`,
identity `headVersion`, ownership `baseBusinessVersion` and global `catalogRevision`; all are decimal strings.
Draft writes check/increment request version once for all children. Submit freezes
membership/content and records the incremented version as submittedVersion.
Decision checks both expected tokens and every persisted content/ownership base,
with recent reauthentication for approval and ownership transfer. Missing
preconditions yield 400; stale request/base, frozen_request, duplicate IDs and
decision_conflict yield 409 with distinct stable codes. Field/publication graph
violations yield 422. Inaccessible requests yield 404 after authentication.

Rejected decisions use reasonCode `content_invalid`, `source_missing`, `conflict`
or `other`; optional `reason` is stored only in an erasable review note. Approval
omits both reason fields. No retained decision/audit record copies the note.

After an ambiguous decision timeout, retry the identical submittedVersion,
outcome, reasonCode and still-intact optional reason. Once decided, return the original stored decision before
checking the now-stale expected request version, after current authorization;
its catalogRevision is the activation's revision recorded in the decision audit event.
A different outcome/reasonCode/submission conflicts. If removal has erased the
note, never reconstruct it from a retry, hash or original response cache. Return
only the metadata receipt on a metadata-only retry; a retry carrying text for
that removed request fails with 409 `redacted_content`. Repeated submission with the
same pre-submission version returns the existing submitted result while state is
submitted; otherwise refresh with GET. Draft PUT/DELETE retries re-read after
ambiguity rather than automatically reapplying a new expected version. Creates
use client-generated IDs and conflict on reuse; never retry with a fresh ID.
Decision auditing stores the activation catalog revision (rejection stores the
observed revision, possibly "0") as `audit_events.catalog_revision`. Its
resource_version records the resulting request version. A partial unique index
permits one `review.decision` event per request so a later retry is stable.

Catalog ETag derives from a consistent published revision plus contract version;
HTML/detail locale participates in validators. Private endpoints never respond
from a shared public cache. Mutation responses are sent only after commit.
The server must not accept content writes that bypass revision/audit updates.

Contract tests planned: old array client; new runtime categories; HTML/API parity;
both locales and missing translation fallback; no private fields; 401/403/404
matrix; owner's assigned pages and empty state; price states; referenced deletion;
stale edit; invalid child IDs; duplicate create; withdrawn page; session revocation;
consistent revision under concurrent read/write. No tests were executed here.

## Synthetic review example and contract checks

Example only, not tourism seed data: GET a draft request at version "3" with
place member baseHeadVersion "5"; PUT its complete changed snapshot with version
"3" -> request "4"; submit `{ "version": "4" }` -> submittedVersion/version "5".
Administrator sends `{ "version": "5", "submittedVersion": "5", "outcome":
"approved" }` -> request "6", place head "6", and one new global catalog revision.
An intervening approval moving that place head from "5" causes stale_public_base
and no activation. The rejected alternative keeps the place head at "5".

Extend planned contract tests with frozen children/membership, old public content
during pending/rejection, missing/foreign IDs, stale base, multi-member atomicity,
category dependencies, withdrawal/republication, role revocation, concurrent
decisions and identical/conflicting decision retries. Confirm legacy array and
HTML/detail/owner parity before and after approval. Endpoints remain unimplemented;
these examples have not been executed or validated as OpenAPI.
