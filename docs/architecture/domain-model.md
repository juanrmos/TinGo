# Conceptual domain model — draft

## Landing/dashboard/price-report scope — 2026-10-21

The [latest owner answers](../data-platform/requirements/landing-dashboard-alerts.md) add common
entry, administrator aggregate usage dashboard, mobile operator catalog/media
management, owner-submitted price-status alerts and metadata-only audit for removed
payloads. These supersede earlier analytics deferral, absolute read-only-owner
and full historical-payload retention statements. SQL/contract extensions and
implementation remain pending; the existing 51 SQL cases cover the earlier schema.

## Current ownership and content model — 2026-10-21

The [confirmed owner decisions and delegated policies](../data-platform/requirements/owner-decisions.md)
supersede conflicting historical scope below: database bootstrap/admin account
provisioning, operator-proposed relationships with administrator approval, one
owner per business and several businesses per owner, required room/menu/admission
content, PEN/USD, and selected session/media/location controls. Business owners
cannot edit catalog content directly; the later extension adds scoped price-status
reports. Administrators have full application authority, self-approval
and versioned/audited draft editing; integrity and submitted-version checks remain.
This updates design, not running application behavior or real accounts.

2026-10-21 access/data extension: administrator has full control; operator manages
catalog content/categories/prices; business owner identifies and opens the public
page TinGO shows for their assigned business. PostgreSQL is owner-selected.
The [relational model](../data-platform/design/relational-model.md) and
[data-flow model](../data-platform/design/data-flow.md) define the proposed account,
business, ownership, place, media and price relationships for this increment.
They supersede the deferral of operator/business-owner identities and ownership
below; customer accounts, bookings and promotions remain deferred. Proposed
cardinalities and lifecycle rules are distinguished from confirmed role goals.

Status: proposal, not a database schema. No future concept below requires an MVP table, API, or UI. References: [requirements](../product/requirements.md), [architecture candidates](architecture.md).

## Shared language and concepts

| Concept | Meaning and responsibility | Phase |
| --- | --- | --- |
| Place | A discoverable physical location with stable identity, display name, coordinates, category, image, contact options, and publication status | MVP |
| Listing | The publishable catalog representation of a place; use the place identifier as its identity in MVP rather than creating a duplicate entity | MVP; can represent service offerings later |
| Category | Stable classification identifier with localized label and marker symbol; not a provider or ownership boundary | MVP |
| Coordinates | Valid latitude/longitude for marker and radius computation | MVP |
| Directions destination | Verified arrival point, optionally different from marker, with optional Google place identifier | MVP |
| Contact channel | Valid public phone or WhatsApp destination configured by admin; not a user account. Proposed: multiple same-type channels with explicit display order (INV-14) | MVP proposal |
| Media asset | Image reference, alternate text where needed, attribution/usage permission, dimensions, and revision. Proposed rights-evidence field under INV-13 | MVP proposal |
| Translation | Locale-keyed presentation content; proper names may be invariant. UI JSON dictionaries and mutable listing translations are separate concerns | MVP |
| Catalog revision | Publicly observable version changed by publication changes; supports freshness and later synchronization | MVP |
| Admin user | Authenticated identity authorized to administer the catalog | MVP |
| Provider | Organization/person offering one or more services; can have multiple locations and contacts | Future |
| Service offering | Tour, guide, transport, rental, accommodation, or activity supplied by a provider, potentially at multiple places or without a fixed public address | Future |
| Price information | Amount/range or quoted-on-contact value, currency, charging unit, validity, verification time; unknown is distinct from free | Future; optional collection now |
| Access information | Human-authored arrival instructions and caveats; distinct from calculated navigation | Future |
| Role/permission | Explicit capability grants for Admin, Operator, Business, Customer | Admin MVP; other assignments future |
| Listing ownership | Authorized relationship between a provider/business identity and a listing; distinct from authorship and business contacts | Future |
| Change submission | Proposed listing edits awaiting review; approval never implied by ownership alone | Future |
| Promotion | Time-bounded marketing content tied to an eligible provider/listing; commercial rules not defined | Future |
| Route request | External navigation intent with destination and optional origin; not a stored calculated route | MVP handoff only |

