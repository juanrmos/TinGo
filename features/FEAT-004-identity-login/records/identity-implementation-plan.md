# Identity transaction slice

Scope: PLATFORM-FR-010 and selected identity/session rules from
[owner decisions](../../../docs/02-requirements/owner-decisions.md), continuing on `feature/database-role-isolation`.
No HTTP route, real bootstrap or Node/SSR deployment is authorized by this slice.

## Objective and acceptance

Implement the first identity use cases behind explicit ports: controlled first
administrator creation, credential verification, opaque session creation/read/
revocation, recent password reauthentication and own-password change. Confirm
atomic account/audit/session transitions and current account status/version under
concurrency, without giving runtime direct identity or catalog table writes.

Acceptance: one first administrator under two observed competing transactions;
bootstrap audit failure leaves no account; an expired temporary password denies
both login and existing session; own password change atomically audits/revokes
all prior sessions/rotates the token. Idle and absolute expiry are server enforced;
passive reads do not renew activity, reauthentication does not extend absolute
expiry, and current role/status is resolved on every protected use-case read.

## Repository evidence and implementation

Existing: 48 tables, three immutable baseline migrations and the closed runtime
role profile. Existing Node 24.15.0 and cached Node 24.22.0 both expose native
asynchronous Argon2. Select Node's maintained implementation rather than adding
a password-hashing dependency; preserve the chosen Argon2id floor (19456 KiB,
two passes, one lane), 16-byte random salt, 32-byte tag and PHC v19 encoding.
No custom cryptographic algorithm or fallback hash is introduced.

1. Add pure password validation in `src/domain/identity.ts`; place use cases and
   typed ports in `src/application/identity`. Infrastructure supplies native
   cryptography and parameterized PostgreSQL calls without leaking SQL rows.
2. Add `1792627200003_identity_sessions.sql`, preserving the first three hashes.
   SECURITY DEFINER entry points use fully qualified relations and a fixed
   `pg_catalog, pg_temp` search path. PUBLIC has no function/schema access;
   runtime receives an explicit allowlist, excluding offline bootstrap and
   internal hash-bearing context helpers.
3. Keep private credential/hash retrieval limited to the trusted server verifier.
   SQL rechecks expected credential hash/version and active/temp state while
   holding the account lock. All session transitions lock account before session.
   Bootstrap and future administrator creation/demotion share advisory lock
   `(846207,1)` before account locks. First bootstrap records actorless audit only
   for `account.bootstrap`; ordinary password changes attribute their actor.
4. Add a private-terminal-only offline CLI using protected migration secrets,
   explicit database identity and nonprivileged migration login. Prompt for email,
   generate a random temporary password, and display it once only after commit.
   The generated-secret flow follows the selected random initial-credential rule;
   no password is accepted in command arguments or passed to SQL in plaintext.
5. Validate five cryptography/policy tests and 12 actual PostgreSQL identity cases
   with distinct logins, rollback faults and competing transactions. Retain all
   migration, role, SQL, storage-race and application regression checks. Compile
   the static app to confirm unused server modules do not affect public delivery.

## Trust boundaries and remaining work

The runtime database credential is trusted server authority, never an end-user
credential. A holder can call credential/session entry points; password proof
occurs in the application service, not by comparing plaintext in PostgreSQL.
Database grants protect schema/audit/catalog from raw writes, not a compromised
server's ability to act through its granted identity functions. Future catalog
mutations must recheck the session/current role/assignment inside their own
transaction; a previously returned principal is not sufficient authorization.

No HTTP login is exposed. Cookie delivery, same-origin/CSRF checks, bounded
account/IP throttling, request/body limits, compromised-password list, deployment
secret/log redaction settings and target-host Argon2/pool measurements remain
gates before exposure. Application account creation/reset/role management and
last-active-administrator enforcement remain a separate capability; their future
functions must use the documented administrator lock and reconcile assignments.
An already disabled account never authorizes a session, but raw owner test SQL
does not stand in for implemented account-management/session-revocation workflows.

The pool/driver is injected into the store; only existing database tooling imports
the installed pg package. App runtime dependencies and static delivery are
unchanged until the scoped Node adapter integration. No database capacity,
real-device, browser acceptance or full authentication deployment claim is made.

## Verification and recovery

Run `node tools/database/verify.mjs`, artifact tests, `npm.cmd run check`,
`npm.cmd test`, `npm.cmd run build` and the disposable versioned PostgreSQL suite
documented in [the database runbook](../../../database/README.md). Snapshot comparison
normalizes LF/CRLF, matching the manifest policy while checking all definitions.
Failed SQL operations roll back; test-only databases/roles/containers are removed.
The migration is forward-only and must be immutable after delivery; fixes before
delivery refresh only its new manifest entry and the generated snapshot. No real
account, migration, dependency installation, commit, push or deployment is part
of this work. Exact executed outcomes belong in [validation](../../../docs/05-delivery/validation.md).

Sources: [Node 24 Argon2](https://nodejs.org/docs/latest-v24.x/api/crypto.html#cryptoargon2algorithm-parameters-callback),
[PostgreSQL function security](https://www.postgresql.org/docs/18/sql-createfunction.html),
[locking](https://www.postgresql.org/docs/18/explicit-locking.html).
