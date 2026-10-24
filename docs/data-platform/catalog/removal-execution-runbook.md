# Reviewed removal, physical cleanup and restore replay

Status: implemented locally, 2026-10-24. Extends the [manifest/status prerequisite](removal-manifest-runbook.md)
and the [accepted removal design](../requirements/reports-metrics-removal-design.md).
The owner authorized this implementation. No real catalog or media was erased by
the development session; all destructive verification used owned disposable data.

## Scope and execution plan

The initial operational flow removes one complete place after an administrator
has approved its withdrawal through the existing content workflow. The request
must contain exactly one place withdrawal, no category/ownership members, and
still be the current withdrawn head. The reviewing administrator must remain
active and unrestricted. A restricted offline migration operator explicitly
authorizes permanent removal with `prepare`, then runs `execute`.

This is an operational continuation after normal withdrawal approval, not a new
browser erase action. Public withdrawal itself still does not prove erasure.
Preparation freezes the identified resource scope; execution atomically erases
database copies and creates cleanup tasks. Physical deletion runs outside database
locks. A removal is complete only after current independent export, database
absence proofs and successful cleanup receipts. No runtime erasure grant is added.

Milestones: derive reviewed scope and reject shared resources; persist independent
intent before erasure; erase relational payloads/rebucket views atomically; run
bounded leased cleanup; replay an older database/media backup while access stays
closed; verify existing workflows. Migration sixteen is additive and preserves
the previous fifteen checksums. Installed migrations remain forward-only.

## Covered copies and boundaries

Scope derives all place revisions, including draft and historical snapshots,
their public-ID mapping, associated business/media/source payloads, upload rows
including hashes/evidence, and review notes on related content/ownership requests.
Revision envelopes, opaque logical IDs, report/review receipts and audit metadata
remain. Related draft/submitted requests are blocked without changing historical
decision states. Public-ID removal makes old URLs unavailable. A fixed generic
removed-place bucket receives historic page views without retaining route labels.

Any associated media, physical storage key, source or business used by another
place's live, historical or draft snapshot rejects preparation/erasure with
`removal_plan_required`. No unrelated place or shared asset is silently removed.
Such cases need a separately reviewed replacement or broader scope first.
Database fences reject new payloads, mappings, upload metadata, notes and new
associations for covered identities. Existing redaction guards remain active.

This is complete-place operational removal, not a generic partial-field/category
editor or arbitrary text search. Unlinked copies or external source repositories,
CDNs, third-party/browser caches and independently served static deployments
require their own coverage/serving controls. Connected builds exclude static
fixture images and media serving rechecks current eligibility before ETags.

## Before operating

Use the restricted migration login with explicit `TINGO_MIGRATION_DATABASE_URL`
and `TINGO_MIGRATION_DATABASE`. Set absolute `TINGO_REMOVAL_MANIFEST_DIR` and
`TINGO_MEDIA_ROOT` to separate private directories. Initialize the independent
ledger before any operation using the prerequisite runbook. Keep it outside the
database/media backup set; never replace it with an old backup's copy.

Stop application writers, image decoders and cleanup workers before destructive
commands, and set `TINGO_REMOVAL_OFFLINE=1` as the operator's explicit assertion
that this is done. A database maintenance fence also blocks subsequent application
queries, including already initialized runtime pools. It does not drain filesystem
work already in flight, so stopping writers remains required. Do not use these
commands against a static host/CDN that can still serve removed bytes.

Bind the media root to the dataset once with `bind-media`. Binding refuses trees
with links, hard-linked bytes, unsupported files or unbounded nesting. The marker
contains only the dataset UUID; it authorizes management of this private media
tree, not an arbitrary project/backup directory. Public/build roots are refused.
Do not bind a root containing unrelated files.

## Commands

With the environment above set, choose `$approvedWithdrawalId` from the reviewed
content request. Keep `$removalOperationId` stable through uncertain retries:

```powershell
node tools/database/removal-workflow.mjs bind-media
node tools/database/removal-workflow.mjs inspect $approvedWithdrawalId
$removalOperationId = [guid]::NewGuid().ToString()
node tools/database/removal-workflow.mjs prepare $approvedWithdrawalId $removalOperationId privacy
node tools/database/removal-workflow.mjs execute $removalOperationId
```

`inspect` is read-only and prints opaque place ID, current head and target count.
`prepare` is an explicit irreversible intent, with controlled reason
`owner_request`, `privacy`, `rights` or `editorial`. It requires the reviewed
withdrawal and a bound store, creates immutable coverage and commits maintenance
with that preparation. A failed preparation rolls back its fence and intent.
An identical operation/request/reason retries safely; conflicting reuse fails.
Preparation cannot be silently cancelled or edited into a different removal.

