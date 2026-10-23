# ADR-013: Connected platform runtime, driver and migration stack

Implementation continuation, 2026-10-22: select native asynchronous Node Argon2id
for the initial identity slice, available from Node 24.7 and verified on existing
24.15.0/24.22.0 installations. Preserve m=19456 KiB, t=2, p=1 with random 16-byte
salt and 32-byte tag; PHC v19 storage/verification is implemented. This supplies
the previously pending hashing implementation without another dependency.
Target-host cost/concurrency and HTTP throttling remain exposure gates. The
[identity plan](../data-platform/identity/identity-implementation-plan.md) records the
server trust boundary, implementation and tests. App dependencies/SSR delivery
remain unchanged; no production deployment is implied.

Status: **Selected engineering decision**, 2026-10-22, under the owner's direction
to choose for system needs, scalability and maintenance and implement versioned
migrations. This selects technology; it does not authorize real migration or
deployment. ADR-012 remains the accepted frontend baseline. The runtime extension
below supersedes its static-only delivery constraint for future backend work;
static delivery remains the actual shipped configuration until SSR is implemented.
Related: ADR-006/007/011 candidates in [the architecture index](../architecture/architecture.md),
[requirements](../data-platform/requirements/landing-dashboard-alerts.md),
[migration plan](../data-platform/delivery/migration-plan.md).

## Decision and fit

| Layer | Selection | Reason / implementation boundary |
| --- | --- | --- |
| UI and map | Existing Astro 5.18.2, TypeScript 5.9.3, Leaflet 1.9.4 | Preserve working anonymous discovery, stable es/en pages and tested map behavior. Avoid a UI rewrite during persistence work. |
| Server | Node 24 LTS; Astro Node adapter 9.5.5 in standalone mode when server routes are introduced | One modular application shares public HTML/API projections and policy/use cases. Adapter peer range `astro:^5.17.3` accepts the installed Astro version. Metadata compatibility is checked; SSR build/deployment is not yet tested. |
| Database | PostgreSQL 18, tested patch 18.6 | Owner-selected relational store fits ownership keys, staged revisions, atomic approval/audit, reports and aggregates. Use supported patch updates after validation; retain Docker digest pins for reproducible tests. |
| Driver | `pg` 8.23.1, parameterized explicit SQL with a bounded pool | Existing schema has composite keys, typed payloads, triggers and transaction protocols. SQL remains inspectable and testable; map rows to DTOs explicitly. Driver is installed in tooling now; app integration follows in the first transaction slice. |
| Migrations | `node-pg-migrate` 9.0.0; plain versioned SQL | Maintained runner supplies history, ordering, advisory lock and transactional execution. An immutable-file policy, checked-in normalized SHA-256 manifest and snapshot verification add repository provenance. |
| Sessions/media | Existing server-side opaque session and Argon2id policy; media bytes behind a storage adapter | No client role authority or DB credentials; bytes remain outside PostgreSQL. A hashing implementation and serving/storage environment are still implementation inputs, not delivered here. |