Proposed MVP relationships: a category classifies many places; each place has one primary category, optional additional categories later; one primary photo is required for publication, more photos are optional; a place owns contacts, destination, translations, and lifecycle metadata. Admin authorship records who edited a place, not who owns the business. Shared phone numbers and similar names are not unique identity keys.

Proposed public URL identity (FR-017/FR-018): a place retains its stable internal identifier independently of a public slug/URL and locale representation. Display-name or translation changes must not silently invalidate existing shared URLs. A slug, if used, resolves to that identity; slugs may change with redirects, while the place ID does not. Exact path format, canonical locale URLs, alias/redirect behavior, unsupported-locale behavior, and unknown/unpublished HTTP treatment remain for ADR-011 under confirmed D-07. Hosting changes must preserve the public domain/path contract or provide an explicit redirect strategy. A raw host-specific address is not a stable public identity. This is a proposal, not an approved URL schema or a change to place identity.

```mermaid
erDiagram
  CATEGORY ||--o{ PLACE : classifies
  PLACE ||--o{ LISTING_TRANSLATION : presents
  PLACE ||--o{ CONTACT_CHANNEL : exposes
  PLACE ||--o{ MEDIA_ASSET : depicts
  PLACE ||--|| DIRECTIONS_DESTINATION : navigates_to
  ADMIN_USER ||--o{ PLACE : maintains
```

The diagram describes concepts, not physical cardinality constraints for a selected datastore. Provider/service/ownership/promotion relationships must be designed with their later workflows, rather than forced into the MVP.

## Catalog size, category visibility and test data

Confirmed 2026-10-18: about 30 places is a launch target, not a cap or quality gate; 20 complete verified places may be acceptable. Completeness/verification outrank quantity (R-05); no artificial record cap. Proposed editorial mix is in [content.md](../product/content.md), not a domain quota.

Category-grid visibility is a derived discovery rule based on published-place count across the catalog and a configurable minimum (proposed default 3), independently of map radius. Hiding a sparse category is not deactivation/deletion under INV-12 and never unpublishes its places or removes them from All places/public pages (FR-009, INV-15).

Proposed synthetic datasets at 30, 100 and 200 records are explicitly test data, never publishable, and separate from real D-05 content and catalog identity. Their scoped use is QR-004/005 measurement plus the explicitly requested D-01 radius-count analysis; synthetic coordinates/arrival points are not verified real tourism facts. No generator, fixture or application code is created by this documentation task.

## Invariants and lifecycle

All invariants below are proposed and open for review; confirmation of the underlying product facts does not approve every validation detail. INV-11–INV-15 extend the existing rules without renumbering them. Verification references are planned, not executed.

