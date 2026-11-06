# Administrator account management — 2026-10-23

Implemented locally after the [login UI](../../FEAT-004-identity-login/records/login-ui.md), following the
[increment plan](account-http-ui-plan.md). The owner requested continued
implementation. Existing uncommitted work and the new permanent organization
instructions are preserved. No commit, push, real provisioning or deployment is
part of this increment.

## Delivered workflow

An unrestricted administrator sees Manage accounts in the account entry. It opens
a focused account workspace without repeating the welcome. The administrator
confirms their password, then creates operators/business owners or opens an
existing account by ID. The workflow reads current role/status/version, changes
access with confirmation, and resets a password with a separate confirmation.
The server retains the final authorization decision; hiding a button is not a
permission check. Operator, owner and restricted sessions cannot use these APIs.

Creation/reset returns a generated temporary password only after successful
persistence. It starts masked, can be revealed manually and can be dismissed.
Leaving/back, discovery, sign-out, page hide, backgrounding or a changed principal
clears it. It is never put in Web Storage, a URL, logs or an automatic clipboard
operation. The administrator delivers it privately. Own-password changes continue
through the existing password form; the UI does not reset its own administrator
password via the generated-secret workflow.

Stale account versions require reopening the record; writes are not replayed.
Expired assurance returns to password confirmation without replaying the action.
Lost/restricted/changed authority closes the workspace and returns to sign-in.
Network/service errors distinguish an unconfirmed write from a safe read retry.
An uncertain reset must not be repeated blindly. The subsequent
[account directory](../../FEAT-013-management-directories/records/management-lists-search.md) now supports email search,
role/status filters and paginated record selection to recover an account ID before
an explicit reset. Duplicate email prevention
does not make creation or reset idempotent. No automatic email delivery exists.

## HTTP and modular ownership

The [API inventory](../../../docs/03-design/data-platform/api-contract.md) documents POST creation, GET lookup,
PATCH access and POST password reset under `/api/v1/admin/accounts/`. Canonical
paths have trailing slashes and reject queries. Creation takes `{email,role}`;
the existing service generates the ID. PATCH takes the complete
`{version,role,status}` decision. Reset takes `{version}`.

The account DTO is `{id,email,role,status,version,passwordChangeRequired,
temporaryPasswordExpiresAt}`. Versions are decimal strings. Responses, errors and
temporary credentials are no-store and never expose rows, hashes or session
tokens. Creation provides Location. Known conflicts include duplicate email,
stale version, last administrator and active assignment conflicts.

`src/server/identity/account-http.ts` owns account operation routing/DTOs.
`src/server/auth.ts` retains the shared exact-origin, forwarded-peer rejection,
cookie parsing, CSRF, bounded JSON and admission/concurrency boundary. It resolves
fresh authority before calling account services or hashing. SQL repeats permission,
freshness and version checks inside the existing locked transaction. Successful
mutation attempts count as interaction without extending absolute session expiry;
account GET remains passive. Only explicitly enabled auth composes the existing
account service/PostgreSQL adapter into runtime.

Browser transport is in `src/infrastructure/http/`, markup in
`src/components/identity/`, and interaction/credential lifecycle in
`src/ui/identity/account-management.ts`. The existing access controller supplies
current identity and handles session-loss recovery. Static/public-only builds
do not render account management or enable its endpoints.

## Validation and remaining work

TypeScript and all 108 default Node tests pass, including six account HTTP
contracts and three account browser-transport tests. Nine migration checksums,
the review snapshot and eight artifact tests pass unchanged. Both release tests
and the connected build pass. The import graph covers 84 source modules/175
edges without cycles, unresolved imports, forbidden domain dependencies or server
code reachable from the browser entry.

`tests/browser/account-management-browser.py` passes on the isolated fixture:
real components, auth HTTP and account services with synthetic in-memory storage,
actual Argon2id temporary credentials and native Chromium cookies. It covers
valid/invalid reauthentication, create/read/access/reset, new restricted owner
login, stale assurance, version conflict, secret masking/cleanup, expiry and mobile
overflow. Screenshots mask generated passwords and stay in
`.cache/account-management-ui/`. Existing access-entry browser scenarios pass.

The full disposable PostgreSQL 18.6/Node 24.22.0 run passed 96 SQL cases, two
storage races, eight migration lifecycle, 16 role, 12 identity, 12 account,
17 ownership, 18 content, seven public DB/HTTP and 18 auth/account HTTP cases.
The six new built-server cases cover role/freshness denial, committed provisioning,
duplicate-email conflict, new-account password change, reset/revocation, stale
access versions, and origin/CSRF/proxy/ID boundaries. Both disposable containers
were removed and both test HTTP servers stopped. Evidence:
`.cache/postgres-migrations/report.json`. The test-only administrator promotion
is restored before later last-administrator tests run.

Public browser regression passes ten no-JavaScript pages plus modal/history/
locale/share flows, and 23 recovery scenarios, without page errors or external
requests. `git diff --check` and local Markdown file-link validation pass.
Synthetic browser stores alone do not establish
SQL transaction semantics, real HTTPS/proxy deployment or other browsers'
acceptance. Existing direct-Node-only auth restrictions remain. Catalog/ownership
management, full role destinations/dashboards, owner reporting, account lists/search
and production acceptance remain subsequent increments. No new dependencies or
migrations were added.
