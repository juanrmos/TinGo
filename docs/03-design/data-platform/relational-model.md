# Relational model and normalization

Status: proposed physical design for owner-selected PostgreSQL, updated 2026-10-22.
The [SQL dictionary](../../data-platform/schema.proposed.sql) now separates live heads from proposed
revisions. The draft applied successfully in disposable PostgreSQL 18.6; no
project/production database was changed. [ADR-013](../../decisions/ADR-0013-connected-platform-stack.md)
now selects PostgreSQL 18, pg and node-pg-migrate; versioned sources and runbook
are in [database](../../../database/README.md). See [revision design](revision-design.md)
for transitions, concurrency, deletion, public reads and planned acceptance.

## Current storage extension and remaining boundary

The [landing/dashboard/reporting extension](../../02-requirements/landing-dashboard-alerts.md) requires
owner-report/aggregate-metric stores and metadata-only removal of historical
payloads. The SQL now has 48 tables, 27 explicitly declared indexes and four
redaction guards; 96 SQL cases and two storage races passed in disposable
PostgreSQL 18.6. [Validation](../../05-delivery/validation.md) scopes that result: no backend policy,
real upgrade migration, complete erasure workflow or restore implementation is
delivered. The [extension dictionary](../../02-requirements/reports-metrics-removal-design.md) describes
the report, metrics, cleanup and removal stores.

## Domain, cardinalities and ownership

Accounts have one role initially. Administrators create accounts after the first
administrator's controlled database bootstrap. Operators propose relationship
assignments; administrators approve them and may manage them too. A business has
at most one current owner; an owner may own multiple businesses. Multiple pages
per business remain the technical default; a place revision has zero or one
business and exactly one category/kind/marker. Restaurants now include structured
menus and highlighted dishes; orders/reservations remain outside scope. Current
requirements and delegated policies are in [owner decisions](../../02-requirements/owner-decisions.md).

Stable place/category identities each have many revisions and at most one current
approved head. A change request has one or more place/category/ownership revisions, with at
most one revision per identity. Publication status belongs to the identity;
editorial state belongs to the request. A withdrawal is an approved activation,
not deletion of the identity. A price item/quote is a sourced reference, not stock,
booking or live availability.

```mermaid
erDiagram
  ROLES ||--o{ ACCOUNTS : grants
  ACCOUNTS ||--o{ SESSIONS : authenticates
  ACCOUNTS ||--o{ BUSINESS_OWNERS : receives_assignment
  BUSINESSES ||--o| BUSINESS_OWNERS : has_current_owner
  CHANGE_REQUESTS ||--o{ BUSINESS_OWNERSHIP_REVISIONS : proposes
  BUSINESSES ||--o{ BUSINESS_OWNERSHIP_REVISIONS : versions_assignment
  ACCOUNTS o|--o{ BUSINESS_OWNERSHIP_REVISIONS : proposed_owner
  ACCOUNTS ||--o{ CHANGE_REQUESTS : authors
  CHANGE_REQUESTS ||--o{ CATEGORY_REVISIONS : contains
  CHANGE_REQUESTS ||--o{ PLACE_REVISIONS : contains
  CATEGORIES ||--o{ CATEGORY_REVISIONS : versions
  CATEGORIES ||--o{ PLACE_REVISION_PAYLOADS : classifies
  CATEGORY_REVISIONS ||--o| CATEGORY_REVISION_PAYLOADS : contains_erasable
  CATEGORY_REVISION_PAYLOADS ||--o{ CATEGORY_TRANSLATIONS : names
  PLACES ||--o{ PLACE_REVISIONS : versions
  BUSINESSES o|--o{ PLACE_REVISION_PAYLOADS : presents
  PLACE_REVISIONS ||--o| PLACE_REVISION_PAYLOADS : contains_erasable
  PLACE_REVISION_PAYLOADS ||--o{ PLACE_TRANSLATIONS : describes
  PLACE_REVISION_PAYLOADS ||--o{ PLACE_CONTACTS : exposes
  PLACE_REVISION_PAYLOADS ||--o{ PLACE_MEDIA : displays
  MEDIA_ASSETS ||--o{ PLACE_MEDIA : supplies
  PLACE_MEDIA ||--o{ PLACE_MEDIA_TRANSLATIONS : describes
  PLACE_REVISION_PAYLOADS ||--o{ PLACE_SOURCES : cites
  SOURCES ||--o{ PLACE_SOURCES : supports
  PLACE_REVISION_PAYLOADS ||--o{ MENU_SECTIONS : organizes_menu
  MENU_SECTIONS ||--o{ MENU_SECTION_TRANSLATIONS : names
  MENU_SECTIONS o|--o{ PRICE_ITEMS : groups_dishes
  PLACE_REVISION_PAYLOADS ||--o{ PRICE_ITEMS : offers_reference
  PRICE_ITEMS ||--o{ PRICE_ITEM_TRANSLATIONS : names
  PRICE_ITEMS ||--o{ PRICE_QUOTES : has_reference
  PRICE_QUOTES ||--o{ PRICE_QUOTE_TRANSLATIONS : labels
  SOURCES o|--o{ PRICE_QUOTES : substantiates
  PLACE_REVISION_PAYLOADS ||--o| LODGING_DETAILS : specializes
  LODGING_DETAILS ||--o{ LODGING_TRANSLATIONS : explains
  PLACE_REVISION_PAYLOADS ||--o{ PLACE_FEATURES : lists
  PLACE_FEATURES ||--o{ PLACE_FEATURE_TRANSLATIONS : explains
  CHANGE_REQUESTS o|--o{ AUDIT_EVENTS : attributes
```

