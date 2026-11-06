# Reviewed source-menu removal

Status: implementation on `feature/partial-catalog-erasure`, 2026-10-25.
Extends PLATFORM-FR-021 and the [offline removal contract](../../../docs/05-delivery/runbooks/removal-execution-runbook.md)
using the existing [opaque snapshot coverage](scalar-category-removal.md).

## Scope and acceptance contract

The selector `menu` takes an opaque source place-revision UUID. It selects that
revision's complete menu: section identities, dish identities, their quote
identities, section names and dish names/features in their recorded locales.
It does not take operator-supplied text or a partial section ID.

| Requirement | Behavior | Verification |
| --- | --- | --- |
| MENU-FR-001 | SQL derives every remaining snapshot of that same place reusing a source section/dish/quote identity or exact section/dish name/features text. Dish/quote identities still match when moved outside their original section/type. New IDs, order changes and moving selected text between menu fields or locales do not hide copies. | Actual restaurant fixtures with aliased/reparented identities and cross-field/locale assertions |
| MENU-FR-002 | The current head must belong to a normal administrator-approved request containing a clean replacement that passes publication rules or a reviewed withdrawal. A replacement restaurant requires a complete valid menu. An unapproved request, stale head, unavailable reviewer, reused source identity or copied menu text rejects preparation/execution. An empty source menu also fails closed. | Existing review/privilege/export denials plus actual unsafe replacement, empty-restaurant submission and empty-source checks |
| MENU-FR-003 | Matching immutable snapshots are erased in full, including menu/dish/quote translations, related notes and blocked private drafts. Preserve the complete approved replacement, its public place ID, unrelated places/resources and metric totals. | Private snapshot and relational absence, retained menu/IDs/files/views and later clean approval |
| MENU-FR-004 | Independent metadata retains only opaque revision coverage, without menu text or hashes. Current-ledger replay preserves available replacements, withdraws covered old heads, refuses unknown earlier draft identities and composes with later whole-place erasure. | Before/after dumps, standalone unknown-draft denial, metadata inspection and composed/repeated replay |

Text matching is exact and case-sensitive, with no trimming, substring search or
Unicode normalization. Only section names and dish names/features participate in
the textual selector, across recorded locales. Source quote identities are included as
children of selected dishes; generic quote audience labels/notes and numeric
amounts copied under new identities require their own reviewed scope. Use the
[price contract](price-removal.md) for numeric bounds. Unrelated literal copies,
other places, external caches and newly typed future revisions are separate
coverage decisions; this is not a future-value blacklist.

The whole source set is selected. A replacement may need new identities and new
names/features for every source member. A published restaurant must still satisfy
publication rules, including a featured dish and sourced numeric quotes. An empty
replacement cannot bypass publication validation; approve withdrawal instead.
Removing matching historical snapshots rather than editing cells follows the
existing partial-erasure policy. [Literal text paths](literal-removal.md) are added
in migration twenty-three; nontext/standalone payloads and external copies keep
full PLATFORM-FR-021 partial.

## Commands

Use the restricted migration connection, independently retained ledger, bound media
root and stopped writers required by the [runbook](../../../docs/05-delivery/runbooks/removal-execution-runbook.md).

```powershell
node tools/database/removal-workflow.mjs inspect-resource $approvedReplacementId menu $sourceRevisionId
$operationId = [guid]::NewGuid().ToString()
node tools/database/removal-workflow.mjs prepare-resource $approvedReplacementId $operationId editorial menu $sourceRevisionId
node tools/database/removal-workflow.mjs execute-resource $operationId
```

Inspection prints only the selector, opaque source UUID and target count. Existing
cleanup/replay commands apply. Approval alone never erases history or grants a
runtime erasure capability.

## Implementation and verification plan

1. Add migration twenty-two with menu text/identity matching and extend the
   existing derived snapshot scope; preserve all twenty-one earlier files/hashes.
2. Extend the pure offline selector policy, migration count fixtures and generated
   manifest/review snapshot. No HTTP mutation, runtime grant or dependency is added.
3. Add real synthetic restaurant replacement/recovery with bilingual names/features,
   new-ID aliases, reused identities, empty-source denial and unrelated-menu survival.
4. Run focused type/artifact/selector/recovery checks, then sequential application
   acceptance and broad SQL/lifecycle/role verification. Record actual outcomes
   in the [handoff](../../../docs/archive/session-handoff-2026-10-18-to-27.md).

Development uses disposable synthetic stores and preserves the managed local
database and `.cache/local-development/`. Rollback requires a corrective forward
migration and must never resurrect erased payloads. No real erasure or deployment
is part of this implementation.

Final verification: the twelve-stage application acceptance passed at
`2026-10-25T23:43:47.702Z`, with 153 unit/81 HTTP passes, one POSIX skip, twelve
actual dump/restore cases and all 339 recorded inputs matching. Broad
SQL/lifecycle/role verification passed at `2026-10-25T23:39:20.065614+00:00`, with
96 SQL cases and two storage races. Twenty-two migration checksums/snapshot and
eight artifact tests agree; all twenty-one preceding migration entries are unchanged.
Owned fixtures are removed. See the [handoff](../../../docs/archive/session-handoff-2026-10-18-to-27.md)
for evidence limits and remaining manual/operational acceptance gates.
