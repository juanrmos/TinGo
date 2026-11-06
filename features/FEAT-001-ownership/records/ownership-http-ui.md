# Ownership proposals and review HTTP/UI — 2026-10-23

Implemented locally after administrator account management, following the
[increment plan](ownership-http-ui-plan.md). This delivers business-owner
relationship review; it does not implement catalog content editing or full role
dashboards. Earlier login/account changes and AGENTS.md instructions are preserved.

## Delivered workflow

Unrestricted operators and administrators have a Business assignments task in
the existing account entry. Reserving a new business is available through a
disclosure; it does not create an active owner or a public place. Users create or
open a proposal by ID, add/update/remove local assignment rows, save the complete
set and submit for review. Each row captures a business ID, reviewed business
version and proposed owner account ID; an empty owner proposes unassignment.
Owner-account IDs come from administrator provisioning. The subsequent
[management directories](../../FEAT-013-management-directories/records/management-lists-search.md) add business/proposal lists,
active-owner email search, pagination and inline selection into these forms.

The UI distinguishes unsaved rows/editor input from the saved request version,
and requires saving before submission. Saved drafts persist through the existing
database workflow. Unsaved browser work is cleared when leaving or hiding the
workspace; Back/reload warns before discarding local changes. Submitted and
decided proposals cannot be edited here. Conflicts require explicit reload and
review; the client never silently overwrites a newer version or replays a write.

Only administrators can decide. Review shows the current versus proposed owner
and business versions, attributed request state and decision. Stale assurance
prompts for password confirmation and requires an explicit second confirmation
of the decision; reauthentication does not automatically approve/reject. Rejection
requires a controlled reason. Approval activates the reviewed set atomically;
rejection preserves the active owner. New proposals and submissions never change
active ownership. The last approved public content is unaffected.

Current identity comes from the server. SQL enforces operator authorship and
administrator access; another operator's request returns 403 without a private
projection, while an unknown ID returns 404. Business-owner and restricted roles
cannot enter this workspace or use its endpoints. Lost/restricted sessions clear
private view state and return to sign-in. Object-level permission failures show
feedback without falsely claiming that the entire session was revoked.

## Contract and ownership

The [plan](ownership-http-ui-plan.md) documents exact bodies for business creation,
request creation/read, full member replacement, submission and decision under
`/api/v1/manage/businesses/` and `/api/v1/manage/ownership-requests/`. These are
dedicated ownership endpoints, refining the earlier generic request proposal;
existing implemented auth/account/public contracts remain compatible. Decision
requires both the viewed request version and submitted version. Client-supplied
actors, revision IDs and unknown member fields are rejected. Initial HTTP limit
is 25 members/8 KiB/five seconds. No hard-delete or automatic draft cleanup exists.

`src/server/catalog/ownership-http.ts` owns operation validation and DTO allowlists.
The existing auth boundary supplies no-store responses, cookie parsing, exact
origin/CSRF, forwarded-peer rejection, body bounds and fresh session capabilities.
Reads are passive; writes count as interaction without extending absolute session
expiry. Existing ownership services and PostgreSQL transactions recheck author,
role, assurance, frozen membership, business bases and valid owners.

Markup is in `src/components/catalog/`; browser behavior is in `src/ui/catalog/`;
HTTP DTO/transport is in `src/infrastructure/http/ownership-client.ts`. Browser
imports do not reach server, database or filesystem code. Default static and
connected public-only builds preserve their existing behavior.

## Executed verification

- TypeScript and 117 default Node tests pass: six new ownership HTTP contracts
  and three new transport tests supplement existing account/auth/domain coverage.
- Two release tests and the connected build pass; the nine existing migrations
  and SQL snapshot are unchanged.
- Ownership browser workflow passes in Chromium desktop/mobile: operator
  preparation, saved/unsaved distinction, frozen submission, administrator
  reauthentication without replay, approval/rejection, active-owner preservation,
  conflict/reload, session cleanup and owner-role denial. Existing login and
  account browser scenarios pass. No page errors or external requests. Evidence
  and screenshots: `.cache/ownership-management-ui/`. The fixture uses production
  components/auth/services with synthetic storage, not a real database.
- Full PostgreSQL 18.6/Node 24.22.0 disposable run passes 96 SQL cases, two storage
  races, eight migration lifecycle, 16 role, 12 identity, 12 account, 17 ownership,
  18 content, seven public DB/HTTP and 24 private HTTP cases. Six new built-server
  cases cover actual operator authorship, frozen proposals, no activation before
  approval, atomic activation, rejection, stale bases/versions and private route
  boundaries. The actual browser transport also parses real PostgreSQL-backed
  draft and approved DTOs successfully. Evidence:
  `.cache/postgres-migrations/report.json`; both containers removed and HTTP
  servers stopped. A subsequent UI-only disclosure refinement passes browser
  verification and a fresh connected build; HTTP production source is unchanged.
- Runtime graph: 88 modules/185 edges, no cycles, unresolved imports, forbidden
  domain dependencies or server modules in the browser closure. Impeccable
  detector reports no findings on the new UI targets.

## Historical continuation and current limits

No real accounts, businesses, assignments, migrations, dependencies, commits,
push or deployment were created by this task. Next: complete catalog content
editing and review, owner public-page lookup, role destinations/dashboards,
lists/search, media and reporting. Those features are implemented by subsequent
increments; see the current [implementation status](../../../docs/05-delivery/implementation-status.md).
Directories now support ID recovery by name/email/proposal search; creation is
not idempotent. Trusted HTTPS/proxy, other browsers,
assistive-technology/device and production acceptance remain separate.
