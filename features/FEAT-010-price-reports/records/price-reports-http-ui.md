# Owner price reports and staff inbox — 2026-10-24

## Scope and implementation plan

This increment implements PLATFORM-FR-020 from the
[confirmed requirements](../../../docs/02-requirements/landing-dashboard-alerts.md) and
[reporting design](../../../docs/02-requirements/reports-metrics-removal-design.md). An owner
inspects the current published prices, reports `changed` or `unchanged`, and
receives a private receipt. Operators/administrators triage an internal inbox.
Reports never replace prices, update public verification/source dates, submit a
draft or approve a publication. No note, attachment, replacement price or owner
contact field is accepted. Metrics, operational removal and production ingress
remain separate increments.

Execution order: restricted SQL transactions over the existing report tables;
application contracts and explicit HTTP projections; browser transport and owner/
staff forms in the established workspace; HTTP authorization/contract tests,
disposable PostgreSQL race/lifecycle cases and real Chromium task journeys.
No new dependencies or tables are introduced.

## Data, authorization and concurrency

Additive migration `1792627200012_price_reports.sql` uses the existing
`owner_price_reports`, `price_report_reviews` and metadata audit tables. First
twelve checksums remain unchanged; the manifest/snapshot now have thirteen versions.
Four narrow runtime EXECUTE grants expose context/create/list/review operations.
The actor/projection helpers and all raw report tables remain inaccessible to the
runtime. SECURITY DEFINER functions use a fixed search path and explicit schemas.

Owner operations require an active unrestricted `business_owner` session. Staff
operations require an active unrestricted operator or administrator. Administrators
cannot submit an owner's assertion. Reads are passive; writes recheck the current
principal and update interaction time. The HTTP boundary also enforces roles,
origin/forwarded-peer/cookie policy, CSRF on writes and exact bounded JSON fields.
All responses are private no-store/no-cache; no reports enter public projections.

Owner history requires original authorship **and** a current approved assignment
to the reported business. Reassignment does not transfer another owner's reports.
Staff retain metadata access after reassignment. Creation checks the current
eligible place/business and exact revision/head; unpublished/redacted/ineligible
pages cannot produce a fresh report. The same public catalog supplies the owner
inspection prices. The retained report intent contains opaque references/status,
not a copied tariff or old place/business name. Names and links in inbox/history
come only from the current eligible public page.

Creation/review serialize through the existing account administration advisory
lock, principal locks, then catalog singleton, relevant business/place or request
and report locks. Publication/assignment/rights changes therefore cannot activate
an invalid new report or stale draft link. Review requires the expected report
version. `acknowledged`/`dismissed` close it; `proposal_created` links an accessible
unblocked draft for the same place/business/head and keeps the report pending.
Operators may link only their own drafts; administrators may link an eligible
draft by any author. Staff prepare drafts through the existing Catalog content UI
and enter its request ID; linking does not create, submit or approve the draft.

Report/review IDs are client-generated UUIDs. Identical authorized retries return
the original operation's receipt without duplicate inserts/audit events; changed
immutable input conflicts and a foreign ID is unavailable. Report retry checks
current assignment before returning a receipt, but intentionally does not require
the original public head to remain current. A replayed receipt still carries the
derived current stale reason. An unconfirmed write can be retried after its public
base changes; a genuinely new report requires inspection of the new base.

`staleReason` is independently derived: `new_revision`, `association_changed`,
`unavailable`, or null. A stale pending report may be acknowledged/dismissed as
historical owner information; it cannot link a proposal against the current page.
No stale/unchanged report refreshes a public date. Initial engineering quota:
20 newly created reports per owner in a rolling hour, including closed reports;
identical retries remain available at quota. This bounds new owner submissions
without an external messaging service or visitor tracking.

## HTTP contract

All paths below include the existing trailing slash. A report DTO is
`{id,businessId,placeId,baseRevisionId,baseHeadVersion,status,state,version,createdAt,followupRequestId,publicId,name,currentHeadVersion,staleReason}`.
Versions are decimal strings; optional current public fields can be null.

| Operation | Input | Result |
| --- | --- | --- |
| `GET /api/v1/owner/price-reports/context/{publicId}/` | Assigned eligible public place slug; no query | 200 `{context:{businessId,placeId,baseRevisionId,baseHeadVersion,publicId,name,items}}`; only current public item names/quotes for inspection |
| `POST /api/v1/owner/price-reports/` | Exact `{id,businessId,placeId,baseRevisionId,baseHeadVersion,status}` | 201 `{report,replayed:false}`; identical retry 200 `{report,replayed:true}` |
| `GET /api/v1/owner/price-reports/` | Optional `after=<report UUID>` | 200 `{items,nextCursor}`; original/currently assigned owner's reports, both states |
| `GET /api/v1/manage/price-reports/` | `state=pending` (default) or `closed`; optional `after=<report UUID>` | 200 `{items,nextCursor}`; staff inbox |
| `POST /api/v1/manage/price-reports/{id}/reviews/` | Exact `{id,version,outcome,followupRequestId}`; null followup unless `proposal_created` | 201/200 `{report,replayed}`; versioned review receipt |

