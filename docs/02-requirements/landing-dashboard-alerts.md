# Landing, dashboards, owner alerts and audit-only retention

Status: requirements continuation, updated 2026-10-22. This record supersedes older
read-only-owner, deferred-analytics and complete historical-content retention
statements. It changes scope/design only, not application behavior or data.

## Owner-confirmed scope and acceptance

2026-10-23: the owner replaced PLATFORM-FR-017's common map/login landing with
separate public `/`, full-page `/login/` and guarded `/workspace/` routes.
See [current access-page requirements and evidence](../03-design/identity/access-pages.md).
Dashboard, mobile editing, owner reports and removal requirements remain planned.

Implementation continuation, 2026-10-24: catalog/image mobile workflows and assigned
business lookup are delivered locally; [owner price reports and the staff inbox](../../features/FEAT-010-price-reports/records/price-reports-http-ui.md)
now implement PLATFORM-FR-020 with current-base checks, explicit receipts and
versioned triage. Reports have no public effect. The [administrator overview and
aggregate metrics](../../features/FEAT-012-admin-dashboard/records/dashboard-http-ui.md) now implement PLATFORM-FR-018;
operational removal remains pending. The dated baseline below is preserved.

Owner-authorized operational continuation: [reviewed whole-place removal,
physical cleanup and offline restore replay](../05-delivery/runbooks/removal-execution-runbook.md)
now implement the initial PLATFORM-FR-021 operational slice. Shared/partial
scope resolution and environment-specific rollout retain their explicit gates.

| ID | Requirement | Planned acceptance |
| --- | --- | --- |
| PLATFORM-FR-017 | All roles and anonymous tourists share the initial landing with login and the existing map behind it. The welcome belongs to entry, not each internal screen. | Ordinary entry displays the same composition for tourists/admin/operator/owner. Discovery remains anonymous; login resolves trusted role. Do not request visitor GPS while the landing is active. Existing valid sessions can offer Continue to role destination without requiring another password. Shared links open the public place directly without a welcome/login gate for anonymous and authenticated visitors; preserve target/locale and do not automatically request GPS. |
| PLATFORM-FR-018 | Administrator lands on a dashboard with catalog summaries and website usage statistics. | Summaries distinguish published attractions/restaurants/hotels, drafts and pending reviews. Usage panels show defined metric name, date range, timezone, last update and unavailable/empty states. No fabricated figures or counts of distinct people derived from page views. Unauthorized roles cannot read dashboard metrics. |
| PLATFORM-FR-019 | Operator works primarily on mobile to add categories and category items such as hotels/restaurants, enter information and upload images. | Mobile catalog -> category -> place -> type-specific fields/media -> draft -> submission works with keyboard, touch, interruption, validation and retry. Saves preserve submitted-version rules; operator cannot approve. Same capabilities remain available to administrator. |
| PLATFORM-FR-020 | Business owners may send price-status alerts indicating whether their prices changed or remain the same. | Active owner can report only for an assigned business/place and the public price revision they inspected. Reports go to the internal staff inbox, confirmed by the owner on 2026-10-22; the optional note remains a proposal. A report never directly changes a tariff, source-verification date or publication. Old-base reports cannot silently confirm newer prices. |
| PLATFORM-FR-021 | Retain only audit metadata for removed information. | Removal retains opaque resource/version IDs, action, actor reference, timestamp and controlled reason/field codes, not deleted names, contacts, images, menus, old/new prices or full request bodies as audit payload. Removed content cannot be recovered through management history or a review preview. Live/draft data still needed for ongoing work is not an audit copy. |

Owner can still consult the public pages for their businesses. The new reporting
capability is a limited additional write permission, not catalog editing, upload
rights, self-publication or access to administrator analytics. This supersedes
the earlier absolute read-only label. The administrator retains full application
authority and final approval over public changes.

## Entry and mobile task defaults