Locale, submitter/reviewer/assigner and head-pointer FKs are omitted from this
overview for legibility. Public pointers are constrained to their own identity's
revision. The singleton public revision has no entity FK.

## Dictionary

All UUIDs are application-generated. Place/category identities are internal UUIDs;
public text IDs use separate erasable mappings. Surviving public URLs stay stable.
Bigint versions use decimal strings over HTTP. Source/validity dates are `date`;
event times use `timestamptz`. The SQL specifies all fields, defaults and nullability.

| Tables | Keys and facts | Module / integrity |
| --- | --- | --- |
| `locales`, `roles` | Code PK; es/en and three fixed roles seeded | Reference; no configurable grant editor |
| `accounts` | UUID; unique lower(email), hash, temporary password expiry/change-required flag, role/status/version/times | Identity; temporary expiry requires password-change restriction; no plaintext password; protect last administrator in policy |
| `sessions` | Token digest PK, account, creation/last-seen/reauthentication/expiry/revocation | Identity; temporal bounds; 30-minute idle/8-hour absolute policy is enforced by application, not merely these timestamps |
| `businesses`, `business_payloads`, `business_owners` | Business UUID/version; separately erasable name; business PK for single current owner, proposal actor/approver/time/revision | Ownership; many businesses per account; no whole-business cascade; current assignment is the approved projection |
| `business_ownership_revisions` | UUID, business/request/base business version, nullable proposed owner; unique request/business | Ownership review; null means reviewed unassignment; own-business composite FK from active mapping |
| `change_requests`, `request_review_notes` | UUID, author, state/version, submitted version/actor/time, decision actor/time/reason code, optional removal block; explanatory text in separate erasable note | Catalog review; local field combinations checked; state transitions and blocked-approval denial are application rules |
| `categories`, `places` | Stable ID; nullable head pointer, head version, public status, first publication/time | Publication; never-published has null head/zero version; other states retain head |
| `place_public_ids`, `category_public_ids` | Internal identity FK/PK and unique public text ID | Public compatibility; delete mapping when the text is in removal scope |
| `category_revisions`, `category_revision_payloads` | Envelope UUID/category/request/base/action/redaction marker; separate payload UUID/icon; unique (request,category) | Catalog; own-identity composite head FK; payload deletion cascades translations, preserving envelope |
| `category_translations` | (category revision,locale), nonblank name | Catalog localization; reviewed snapshot |
| `place_revisions`, `place_revision_payloads` | Envelope UUID/place/request/base/action/redaction marker; separate payload category/kind/coordinates and optional business/arrival/address/verification | Catalog; unique (request,place); payload FK matches its place/envelope; payload deletion cascades content children; public eligibility requires service checks |
| `place_translations` | (place revision,locale), name and optional public prose | Catalog localization; no public fallback to unapproved text |
| `place_contacts` | (place revision,contact ID), channel/number/order | Catalog; canonical number syntax, stable logical IDs scoped to place history |
| `media_assets`, `media_asset_payloads` | Stable UUID/time; separately erasable storage/public metadata, rights state/evidence/date | Media; approved rights require evidence/date; shared usage/serving cleanup must be checked by service |
| `place_media` | (place revision,media), order/primary flag | Catalog/media; at most one primary per revision |
| `place_media_translations` | (place revision,media,locale), alt text | Catalog localization; composite FK to the reviewed media association |
| `sources`, `source_payloads`, `place_sources` | Source UUID; separate erasable URL/title; (place revision,source), checked date/order | Editorial; same URL may have multiple immutable metadata versions |
| `menu_sections`, `menu_section_translations` | (place revision,section UUID), order; plus locale/name | Restaurant catalog; composite parent keys preserve reviewed menu snapshots |
| `price_items` | (place revision,item UUID), kind/guests/order; optional menu section/featured flag | Catalog; dish requires same-revision section, only dishes are featured; guest count only for rooms; not inventory |
| `price_item_translations` | (place revision,item,locale), name/features | Catalog localization; composite parent FK |
| `price_quotes` | (place revision,quote UUID), item/audience/price kind/amounts/currency/unit/dates/source/order | Catalog; composite item FK; numeric states and validity checks |
| `price_quote_translations` | (place revision,quote,locale), audience label/note | Catalog localization; composite quote FK |
| `lodging_details`, `lodging_translations` | Place revision PK, optional booking URL; (revision,locale) stay note | Catalog subtype; lodging-kind check in publication transaction |
| `place_features`, `place_feature_translations` | (place revision,feature UUID), order; same plus locale/description | Catalog; composite FK keeps translations in snapshot |
| `catalog_state` | True singleton, nonnegative public revision/time | Publication; increment once per public activation transaction |
| `audit_events` | UUID, actor/action/resource/version/time; optional request FK/catalog revision | Audit; one decision per request; actor required except controlled import/first-admin bootstrap; append-only through policy/grants |