This concrete contract replaces the proposed cursor encoding with a report UUID
anchor: SQL resolves its `(created_at,id)` only inside the currently authorized
owner/staff-state scope, then selects descending by that pair. Page size is fixed
at 20. Refresh returns to the newest page; lists are not frozen snapshots. A
cursor whose assignment/state changed requires refresh. Unknown/duplicate query
fields, client limit/owner selectors and query fields on mutations are rejected.
Initial history omits the proposed optional business filter.

Failures: 400 malformed/extra fields/query; 401 session; 403 role/restriction/CSRF;
404 inaccessible assignment/context/ID/draft; 409 changed intent/version/base or
ineligible proposal; 422 malformed UUID/version/status/outcome/cursor; 429 hourly
quota; 503 unavailable storage/transport. Shared method/body/media/time bounds
remain enforced. Context contains allowlisted quote data, with no private evidence,
media locator, raw driver field or credential.

## Browser behavior and recovery

Owners open **Report price status** beside an assigned public page. The private
form displays the inspected head, public item names/reference amounts/audience,
source-check and validity dates, explicit reference-price guidance and a required
review confirmation. Only the controlled status is sent. No success is shown
before a validated receipt. Forms disable duplicate taps. If a write may have
succeeded but its response is lost, controls preserve the exact immutable intent
and UUID and offer **Retry same report/review**. A conflict clears that attempt
and requires a fresh inspection/review. Validation errors allow correction.

The staff section shows pending/closed filters, base/current revision, derived
staleness, current public-page link and linked draft ID. Stale entries disable the
draft-link choice. Closed/history DTOs do not expose a full review log; the
separate restricted review rows retain attributed outcomes. Acknowledgement is
explicitly owner information rather than independent editorial verification.

Both surfaces clear on password flow, hidden tab, logout, exit and destruction;
generation checks reject late results. Pending retry IDs are intentionally
memory-only: leaving the screen clears private state. After leaving an unconfirmed
write, inspect history/inbox before submitting a fresh action. There is no browser
persistence, background polling, external notification or real account mutation.
The workspace retains the existing English UI and responsive styles.

## Verification matrix and commands

| Acceptance/risk | Evidence |
| --- | --- |
| Roles/session, CSRF, exact input, private projections, safe cursor/filter and transport retry | Five new `tests/integration/http/price-report-http.test.mjs` cases |
| Current assignment, original authorship, no direct private reads | `tests/postgres/price-report-cases.mjs` and extended `owner-business-cases.mjs` |
| Retry race / competing reviews | Two actual PostgreSQL connections: one report insert and one successful competing expected-version decision |
| Stale public base, draft scope, closure without publication, quota and reassignment | Actual SQL/service lifecycle, public/catalog version comparison and current-head/rights changes |
| Owner inspection, both statuses, lost-success replay, staff closure/draft linkage, isolation and mobile reflow | `tests/browser/price-reports-browser.py`, run only by the disposable harness |

Run `npm.cmd run check`, `npm.cmd test`, `npm.cmd run db:verify`,
`npm.cmd run test:database-tools`, `npm.cmd run build:server`, then
`node --test tests/postgres/content-workspace.test.mjs`. The focused harness also
reruns existing content/image/owner journeys and cleans only its owned resources.
Never run the browser scenario against real development or deployed data.
`npm.cmd run test:release` checks public artifact isolation. The full pinned
PostgreSQL validation command remains in the [database test guide](../../../tests/postgres/README.md).

Executed: TypeScript passes; 149 default tests and eight artifact tests pass;
thirteen migration checksums/snapshot agree; connected build and two release tests
pass. The complete focused PostgreSQL/Chromium workflow passes, including the real
new-head and two-connection race cases above. No external browser requests or page
errors. Desktop/mobile screenshots were visually inspected. The full PostgreSQL
suite also passes: 96 SQL/two races; eight migration lifecycle; 16 role; 12 identity;
12 account; 17 ownership; 18 content; seven public; 24 private HTTP cases. Owned
test containers/servers were removed/stopped. Relative paths in changed documents,
unchanged prior migration entries and whitespace checks pass.

Screenshots and disposable evidence remain ignored in `.cache/content-workspace-integration/`;
full migration evidence is `.cache/postgres-migrations/report.json`. Native-device,
screen-reader and real ingress/operational validation remain separate.

Managed local databases apply this additive migration/grants on normal `npm start`.
No managed local migration, real account/report, push or deployment is included.
The owner authorized the containing local implementation commit. Rollback is a
reviewed forward-only correction; disabling
the UI/endpoint does not delete report intent, reviews or existing assignments.
