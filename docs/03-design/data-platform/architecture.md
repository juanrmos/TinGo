# Connected application architecture

Implementation checkpoint, 2026-10-23: nine versioned migrations support the
identity/account, reviewed ownership and grouped content services. An opt-in
connected public Node runtime serves approved catalog/detail JSON, localized HTML
and authorized image derivatives through PostgreSQL adapters. Default static
output and its existing Nginx deployment remain available. Opt-in
[HTTP identity](../../../features/FEAT-004-identity-login/records/http-identity.md) composes identity/security/throttle adapters only
when enabled, using private PostgreSQL reservations shared across instances.
Management HTTP, role UI, trusted ingress, media registration/processing and production Node
deployment remain pending. See [executed evidence](../../05-delivery/validation.md), the
[runtime runbook](../catalog/connected-server.md) and the
[modular organization review](../../archive/quality/modular-organization-review.md). Folder
descriptions for unimplemented capabilities below remain architectural references.

Status: runtime/driver/migration selection recorded in
[ADR-013](../../decisions/ADR-0013-connected-platform-stack.md), 2026-10-22. Select Node 24,
Astro's compatible Node adapter, PostgreSQL 18, pg and node-pg-migrate. Versioned
migration tooling and the connected public runtime are implemented and tested in
isolated environments; production Node deployment remains future work. This expands ADR-006 (access),
ADR-007 (persistence), ADR-008 (content) and ADR-011 (page delivery); it does not
silently mark the existing ADR candidates accepted or replace ADR-012's frontend.

## Latest capability extension

See [landing/dashboard/reporting requirements](../../02-requirements/landing-dashboard-alerts.md): add
scoped owner price reporting, private staff inbox, administrator-only aggregate
usage queries and a metadata-only redaction path. Metrics/reporting belong to
separate application capabilities; neither can bypass catalog approval. The
updated SQL draft models these stores and erasable revision payloads; the runtime
does not yet implement them. See [executed storage checks](../../05-delivery/validation.md).
This supersedes historical absolute read-only-owner and
deferred-analytics assumptions. No vendor/service installation is selected.

## Responsibilities and dependency direction

Use a modular monolith initially: one application codebase, one relational
database, distinct capabilities. Logical separation does not require microservices.

| Module / proposed location | Owns | Allowed dependencies |
| --- | --- | --- |
| `src/domain/` | Place/price/contact invariants and discovery calculations | Pure values and domain types; no database, Astro, HTTP or Leaflet |
| `src/application/identity/` | Login, session validation, fixed-role policy, account administration | Identity persistence and password/token interfaces |
| `src/application/catalog/` | Catalog writes, publication validation, concurrency and public projections | Domain validation, catalog persistence, audit transaction interfaces |
| `src/application/ownership/` | Business associations and owner's published-page lookup | Identity policy, ownership persistence and public catalog queries |
| `src/application/media/` | Media metadata, usage approval and public asset eligibility | Metadata persistence and media storage interface |
| `src/infrastructure/postgres/` | Parameterized SQL, bounded connection pool, transaction implementation | Database driver; implements use-case persistence interfaces |
| `src/infrastructure/http/` | Browser catalog fetching, cancellation and transport errors | Fetch API, public catalog validation, category configuration and province rules; no Node or database dependencies |
| `src/infrastructure/media/` | Read approved local image derivatives with path, size and format checks | Node filesystem/path APIs; no Astro or HTTP request/response code |
| `src/infrastructure/security/` | Password hashing and opaque session tokens | Selected maintained crypto/auth library; no custom cryptographic algorithm |
| `src/pages/api/v1/` and middleware | HTTP parsing, session extraction, CSRF/origin check, DTOs and errors | Application use cases; no direct SQL or domain bypass |
| `src/components/`, `src/map/`, `src/ui/`, `src/location/` | Existing rendering and browser interactions; new entry and role screens | HTTP contracts and public types; no database credentials or private entities |
| Public place Astro route | HTML from the same published projection as API | Catalog application query, existing article components |