Node 24 is listed as LTS in the [official release table](https://nodejs.org/en/about/previous-releases).
PostgreSQL 18 is supported and 18.6 is its listed minor at this review date; follow
the [PostgreSQL version policy](https://www.postgresql.org/support/versioning/).
This is an intentional supported-major choice, not a claim that every dependency
has been security-audited or that the current frontend major should remain pinned
indefinitely. Review compatible patches and future major upgrades separately.

Registry metadata checked 2026-10-22: adapter 9.5.5 peer range above; `pg` 8.23.1
requires Node >=16; migration tool 9.0.0 requires Node >=20.11 and pg <9. Node 24
satisfies these ranges. The database tooling lockfile pins transitive packages.
The current migration-tool website describes a 10.0 alpha; only behavior verified
in the installed [9.0.0 source](https://github.com/salsita/node-pg-migrate/tree/v9.0.0)
and disposable tests is relied upon. No prerelease feature is required.

## Alternatives considered

| Alternative | Trade-off and reason not selected now | Reconsider when |
| --- | --- | --- |
| Separate Fastify/Express API plus static Astro | Adds a deployable, cross-process contracts and public HTML publication synchronization; shared policy becomes harder to keep consistent during this small-team build | Independent consumers/teams, incompatible server features or measured runtime bottlenecks justify the boundary |
| Replace frontend with Next/SvelteKit or Django | Could deliver server pages and management screens, but entails replacing existing routes/components/tests; Django adds a second application language | Existing stack fails measured requirements or operating team changes materially |
| Prisma/Drizzle as schema owner | Generated models can aid types, but the current SQL constraints, redaction guards and explicit approval locks still need SQL ownership and review | Repeated mapping/query defects or maintenance evidence outweigh adoption/migration cost; SQL remains authoritative |
| dbmate/Flyway or a custom migration engine | External tools introduce another operational runtime/distribution; a custom engine makes the project responsible for locking/history/failure semantics | An organization-standard migration platform or different primary runtime is adopted |

Ratings are engineering judgments for this system, not performance benchmarks.
The selected tool can load SQL; we explicitly configure `singleTransaction:true`,
`checkOrder:true`, locking on and fail-on-contention, rather than relying on API
defaults. See [migration API](https://salsita.github.io/node-pg-migrate/api) and
[the source-bound runbook](../../database/README.md).

## Scalability and maintenance consequences

Business modules remain identity, ownership, catalog/review, media, owner reports,
analytics and removal. HTTP handlers invoke use cases; only infrastructure knows
the driver. HTML and JSON use the same approved projection. Avoid SQL in components
and avoid a generic service that bypasses use-case authorization.

Use one finite pool per application process, acquire one client for the entire
transaction and always release it; never issue transaction statements through
unrelated pool calls. [node-postgres transactions](https://node-postgres.com/features/transactions)
and [pooling guidance](https://node-postgres.com/features/pooling) support this usage.
Pool budgets must satisfy `replicas * poolMax + worker/migration/reserved connections
<= database connection budget`. Actual values need inventoried host resources.

Indexes, bounded private pagination, batched child reads, payload validation and
revision-aware revalidation are the first scaling tools. PostgreSQL-backed sessions
and shared media storage permit later replicas without in-memory session ownership;
replica rollout and shared-storage correctness still need tests. The catalog
singleton intentionally serializes approvals and initially some report/metric
writes. It is a known contention point to measure before adding replicas, a pooler,
Redis, external queues, read replicas, PostGIS or service separation. Existing
QR performance workloads remain targets, not achieved capacity claims.

The present Nginx-only container does not become a Node service through this ADR.
SSR requires its own image, readiness, proxy/CSP/cookie, runtime grants and
database-secret work. A local media directory is suitable only for an explicitly
single-instance setup with durable storage and backup; multiple instances require
a shared storage adapter. No vendor/subscription is selected, consistent with the
existing subscription ceiling; actual hosting cost/capacity remains unverified.

## Migration and verification boundary

Dependencies are isolated in `tools/database`; application dependency versions,
static build and existing Dockerfile are preserved. Migrations live in `database/`,
history in `tingo_meta.pgmigrations`. Migration credentials are separate from the
future runtime role, never supplied to browser builds, and invoked as a controlled
release step, not during application startup. The CLI requires an explicit URL and
expected database name; it has only `up` and read-only `status` operations.

These are the first versioned migrations for an empty platform database. The staged
test upgrades from version 1 to 3 with an existing synthetic identity; it does not
upgrade an arbitrary old review draft or a real installation. Baseline downs
explicitly refuse data destruction; failed pending batches roll back together.
Real subsequent changes use reviewed additive/forward corrections and the removal
manifest restore policy. No rollback may resurrect explicitly erased content.

The [validation record](../data-platform/delivery/validation.md) contains versions, hashes,
commands and execution limits. Success of migration/storage tests does not deliver
role authorization, login, approval services, real media erasure, backups or a
performance result. Next slice: least-privilege roles and transactional account/
review behavior with synthetic fixtures, followed by the controlled SSR integration.
