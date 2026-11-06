# Reviewed removal, physical cleanup and restore replay

Status: implemented locally, updated 2026-10-25. Extends the [manifest/status prerequisite](removal-manifest-runbook.md)
and the [accepted removal design](../../02-requirements/reports-metrics-removal-design.md).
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

In the whole-place flow, any associated media, physical storage key, source or business used by another
place's live, historical or draft snapshot rejects preparation/erasure with
`removal_plan_required`. No unrelated place or shared asset is silently removed.
Use the reviewed resource-replacement flow below for shared media, sources or
businesses. Aliases pointing to the same physical storage key still require a
separate explicit coverage plan; they are never silently expanded.
Database fences reject new payloads, mappings, upload metadata, notes and new
associations for covered identities. Existing redaction guards remain active.

The resource flow erases complete typed resources and the snapshots containing
them. Migration nineteen also supports [exact scalar replacement and category retirement](../../../features/FEAT-006-removal/records/scalar-category-removal.md).
Scalar selectors remove matching snapshots of one place; they are not arbitrary text search.
Unlinked copies or external source repositories,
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

## Reviewed shared-resource replacement

Migration eighteen adds an offline resource plan for `media`, `source` or
`business`, selected by an opaque UUID. This is partial removal of a place's
content, with complete removal of the selected resource. It adds no browser
erasure endpoint, runtime grant or automatic erasure on ordinary approval.

First approve a normal grouped content request that replaces or withdraws the
resource in **every affected place**. All affected identities, including places
with historical/draft usage, must have their current head in that approved group.
The reviewer must remain an active unrestricted administrator at preparation and
execution. A surviving head must not reference the resource. The offline operator
then separately authorizes permanent erasure. An incomplete group, stale head,
unapproved request, resource alias or missing usage fails closed.

SQL derives every referencing revision from media associations, source associations,
price-quote sources or business links. A reviewed withdrawn head still retains a
private snapshot, so that current payload is included too. The plan removes those
entire withdrawn, historical and draft snapshots, their related review notes and selected resource metadata;
business ownership request notes are included. Revision envelopes, opaque IDs,
decision/report/audit receipts remain. A blocked draft cannot be reused. Clean
replacement snapshots, their public IDs, retained assets and per-place metrics
remain available. Resources merely appearing alongside the target are retained.
Literal copies in unrelated free text are outside this typed selector's coverage.

With the same stopped-writer/store configuration as whole-place removal:

```powershell
node tools/database/removal-workflow.mjs inspect-resource $approvedReplacementId media $resourceId
$removalOperationId = [guid]::NewGuid().ToString()
node tools/database/removal-workflow.mjs prepare-resource $approvedReplacementId $removalOperationId rights media $resourceId
node tools/database/removal-workflow.mjs execute-resource $removalOperationId
```

Replace `media` with `source` or `business` when applicable. The inspection returns
only the kind, opaque ID and derived target count. Preparation commits immutable
coverage and maintenance. Identical retries preserve intent; different arguments
under the same operation ID fail. Execution rechecks the exact derived coverage,
current approved heads and reviewer before database erasure, and requires durable
independent export. The existing leased cleanup and replay commands apply.
Future snapshots cannot reference the removed resource, while clean edits to the
same place remain possible. A later reviewed whole-place removal can cover already
redacted envelopes without changing their original irreversible markers.

On restore, apply the current versioned migrations before replaying the current
independent ledger. A backup that already contains approved replacements preserves
them. If a backup predates those replacements, replay redacts its covered old
heads and withdraws those places; it never fabricates missing replacement content.
Public IDs remain unless a later whole-place operation explicitly removes them.
Unrelated publications/files survive, and view totals remain conserved. Completion
requires absence proofs for every operation, including overlapping historic
revision coverage from a later whole-place removal. If an older backup contains
extra referencing revisions outside the independent coverage, replay stays closed
pending a reviewed coverage repair; never clear the gate to serve them.

