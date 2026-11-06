# Reviewed scalar replacement and category retirement

Status: implementation on `feature/partial-catalog-erasure`, 2026-10-25.
Extends PLATFORM-FR-021 and the [offline removal contract](../../../docs/05-delivery/runbooks/removal-execution-runbook.md).

## Scope and requirements

An active unrestricted administrator approves the normal replacement or withdrawal.
The offline migration operator then separately inspects, prepares and executes an
irreversible removal. Approval alone never erases history. Existing maintenance,
independent export, cleanup and restore gates remain required.

| Requirement | Accepted behavior | Verification |
| --- | --- | --- |
| SCR-FR-001 | A scalar selector is `address` or `es`/`en` followed by `.name`, `.description`, `.visit_notes`, `.access_text`, `.hours_text` or `.admission_text`. Its UUID identifies an existing place revision with a non-null selected value. Unknown selectors, missing values and absent revisions fail closed. | Selector unit tests; actual address/localized-name SQL cases and invalid-scope cases |
| SCR-FR-002 | SQL derives every remaining snapshot of that same place whose selected scalar exactly equals the source revision's value. The current head must belong to the approved request and replace that value or withdraw the place. An unchanged published value, unapproved request, stale head or unavailable reviewer rejects preparation/execution. | Disposable replacement, unchanged-value, stale-review and permission assertions |
| SCR-FR-003 | Covered snapshots are erased in full, including translations and child rows; associated review notes are removed and pending requests blocked. Clean replacement snapshots, other historical values, other places, public place IDs, independent resources and aggregate totals survive. | Actual private reads, payload absence, follow-up approval, public-ID/media and metric assertions |
| SCR-FR-004 | A category selector uses the logical category UUID. The approved group must withdraw that category and replace or withdraw every place with live/historical/draft usage. All category snapshots, its public-ID mapping, referencing place snapshots and related notes are covered. Empty categories can also be retired after reviewed withdrawal. | Category fixture, grouped dependency validation, stale scope and absence assertions |
| SCR-FR-005 | New payloads and public-ID mappings cannot reuse a removed category. Existing redacted revision guards prevent recreation of covered scalar snapshots. | Runtime/migration denial and subsequent clean edit assertions |
| SCR-FR-006 | Immutable independent coverage contains opaque `place`, `category` and `request` targets. Scalar operations add `scalar_scope` and `coverage_revision` metadata markers for the approved head and known retained revisions. They retain no scalar value, hash, category label or new manifest format. Export precedes erasure; retries are idempotent. | Ledger round-trip/monotonicity, missing-export denial and conflicting/identical retry assertions |
| SCR-FR-007 | Replaying an older dump removes covered snapshots and retires a restored category. Available clean approved replacements survive; missing replacements are not fabricated and affected old heads are withdrawn. Unrecorded earlier draft identities keep maintenance closed pending reviewed coverage repair. Later whole-place removal composes with this operation. | Real dumps before/after replacement, unknown-draft restore denial, follow-up whole-place removal and repeated replay |

Exact scalar equality is case-sensitive and performs no trimming, substring or
Unicode normalization. The selector covers one field, one locale where applicable,
and one place. Other fields, places, literal copies and external caches require
separate reviewed coverage. It does not erase individual cells inside immutable
historical snapshots: the entire matching snapshot is removed. This follows the
existing resource-removal policy and preserves the clean current publication.

The metadata-only ledger cannot recognize newly typed copies of an erased scalar
in a different revision. It prevents restoration of covered revision identities;
it is not a content blacklist. [Contact-number removal](contact-removal.md) is
added separately in migration twenty; [numeric prices](price-removal.md) follow in
migration twenty-one; [menus](menu-removal.md) follow in twenty-two. Arbitrary
JSON paths and unrelated literal copies remain outside this increment. Full
PLATFORM-FR-021 acceptance therefore remains partial.

The scalar scope marker identifies the approved head; coverage markers enumerate
known nonmatching revision identities. A restored snapshot outside either the erase
or retained sets fails closed if it predates that replacement, or if the backup
lacks the replacement envelope. This covers overwritten draft identities that no
longer existed when preparation derived the current scope. New clean revisions
based on a later head remain editable and replayable. Markers are coverage proof,
not instructions to erase the clean snapshots. They remain valid when a later
whole-place operation removes those snapshots. Use current application code and
migrations to read the extended field-code allowlist; older readers fail closed.

## Operator commands

Use the stopped-writer, restricted migration connection, independent ledger and
bound media-store configuration from the [runbook](../../../docs/05-delivery/runbooks/removal-execution-runbook.md).
Inspection prints the selector, opaque UUID and target count, never the value.

```powershell
# Scalar source UUID is a place revision, not the logical place UUID.
node tools/database/removal-workflow.mjs inspect-resource $approvedReplacementId es.name $sourceRevisionId
$operationId = [guid]::NewGuid().ToString()
node tools/database/removal-workflow.mjs prepare-resource $approvedReplacementId $operationId privacy es.name $sourceRevisionId
node tools/database/removal-workflow.mjs execute-resource $operationId

# Category UUID is the logical category identity, after grouped withdrawal.
node tools/database/removal-workflow.mjs inspect-resource $approvedWithdrawalId category $categoryId
$categoryOperationId = [guid]::NewGuid().ToString()
node tools/database/removal-workflow.mjs prepare-resource $approvedWithdrawalId $categoryOperationId editorial category $categoryId
node tools/database/removal-workflow.mjs execute-resource $categoryOperationId
```

Review the derived target count and private source revision before preparation.
The stored selector/source identity and exact opaque coverage are rechecked at
execution. Once prepared, the intent is immutable and cannot be cancelled by
restoring old data. Existing `cleanup` and `replay` commands apply unchanged.

## Implementation and verification plan

1. Migration nineteen adds bounded scalar lookup, extends derived resource scope
   and category fences; previous migration bytes/checksums remain unchanged.
2. The browser-independent domain selector and offline CLI share an allowlist.
   No HTTP mutation, runtime grant, dependency or scheduled removal is added.
3. Update manifest/snapshot, migration-count fixtures and operator documentation.
4. Run selector/artifact/type checks, unit/HTTP regressions and disposable SQL
   dump/restore cases; then run the sequential application acceptance and broad
   migration/role/schema validation. Record actual results in the session handoff.

Rollback uses a corrective forward migration. Erased payloads must never be
restored as a rollback. Development verification uses synthetic disposable stores;
the managed local database and `.cache/local-development/` remain untouched.

Final verification on 2026-10-25: the twelve-stage application run passed at
`23:02:16.000Z` with 153 unit/81 HTTP passes, one POSIX skip, seven actual
dump/restore cases and all 336 input hashes matching. Broad SQL/lifecycle/role
verification passed at `22:54:50.241089+00:00`. Both recovery denial cases use the
scalar ledger before a later whole-place operation, so that older whole-place
guards cannot substitute for the new scalar coverage proof. See the
[handoff](../../../docs/archive/session-handoff-2026-10-18-to-27.md) for commands, limits and remaining gates.
