# Administrator approval before publication

Owner-confirmed 2026-10-21: operator changes require administrator approval
before publication. Bulk migration is a later stage, not authorized for execution
by this decision. This supersedes the earlier open publication decision.

## Confirmed behavior and acceptance

- Operator creates/submits proposed catalog changes; only administrator approval
  can activate them publicly. This includes edits, prices, categories and removal
  requests that affect published content.
- Until approval, visitors and business owners continue to see the latest
  approved public version. A new unapproved place has no public page.
- Rejection does not change published content. Approval must atomically activate
  the reviewed version, update the public revision and record its administrator.

Acceptance: propose a price edit, inspect public HTML/catalog and the owner's page
before approval, then approve and verify all three resolve the approved values.
Repeat with a new place and removal request; rejected changes must not leak.
These are planned checks, not executed evidence.

## Revision design continuation — 2026-10-21

The [revision storage and transaction proposal](revision-design.md) now supplies
typed place/category snapshots, grouped requests, public pointers, optimistic
base checks, decision attribution and acceptance cases. The SQL draft has been
extended accordingly. This supersedes the earlier single-state limitation;
it remains a review artifact, not an executed or complete production migration.

## Scope and next review

The revised schema and contracts describe an initial review workflow. They do not
implement runtime immutability, role enforcement, approval transactions or data
imports. Owner-confirmed: administrators may approve their own changes with
authorship/decision attribution; drafts are retained without automatic deletion.
The latest [owner decisions](../../02-requirements/owner-decisions.md) confirm operator-proposed
relationships and latest-change review. Administrator may edit others' drafts
with version checks/audit; submitted versions remain frozen. Ownership changes
join the same grouped request and atomic activation protocol.
The [database suite](../../../tests/postgres/README.md) now passes on disposable
PostgreSQL; full backend/public acceptance below remains unimplemented.