The landing uses the existing map as a visual background with the approved blur.
On desktop keep discovery and login composition; on narrow screens stack the
options with readable labels, focus order and touch targets. Ordinary entry is
the common starting point regardless of role. Do not show the landing on every
dashboard navigation or on closing a detail. An authenticated landing offers a
role Continue action and sign-out; it does not destroy the session. Returning
from anonymous discovery exposes a sign-in action preserving map/locale context.
Owner confirmation, 2026-10-22: shared links open the target public place directly,
without a welcome or login gate, for anonymous and authenticated visitors. Preserve
the target and locale; do not redirect an authenticated visitor to their dashboard.
Public place pages do not automatically request GPS. Missing or withdrawn targets
show the public unavailable state without exposing private or draft content.

Administrator destination: overview/dashboard, then pending changes/owner alerts,
catalog, accounts and relationships. Operator destination: mobile catalog workspace
with categories, items, image/content edits, own submissions and assignment tasks.
Owner destination remains assigned businesses/public-page links, with price-status
reporting beside the relevant business. No unrelated admin metrics are shown.

Responsive images must preview selection, errors and upload progress, support
cancel/retry and avoid duplicate draft/media associations on retries. Future
upload processing follows existing private staging/rights/decoder controls; this
requirement does not add an upload service in this documentation turn.

## Initial analytics proposal

The owner requested statistics; the initial metric definitions below are selected
engineering recommendations, not a claim that unique visitor tracking was approved.

- Count public page views per approved route/day, with totals, daily trends and
  most-viewed place pages; initial dashboard presets are 7 and 30 days. Category
  and catalog publication counts come from the approved catalog snapshot.
- Label page views explicitly. Reloads/revisits may add views, while blocked
  events or network loss may omit them; these are not unique people, exact human
  attendance, bookings or revenue. Do not fabricate historical data before enablement.
- Use first-party aggregate counters with no analytics cookies, persistent visitor
  IDs, GPS upload, raw IP/user-agent/referrer storage, fingerprinting, third-party
  analytics vendor or cross-site tracking by default. Count only allowlisted public
  routes, not query strings, secret URLs, login attempts or management pages.
- Aggregate directly into route/day buckets without retaining a raw per-visitor
  event stream. Apply request validation/rate bounds; spoofing/bots cannot be fully
  excluded and the dashboard must not imply certified human counts. UTC bucket
  boundaries are visible; a later local-time reporting change requires explicit
  aggregation compatibility design.
- Metrics failure cannot block discovery/login/catalog writes. Admin reports are
  session-protected/no-store. Keep only useful aggregate dimensions; initially
  recommend 90 days of buckets and bounded date-range queries. These statistics
  are not the retained audit trail of deleted content. For removed pages merge
  their historic counts into a generic removed-page bucket before discarding route
  labels, so metrics do not preserve deleted content or make it reconstructible.

The operational processor necessarily receives transport request metadata; this
proposal prohibits storing it as analytics and requires a separate review of
proxy/access-log settings before claiming end-to-end minimization.

## Price reports and freshness proposal

The owner confirmed the internal staff inbox on 2026-10-22. The optional short
note remains an unconfirmed proposal and is not required for the initial flow.
Detailed triage and freshness rules below remain engineering proposals:

The [technical continuation](reports-metrics-removal-design.md) defines an initial
note-free DTO, staff actions, data boundaries and planned failure/race checks.

1. Owner selects an assigned business/public place and the displayed public price
   revision; submits `unchanged` or `changed`. An optional short text note remains
   a future proposal and is excluded from the initial contract.
   No owner attachment upload or arbitrary complete pricing replacement is added.
2. Server derives account identity, checks current assignment, validates base and
   stable report ID, then stores a bounded report. Retrying the same report ID
   cannot create duplicate alerts. Lost assignment before save denies the write.
3. Administrator/operator inbox exposes pending reports and their base revision.
   Operator may triage and prepare a linked catalog proposal; administrator decides
   public activation. Reporting no change records owner confirmation separately
   from independent editorial verification. It does not refresh public dates by itself.
4. A newer public price revision makes the old report stale; preserve the report's
   meaning and request confirmation against current data. Dismissal/confirmation
   and any resulting approval are attributed; no silent public update.

Initial editorial recommendation: warn staff after 30 days without a confirmed
price check for hotels/restaurants; do not automatically unpublish a place based
solely on age or absent owner response. Explicit expired price validity must not
be presented as a current offer; render an unavailable/confirm-price state while
keeping other valid place information. A changed-price alert can mark the affected
tariff disputed for reviewer attention; it does not publish the claimed new amount.
An explicit approved recheck is required to restore a current-price claim.
These thresholds/visible states are proposed follow-through on the owner's alert
requirement, not measured freshness guarantees or ISO-mandated intervals.