For `category`, `address` and localized scalar selectors, follow the
[selector contract, coverage boundaries and commands](../../../features/FEAT-006-removal/records/scalar-category-removal.md).
Category removal requires its own grouped approved withdrawal and includes all
category revisions and its public-ID mapping. Scalar selection uses a source
revision UUID and never stores the selected value in independent metadata.

Migration twenty adds [phone/WhatsApp selectors](../../../features/FEAT-006-removal/records/contact-removal.md), using an
opaque source place-revision UUID. Selected source-channel numbers are covered
in both contact channels of the same place, regardless of contact ID or order.

Migration twenty-one adds [numeric price selectors](../../../features/FEAT-006-removal/records/price-removal.md). `prices.PEN`
and `prices.USD` derive numeric bounds from a source place revision, covering
matching amounts in the same place/currency/charging unit regardless of quote
identity, audience, order or minimum/maximum position. No currency conversion occurs.

Migration twenty-two adds the [source-menu selector](../../../features/FEAT-006-removal/records/menu-removal.md). `menu`
selects a revision's section/dish/child-quote identities and section/dish text,
covering reused identities and exact textual copies across menu fields/locales
within the same place. The approved replacement must be a complete valid menu,
or the place must have a reviewed withdrawal.

Migration twenty-three adds [literal snapshot-path selectors](../../../features/FEAT-006-removal/records/literal-removal.md).
`literal:/path` selects source text for one place; `literal-group:/path` explicitly
requires a clean approved replacement/withdrawal for every matching place.
Embedded copies in snapshot string values are covered. Matching place public-ID
mappings refuse the plan pending separately reviewed whole-place coverage.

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
| Reviewed current single-place withdrawal and unsafe shared-resource rejection | `tests/postgres/removal-execution.test.mjs` |
| Shared media/source/business replacement, mixed replacement/withdrawal group; incomplete review, aliases, runtime privilege and manifest denial | Three disposable resource cases in the same suite |
| Retained replacement/public IDs/metrics, blocked private drafts, notes and future reference denial | Actual SQL/application-service assertions in each resource case |
| Backups before/after replacement; later whole-place erasure after partial removal | Two actual dumps per resource kind; replay preserves clean heads or withdraws covered old heads, retains unrelated publication/files and supports idempotent retry |
| Independent intent precedes database erasure; uncertain execute recovery | Real export/read-back assertion and simulated lost cleanup receipt |
| Private/history/business/URL removal; honest audit and view totals | Relational absence, null historical snapshots, stable audit and rebucketing assertions |
| Missing-file retry, retained-byte protection and safe path handling | New worker tests plus `tests/unit/catalog/removal-cleanup.test.mjs` |
| Maintenance affects an already initialized runtime pool | Real restricted-pool query before/after preparation and completion |
| Old backup cannot resurrect content or orphan images | Actual pre-erasure `pg_dump` restored into a new database, replay and media reconciliation |
| Failed reconciliation cannot reopen serving | Unknown-file injection, persistent maintenance and denied premature completion |
| Existing workflows remain usable | Default, build/release, disposable PostgreSQL and Chromium workspace suites |

Latest verification, 2026-10-25: the final application acceptance passes all 12
stages with all 333 recorded input hashes unchanged. It includes 150 unit and
81 HTTP passes (one POSIX-only skip), native media, static/connected builds,
ten public browser suites, real workspace/browser workflows and all four removal
recovery cases, including the mixed replacement/withdrawal private snapshot.
All eighteen migration checksums and eight artifact cases pass. The broader
PostgreSQL run passes 96 SQL cases/two races, eight lifecycle, 16 role, 12 identity,
12 account, 17 ownership, 18 content, seven public and 24 private HTTP cases.
The final local reports are `.cache/application-acceptance/report.json` and
`.cache/postgres-migrations/report.json`; all fixtures are disposable.

Initial 2026-10-24 checks included TypeScript, 165 default tests, eight database artifacts,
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
