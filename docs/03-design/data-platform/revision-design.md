# Revision storage and review transactions

Implementation checkpoint, 2026-10-22: [ownership](../../../features/FEAT-001-ownership/records/ownership-workflow-plan.md)
and [typed content transactions](../../../features/FEAT-002-content-review/records/content-review-plan.md) now implement protected
drafts, frozen submission, whole-graph approval/rejection, version checks and
decision retries. [Executed evidence](../../05-delivery/validation.md) supersedes planned-only
backend statements below. [Public HTML/API projections](../catalog/connected-server.md) and
fresh media-rights checks are also implemented. Authentication/management HTTP/UI,
asset registration and operational erasure/restore remain pending.

Status: engineering proposal, 2026-10-21. Administrator approval for operator
changes and review of all latest submitted changes are confirmed. The grouped
request design below implements that requirement at the proposed contract level.
The [SQL snapshot](../../data-platform/schema.proposed.sql) is generated from
[versioned migrations](../../../database/README.md), which passed isolated PostgreSQL
18.6 lifecycle/storage validation. The snapshot is a review artifact, not an
upgrade script or running backend.
Bulk migration remains deferred.

## Review unit and lifecycle

One `change_requests` row groups one or more typed place/category/ownership revisions, at
most one per identity. This supports price-only edits and a category withdrawal
with place reassignments in one approval. Prices, translations, contacts, photos,
alt text, sources, lodging details and features are normalized snapshot children.
There is no full-catalog JSON review blob or in-place public-content edit.

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Draft: edit with expected version
  Draft --> Submitted: validate and freeze membership and content
  Submitted --> Approved: administrator activates exact reviewed set
  Submitted --> Rejected: reason recorded; public heads unchanged
  Approved --> [*]
  Rejected --> [*]