## Normalization and invariants

Snapshots intentionally preserve facts at different reviewed versions. Within a
revision each translation depends on its complete parent/locale key; each quote
on (place revision,quote ID); each ownership assignment on business for the current owner; ownership proposal facts depend on their revision ID.
Repeated logical item IDs across revisions are historical values, not mutable
duplicate sources. Contacts, prices, translations, owners and media associations
are rows, not CSV or JSON. Public DTOs are allowlisted projections, not stored
copies of the catalog. No generic EAV schema.

Media/source public metadata is immutable by application policy; corrections use
new IDs to preserve reviewed history. Rights eligibility remains a current safety
veto. Business ownership and current rights are not copied into every revision.
Overall `source_checked_on` differs from per-source review dates; neither is
automatically refreshed by editing. Structured prices drive display once adopted;
retained admission prose must not contradict them.

- DBR-01: Publication needs required Spanish name/summary, reviewed English fallback,
  approved primary photo/alt/rights and verified eligible marker/arrival. Hotels
  require numeric room quotes; restaurants require a text menu/priced highlighted
  dishes; paid attractions require sourced admission quotes and explicit free/paid
  mode. See selected content policy. Existing gaps are not silently certified.
- DBR-02: Sessions, current role and approved ownership are checked at the trusted
  boundary. Operator assignment proposals grant no account creation/role authority.
  Active owner-role validation, revocation and pending-assignment compatibility
  checks are transactional; database FK alone cannot prove a principal's role.
- DBR-03: Lodging/room content must match kind; category icon keys use an allowlist.
- DBR-04: Numeric references need checked date/source, reviewed currency/scale/unit
  and audience labels. `numeric(12,2)` stores two decimals for confirmed PEN/USD;
  SQL restricts that allowlist. No locale-derived conversion. Unknown is not free.
  Automatic selection among overlapping tariffs remains undefined and disabled.
- DBR-05: Any draft child edit checks/increments its request version. Submitted
  membership/content is frozen. Approval checks every place/category head and
  ownership member's business version, validates current target role, and activates
  assignments plus content atomically. Current business owner is an approved projection.
- DBR-06: IDs/URLs never change on name/locale edits. Stable logical child IDs
  cannot be stolen from another place; revision IDs are new when forking.
- DBR-07: Withdrawal retains approved history; restoration is a new approved
  revision. Explicit removal supersedes payload retention and requires controlled
  erasure; an erased payload cannot be restored from history. Ordinary drafts have
  no automatic cleanup or hard-delete HTTP route.

Database CHECKs cannot prove other rows satisfy these application rules. See
[PostgreSQL constraints](https://www.postgresql.org/docs/current/ddl-constraints.html).
The [transaction protocol](revision-design.md) specifies lock order, decision
retries and consistent public snapshots. Four triggers guard revision-payload
redaction and resurrection; runtime authorization, general editorial freeze and
restricted database grants are not delivered. Direct-DML limitation cases remain.

## Queries, indexes and import mapping

Public lookup resolves the public-ID mapping, starts at published `places`, joins
its own nonredacted live revision, intact payload and approved request, then
revision-scoped children. Owner lookup uses live payload
business -> assigned account; pending reassignment cannot change owner results.
Category joins use approved category heads. Index candidates cover request queue/
author, revision request+identity, revision identity, category/business, owner,
session, reverse source/media and audit lookups. PK prefixes cover child reads.
No spatial-index or measured performance claim; measure representative plans.

Future import maps existing place/category IDs to identities and typed revisions,
preserving all scalar values, contacts/order, media exclusions, prose, prices and
localized URLs. Seed locales/roles separately. Imports create attributed review
history; the explicit `catalog.import` audit exception is not approval authority.
Missing evidence stays unresolved and drafts remain private. No fictitious
administrator or approval is invented. Bulk migration and publication need their
own reviewed process; see [quality and rollout](../../05-delivery/quality-and-rollout.md).
