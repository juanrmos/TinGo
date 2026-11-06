# Connected public server slice

Planning baseline, 2026-10-22: continued on `feature/catalog-content-review`,
preserving the then-uncommitted reviewed-content work. The owner subsequently
authorized commits and push; [validation](../../../docs/05-delivery/validation.md) records the implemented
result and delivery checks. The original plan alone did not authorize delivery.
Use the implementation-planning, clean-implementation, test-design and engineering
skills already selected for the connected platform.

## Outcome and boundary

Opt-in Astro Node standalone build with one bounded pg pool, explicit runtime
configuration and shared database-approved catalog/detail projections. Preserve
the default static build/container and existing URLs. Connected mode must never
fall back to static fixtures after database failure or for unknown/withdrawn IDs.
The map receives the same approved places/categories as server-rendered articles.
Deliver readable no-JavaScript Spanish/English content with field-level Spanish
fallback. Preserve decimal-string prices and strip private ownership, credentials,
storage keys and rights evidence from public DTOs.

Expose read-only catalog/detail/media and health endpoints only. Authentication
and management HTTP routes remain absent until cookie/origin/CSRF/shared throttle/
body-limit controls are delivered together. Existing trusted server services do
not authorize exposure of their credential-bearing primitives.

## Implementation

- Pinned `@astrojs/node` 9.5.5 and `pg` 8.23.1, installed without lifecycle scripts.
- Explicit `TINGO_BUILD_TARGET=server` build, isolated connected output; default
  static build and Nginx release retain their current behavior.
- Eighth forward-only migration: public allowlisted projection and approved-media
  locator. Runtime grants only those tested functions; no private SELECT/DML.
- Public HTML/API share a fresh consistent projection. ETags are derived from
  response content after querying current eligibility, never trusted before DB
  access. Use mandatory revalidation; failures are 503/no-store, not empty lists.
- Runtime validates explicit database name/login privileges and a finite pool;
  no automatic migration, administrator bootstrap, import or deployment.
- Serve only pre-registered approved image derivatives under an explicit media
  root, with traversal/type/size guards and fresh publication authorization.
  Upload, registration, transformation, cleanup and restore remain separate work.

## Verification

Unit: public DTO mapping and privacy, runtime configuration, cache/HEAD/error
semantics, media path/type/size restrictions and dynamic category parsing.
Disposable PostgreSQL: pending/rejected/unpublished/removed content excluded,
approved projection/detail parity, rights/withdrawal changes visible before 304,
private fields absent, fresh separate-role grants and current media eligibility.
Built Node HTTP: actual anonymous catalog/detail/HTML, locale fallback, canonical
URLs, no-JS text, correct 404/503, ETag revalidation, no auth routes and no fixture
fallback. Retain all prior suites, TypeScript, static/server builds and checksums.

No real database credentials/accounts/content, external media fetching or hosting.
Operational secrets/TLS/proxy/resources, auth HTTP and deployment remain later gates.
