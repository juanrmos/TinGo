# TinGO

TinGO is a planned mobile-first tourism discovery web application for visitors to the province of Leoncio Prado, Huanuco, Peru.

The MVP centers on finding approximately 30 curated places through a full-screen map, viewing a minimal place card, and opening external Google Maps directions or provider contact channels. Visitors do not need accounts. One administrator manages the initial catalog.

## Project status

Run `npm start` to open the connected app at **http://127.0.0.1:4321/** with
login and persistent local PostgreSQL. See [local setup and administrator
access](docs/04-engineering/local-development.md) for Docker prerequisites and the
generated password. An empty managed local catalog imports the five existing
reference places once, preserving later changes and accounts. Login and the
map now work together; a valid empty catalog also initializes the map.
Use `npm run dev:public` for static discovery without login.

The public root opens places directly. Staff and business owners sign in at
`/login/`; `/workspace/` is a full-page area guarded by the server session and
existing task permissions. See [access flow](docs/03-design/identity/access-pages.md).

Use the [documentation index](docs/README.md) to navigate specifications,
implementation status, topic reviews and operating instructions.

New contributors: start with the [repository structure and placement guide](docs/04-engineering/repository-structure.md)
for module ownership, dependency rules and test commands.

See [current implementation status and remaining work](docs/05-delivery/implementation-status.md)
for the published commit sequence, verification evidence and continuation order.

The incremental modular organization has a
[consolidated review](docs/archive/quality/modular-organization-review.md) covering the ten local
implementation increments, current module ownership and verification evidence.
The subsequent [baseline fixes](docs/archive/quality/baseline-remediation.md) resolve development
SSR and align the photo verifier with approved media; dev/browser and connected
checks pass locally. This checkpoint is not production release approval.

Connected platform scope: email/password access for administrator, operator and
business owner, with anonymous discovery preserved. PostgreSQL is selected;
the [data platform design](docs/03-design/data-platform/README.md) provides architecture,
DFDs, normalized tables, SQL draft, API contracts and a migration/quality plan.
The [connected stack decision](docs/decisions/ADR-0013-connected-platform-stack.md) selects
Astro/TypeScript + Node, PostgreSQL, pg and node-pg-migrate. Nine
[versioned migrations](database/README.md) pass eight lifecycle checks, 16 role
cases, 12 identity cases, 12 administrator account cases, 17 ownership review cases,
18 content review cases, seven connected public DB/HTTP cases, 12 HTTP identity/throttle cases, the 96-case SQL suite
and two storage races in disposable containers. Identity/account services include
temporary credentials, sessions, versioned administration and last-active-admin
protection. [Reviewed ownership services](features/FEAT-001-ownership/records/ownership-workflow-plan.md)
now support private business preparation, versioned drafts, frozen submission,
atomic administrator approval/rejection and safe decision retries.
[Content review services](features/FEAT-002-content-review/records/content-review-plan.md) now add typed
place/category snapshots and grouped publication, withdrawal/republication,
subtype pricing, provincial eligibility, media/source checks and retained logical
IDs. An opt-in [connected public server](docs/03-design/catalog/connected-server.md)
now serves shared approved catalog/detail JSON, localized HTML and authorized
image derivatives with a bounded pg pool and mandatory revalidation. Default
static output is preserved. An opt-in [HTTP identity backend](features/FEAT-004-identity-login/records/http-identity.md)
now supports direct Node connections, secure sessions, CSRF and shared throttling.
Login/password, administrator accounts and ownership review HTTP/UI are implemented.
Asset registration and trusted proxy integration remain pending. Local development
now provisions its own isolated database; no backend deployment occurred.

A local Astro/Leaflet discovery map is implemented with five real catalog records (three attractions and two hotels), radius/category controls, accessible lists and contextual cards, Google Maps directions, and Spanish/English switching. It uses the approved Tingo Maria centre and Leoncio Prado catalog/navigation constraints. Background tiles fill the rectangular viewport with neighboring territory visible, without polygon masking or prefetch. Live location updates a visitor dot and reported accuracy halo; nearby filtering uses the visitor position independently of camera browsing. See the [project progress](docs/archive/project-progress.md), [boundary review](features/FEAT-007-location/records/boundary-review.md) and [session handoff](docs/05-delivery/session-handoff.md) for current scope and pending decisions.

Live visitor-based discovery is implemented locally: camera-follow separation,
Pause/Resume in Settings, last-known feedback and whole-catalog browsing without
a fresh in-province position. See the [implementation review](features/FEAT-007-location/records/live-location-review.md).

Configured public phone/WhatsApp contacts now appear in map cards and static
place details, with selectable numbers, copy buttons and manual-copy recovery.
Only sourced channels are configured; see the [contacts review](features/FEAT-009-places/records/contacts-review.md).

Catalog, photo, detail and basemap failures now recover independently, preserving
loaded content and map context with explicit retries and bounded waits. Connection
indicators are advisory; this does not provide offline downloads or persistent
caching. See the [recovery review](features/FEAT-014-resource-recovery/records/recovery-review.md).

