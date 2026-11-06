# Reviewed contact-number removal

Status: implementation on `feature/partial-catalog-erasure`, 2026-10-25.
Extends PLATFORM-FR-021, [scalar/category coverage](scalar-category-removal.md) and
the [offline removal workflow](../../../docs/05-delivery/runbooks/removal-execution-runbook.md).

## Scope and acceptance contract

An active unrestricted administrator approves a normal replacement or withdrawal.
The restricted offline migration operator separately inspects, prepares and
executes erasure. The application and workers remain stopped during that workflow.
No browser erasure endpoint, new runtime grant or automatic deletion is introduced.

| Requirement | Behavior | Verification |
| --- | --- | --- |
| CON-FR-001 | `contacts.phone` or `contacts.whatsapp` uses an opaque source place-revision UUID. The selected set contains every canonical number stored in that channel in the source revision. Missing revisions or an empty source channel reject scope derivation. | Selector tests and actual empty-source SQL denial |
| CON-FR-002 | Within that same place, SQL covers every remaining snapshot containing any selected number in either phone or WhatsApp. Contact IDs, display order and channel changes do not hide a copy. Other numbers and other places do not expand the selector. | Actual aliases/reordering/channel-switch and unaffected-place assertions |
| CON-FR-003 | The current head must belong to the approved replacement request and contain none of the selected numbers, or be a reviewed withdrawal. Retaining even one selected number under a different ID/channel rejects preparation. Existing reviewer, stale-head, privilege and exported-intent checks remain required. | Approved unsafe replacement, stale head, unapproved request, runtime privilege and export-denial cases |
| CON-FR-004 | Erase matching immutable snapshots in full and remove related review notes; block affected pending drafts. Preserve the clean approved replacement, its public ID, independent assets, other places and metric totals. | Real private reads, contact-row absence, public IDs, media inventory, views and follow-up approval |
| CON-FR-005 | Reuse opaque scalar scope and retained-revision coverage markers. Independent metadata contains no contact number or hash. Replay preserves available replacements and withdraws covered older heads; an unknown earlier draft identity keeps access closed. | Private ledger inspection, before/after dumps, standalone unknown-draft denial and repeated replay |
| CON-FR-006 | A later whole-place removal composes with this operation without overwriting earlier redaction markers. | Actual follow-up whole-place erasure and old-dump replay |

Numbers already use the catalog's canonical international representation. Matching
uses exact stored number equality; this workflow does not infer alternate spelling
from free text, URLs or external systems. Selecting a source channel selects all
its numbers, not one operator-supplied literal or contact ID. The scope inspection
returns only the selector, source UUID and opaque target count.

Matching snapshots are removed in full rather than edited in place. A clean
replacement snapshot can preserve unrelated contacts, translations and other
content. A matching number in another place, unrelated free text, an external
cache or a newly typed future revision requires separate reviewed coverage. The
metadata-only ledger is not a future-value blacklist. [Numeric price removal](price-removal.md)
is added in migration twenty-one; [menu structures](menu-removal.md) follow in
migration twenty-two. Arbitrary paths and unrelated literal copies remain outside
this increment.

## Commands

Use the restricted connection, independent ledger, bound media root and stopped
writers required by the [runbook](../../../docs/05-delivery/runbooks/removal-execution-runbook.md).

```powershell
node tools/database/removal-workflow.mjs inspect-resource $approvedReplacementId contacts.phone $sourceRevisionId
$operationId = [guid]::NewGuid().ToString()
node tools/database/removal-workflow.mjs prepare-resource $approvedReplacementId $operationId privacy contacts.phone $sourceRevisionId
node tools/database/removal-workflow.mjs execute-resource $operationId
```

Use `contacts.whatsapp` to select the source revision's WhatsApp numbers. Both
selectors still cover copies in either channel. Source values never appear in
command arguments or inspection output. Existing cleanup/replay commands and
current-ledger recovery requirements apply unchanged.

## Implementation and verification

1. Add migration twenty without rewriting any of the preceding nineteen files.
   Extend derived snapshot matching and the existing immutable resource plans.
2. Extend the pure selector policy used by the offline CLI, then synchronize the
   migration manifest/review snapshot and count fixtures.
3. Add separate phone and WhatsApp disposable fixtures to the existing recovery
   suite, including aliases, partial overlap, unrelated contacts and unknown old
   draft identities. Preserve the managed local database and private runtime state.
4. Run focused type/artifact/selector/recovery checks, followed by the sequential
   application acceptance and broad SQL/lifecycle/role validation. Record actual
   outcomes in the [handoff](../../../docs/archive/session-handoff-2026-10-18-to-27.md).

Rollback requires a corrective forward migration and must never restore erased
payloads. This development increment performs no real erasure or deployment.

Final verification: the twelve-stage application acceptance passed at
`2026-10-25T23:14:18.327Z`, with 153 unit/81 HTTP passes, one POSIX skip, nine actual
dump/restore cases and all 337 recorded inputs matching. Broad SQL/lifecycle/role
verification passed at `2026-10-25T23:10:05.201224+00:00` with 96 SQL cases and two
storage races. Twenty migration checksums/snapshot and eight artifact tests agree;
all nineteen preceding migration entries are unchanged. Owned fixtures are removed.
See the [handoff](../../../docs/archive/session-handoff-2026-10-18-to-27.md) for evidence limits and remaining
manual/operational acceptance gates.
