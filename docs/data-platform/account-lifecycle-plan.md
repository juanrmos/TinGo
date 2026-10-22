# Administrator account lifecycle

Continue PLATFORM-FR-010/011 and the identity policies in owner-decisions.md on
`feature/admin-account-lifecycle`. Implement server use cases, PostgreSQL adapters
and a fifth forward-only migration; no HTTP routes, real accounts or deployment.

Acceptance and verification:

| Rule | Evidence required |
| --- | --- |
| Only an active unrestricted administrator with reauthentication younger than 15 minutes can read/manage accounts | Runtime integration denials for operator, owner, expired/revoked/restricted/stale sessions |
| Creation/reset returns a generated temporary password only after commit | Real hash verification, 24-hour restriction, no hash in account projection |
| Changes use expected account versions | Stale and concurrent writes allow one transition |
| Reset and privilege/status changes revoke every target session | Old sessions fail after reset, disable, re-enable and role change |
| Account and attributed audit commit atomically | Injected audit failures roll back creation, reset, role/status and session changes |
| Never disable/demote the last active administrator | Single-admin rejection and observed competing two-admin transactions |
| Incompatible ownership must be resolved explicitly | Reject role changes with active assignments or draft/submitted ownership proposals; preserve frozen requests |
| Runtime remains least privilege | Explicit function grants only; private helper and raw table access denied |

Order: define typed account ports/use cases; implement narrowly granted SQL and
adapter; extend disposable integration tests and artifact checks; run types, unit
tests, migration/permission/storage suites and static build; record evidence.
Preserve all four published migration hashes. No dependencies are needed.

All administrator operations acquire advisory lock `(846207,1)` before locking
actor/target accounts in UUID order, then resolve the session under those locks.
This shares bootstrap serialization and prevents cross-administrator lock cycles.
Future ownership activation must lock the owner account before resolving role and
status; future draft/submission services must recheck assignments at commit.

An active administrator means `role_code=administrator AND status=active`, matching
the selected policy. Temporary-password restrictions still apply independently.
Disabling an owner retains ownership records for recovery. Changing its role is
refused while incompatible current or pending ownership exists: this is explicit
conflict reconciliation, not automatic rewriting/deletion of reviewed history.
No-op writes preserve version, sessions and audit; stale versions still fail.
Creation retries with a used email fail; reset retries with an old version fail.
On an ambiguous transport outcome, refetch state rather than automatically retry
a secret-producing operation. There is no email/password reset delivery service.

Rollback is transactional on failure; delivered migrations remain forward-only.
HTTP cookies/CSRF/throttling, UI, draft/review transactions and operational gates
remain subsequent work. Runtime is a trusted server credential, not an end-user
database login. See PostgreSQL's [locking rules](https://www.postgresql.org/docs/18/explicit-locking.html)
and [function security](https://www.postgresql.org/docs/18/sql-createfunction.html).
