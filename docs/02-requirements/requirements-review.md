# Requirements closure review — 2026-10-21

Method: `01-requirements-engineering`. Sources: [access requirements](access-entry-requirements.md),
[owner decisions](owner-decisions.md), [review model](../03-design/data-platform/revision-design.md),
[API](../03-design/data-platform/api-contract.md), [baseline UX](../03-design/ux.md), [quality plan](../05-delivery/quality-and-rollout.md)
and [quality/risk register](../04-engineering/quality-and-risks.md). Current owner decisions take
precedence over historical baseline exclusions. No new behavior is approved here.

## Current verdict after owner answers

The owner answered the five closure topics: common initial landing, administrator
catalog/usage dashboard, mobile operator editing, owner price-status alerts,
metadata-only audit for removed payloads and delegated quality targets. See the
[authoritative extension](landing-dashboard-alerts.md) and selected PLATFORM-QR-010–016
in the [quality plan](../05-delivery/quality-and-rollout.md). Analytics and owner reporting are
new scope, superseding their previous deferral/read-only labels.

Identity/core catalog rules are sufficient for foundation planning. Complete
database migration readiness is **not** established: the revised SQL models
report/metrics stores and erasable payloads, but backend enforcement, upgrade
migrations, serving cleanup and restore remain unimplemented. Its 96 SQL cases
and two storage races are scoped in [validation](../05-delivery/validation.md).
On 2026-10-22 the owner confirmed
direct public-place entry from shared links and an internal staff inbox for price
reports. Optional report notes remain a proposal; roles, currencies and administrator
powers are unchanged. No implementation occurs in this review.

## Confirmed scope and traceability

| Requirement source | Defined behavior | Acceptance evidence still needed |
| --- | --- | --- |
| ACCESS-FR-001/002 | Blurred-map entry, login and anonymous discovery | Entry lifecycle/mobile/focus details below and actual UI tests |
| ACCESS-FR-003/004; PLATFORM-FR-010 | Email/password, three roles, direct database first-admin bootstrap, admin provisions operators/owners | Real bootstrap, login, provisioning and negative authorization cases |
| ACCESS-FR-008; PLATFORM-FR-011/012 | Administrator reviews latest frozen changes, may self-approve, has all application capabilities; operator proposes relationships | Atomic activation, stale bases, actor audit and permission tests |
| PLATFORM-FR-013; ACCESS-FR-007 | One current owner per business, multiple businesses per owner; owner reads public pages and may report price status | Authenticated assignment/page lookup and reassignment tests |
| PLATFORM-FR-014/015 | Name/image/relevant content, room prices, restaurant menu/highlighted dishes and applicable attraction admission prices | Publication validator, real content evidence and public rendering |
| PLATFORM-FR-016 | Explicit PEN/USD; language does not imply currency conversion | Localized price rendering; SQL allowlist already tested |
| ACCESS-FR-009 | Keep drafts without automatic deletion; no hard-delete route | Lifecycle/API acceptance |
| Delegated identity/media/location policies | Session bounds, reauthentication, temporary credentials, hashing and photo/location validation policies selected | Server enforcement, image processing and actual evidence; SQL only tests field shape |

Visitor accounts, direct business-owner catalog editing, booking/payments,
automatic conversion and full offline downloads are not missing requirements to add by inference.

## Closure status

| Earlier gap | Current status | Remaining work |
| --- | --- | --- |
| GAP-01 Entry | Common ordinary landing; shared links open the public place directly without a welcome/login gate (owner confirmed 2026-10-22) | Specify focus, navigation and returning-session behavior in UX; verify direct entry across session states and unavailable targets |
| GAP-02 Role destinations | Administrator overview/usage dashboard, mobile operator catalog/content/images and owner assigned pages/reporting defined | Choose initial aggregate metric definitions as scoped engineering defaults; design/test responsive tasks |
| GAP-03 Freshness | Owner sends changed/unchanged price reports to an internal staff inbox (owner confirmed 2026-10-22); no direct catalog publication | Optional note remains a proposal. Review stale-base handling, follow-up and proposed 30-day staff warning/explicit expired-price display |
| GAP-04 Removed data | Audit metadata only is confirmed; revised SQL separates envelopes/payloads and guards revision resurrection | Implement all-copy removal, blocked approval checks, media cleanup and restore replay; storage tests alone do not establish end-to-end erasure |
| GAP-05 Quality | Owner delegated initial targets; selected measurable PLATFORM-QR-010–016 now recorded | Verify target host, storage/operator, actual performance/device/accessibility/security and recovery evidence before public operation |
| GAP-06 Cancellation | Optional submitted-request cancellation remains outside the initial implementation | Keep immutable submissions/admin rejection/new draft; add a cancellation state only if requested |

The mobile visual composition is UX design work, not a request for owner-selected
CSS breakpoints. Page-view counts are an initial aggregate metric proposal, not
an approved promise of unique-person measurement or historical statistics.

## Engineering work and evidence, not more business questions

Select compatible runtime/adapter, PostgreSQL driver, migration/auth libraries and
production topology through implementation planning. Implement authorization,
frozen proposals and atomic review; their absence is implementation work, not an
undefined requirement. Real media rights/prices/location evidence and native
device/provider checks are also verification work, not new feature decisions.
Bulk migration and deployment remain deferred/separately scoped.

Some baseline files retain older price exclusions, admin-only editing and UX
flows, with precedence notes pointing at current decisions. Reconcile them when
producing the implementation baseline. This review corrects stale open-rule text
in the access document and an older 50-case sentence in the quality record.

The technical extension now models reports, aggregate metrics and erasable
content in the isolated SQL draft. Do not apply it as a real migration or treat
storage checks as service acceptance. Direct-link entry and internal report delivery are now confirmed;
unanswered recommendations remain proposals. The current isolated storage
validation does not establish implementation/release readiness.
The [technical continuation](reports-metrics-removal-design.md) now maps these
requirements to proposed stores, contracts, mobile acceptance and planned tests;
the SQL storage subset is validated, while backend and full screen implementation
remain undelivered.
