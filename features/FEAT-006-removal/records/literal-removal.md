# Reviewed snapshot-path literal removal

Status: implementation on `feature/partial-catalog-erasure`, 2026-10-25.
Extends PLATFORM-FR-021 and the [offline removal workflow](../../../docs/05-delivery/runbooks/removal-execution-runbook.md)
using [opaque revision coverage](scalar-category-removal.md).

## Scope and acceptance contract

`literal:/path` selects a nonempty text leaf from an opaque source place revision.
It covers snapshots of that same place containing the selected text anywhere in
a string value, including embedded copies in other fields. `literal-group:/path`
explicitly extends that search to place snapshots across the dataset and requires
the complete reviewed replacement/withdrawal group. Neither mode accepts a
literal value on the command line or searches arbitrary files/SQL identifiers.

| Requirement | Behavior | Verification |
| --- | --- | --- |
| LIT-FR-001 | Paths contain 1–12 slash-separated lowercase schema keys or canonical nonnegative array indices, at most 512 characters. Keys have 1–64 ASCII letters/digits/underscores starting with a letter; indices have at most six digits and no leading zero except `0`. Wildcards, traversal, escaping, SQL fragments and empty segments are rejected. The selected leaf must be nonempty text of at most 10,000 characters; missing/container/nontext nodes fail closed. | Pure selector/pre-I/O tests and actual source/type/path SQL denials |
| LIT-FR-002 | Exact case-sensitive substring matching inspects only string values of the existing structured place snapshot, not JSON keys. Source punctuation has literal meaning, with no regex, trimming or Unicode normalization. Single-place selection leaves another place's copies untouched. Group selection derives every affected identity and requires each current head to belong to the approved clean replacement/withdrawal group. | Embedded/cross-field copies, metacharacter source text, case distinction, single-place boundary and complete-group/stale-head denial |
| LIT-FR-003 | An active unrestricted administrator must have approved the normal replacement or withdrawal. A published current head still containing the literal in any snapshot string rejects preparation/execution. Matching place public-ID mappings reject the plan and require separately reviewed whole-place coverage; a retained URL cannot silently retain the removed text. | Approved unsafe head, public-ID collision, privilege/export and stale-review assertions |
| LIT-FR-004 | Matching immutable snapshots and related notes are erased in full; affected pending drafts are blocked. Clean approved heads, unrelated places/resources, public IDs without the literal and metric totals survive. | Private/relational absence, independent data/files/IDs/views, follow-up approval and cleanup |
| LIT-FR-005 | Every affected place gets an opaque approved-head marker and known retained revision coverage. No literal, hash or field value enters the independent ledger. Replay preserves available replacements, withdraws covered old heads, refuses unrecorded older drafts for every affected place and composes with later whole-place erasure. | Before/after dumps, second-place unknown-draft refusal in the group case, ledger inspection and repeated/composed replay |

Paths address the immutable source snapshot returned by the private workspace
read. Array positions follow that snapshot's deterministic ordering; inspect the
actual source revision before selecting one. These are bounded JSON paths over
the existing typed export, not filesystem paths or executable expressions.

The selected value is compared against all snapshot string values. Very short or
common source text can therefore match many fields and prevent a clean approved
head; inspect the derived coverage before irreversible preparation. Numeric or
boolean JSON leaves are not coerced into source text. Decimal amounts exported
as strings remain string values; use the [price selector](price-removal.md) when
currency/unit semantics are required.

This increment covers place-snapshot payloads. Independent business/source/media
metadata, category payloads/public IDs, unlinked notes, logs, external repositories,
CDNs/browser caches and static deployments still require their own reviewed
coverage and serving controls. The ledger cannot blacklist newly typed future
copies without retaining the deleted value; future revisions based on later clean
heads remain editable. Full PLATFORM-FR-021 and operational acceptance stay partial.

## Commands

Use the restricted migration connection, independent current ledger, bound media
root and stopped writers required by the [runbook](../../../docs/05-delivery/runbooks/removal-execution-runbook.md).

```powershell
# Single place, value selected from its old address field.
node tools/database/removal-workflow.mjs inspect-resource $approvedReplacementId literal:/root/address $sourceRevisionId
$operationId = [guid]::NewGuid().ToString()
node tools/database/removal-workflow.mjs prepare-resource $approvedReplacementId $operationId privacy literal:/root/address $sourceRevisionId
node tools/database/removal-workflow.mjs execute-resource $operationId

# Explicit group, after every affected current head has been reviewed.
node tools/database/removal-workflow.mjs inspect-resource $approvedGroupId literal-group:/place_feature_translations/0/description $sourceRevisionId
$groupOperationId = [guid]::NewGuid().ToString()
node tools/database/removal-workflow.mjs prepare-resource $approvedGroupId $groupOperationId privacy literal-group:/place_feature_translations/0/description $sourceRevisionId
node tools/database/removal-workflow.mjs execute-resource $groupOperationId
```

Inspection prints only selector/path, source UUID and target count. Existing
cleanup/replay commands apply. Review the source and complete target group before
preparation; normal approval alone does not authorize or perform erasure.

## Implementation and verification plan

1. Add migration twenty-three with bounded path validation, private source-text
   lookup and literal string traversal. Extend the existing immutable plan/scope
   and add per-affected-place coverage markers; preserve all twenty-two prior files.
2. Extend the pure CLI selector policy, count fixtures and generated manifest/
   review snapshot. No runtime grant, HTTP endpoint or dependency is introduced.
3. Add single-place and grouped disposable recovery fixtures: embedded copies,
   copied fields, nonmatching case, incomplete group, public-ID collision, empty/
   nontext source and unknown older draft in the second affected place.
4. Run focused type/artifact/selector/recovery checks, then full application and
   broad SQL/lifecycle/role verification. Record outcomes in the
   [handoff](../../../docs/archive/session-handoff-2026-10-18-to-27.md).

Development uses synthetic disposable stores, preserving the managed local
database and `.cache/local-development/`. Rollback is a corrective forward
migration; never restore erased payloads as a rollback. No real erasure or
deployment is part of this implementation.

Final verification: twelve-stage application acceptance passed at
`2026-10-26T00:22:25.370Z`, with 154 unit/81 HTTP passes, one POSIX skip, fourteen
actual dump/restore cases and all 340 recorded inputs matching. Broad
SQL/lifecycle/role verification passed at `2026-10-26T00:18:28.354695+00:00`, with
96 SQL cases and two storage races. Twenty-three migration checksums/snapshot and
eight artifact tests agree; all twenty-two preceding migration entries are unchanged.
Owned fixtures are removed. See the [handoff](../../../docs/archive/session-handoff-2026-10-18-to-27.md)
for evidence limits and remaining manual/operational acceptance gates.