`execute` syncs and reads back the independent ledger before acknowledging intent
and erasing anything. The database transaction verifies current reviewed head and
exported coverage, redacts payloads, removes mappings/registry data, rebuckets
metrics and queues private locators. SQL failure rolls back database erasure;
the exported authorized intent survives for safe retry/replay. Execute retries
do not duplicate deletion/audit effects. Never roll back by restoring removed data.

Cleanup defaults to 100 tasks per invocation. Claims use private one-minute leases
and `SKIP LOCKED`; files are deleted outside database transactions. Failures retain
the locator, set failed/retry state and wait one minute before a new claim. A lost
receipt leaves an expiring lease; a later attempt safely accepts already-missing
files. Resume or drain larger batches with:

```powershell
node tools/database/removal-workflow.mjs cleanup
```

The worker verifies absolute containment, parent/leaf types, dataset binding and
physical identity against still-retained files. It refuses traversal, symbolic
links, hard links and shared bytes. For an uploaded object it removes all bounded
immutable derivatives under that opaque object ID. Empty parents are removed
with nonrecursive `rmdir`; the root and nonempty directories remain. Receipts
remove locators only after successful deletion; status never includes paths.
Failure leaves maintenance closed until cleanup and verification complete.

## Restore replay

Restore the database and media only while application/workers remain stopped.
Retain the current independent ledger and dataset-bound media root. Then run:

```powershell
node tools/database/removal-workflow.mjs replay
node tools/database/removal-manifest.mjs verify
```

Replay commits a durable restore/maintenance fence first. It imports missing
opaque operation/target coverage, checks existing metadata against the independent
ledger, rejects unexported/conflicting/unsupported coverage and shared surviving
usage, then reapplies typed erasure/rebucketing in one database transaction.
Absent post-backup envelopes are treated as absent, not fabricated. Missing actor
accounts require a reviewed identity-metadata repair first; replay never invents
credentials or accounts. Existing irreversible markers cannot be overwritten.

After leased cleanup, replay reconciles the stopped media tree against the
replayed database's retained keys. It removes orphan image files from an older
media backup, preserves every retained file, and refuses missing retained files,
unknown file types or links before reconciliation deletion. A private receipt
records successful reconciliation. Restore cannot finish merely by draining jobs:
that reconciliation receipt, exact independent coverage and completed operations
are all required to release maintenance. Retry `replay` after repair; do not clear
flags manually. Idempotent replay preserves aggregates and creates no duplicate
removal operation. No automatic backup expiry, scheduler or external cache purge
is configured by this increment.

## Verification

| Acceptance | Evidence |
| --- | --- |
| Reviewed current single-place withdrawal and shared-resource rejection | `tests/postgres/removal-execution.test.mjs` |
| Independent intent precedes database erasure; uncertain execute recovery | Real export/read-back assertion and simulated lost cleanup receipt |
| Private/history/business/URL removal; honest audit and view totals | Relational absence, null historical snapshots, stable audit and rebucketing assertions |
| Missing-file retry, retained-byte protection and safe path handling | New worker tests plus `tests/unit/catalog/removal-cleanup.test.mjs` |
| Maintenance affects an already initialized runtime pool | Real restricted-pool query before/after preparation and completion |
| Old backup cannot resurrect content or orphan images | Actual pre-erasure `pg_dump` restored into a new database, replay and media reconciliation |
| Failed reconciliation cannot reopen serving | Unknown-file injection, persistent maintenance and denied premature completion |
| Existing workflows remain usable | Default, build/release, disposable PostgreSQL and Chromium workspace suites |

Executed checks include TypeScript, 165 default tests, eight database artifacts,
sixteen-migration verification, connected build, static release checks and the
new real-dump erasure/replay test. The existing PostgreSQL/Chromium workspace
flows pass. Full PostgreSQL integration passes 96 SQL cases/two races, eight
migration lifecycle, 16 role, 12 identity, 12 account, 17 ownership, 18 content,
seven public database/HTTP and 24 private HTTP cases. Evidence is recorded in
`.cache/postgres-migrations/report.json`. All owned test containers and private temporary files are
cleaned up; real credentials/data are not test inputs.

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run db:verify
npm.cmd run test:database-tools
npm.cmd run build:server
node --test tests/postgres/removal-execution.test.mjs
node --test tests/postgres/content-workspace.test.mjs
npm.cmd run test:release
```