Stage 1 of the modular organization separates the pure `Place` type in
`src/domain/places.ts` from static fixture loading, validation and publication/
province filtering in `src/data/static-catalog.ts`. Static rendering consumers
import the latter; type consumers retain the domain import. Stage 2 moves browser
catalog fetching into `src/infrastructure/http/load-catalog.ts`, retaining the
same transport and validation behavior while separating it from local data.
Stage 3 makes `parseCatalog(value, categories)` independent of category
configuration: static composition and the HTTP loader supply the definitions
explicitly. `PublishedCategory` and `parsePublishedCategories` belong to
`src/domain/categories.ts`; configured defaults, the minimum threshold and the
existing active-category state remain in `src/config/categories.ts`. Moving
validation does not remove that application state or change when it is updated.
Stage 4 leaves the polygon algorithm and geographic types in
`src/domain/region.ts` and composes the approved Leoncio Prado geometry in
`src/data/province-region.ts`. Application/browser consumers of that fixed
province import the data module; consumers of `createRegion` import the domain.
Stage 5 separates shared category icon paths/lookup/rendering into
`src/ui/category-icons.ts`, depending only on category configuration. The shell
and map icon consumers import it directly. `src/ui/place-presentation.ts` retains
visitor summaries and row rendering, and imports the icon module. This removes
the icon-only dependency on visitor fixtures without adding a barrel or wrapper.
Stage 6 places screen-level orchestration in `src/ui/discovery.ts`, alongside
the UI controllers it coordinates. The Astro shell imports that entry directly;
map adapters, tile policy and bounded pinch remain in `src/map/`. This is a
location/import change only; initialization, recovery and teardown are unchanged.
Stage 7 places filesystem derivative reading in
`src/infrastructure/media/approved-images.ts`. The media route retains eligibility
lookup and HTTP response/ETag handling, then calls the unchanged file adapter.
Stage 8 places pure environment-map validation in `src/config/server.ts`.
`src/server/runtime.ts` imports that validator before constructing its pool/store;
configuration validation itself imports no driver and reads no process state.
Stage 9 places the existing structural query boundary in
`src/infrastructure/postgres/database.ts` as `PostgresDatabase`. All five adapters
import that type directly instead of using an identity-owned type. This changes
type ownership only; the query signature, SQL and adapter implementations remain
unchanged. It is not a generic repository or a replacement for application ports.
Stage 10 places pool construction, connection limits, runtime database identity
checks and pool shutdown in `src/infrastructure/postgres/runtime-database.ts`.
`src/server/runtime.ts` composes validated configuration, that database adapter
and the public store. Pool/query/identity behavior and lazy singleton ownership
remain unchanged; only infrastructure imports the pg driver.
Preserve marker icon selection
with an allowlisted icon registry and fallback; do not accept executable SVG/HTML.
UI translation dictionaries remain source-controlled; editable place/category
translations move to the database. Avoid a universal generic repository or a
shared catch-all business service; interfaces should reflect actual use cases.

## Runtime and public content consistency