Maximum discovery now covers the whole province while preserving the 15 km initial radius. Get directions asks Google Maps to navigate from the current device location when available; see the [coverage and directions update](docs/03-design/frontend/location/province-coverage-directions.md).

Discovery explains live location before automatic entry on all devices. Public
place pages/shared map links remain opt-in through Locate me. Hiding the page
suspends tracking; manual pause persists across tab visibility changes.

Provider-free performance evidence is available for separate 30/100/200-record
synthetic datasets: five mobile-profile cold runs and interaction samples per size
passed the proposed budgets. See the [performance review](docs/04-engineering/performance-review.md)
and [reproduction method](tests/performance/README.md). Basemap/media/real-device
performance and production capacity remain unverified.

OSMF Standard raster tiles are enabled for loopback development and the explicit
`tingo-staging.zentrycorp.dev` hostname; other deployed hosts remain disabled.
See the [staging basemap correction and provider restrictions](docs/05-delivery/deployment/staging-basemap.md).
Public production launch remains outside the current authorization. Earlier
specification and INC-11 documents retain historical proposal states.

Category discovery now provides a catalog-wide dialog with All places and the
Attractions and Hotels categories, a configurable minimum of one published place,
and confirmed Spanish/English names. The owner validated the local behavior.
See the [category implementation and verification](features/FEAT-008-discovery/records/category-discovery-plan.md)
and [latest handoff](docs/05-delivery/session-handoff.md) for delivery state and remaining work.
Selecting a marker opens a contextual mini card with summary and actions beside
the place, with a compact fallback for constrained screens or unavailable maps.
See [context card review](features/FEAT-009-places/records/context-place-card-review.md).
Map controls prioritize Explore and Locate me; language and distance are available
through Settings. See [panel review](features/FEAT-008-discovery/records/map-panel-review.md).
Place details now open in one modal over the blurred discovery map, with local
photographs, description, reference admission/hours and directions. Camera, radius
and selection survive closing. Stable `/{es|en}/places/{id}/` URLs also open the
same prerendered article directly; content remains readable without JavaScript.
Sources and credits are available through progressive disclosure. See the
[modal review and media restrictions](features/FEAT-009-places/records/place-modal-review.md) and the
[URL contract](features/FEAT-009-places/records/public-place-plan.md).
The owner's requested Internet research now supplies sourced Spanish/English
descriptions and visit references with consultation dates; see the
[research record](docs/01-product/place-content-research.md) for conflicting details, contact
references and photo provenance. Verified arrivals, publication rights for the waterfall photos,
place-specific contacts and a final public domain remain pending.

To review static places locally, run `npm.cmd run dev:public -- --port 4337` and open
`http://127.0.0.1:4337/es/places/sample-01/`. Public pages make no location request.
`PUBLIC_SITE_URL` is the future absolute site origin used to build canonical and
language-alternate URLs. Leave it unset for local review; no domain is invented.
Static hosting must serve unknown routes with `404.html` and HTTP 404; new builds
must replace retired output rather than retaining withdrawn place HTML.

## Private deployment preparation

Container preparation is on `chore/dokploy-preparation`. The [Dokploy 0.30.8
runbook](docs/05-delivery/deployment/dokploy.md) describes the pinned multi-stage build,
unprivileged Nginx and future private staging procedure. See [local verification
and limitations](docs/05-delivery/deployment/verification.md). No deployment or push is
authorized by this preparation. Distributed builds allow only approved media;
the four restricted originals remain evaluation material in Git/local public files.
The [security remediation report](docs/05-delivery/deployment/security-remediation.md) and
[per-advisory matrix](docs/05-delivery/deployment/security-findings.csv) record the updated
pins, passing checks, scanner coverage limits and remaining build-only exceptions.
Commit review is recommended; deployment still requires owner risk acceptance
and verification of private ingress. The earlier security review remains historical evidence.
The [final commit review](docs/archive/deployment/commit-review.md) lists the exact proposed
files, temporary exceptions and the separately authorized commit/push procedure.

## Specification

- [Requirements, scope, acceptance criteria, and traceability](docs/02-requirements/requirements.md)
- [UX flows and wireframe brief](docs/03-design/ux.md)
- [Conceptual domain model](docs/03-design/architecture/domain-model.md)
- [Architecture and ADR candidates](docs/03-design/architecture/architecture.md)
- [Quality priorities, risks, and approval gate](docs/04-engineering/quality-and-risks.md)

Read [AGENTS.md](AGENTS.md) before project work. Engineering communication and source artifacts use English; the product requires Spanish and English content. The owner-confirmed language exception is recorded under A-10 in the requirements; applying its wording to AGENTS.md remains a separate owner-authorized change.

## Working method

Clarify facts and scope -> review testable requirements -> review UX and architecture -> obtain explicit implementation approval -> implement a small increment -> verify against acceptance criteria -> review the next increment.

Specification approval alone does not authorize application implementation. No deployment, paid service, or infrastructure exposure is authorized by this specification.