## Metadata-only audit and removal design impact

Separate ordinary editing/version history needed for pending review from keeping
deleted content solely for audit. When approved removal identifies a payload to
erase, retained audit contains opaque IDs, actor/action/time/version and bounded
reason codes only. Do not retain old values in free text, hashes of low-entropy
prices/phone numbers or snapshots as a substitute for erased content. Internal
IDs still need access control and must not be advertised as anonymous.

The earlier schema retains full revision rows and immutable media/source metadata.
It therefore **does not yet satisfy metadata-only removal**. Before implementation,
separate immutable revision/decision envelopes from erasable content and define an
authorized redaction transaction across translations, contacts, quotes, menus,
reports containing removed values, media and publication projections. Redaction
is an explicit audited exception to content immutability, not an ordinary editor
modifying submitted content. Withdrawal status, monotonic versions and stable
identity tombstones remain, but they must not require the erased payload to exist.
Referenced shared media/source facts need usage-aware handling rather than deleting
another valid place's content. Recovering an erased listing requires fresh reviewed
content; do not promise restoration from deleted snapshots.

The confirmed rule to keep drafts without automatic deletion still applies to
ordinary drafts. It is not permission to retain a copy of explicitly removed data
inside old drafts. Restrict affected pending requests while redaction executes;
approval must fail on an invalidated/redacted base rather than resurrect data.
Account deletion is not newly enabled; audit actor references follow existing
restricted identity policy, with operational retention separately controlled.

Backups require a removal manifest of opaque IDs/versions and a restore gate that
reapplies removal before any public/private access. Snapshot expiry/physical purge
and media-store cleanup must be implemented and tested; do not claim that editing
the live database instantly erases every backup or disconnected browser copy.
Proposed backup settings are in [quality targets](../05-delivery/quality-and-rollout.md); storage
location, credentials and restore operator depend on the actual environment.

## New data flows and trust boundaries

```mermaid
flowchart LR
  V[Public browser] -->|Allowlisted page-view signal| M((Aggregate metrics))
  M -->|Route/day counts only| S[(Private aggregate store)]
  S -->|Counts and date range| D((Admin dashboard query))
  A[Administrator] -->|Session and filters| D
  D -->|Catalog summaries and labelled statistics| A
  O[Business owner] -->|Session, price status, base revision, optional note| R((Scoped report validation))
  R -->|Assigned-business price report| I[(Private owner reports)]
  I -->|Report and base context| Q((Staff review inbox))
  T[Operator or administrator] -->|Session and inbox query| Q
  Q -->|Scoped reports and workflow state| T
  T -->|Draft change and report reference| C((Existing catalog review))
  A -->|Reviewed approval or removal| C
  C -->|Approved prices or payload redaction| P[(Catalog and media)]
  C -->|Actor, action, opaque IDs, version, time| U[(Metadata-only audit)]
```

All incoming signals are untrusted; same-origin validation/throttling bounds metrics,
trusted sessions/CSRF and live assignments scope reports, and administrator policy
controls metrics queries/public activation/removal. Report content is internal
until reviewed; it never flows directly into public HTML or aggregate analytics.
Price reports and counters are new stores absent from the current SQL draft.
The existing broader [DFD](../03-design/data-platform/data-flow.md) must be read with this extension.

## Acceptance additions and implementation boundary

Require mobile role journeys; metadata-only removal with no private-history payload
leakage; restore with removal replay; owner report IDOR/stale base/retry tests;
inbox isolation; analytics allowlist/no-secret tests; aggregation accuracy with
synthetic inputs; missing-metrics recovery and no publication from a report.
The revised draft passed 96 SQL cases and two storage races; see
[validation](../05-delivery/validation.md). They validate selected storage constraints, cascading
erasure and revision anti-resurrection, not dashboards, uploads, owner/session
authorization, real cleanup, restore or the complete reporting/removal service.
No analytics events, external messages, real deletions or account writes occurred.
