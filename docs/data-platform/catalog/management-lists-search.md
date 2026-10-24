# Management lists and search

Status: implemented locally, 2026-10-24. Authorized continuation on
`feature/management-lists-search`, based on updated `develop` at `9ccbfdb`.

## Objective and acceptance

Administrators find accounts by email and filter by role/status before opening
the existing account editor. Administrators/operators find businesses by name,
eligible owners by email and accessible assignment proposals by business name
or proposal ID. Selection fills the existing editors; it never saves, submits,
resets credentials or approves implicitly. Existing direct-ID entry remains.

Operators see only their own proposals. Administrators see all eligible proposals.
Owner candidates expose only ID/email and include active business-owner accounts;
the account directory remains administrator-only with recent reauthentication.
Disabled candidates and removed business payloads are excluded. Every read repeats
current session/role checks in PostgreSQL and does not extend idle sessions.

## HTTP contract

All routes are private GETs under `/api/v1/`, canonical trailing slash, no-store.
Existing POST collection operations remain compatible. Parameters are optional,
unique and allowlisted; invalid parameters return `400 invalid_input`, invalid
values `422 invalid_input`. Search is literal case-insensitive substring, at most
80 Unicode characters, no control characters. Empty search lists eligible records.

| Route | Parameters | Result items |
| --- | --- | --- |
| `admin/accounts/` | `q`, `role`, `status`, `after` | `id,email,role,status,version,passwordChangeRequired,temporaryPasswordExpiresAt` |
| `manage/businesses/` | `q`, `after` | `id,name,version,ownerAccountId` |
| `manage/owners/` | `q`, `after` | `id,email` |
| `manage/ownership-requests/` | `q`, `state`, `after` | `id,name,state,version,authorId,updatedAt` |

All responses are `{items,nextAfter}`. Each page contains at most 25 items, ordered
by immutable UUID ascending; a lookahead determines `nextAfter` (last returned ID
or null). `after` is a UUID, not an offset. Filter changes restart pagination.
Pages reflect current data, not a snapshot; concurrent changes may change eligibility.
Proposal `name` is the first surviving member business name, or an explicit empty
proposal label. Open the record to review every assignment, its current head and
any removal block; the list is not a complete review snapshot.
Proposal search excludes requests containing category/place revisions, including
mixed requests. Empty drafts remain discoverable by ID or with empty search.
The existing write transactions recheck owner eligibility and business versions.

Missing/revoked/expired sessions return 401; restricted/wrong roles or stale
administrator assurance return the existing 403 errors. Reads never expose password
hashes, tokens, audit payloads or temporary passwords. No new runtime table grants.

## Implementation sequence

1. Add migration seventeen with two bounded security-definer read entry points,
   narrow runtime grants, manifest/snapshot and migration-count checks.
2. Extend owning application/store/HTTP/client contracts and route query validation.
3. Add inline search, filters, page navigation and selection to existing workspaces.
   Clear private results on close/session loss and reject late responses.
4. Verify unit/HTTP permission and input contracts, real PostgreSQL permissions,
   pagination and author isolation, browser selection/retry/mobile/cleanup flows,
   types, default suite, artifacts and connected/release builds.

Additive migration only; no real account/catalog mutations are required. Reverting
application consumers leaves unused read functions; SQL follows the repository's
forward-only policy and any database correction needs a reviewed migration. Production ingress,
shared/partial removal and PWA remain separate work.

## Executed verification and limits

- `npm.cmd run check` and `npm.cmd test`: TypeScript and all 169 default tests pass.
  Four new HTTP/client cases cover projections, passive reads, role/recent-auth
  denial, query allowlists, malformed values, canonical URLs and response validation.
- `npm.cmd run db:verify` and `npm.cmd run test:database-tools`: all seventeen
  checksums/snapshot and eight artifact tests pass; the first sixteen hashes match
  the base branch.
- `npm.cmd run build:server`, `npm.cmd run test:release` and
  `python tests/integration/build/public-places-output.test.py --site https://tingo.example`:
  connected build, two release checks and three generated public-output checks pass.
- `node --test tests/postgres/content-workspace.test.mjs`: actual disposable
  PostgreSQL directory checks and Chromium search journeys pass alongside the
  existing dashboard/content/media/owner/report workflows. Coverage includes 25/5
  account/business/proposal pages, active-only owner candidates, literal substring
  matching, mixed-request exclusion, author isolation, recent assurance and private
  grants. Browser checks cover filter/page/select, save/submit, administrator lookup,
  empty/error/retry, keyboard focus, private-result cleanup and late responses.
- Full pinned `tests/postgres/validate.py` with the documented Node sidecar image:
  96 SQL cases/two storage races, eight lifecycle, 16 role, 12 identity, 12 account,
  17 ownership, 18 content, seven public and 24 private HTTP cases pass.
  Migration-count/probe expectations were updated for the additive seventeenth SQL.
- Chromium reflow at 320/360/1440px passes with no external traffic/page errors.
  Account and assignment screenshots were visually inspected. Impeccable's
  mechanical detector returned no findings. Screenshots and database reports stay
  ignored under `.cache/content-workspace-integration/` and `.cache/postgres-migrations/`.

Owned test servers/containers are removed by their harnesses. The real managed
local database has not received migration seventeen in this continuation; normal
managed startup applies additive migrations/grants. No real password was read or
changed. Safari, assistive technology, real devices, production ingress and
large-directory performance were not validated. UUID-order pages are intentional;
the directory does not promise alphabetic sorting or snapshot consistency.