```

Only drafts are editable. Changes after submission/rejection create a new request
and revision IDs, preserving the old decision. A fork does not silently rebase:
show differences and explicitly reconcile against current public heads first.
A draft requires category, kind and marker coordinates; publication-only facts
may be incomplete. Never-published identities have no public page.

Owner-confirmed continuation, 2026-10-21: administrators may create, submit and
approve their own requests, recording authorship, submitting identity and approving
identity/time separately even when these are the same person. There is no shortcut
around reviewed revision/base checks, validation or audit. Operators edit/submit
their own requests; administrators inspect all and decide submitted requests.
Under confirmed full administrator authority, administrators may edit another
author's draft with expected-version checks and per-edit audit; original author
and actual edit actors remain distinct. Submitted content is never edited in
place. Operators remain restricted to their own proposals; owners cannot read
management data. Submission cancellation remains undefined.

The owner selected retention without automatic deletion: keep drafts and their
reserved IDs, submitted/rejected requests and decision history. There is no TTL,
background cleanup or hard-delete endpoint. Removing a draft member is editing
the proposal, not deleting the request or its reserved identity. A separate future
cleanup policy must address references, retention and ID reuse before deletion.

## Latest removal-policy amendment

The owner's later metadata-only audit rule supersedes full retained payloads for
explicitly removed information. [Required redaction design](../../02-requirements/landing-dashboard-alerts.md)
separates revision envelopes from erasable content. The updated SQL includes
payload roots, removal/report/metrics stores and guards against revision-payload
resurrection, tested in disposable PostgreSQL. Invalidation of affected pending
reviews, all-copy removal and restore replay remain application work. Ordinary
submitted content is still frozen by policy; controlled erasure is a separately
audited exception. The
[logical/contract continuation](../../02-requirements/reports-metrics-removal-design.md) defines envelope
separation, blocked proposals, cleanup and restore gates; see [validation](../../05-delivery/validation.md).
Snapshot preservation
below applies to ongoing editorial work, not permission to keep erased values.

## Identity, version and snapshot semantics

`places` and `categories` reserve internal UUIDs, with stable public text IDs in
separate erasable mappings, and store `head_version`,
`live_revision_id`, public status and first-publication time. Initially the head
version is zero and the pointer null. Every activation increments that version,
including withdrawal and republication. Withdrawal retains the approved pointer
and history; public reads require published status. This monotonic counter avoids
accepting an old proposal after a withdrawal/republication cycle (an ABA race).

`place_revisions` and `category_revisions` record identity, request, base head
version, action (`upsert` or `withdraw`) and redaction metadata. Reviewed content
lives in `place_revision_payloads`/`category_revision_payloads`. Composite FKs ensure
public pointers belong to their own identities. All content child rows reference a
revision payload rather than a public head. Item/quote/feature IDs persist across snapshots;
composite keys/FKs keep children inside their snapshot. Application validation
also prevents logical IDs being moved between places across history.

Every draft member/child edit increments the request version once. Submission
increments it and records the result as `submitted_version`, actor and time.
A decision increments `version` again without altering the submitted version.
Decision actor/time/rejection reason are separate fields. Exact decision retries
return the stored outcome; conflicting retries fail without a new public revision.
The unique request decision audit event stores the resulting request version and
catalog revision separately, including zero for rejection before first publication.

Asset bytes, storage keys, dimensions and public credit/license metadata are
immutable per asset ID. Public metadata changes create replacement asset IDs;
the same immutable bytes may be referenced by multiple asset rows. Source URL/title
rows are immutable too; title corrections create new IDs even for the same URL.
Alt text is stored in `place_media_translations` inside the reviewed snapshot.
Rights eligibility/evidence can change independently through administrator safety
operations; pending/rejected assets stay private. Such operations coordinate any
public withdrawal/replacement atomically. Future operator-editable public business
metadata needs revision scope; current business names are private ownership data.

## Atomic approval and locking

1. Validate session/CSRF/capability/object access. Begin and lock/recheck affected
   account principals in UUID order, coordinating role changes and disabling.
2. Public approval/rights operations lock `catalog_state` first, then request,
   business identities in UUID order, category identities in ID order, place
   identities in ID order and media in ID order. Draft saves/submission lock their request after principals and never
   acquire the catalog lock afterward. The singleton deliberately serializes
   initial public writes; optimize only from measurements. No network I/O in locks.
3. Require submitted state, matching request/submitted versions and matching
   `base_head_version` for every place/category member and `base_business_version`
   for each ownership member. Any mismatch aborts the entire set with
   `409 stale_public_base`. First publication must match zero. No partial approval.
4. Validate the proposed final public graph: active or simultaneously activated
   categories, no published place referencing a withdrawn category, valid subtype,
   locale/fallback, prices, provincial eligibility and media rights. Category
   withdrawal checks unaffected published places too. Validate required subtype
   content and active business-owner role of proposed owner accounts. Unapproved
   dependencies outside the request fail validation; referenced business deletion
   is restricted. At most one current owner per business; a single owner may have
   multiple businesses. Place/business associations use the reviewed place revision.
5. Set each identity's pointer/status, increment each head once, set first-publication
   time on first upsert, activate/remove reviewed business-owner mappings and
   increment each affected business version once, record administrator decision,
   increment request version,
   increment catalog revision once and append decision/activation audit events.
   Commit before responding. Any failure rolls back the entire transaction.

Rejection locks principal/request, requires a nonblank reason and records audit
atomically, without changing public heads or catalog revision. Draft saves and
submission also leave the public revision unchanged. Two competing approvals
cannot both match the same base. All public eligibility writers use the same
catalog lock, including rights revocation, which withdraws impacted pages or
activates approved replacements; it never publishes a pending replacement.

Catalog, details, localized HTML and owner page lookup read only published heads
whose request is approved, in one consistent snapshot. Never fall back to draft,
submitted, rejected or historical revisions. Ownership joins use the business on
the live place revision and the current approved owner mapping; pending
assignments never change access. Category labels use the category's own approved head;
the review UI must show the affected-place context for shared category changes.

FKs/checks enforce field shape, snapshot scope and local state fields. They do
**not** enforce frozen content, transition legality, administrator authority,
nonempty requests, approved head targets or final-graph validity. These need
reviewed application transactions and restricted database access; direct DML can
bypass them. The DDL alone does not make submitted snapshots immutable.
[PostgreSQL constraint limits](https://www.postgresql.org/docs/current/ddl-constraints.html)
and [locking semantics](https://www.postgresql.org/docs/current/explicit-locking.html)
inform this design; the workflow itself is a TinGO proposal.

## Deletion and recovery

Removal creates a withdrawal revision copied from the current head; the page
stays visible until approval. An unapproved identity cannot be withdrawn. Hard
deletion of never-published drafts is not enabled under the confirmed retention
policy; the initial contract exposes no generic hard-delete route. Revision and
decision envelopes/stable IDs are retained, but explicitly removed content must
be redacted under the latest metadata-only rule, including historical payloads. Republication or rollback uses a fresh reviewed
upsert against the current base, never rewinds counters or deletes history.
Database/media restore must reconcile a consistent manifest and publication.

## Planned acceptance

| Scenario | Expected result |
| --- | --- |
| Pending/rejected price, contact or alt edit | Public catalog, HTML, details and owner page retain old content/revision |
| First approval | No page before approval; exact reviewed version in all projections afterward |
| Withdrawal/republication | Visible until approved removal, then public 404 and no owner listing; approved upsert restores same URL |
| Frozen submission | Member/child edits fail; new proposal uses new request/revision IDs |
| Concurrent draft edits | One expected-version save wins; stale save has no partial children |
| Competing approvals / ABA | First matching base wins; later stale approval fails even after withdrawal/republication |
| Category dependency set | Reassignment/removal commits together; any remaining published reference aborts all |
| Invalid child association | Cross-snapshot item/quote/media translation rejected by FK; cross-place ID reuse rejected by application |
| Role revocation / owner access | Disabled writer, operator-as-reviewer and owner-to-management access denied |
| Decision retry | Identical decision returns original result; different outcome/reason conflicts without duplicate audit/revision |
| Rights race / audit failure | No partial public change; invalid rights veto approval; revocation coordinates impacted heads |
| Concurrent public read | One consistent snapshot sees all old or all new publication, never mixed children |

Workflow cases above remain planned backend acceptance checks. The [isolated
database suite](../../../tests/postgres/README.md) validates the extended DDL and
constraint/storage cases, including separate self-approval attribution and the
known direct-DML freeze bypass. It does not implement the approval workflow.
Provisioning, administrator draft edits, ownership cardinality, subtype content,
PEN/USD and session defaults now follow [owner decisions](../../02-requirements/owner-decisions.md).
Runtime/tool choices and UI entry details remain for implementation planning;
database cases do not implement the required application transactions.
