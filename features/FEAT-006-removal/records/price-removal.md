# Reviewed numeric price removal

Status: implementation on `feature/partial-catalog-erasure`, 2026-10-25.
Extends PLATFORM-FR-021 and the [offline removal contract](../../../docs/05-delivery/runbooks/removal-execution-runbook.md),
using the [opaque snapshot coverage](scalar-category-removal.md) already used for
[contacts](contact-removal.md).

## Scope and acceptance contract

An active unrestricted administrator approves the normal replacement or withdrawal;
the offline migration operator separately inspects, prepares and executes erasure.
Approval alone does not erase history. Existing stopped-writer, independent export,
maintenance, cleanup and restore requirements apply.

| Requirement | Behavior | Verification |
| --- | --- | --- |
| PRI-FR-001 | `prices.PEN` or `prices.USD` selects all non-null numeric minimum/maximum bounds from quotes in that currency in an opaque source place revision, grouped by charging unit. Missing source or no numeric quote in that currency rejects preparation. | Selector/unit policy and actual empty-source SQL denial |
| PRI-FR-002 | A snapshot of the same place is covered when any quote has a selected amount as either bound in the same currency and charging unit. Quote/item IDs, audience, order, source/date changes and exact/from/range representation cannot hide a retained amount. | Changed quote identity/audience/order and moved-range-bound replacement denial |
| PRI-FR-003 | The approved current head must contain none of those selected amounts within the selected currency/unit groups, or be a reviewed withdrawal. Other currencies and charging units do not match merely because their numbers are equal; no currency conversion or textual number search occurs. | Independently retained currency/unit quotes and unrelated-place assertions |
| PRI-FR-004 | Erase matching immutable snapshots in full, related review notes and blocked pending drafts; preserve clean replacements, public IDs, independent sources/media and metric totals. Independent metadata contains no amount, currency quote, value hash or private note. | Real payload/private-read absence, retained rows/IDs/files/views and opaque ledger inspection |
| PRI-FR-005 | Reuse scalar scope/retained-revision markers to preserve available replacements on restore and withdraw covered old heads without fabricating replacements. Unknown older draft identities keep serving closed. Later whole-place erasure composes with price removal. | Real before/after dumps, standalone unknown-draft denial, whole-place replay and repeated retry |

Every source quote in the selected currency contributes its bounds, including
zero. Charging units use their exact catalog codes. A minimum moved to a maximum
or an exact amount changed to a range/from quote remains covered. Numeric SQL
equality ignores display scale (`100`, `100.0`, `100.00` denote the same amount).
Null bounds and `unknown`/`on_request` quotes contribute no numeric amount.

This is a reviewed set selected from a revision, not an operator-supplied amount
or a single quote-ID eraser. Entire matching snapshots are removed. Another
place, another currency/unit group, unrelated literal text, external caches or
newly typed future revisions require separate reviewed coverage. The metadata-only
ledger is not a value blacklist. [Menu structures](menu-removal.md) are added in
migration twenty-two. Arbitrary field paths and
unrelated literal copies remain open; full PLATFORM-FR-021 stays partial.

## Commands

Use the restricted connection, independent ledger, bound media root and stopped
writers described in the [runbook](../../../docs/05-delivery/runbooks/removal-execution-runbook.md).

```powershell
node tools/database/removal-workflow.mjs inspect-resource $approvedReplacementId prices.PEN $sourceRevisionId
$operationId = [guid]::NewGuid().ToString()
node tools/database/removal-workflow.mjs prepare-resource $approvedReplacementId $operationId editorial prices.PEN $sourceRevisionId
node tools/database/removal-workflow.mjs execute-resource $operationId
```

Use `prices.USD` for source USD quotes. Inspection prints only the selector,
source UUID and opaque target count. No amounts enter command arguments, ledger
metadata or inspection output. Existing cleanup/replay commands apply unchanged.

## Implementation and verification plan

1. Add migration twenty-one, preserving the preceding twenty migration files and
   hashes. Extend bounded snapshot matching/scope with numeric currency/unit sets.
2. Extend the pure CLI selector policy and migration count fixtures; regenerate
   only the manifest/review snapshot from versioned migrations.
3. Add independent PEN/USD recovery fixtures, synthetic exact/range/zero quotes,
   quote aliases, empty currency scope and retained currency/unit data. Verify
   actual dumps before/after replacement and unknown draft refusal before a
   later whole-place operation can provide a different recovery gate.
4. Run focused type/artifact/selector/recovery checks, then the full sequential
   application acceptance and broad SQL/lifecycle/role verification. Record final
   outcomes in the [handoff](../../../docs/archive/session-handoff-2026-10-18-to-27.md).

No runtime grant, HTTP mutation, dependency or scheduled erasure is introduced.
Development uses disposable synthetic data and preserves the managed local
database and `.cache/local-development/`. Rollback is a corrective forward
migration and must never restore erased payloads.

Final verification: the twelve-stage application acceptance passed at
`2026-10-25T23:28:09.650Z`, with 153 unit/81 HTTP passes, one POSIX skip, eleven
actual dump/restore cases and all 338 recorded inputs matching. Broad
SQL/lifecycle/role verification passed at `2026-10-25T23:23:56.583153+00:00`, including
96 SQL cases and two storage races. Twenty-one migration checksums/snapshot and
eight artifact tests agree; all twenty preceding migration entries are unchanged.
Owned fixtures are removed. See the [handoff](../../../docs/archive/session-handoff-2026-10-18-to-27.md)
for evidence limits and the remaining manual/operational acceptance gates.