| ID | Rule | Owner / requirements |
| --- | --- | --- |
| INV-01 | Public reads expose published listings only; access control also applies to direct data/media endpoints containing private information | Catalog publication / FR-011–013 |
| INV-02 | Publication requires the agreed minimum fields, valid finite coordinates, configured category, valid directions destination, and photo rights | Catalog validation / FR-012 |
| INV-03 | Latitude lies within -90..90 and longitude within -180..180; geographic launch-region eligibility is additionally verified against the chosen boundary | Place validation / FR-004, FR-012 |
| INV-04 | Map marker and arrival point are explicitly distinguished and verified; a Google place identifier is optional | Place/destination / FR-007 |
| INV-05 | Radius is geodesic distance from the current map center, defaults to 1 km, and never exceeds Rmax | Discovery / FR-003–004 |
| INV-06 | Locale changes do not change identifiers, coordinates, contacts, or the selected place | Presentation / FR-010 |
| INV-07 | UI translation keys are complete for supported locales; missing editable descriptions follow the declared fallback | Localization / FR-010 |
| INV-08 | Save time is distinct from verification time; publication changes produce a new catalog revision | Publication / FR-013 |
| INV-09 | Contact information neither proves listing ownership nor authorizes changes | Authorization / FR-011 |
| INV-10 | Failed saves do not publish partial records or advance a successful public revision | Persistence/publication / FR-012–013 |
| INV-11 | Proposed: unpublishing advances the public catalog revision and withdraws the listing from subsequent authoritative public responses, including direct place-link resolution. Already loaded copies follow the separately reviewed QR-010 freshness policy; this does not promise erasure from offline browsers. Tombstone representation is deferred, but stable identity/revision must support it later. | Publication / FR-012, FR-013, FR-017/018, QR-010/015; verify revision change, public catalog/link/page withdrawal, and two-client propagation (R-04) |
| INV-12 | Proposed: reject category deletion or deactivation while any published place references it; do not cascade-delete places or silently reclassify them. Admin must reassign or unpublish those places first. Publication cannot reference a deleted/inactive category; inactive draft references must be corrected before publication. | Catalog validation / FR-012, QR-010; verify rejection with published references, success after reassignment/unpublication, and inactive-category publication rejection |
| INV-13 | Proposed: each published photo requires a recorded rights-evidence field, such as a permission note with source/owner or a license/source reference; a bare rights-confirmed boolean does not suffice. Missing evidence blocks publication under INV-02. Evidence is administrative data, distinct from required public attribution. | Media/catalog validation / FR-011–012, QR-009; verify missing/recorded evidence paths and that private evidence does not leak in public responses |
| INV-14 | A place may have several contacts of the same type. Every channel has a stable identifier and explicit display order; use ascending order with stable channel-ID tie-breaking so tied values are deterministic. Desktop exposes each available phone number as copyable text. | Public-reader contract implemented under INC-24; see contacts-review.md for multiple same-type channels, ties, absent channels and desktop copy evidence. Contact administration remains later work. |
| INV-15 | Proposed validation details of confirmed FR-009: category grid includes only categories with published-place count >= configured minimum (proposed default 3). Count is catalog-wide, excluding drafts/unpublished records. Grid hiding does not deactivate a category or alter publication, All places or direct-link eligibility. | Discovery / FR-009; planned below/at/above-minimum and alternate-configuration checks, unchanged All places/direct links, all-hidden recovery and separation from INV-12 deletion rules (R-19) |

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Draft: Save or validation failure
  Draft --> Published: Admin publishes valid listing
  Published --> Published: Admin saves validated update
  Published --> Unpublished: Admin unpublishes
  Unpublished --> Published: Admin revalidates and republishes
  Unpublished --> Unpublished: Admin edits
```

Published updates change the authoritative public representation after successful validation under this proposal; already loaded/cached clients follow the separately proposed QR-010 freshness policy. This is not a promise of immediate invalidation everywhere. A separate staged revision/approval workflow is deferred. No hard-delete or automatic archival workflow is assumed. Any simultaneous admin tabs need lost-update handling; the persistence ADR must choose revision checking or equivalent conflict behavior.

## Open content lifecycle questions

- D-08: When does verified data become old enough to show a stale indication, at listing or block level? Does age block publication or only warn? Recording a verification date is not an approved expiry threshold (FR-013, BR-06, QR-010, R-04).
- D-09: When a contact must be removed for privacy without hard-deleting its place, what suppression, retained audit evidence/redaction, and cache-withdrawal behavior is required? Do not assume a retention period or that future browser downloads can be remotely erased (FR-008, FR-012–013, QR-009/010, R-04/R-14).
- INV-14's public-reader ordering is implemented; contact administration is still later work. INV-13's media evidence representation remains proposed and must be reviewed before media validation.

## Confirmed catalog boundary - 2026-10-18

D-11 excludes prices and services without a fixed verified public address from MVP under BR-02. Guides, agencies, transport and rental businesses with fixed verified locations may be ordinary places; do not fabricate coordinates for non-fixed services. Prices, guides, transport and rentals (including non-fixed services) are the first next-iteration candidates because they address the original cost/guides problem (R-18).

## Future evolution without speculative implementation

- Providers may own several offerings across places. A non-location service must not require fake coordinates. Revisit the listing/place distinction when this use case enters scope.
- Future Business edits should create submissions; Admin/Operator review determines publication. Ownership claims, transfers, revocation, and abuse handling require explicit requirements first.
- Future prices must define currency, per-person/per-group/per-night units, ranges, and expiry. Do not store an unknown price as zero.
- Future offline bundles can carry separate metadata/contact, price/access, and media block revisions and verification dates. Exact boundaries, atomic update behavior, and withdrawal/tombstone handling remain open.
- Future promotions must not silently alter normal ranking or imply bookings/payments; those rules need their own iteration.

Capability boundaries: catalog owns listing validation/publication; discovery consumes public catalog data; localization supplies presentation; access control authorizes administrative commands. External map/routing/contact adapters do not own place identity or provider ownership rules.
