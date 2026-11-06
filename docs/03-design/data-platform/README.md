# PostgreSQL, backend and access foundation

## Package navigation

Current access flow: [separate public discovery, login and workspace pages](../identity/access-pages.md).
Current catalog editing: [content HTTP and workspace](../../../features/FEAT-002-content-review/records/content-http-ui.md).
Current account/assignment discovery: [management lists and search](../../../features/FEAT-013-management-directories/records/management-lists-search.md).
Current photo workflow: [private upload and rights review](../../../features/FEAT-011-media-upload/records/media-upload-http-ui.md).
Current partial erasure: [reviewed scalar replacement and category retirement](../../../features/FEAT-006-removal/records/scalar-category-removal.md).
Contact erasure: [reviewed phone/WhatsApp number removal](../../../features/FEAT-006-removal/records/contact-removal.md).
Price erasure: [reviewed currency/unit amount sets](../../../features/FEAT-006-removal/records/price-removal.md).
Menu erasure: [reviewed source-menu trees and copied labels](../../../features/FEAT-006-removal/records/menu-removal.md).
Literal erasure: [bounded snapshot paths and explicit replacement groups](../../../features/FEAT-006-removal/records/literal-removal.md).
Connected delivery: [checked ingress](../../05-delivery/deployment/trusted-ingress.md) and
[locally verified Node image](../../05-delivery/deployment/connected-container.md).
The public root opens places directly; the earlier shared login/map landing is
superseded by this owner-confirmed adjustment.

| Location | Responsibility and documents |
| --- | --- |
| `02-requirements/` | [Owner decisions](../../02-requirements/owner-decisions.md), [requirements review](../../02-requirements/requirements-review.md), [landing/dashboard scope](../../02-requirements/landing-dashboard-alerts.md) and [reports/metrics/removal design](../../02-requirements/reports-metrics-removal-design.md). |
| `data-platform/` (this folder) | [Architecture](architecture.md), [data flow](data-flow.md), [relational model](relational-model.md), [revision storage](revision-design.md), [API contract](api-contract.md) and [approval workflow](approval-workflow.md). |
| [`features/`](../../../features/README.md) (identity, accounts) | [Database roles](../../../features/FEAT-004-identity-login/records/database-role-plan.md), [identity implementation](../../../features/FEAT-004-identity-login/records/identity-implementation-plan.md), [account lifecycle](../../../features/FEAT-005-accounts/records/account-lifecycle-plan.md), [HTTP plan](../../../features/FEAT-004-identity-login/records/http-identity-plan.md), [HTTP runbook](../../../features/FEAT-004-identity-login/records/http-identity.md), [login UI plan](../../../features/FEAT-004-identity-login/records/login-ui-plan.md), [login UI evidence](../../../features/FEAT-004-identity-login/records/login-ui.md), [account HTTP/UI plan](../../../features/FEAT-005-accounts/records/account-http-ui-plan.md) and [account HTTP/UI evidence](../../../features/FEAT-005-accounts/records/account-http-ui.md). |
| [`features/`](../../../features/README.md) (ownership, content, server) | [Ownership workflow](../../../features/FEAT-001-ownership/records/ownership-workflow-plan.md), [ownership HTTP/UI plan](../../../features/FEAT-001-ownership/records/ownership-http-ui-plan.md), [ownership HTTP/UI evidence](../../../features/FEAT-001-ownership/records/ownership-http-ui.md), [content review](../../../features/FEAT-002-content-review/records/content-review-plan.md), [public server plan](../../../features/FEAT-003-public-server/records/public-server-plan.md) and [connected runtime](../catalog/connected-server.md). |
| `05-delivery/` | [Migration plan](../../05-delivery/migration-plan.md), [quality/rollout](../../05-delivery/quality-and-rollout.md) and [executed validation](../../05-delivery/validation.md). |

The generated `schema.proposed.sql` stays at `docs/data-platform/` because database
verification consumes that path. Folder placement preserves every document's
accepted/proposed/historical status. See the [documentation index](../../README.md)
and [current implementation status](../../05-delivery/implementation-status.md) for navigation
and the delivered checkpoint; dated evidence below retains its original scope.

Current implementation checkpoint, 2026-10-24: thirteen versioned migrations and
identity/account services plus [reviewed ownership transactions](../../../features/FEAT-001-ownership/records/ownership-workflow-plan.md)
plus [grouped content review](../../../features/FEAT-002-content-review/records/content-review-plan.md) are implemented and tested
locally. An opt-in [connected public server](../catalog/connected-server.md) now delivers
approved catalog/details/HTML/media. Opt-in [HTTP identity](../../../features/FEAT-004-identity-login/records/http-identity.md) now
provides login/session/password/reauthentication/logout for direct Node connections;
the [login/password UI](../../../features/FEAT-004-identity-login/records/login-ui.md) and
[administrator account HTTP/UI](../../../features/FEAT-005-accounts/records/account-http-ui.md) are implemented locally.
[Ownership proposals/review HTTP/UI](../../../features/FEAT-001-ownership/records/ownership-http-ui.md) is also implemented
locally. Full role workspaces, catalog content editing and private image upload/rights
review are delivered locally. [Assigned-business lookup](../../../features/FEAT-001-ownership/records/owner-business-http-ui.md)
now links owners to their eligible public pages. [Owner price reports and staff inbox](../../../features/FEAT-010-price-reports/records/price-reports-http-ui.md)
are implemented locally with current-base checks and separate catalog approval.
Metrics, operational removal and trusted proxy integration remain pending.
[Executed evidence](../../05-delivery/validation.md) supersedes historical
implementation-status statements below; no real migration/deployment has occurred.

