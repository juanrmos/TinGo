# Catalog content review implementation

The later [content HTTP and workspace increment](content-http-ui.md) delivers
the protected browser editing/review path over this storage foundation. New image
upload/processing, owner lookup and production rollout remain separate work.

Prepared 2026-10-22 on `feature/catalog-content-review`, based on ownership
commit `35bdf37`. Implements the place/category portion of PLATFORM-FR-011–016
and the accepted grouped revision workflow. The owner authorized continuation
and a new branch. This dependent branch includes the ownership baseline, since
merged into `develop` through PR #34. The plan originally preceded content
implementation and delivery; see [validation](../../../docs/05-delivery/validation.md) for current commits,
checks and delivery authorization. No real migration or deployment occurred.

## Acceptance and scope

Save complete typed place/category member sets with optimistic request/base
versions, normalized snapshot children and stable reserved public identities.
Keep ownership members in the same request. Drafts may lack publication-only
facts. Only drafts can change. Submission validates and freezes the complete
request; a recently reauthenticated administrator approves/rejects its exact
submitted version. Approval validates the final graph again, activates all heads
and ownership atomically, increments the catalog once and audits the outcome.
Exact decision retries preserve the original outcome/catalog revision.

Publication requires Spanish name/summary, a reviewed primary image with alt and
rights evidence, sourced verified marker/arrival inside the existing provincial
ring, and subtype-specific sourced numeric PEN/USD prices. Validate categories
against the final graph, including unaffected live places during withdrawal.
Withdrawals retain the reviewed current snapshot and stable URL reservation;
republication uses a fresh revision/base. Removed/blocked payloads fail closed.

## Implementation and constraints

Add a seventh forward-only migration; preserve six published hashes. Reuse the
private actor/ownership validation helpers and shared advisory lock. Add separate
content entry points; the existing ownership-only entry points retain their guard.
Content saves replace only place/category members, preserving ownership membership.
Store transport snapshots in typed relational rows, never a generic JSON payload.
Fixed table allowlists are internal; reject unknown fields, wrong child links,
cross-place logical ID reuse and money requiring numeric rounding. Bound batches
and child collections. Asset/source registration and upload processing are later
services; this slice references pre-registered immutable assets/sources only.

The private registry seeds lineage from pre-service snapshots on upgrade and
refuses conflicting legacy lineage. Fixed-search-path replacements for the two
existing redaction triggers allow protected writes without weakening erasure
guards or editing published migration files. The shape validator rejects implicit
JSON-to-text conversion. Ownership members must currently be proposed before
content attachment; see the explicit reconciliation sequence in the runbook.

Reuse the approved boundary coordinates in an immutable private SQL function,
generated directly from the existing GeoJSON. Match the existing ray-casting and
edge tolerance; verify parity against vertex/interior/exterior fixtures. No new
geographic source or provider dependency. A later boundary update requires a new
migration and eligibility review.

Lock order: shared advisory lock, sorted proposed owner accounts/actor, session,
catalog singleton for approval, request, sorted businesses/categories/places,
media/source payloads. No network I/O inside locks. Initial writes are serialized;
change the protocol only after measured need. Correct via forward migration.

## Verification matrix

| Acceptance/risk | Verification |
| --- | --- |
| Malformed input, bounds, decimal and association preservation | Unit service/adapter tests and repeated SQL checks |
| Draft privacy, optimistic saves, administrator edits | Runtime integration plus observed competing-save barrier |
| Complete normalized child snapshots and frozen submissions | Save/read round-trip and denied post-submit mutation |
| First publication, edit, rejection, withdrawal/republication | Public head/base/catalog assertions before/after decisions |
| Category withdrawal/dependency reassignment | Whole-set activation and unaffected-place veto |
| Required subtype/media/location/source facts | Missing/invalid fixtures denied at submit and approval |
| Rights/owner/base changes after submission | Revalidation and full rollback |
| Combined content/ownership changes, audit injection | Atomic success and no partial effects on failure |
| Competing decisions/bases and historical retry | Two actual runtime connections with observed lock barriers |
| Removed payloads and cross-place logical IDs | Explicit negative integration cases |
| Existing behavior and migration safety | Retained unit/role/identity/ownership/SQL/lifecycle suites, types/build |

Commands: `npm.cmd test`, `npm.cmd run check`, `npm.cmd run build`,
`npm.cmd run test:database-tools`, `npm.cmd run db:verify`, and the disposable
PostgreSQL command in `database/README.md`. The subsequent
[public server slice](../../../docs/03-design/catalog/connected-server.md) delivers HTTP/SSR and public projections.
Login/role UI, authentication/management HTTP, media processing, erasure/restore
and real rollout remain pending.
