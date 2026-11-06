# Assigned businesses and public pages — 2026-10-24

## Scope and acceptance

PLATFORM-FR-013 / ACCESS-FR-007 require authenticated owners to find their current
approved business assignments and visit linked public pages. The existing
ownership proposal/approval workflow remains the only assignment write path.
Owner price reports, staff inbox, dashboard metrics and trusted production ingress
are separate increments.

Implementation order: add a restricted PostgreSQL lookup; compose a passive
authenticated HTTP endpoint with explicit DTOs; render the owner workspace with
browser transport and recovery; verify role/assignment/publication boundaries with
HTTP tests and real disposable PostgreSQL/Chromium journeys. No dependency added.

Acceptance: owners see only their own current approved assignments, including
businesses with no public pages; multiple assignments are traversable; proposals
do not change access until administrator approval; reassignment and revoked access
take effect on the next read. Public links use existing stable Spanish/English
place paths. Ineligible places produce no link. Empty/loading/error/retry states,
keyboard navigation and narrow layouts preserve usable account access.

## HTTP and database contract

`GET /api/v1/owner/businesses/` returns
`{items:[{id,name,places:[{publicId,name}],placesTruncated}],nextCursor}`.
Optional `?after=<business UUID>` selects the next page. Results are ordered by
business UUID, limited to 20 businesses and 100 eligible pages per business.
An explicit truncation message directs unusually large businesses to an
administrator; no full private catalog is downloaded. Refresh returns to page one.
Pagination is a current-state read rather than an assignment snapshot: refresh
after concurrent changes to review the latest list.

Only the signed-in account's assignments are returned. Administrators retain the
existing `owner_pages` capability but also receive only their own assignments;
there is no account selector or administrator bypass to another owner's list.
Operators and password-restricted accounts receive 403; absent/expired/revoked or
disabled sessions receive 401. Unsupported methods receive 405; unknown/duplicate
query fields 400; malformed cursors 422; unavailable storage 503. Responses use
no-store/no-cache and the existing origin, cookie and forwarded-peer protections.
Reads use passive sessions and do not extend idle expiry. No CSRF token is needed
for this read-only GET; no write operation is exposed.

Additive migration `1792627200011_owner_businesses.sql` introduces only
`tingo_review.owner_businesses(text,uuid)`. Its SECURITY DEFINER function uses a
fixed search path, rechecks session/restriction/role, joins current `business_owners`
to retained business payloads and uses the shared `tingo_public.eligible_places`
view for current approved place/category/image/source eligibility. Draft, withdrawn,
redacted or ineligible pages are excluded; businesses with no eligible page remain
listed. There are no contact-based ownership guesses, account emails, proposed
assignments, draft payloads, storage keys or rights evidence in the DTO.

The runtime receives one narrow EXECUTE grant; raw private tables remain denied.
The first eleven migration checksums are unchanged; manifest/snapshot now include
twelve migrations. Rollback is forward-only via a reviewed corrective migration.
The UI/endpoint can be removed without undoing business assignments or public data.

## Browser behavior

Only an unrestricted owner receives the assigned-business section in `/workspace/`.
Business and place names are inserted as text; paths are built with `placePath`.
Pagination announces counts and returns keyboard focus to the section heading.
Refresh clears stale entries before requesting current data; failures expose a
retry action. No background polling occurs. Session restoration refreshes the list.
Password changes, hidden tabs, logout, page exit and destruction clear the private
list; generation checks discard late responses. The private workspace does not
load a map or request geolocation. Public links use the normal discovery/detail
experience and its existing independent access rules.

## Verification

The focused HTTP suite is `tests/integration/http/owner-business-http.test.mjs`.
The disposable PostgreSQL harness `tests/postgres/content-workspace.test.mjs`
also runs `owner-business-cases.mjs` and `tests/browser/owner-businesses-browser.py`.
Never run the latter against real development or deployed data: it uses synthetic
accounts and expects the owned disposable fixture.

Executed successfully:

- `npm.cmd run check`: TypeScript passes.
- `npm.cmd test`: 144 tests pass, including four new owner HTTP/transport tests.
- `npm.cmd run db:verify` and `npm.cmd run test:database-tools`: twelve unchanged/
  additive migration checksums and the generated snapshot agree; eight tests pass.
- `npm.cmd run build:server` and `npm.cmd run test:release`: connected build and
  two static release isolation tests pass.
- `node --test tests/postgres/content-workspace.test.mjs`: actual PostgreSQL/
  Chromium content, image and owner journeys pass. Owner cases cover 22 assignments,
  pending/approved activation, multiple owners, passive reads, pagination, account
  scope, current reassignment, rights withdrawal, restricted/revoked/disabled access,
  retry, password-flow late-response cleanup, session restoration while hidden
  and 320/360/1440px layouts. The focused journey passes against the final build.
- Complete `tests/postgres/validate.py` with the documented pinned PostgreSQL and
  cached migration image: 96 SQL checks/two races; eight migration lifecycle;
  16 role; 12 identity; 12 account; 17 ownership; 18 content; seven public; 24
  private HTTP checks pass. Report: `.cache/postgres-migrations/report.json`.

Desktop/mobile screenshots were visually inspected. They are ignored under
`.cache/content-workspace-integration/owner-businesses-*.png`. Browser journeys
made no external requests and reported no page errors. Owned test containers and
servers are cleaned up by their harnesses. Native-device/screen-reader usability
and production ingress/operations remain outside this local verification.
No deployment, production ingress validation, real account changes, or automatic
approval of existing assignments is included. Managed local databases apply the
additive migration through the normal `npm start` migration/grant preparation.