Prepared 2026-10-21. Requirements and engineering design, not a deployed backend.
PostgreSQL is **owner-selected**. The proposed schema, API, runtime topology and
business defaults below are reviewable recommendations, not approved migrations.
No project database, runtime package or application behavior was changed. The
draft now passes [isolated PostgreSQL validation](../../../tests/postgres/README.md);
its temporary test database/container was removed afterward.

2026-10-22: [ADR-013](../../decisions/ADR-0013-connected-platform-stack.md) selects the
connected stack: Astro/TypeScript + Node 24, compatible Node adapter, PostgreSQL
18, pg 8.23.1 and node-pg-migrate 9.0.0. Three [versioned SQL migrations](../../../database/README.md)
and isolated tooling are implemented and tested. The runtime/login UI and real
environment migration are not delivered. See [plan](../../05-delivery/migration-plan.md) and
[validation](../../05-delivery/validation.md) for eight lifecycle cases plus the storage suite.

## Current scope extension and schema limitation

[Reviewed whole-place removal, leased physical cleanup and offline restore replay](../../05-delivery/runbooks/removal-execution-runbook.md)
now extend the manifest prerequisite. The operational flow requires a current
administrator-approved withdrawal, explicit offline execution and private bound
stores; shared/partial scopes fail closed. No real removal was run in development.

The [removal manifest/status and restore prerequisite](../../05-delivery/runbooks/removal-manifest-runbook.md)
now provides independent metadata export, configured runtime verification and
administrator status reads. Reviewed erasure execution, physical cleanup and
replay remain pending; no production removal is enabled.

The [administrator overview and aggregate metrics](../../../features/FEAT-012-admin-dashboard/records/dashboard-http-ui.md)
now provide live summaries, private UTC reporting and anonymous allowlisted signals.
Owner reports are implemented; operational erasure remains pending. Earlier dated
design-only statements below are historical checkpoints.

[Landing, dashboards, owner price reports and audit-only retention](../../02-requirements/landing-dashboard-alerts.md)
records the latest answers. Administrator starts at an overview with usage metrics;
operator catalog/media tasks must work on mobile; owners can report price status.
Removed content leaves audit metadata only. These supersede earlier analytics
deferral, absolute read-only-owner and retained-full-snapshot statements.
The updated SQL models reports/counters, internal UUIDs with erasable public-ID
mappings and erasable revision payloads. It passes 96 SQL cases plus two storage
races in disposable PostgreSQL; see [validation](../../05-delivery/validation.md). Backend policy,
serving cleanup, restore and UX work remain before migration/release readiness.
The [report, metrics and removal proposal](../../02-requirements/reports-metrics-removal-design.md)
now defines the logical stores, transaction boundaries, HTTP extension, mobile
acceptance flows and migration checks. Its storage subset is reflected in the
draft SQL; HTTP operations and operational erasure are not implemented.

## Owner-confirmed outcome

- Preserve existing anonymous discovery, localized place pages and stable IDs.
- Add the blurred-map entry with login on the right and `Descubre` on the left.
- Authenticate with email/password. Administrator has full control; operator
  adds, edits and deletes catalog content, categories and prices.
- Business owner signs in to see **the public page TinGO shows for their business**.
  This adds neither editing rights nor analytics or a separate website builder.
- Operator changes require administrator approval before public activation.
  [Accepted approval workflow](approval-workflow.md); bulk migration is deferred.
- First administrator is bootstrapped directly in the database; administrators
  create operators/owners. Operators propose relationship assignments. Each
  business has at most one owner; one owner can have several businesses.
- Required publication content includes name/image, room prices for hotels,
  menus/highlighted dishes for restaurants and admission prices when charged.
  Currencies are PEN/USD, independent of UI locale.
- Model persistence and frontend/backend data flows for modularity, normalization,
  scalability, and quality guided by ISO/IEC 25010 and 25012.

## Design package

