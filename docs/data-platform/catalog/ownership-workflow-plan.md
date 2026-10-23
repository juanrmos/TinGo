# Reviewed ownership transaction slice

Prepared 2026-10-22. Implements PLATFORM-FR-011/012/013 and the ownership
part of the accepted revision workflow. This is the first business transaction
slice after account lifecycle; place/category revision services and HTTP/UI
integration remain subsequent increments.

## Objective and acceptance

Administrators/operators create private business preparation records and draft
requests. Operators access only their own requests; administrators can edit any
draft. Saving replaces the ownership member set with explicit business bases and
new revision IDs, increments the request version once, and audits the actual actor.
Submission freezes a nonempty set. Only a recently reauthenticated administrator
can approve/reject the exact submitted version. Approval atomically checks all
business versions and current active owner roles, changes every assignment,
increments each business once and the catalog once, and records the decision.
Rejection leaves public state unchanged. Exact decision retries return the original
decision/catalog revision; different decisions/reasons conflict. Blocked/removed
content cannot be approved. Submitted payload/membership cannot be edited.

## Repository constraints and implementation

Use existing change_requests, business_ownership_revisions, business_owners,
business_payloads, catalog_state and audit_events. Add a sixth forward-only SQL
migration; preserve the five published hashes. Keep the service/port independent
of pg/Astro. Runtime receives only six explicit functions, no raw table DML or
private SELECT. Internal helpers have fixed search paths and no runtime grants.
No dependencies, real accounts, catalog imports, HTTP routes or deployment.

Lock order: advisory (846207,1), affected account rows sorted by UUID, actor
session, catalog_state for approval, request, businesses sorted by UUID. All
ownership functions use the same advisory lock as account administration; this
deliberately serializes this initial slice. Role changes therefore cannot race
new/pending/current ownership. Password operations lock only their account/session
and never acquire the advisory lock afterward. No external I/O inside locks.

This slice refuses requests containing place/category members instead of deciding
an incompletely validated graph. A future content slice must explicitly replace
that guard with whole-graph publication validation. Business names are private,
erasable preparation data. There is no rename/delete/owner self-assignment or
implicit owner account provisioning. A null proposed owner is a reviewed release
of the current association, including disabled-owner recovery. Pending proposals
are not silently rewritten to permit account role changes.

## Milestones and verification

1. Typed use cases, input bounds and narrow PostgreSQL adapter.
2. SQL creation/save/read/submission/decision and explicit runtime grants.
3. Disposable PostgreSQL integration with real separate runtime connections.
4. Update artifact manifest/snapshot, migration harness and continuation evidence.

| Risk / acceptance | Verification |
| --- | --- |
| Invalid IDs, bigint overflow, oversized/duplicate member set | Unit input tests; SQL repeats validation |
| Owner/other operator access, forced password change, stale reauth/session | Actual runtime role/session tests |
| Frozen membership, administrator draft edit attribution | Integration state/audit assertions |
| Two expected-version edits | Observed lock barrier, exactly one save |
| Stale business bases, multi-member partial failure | Approval rollback and unchanged assignments/counters |
| Disabled/demoted proposed owner, account-role reconciliation | Integration with existing account service |
| Competing decisions, exact/conflicting retries | Two connections and unique audit assertions |
| Audit failure | Injected failing audit trigger, no partial state |
| Removed/blocked content, mixed unsupported requests | Direct migrator fixtures then denied runtime operation |
| Restricted grants and historical migrations | Existing permission/lifecycle/storage suites and artifact checks |

Commands: `npm test`, `npm run check`, `npm run build`,
`npm run test:database-tools`, `npm run db:verify`, and the disposable runbook
command in `database/README.md`. No destructive rollback: correct with a new
migration. Static discovery remains operational while server integration is pending.