Recommendation: retain Astro/TypeScript/Leaflet, add a compatible Node adapter,
and render database-backed public place routes on demand. Assets remain static.
Replace `getStaticPaths()` for place delivery with runtime stable-ID lookup;
public HTML must remain readable without JavaScript. Both HTML and JSON query
the same public projection and use allowlisted fields, never raw database rows.
Adapter 9.5.5 peer metadata accepts the pinned Astro 5.18.2. The selected standalone
runtime still needs installation, build and end-to-end validation in its SSR slice.
[Astro 5 Node adapter documentation](https://v5.docs.astro.build/en/guides/integrations-guide/node/).

Keep `/catalog.json` as a compatibility route for the existing array consumer.
New `/api/v1/public/catalog` returns an envelope with categories, revision and
records. Do not change the old array to an envelope in place. Switch the client
and category parsing together, then retire compatibility only after old clients
are accounted for. Detail rendering must stop depending on file-only visitor
information, or published edits will diverge from the map.

Initial public responses revalidate against a catalog revision; private/session
responses use `Cache-Control: no-store`. Read the revision and associated records
in one consistent database snapshot. Public changes update the revision in the
same transaction as the mutation and audit record. No shared HTML cache until
its key includes locale/place/revision and withdrawal invalidation is verified.
An already loaded browser may retain a prior snapshot; this is not guaranteed
instant synchronization. Revalidate on explicit retry/new visit/owner page
lookup; define any background refresh requirement separately.

## Access boundary

| Capability | Visitor | Business owner | Operator | Administrator |
| --- | --- | --- | --- | --- |
| Read public catalog and place pages | Yes | Yes | Yes | Yes |
| Submit price status for assigned business | No | Yes; no direct publication | Triage reports | Yes; decides activation |
| Read aggregate website metrics | No | No | No grant | Yes |
| Resolve assigned-business page links | No | Assigned businesses only | No additional need | Yes, for support |
| Create/edit catalog, category and price records | No | No | Yes | Yes |
| Delete catalog content | No | No | Yes, semantics proposed | Yes |
| Publish/withdraw | No | No | Submit for administrator approval only | Yes |
| Create/disable accounts and assign roles | No | No | No grant | Yes |
| Propose owner-business/place-business assignments | No | No | Yes | Yes; approves activation |
| Read audit history | No | No | No grant | Yes, proposed support scope |

Implement policy centrally, default deny and check each request. Assignment lookup
queries derive the account ID from the session, never from a submitted owner ID.
Full administrator control is still subject to validation and integrity checks.
Propose a lock-serialized safeguard against disabling/demoting the last active
administrator. Sessions consult current account status/role rather than trusting
a stale role embedded in a long-lived client token.

Owner-confirmed review gate: operator edits must be staged separately from live
content; approval activates the exact reviewed revision. The [revision design](revision-design.md)
and revised SQL now describe grouped requests, typed snapshots and public heads.
Catalog application use cases own draft edits/submission/decision; approval alone
changes public heads and global revision. Submitted content is frozen by the
application protocol, not by this DDL alone. The owner allows administrator
self-approval with distinct authorship/decision attribution and keeps drafts
without automatic cleanup. Administrator may also edit another author's draft with version checks and
per-edit audit; submitted content is still frozen.
Public atomic-write behavior applies at approval.

## Decision records and alternatives

| Decision | Recommendation and rationale | Alternative / trade-off / revisit trigger |
| --- | --- | --- |
| Runtime | Astro Node modular monolith; reuse components and type language, one policy boundary | Separate API plus static UI introduces another deployable and build/publication synchronization. Revisit for independent teams, incompatible runtime needs or measured scaling bottlenecks. |
| Driver/migrations | pg 8.23.1 and node-pg-migrate 9.0.0 with explicit SQL, order checks, advisory locking and shared transactions; see ADR-013 | An ORM or external migration platform can be revisited for measured mapping/operational needs. No custom migration engine is maintained. |
| Persistence | Owner-selected PostgreSQL; relational integrity and transactions fit categories, owners and published content | JSON-only content cannot safely coordinate concurrent roles/writes. Document store would shift relationship integrity into code. No database capacity claim is implied. |
| Public HTML | Dynamic place rendering and shared projections remove per-edit rebuild dependency | Keep static rendering with a durable publication/build queue; stronger static availability but requires revision activation, failed-build recovery and withdrawal handling. Revisit if SSR cost/availability fails measured needs. |
| Sessions | Opaque random cookie token, server-side session record and revocation | Stateless bearer/JWT requires a revocation/role-change strategy and is unnecessary for same-origin web access. |
| Geography | Preserve browser discovery and approved region validator; numeric coordinates in PostgreSQL | PostGIS/server spatial filtering only when measured payload/query workloads justify it. No invented load or record threshold. |
| Media | File/object adapter, metadata in PostgreSQL; approved public variants only | Database binary storage simplifies one backup but increases database traffic/backup size; no need evidenced. |

## Scalability and operations

Start with indexed queries and a bounded pool. Batch child/translation reads,
avoid per-place queries, paginate private lists, cap request payloads, and measure
catalog bytes/query latency under the existing 30/100/200 synthetic scenarios
plus concurrent edits. Public filtering stays in the browser until measurements
justify a paginated/spatial API; a new API must preserve catalog-wide categories.
Do not add Redis, replicas, queues or partitions without evidence. A revision
counter serializes public writes briefly; reconsider if write contention is
measured. Multiple application instances can share PostgreSQL sessions and media
storage without in-process ownership/session state.

Deployment evolution: reverse proxy -> Node runtime plus static media -> private
PostgreSQL network. Identity and publication defaults now follow [owner decisions](../../02-requirements/owner-decisions.md):
database bootstrap, admin account provisioning, operator-proposed relationships,
single owner per business, text menus, PEN/USD and revocable time-bounded sessions.
The current Nginx-only image cannot execute API handlers.
Update Docker build/runtime, readiness, secrets, proxy routes and CSP deliberately;
existing `connect-src 'self'` supports same-origin fetch, but `form-action 'none'`
needs review for same-origin login forms. Keep TLS and cookies at the public
origin; database ports/credentials never enter browser builds. Confirm actual
homelab resources before setting pool sizes, backup schedules or capacity goals.

Prepare transactional catalog + audit first. If asynchronous publication/media
jobs later become necessary, add a transactional outbox and idempotent worker;
do not dual-write a database and message broker as an uncoordinated operation.