| Artifact | Review purpose |
| --- | --- |
| [Architecture and decisions](architecture.md) | Module ownership, dependencies, runtime, scalability and alternatives |
| [Data-flow model](data-flow.md) | Context/level-1 DFD, trust boundaries, sensitive data and failure paths |
| [Relational model](relational-model.md) | ERD, normalization, dictionary, integrity, indexes and transactions |
| [PostgreSQL schema snapshot](../../data-platform/schema.proposed.sql) | Generated review view of versioned migrations; never apply over a migrated database |
| [API contract](api-contract.md) | Public/private contracts and compatibility with the current frontend |
| [Approval workflow](approval-workflow.md) | Confirmed administrator review gate |
| [Revision storage and review transactions](revision-design.md) | Typed snapshots, grouped requests, public pointers, concurrency and acceptance |
| [Confirmed scope and delegated policies](../../02-requirements/owner-decisions.md) | Provisioning, owner cardinality, subtype content, currencies, session and media controls |
| [Landing/dashboard/reporting extension](../../02-requirements/landing-dashboard-alerts.md) | Common entry, mobile role tasks, aggregate metrics, owner reports and metadata-only removal |
| [Requirements closure review](../../02-requirements/requirements-review.md) | Confirmed scope, remaining product decisions and acceptance gaps |
| [Database validation record](../../05-delivery/validation.md) | Executed isolated PostgreSQL cases, confirmed policies and backend coverage limits |
| [Quality and rollout](../../05-delivery/quality-and-rollout.md) | ISO-guided controls, migration, verification, recovery and decisions still open |

## Current implementation evidence

`astro.config.mjs` defaults to static output and supports an opt-in connected
Node build. In static mode, `src/pages/catalog.json.ts` generates the
read-only array consumed by `src/infrastructure/http/load-catalog.ts`. `src/domain/places.ts`
contains the pure `Place` type; `src/data/static-catalog.ts` loads
`src/data/places.json` and retains publication/province filtering.
`src/data/province-region.ts` composes the approved boundary using the pure
polygon algorithm in `src/domain/region.ts`.
`src/domain/catalog.ts` validates against explicitly supplied category definitions;
static composition and the HTTP loader obtain the active definitions from
`src/config/categories.ts`. The published category type/parser live in
`src/domain/categories.ts`. `src/data/place-visitor-info.ts` and
`hotel-visitor-info.ts` add admission, rooms, rates, services and media details.
`PlaceDetails.astro` combines these sources with `src/config/public-media.json`.
`src/pages/[lang]/places/[id].astro` builds HTML using `getStaticPaths()`;
`src/domain/place-links.ts` establishes `/{locale}/places/{id}/` URLs.
In connected mode, public routes query the approved PostgreSQL projection; see
the [runtime runbook](../catalog/connected-server.md). The existing Docker/Nginx deployment
serves static output and does not execute this Node build. A database connection
alone cannot update static HTML.

## Proposed connected system

```mermaid
flowchart LR
  V[Visitor: current Astro and Leaflet UI] -->|Public catalog and HTML| H[Same-origin HTTP routes]
  U[Admin, operator, business owner UI] -->|Session and authorized requests| H
  H --> A[Identity and authorization]
  H --> C[Catalog and public page use cases]
  H --> O[Owner page lookup]
  O --> C
  A --> P[(PostgreSQL)]
  C --> P
  O --> P
  C --> M[Public-approved media storage]
```

Propose a TypeScript modular monolith using Astro's Node adapter for server
routes/pages and existing browser modules for discovery. Public page rendering
and catalog API share a public projection from PostgreSQL. Keep application and
domain modules independent of Astro and SQL so a separate backend remains possible.
The diagram is a component overview; the [DFDs](data-flow.md) detail data movement.

## Confirmed decisions and proposed defaults

1. One role per account initially. Owner-confirmed: first administrator is created
   in the database; administrators provision operator/owner accounts. No public
   registration. Bootstrap/reset/session controls follow [selected policies](../../02-requirements/owner-decisions.md).
2. Owner-confirmed: operators assign relationships through reviewed proposals;
   administrator may do the same and approves activation. A business has zero or
   one assigned owner; one owner may own several businesses. One business may have
   several place pages; each place has zero or one business. Unassigned preparation
   records and natural attractions require no fabricated owner.
3. Owner sees published page links only; no published page yields an honest empty
   state. Public pages remain public even for a different business; private owner
   associations and management records are restricted.
4. Operator changes require administrator approval. The revised SQL now separates
   public heads and proposed snapshots. Grouped requests, immutable submissions,
   base checks and atomic activation are detailed in the [revision design](revision-design.md).
5. Owner-confirmed review policies: administrator self-approval is allowed with
   authorship/decision attribution; retain drafts without automatic deletion.
6. Operator removal proposes withdrawal; public withdrawal waits for approval.
   Category withdrawal requires reassignment of all published references, possibly
   in the same request. There is no hard-delete route under the confirmed draft
   retention policy; business deletion remains reference-restricted.
7. PostgreSQL stores metadata; media bytes remain outside relational rows. Existing
   assets/URLs remain through migration. No object-storage vendor is selected.

Items explicitly marked owner-confirmed are requirements; delegated engineering
policies are selected defaults with their rationale recorded. Initial account
creation and grouped review are now defined; actual runtime libraries, deployment
resources, detailed mobile interactions and future cleanup remain to settle.
Shared links open public places directly and reports use an internal staff inbox,
as confirmed on 2026-10-22; see the [entry/report extension](../../02-requirements/landing-dashboard-alerts.md).
