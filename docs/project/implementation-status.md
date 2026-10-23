# Implementation status and traceability — 2026-10-23

Current reference for delivered work and continuation. Detailed historical
checkpoints remain in [project progress](project-progress.md),
[session handoff](session-handoff.md) and [validation](../data-platform/delivery/validation.md).

## Documentation categorization follow-up

The owner requested organizing documentation before further product implementation.
The local follow-up moves 59 Markdown documents into responsibility-based folders
and repairs repository-wide links. The [documentation index](../README.md) and
[connected-platform index](../data-platform/README.md) provide navigation and
placement rules. The performance report generator follows the new quality path;
the SQL snapshot and operational database tooling paths remain stable.

Validation resolves all 599 relative links/fragments with zero missing targets;
every document is reachable from the index. The generated performance report
matches the relocated document, migration verification and eight artifact tests
pass, and the SQL snapshot is byte-identical. Full runtime suites were not rerun
for this navigation-only change; see the index for limits and local evidence.

The owner approved committing and normally pushing this follow-up to the existing
`origin/feature/modular-refactor-http-identity`; the containing commit delivers it.
The preceding source-folder change is `6063835`. The documentation move changes
neither implemented behavior nor the feature priorities below; no merge or
deployment is included.

## Capability-folder follow-up

The owner requested extending modular categorization to components, domain, UI,
tests and tools, then invoked `feature-finish` to authorize documentation, commit
and normal push. The [repository guide](../contributing/repository-structure.md) is the current
reference for module ownership, dependency directions, test placement and commands.
Earlier review paths remain historical.

The completed change moves 76 files, repairs imports and runner/sidecar paths,
and discovers default unit/HTTP tests automatically. Runtime behavior, public URLs,
database migrations and operational CLI entry points are preserved. All 79 source
modules compare equal after resolving import paths. The verification section in
the guide records passing TypeScript, 93 default tests, artifact/build/media/HTML
checks, browser flows and full disposable PostgreSQL/HTTP checks, plus their limits.

Delivery uses the existing tracked branch `feature/modular-refactor-http-identity`
on `origin`; the commit containing this section carries the folder follow-up.
No merge, deployment, real migration or provisioning is part of this closure.
The remaining feature priorities below are unchanged.

## Source delivery

Branch: `feature/modular-refactor-http-identity`, based on `develop` at `f1f329b`.
The 14 implementation/documentation commits through `9a8d19a` were pushed to
`origin`, with upstream tracking configured. This status update follows that
implementation range as a separate documentation commit. No merge, deployment,
real database migration or real account provisioning has been performed.

| Order | Commit | Delivered scope |
| --- | --- | --- |
| 1 | `4afeb13` | Modular refactor baseline and known failures |
| 2 | `0a23e5c` | Pure place model separated from static catalog composition |
| 3 | `0edadf1` | Browser catalog HTTP transport moved into infrastructure |
| 4 | `6b01a7d` | Explicit category input and domain category validation |
| 5 | `c3a88ea` | Province data separated from geometry rules |
| 6 | `6b020f5` | Shared category icon registry and rendering |
| 7 | `46b7fac` | Discovery screen orchestration moved into UI |
| 8 | `259c161` | Approved-image filesystem adapter separated from HTTP |
| 9 | `c8d7e25` | Pure connected-server configuration validation |
| 10 | `733e826` | Shared PostgreSQL query interface |
| 11 | `c6248cb` | Runtime pool, database identity checks and shutdown adapter |
| 12 | `84c184a` | pg SSR loading and approved-media verification fixes |
| 13 | `2fe2961` | Opt-in HTTP identity, ninth migration and shared throttle |
| 14 | `9a8d19a` | Consolidated architecture, verification and handoff documentation |

## Implemented behavior

- Anonymous map/catalog, localized place pages and approved media remain available.
  The optional connected Node runtime reads the approved PostgreSQL projection;
  the default static build and its deployment are preserved.
- Identity/account services, reviewed ownership and grouped content services are
  implemented behind server boundaries. Their existence does not imply browser
  management endpoints or role screens are delivered.
- Opt-in HTTP identity provides CSRF bootstrap, login, passive session lookup,
  own-password change, reauthentication and logout. Secure cookies, exact-origin
  checks, bounded request handling and shared PostgreSQL throttling are tested.
- Nine versioned migrations and narrow runtime grants are implemented and tested
  against disposable databases. The first eight migration hashes are preserved.

See the [HTTP identity runbook](../data-platform/identity/http-identity.md),
[connected runtime](../data-platform/catalog/connected-server.md),
[modular review](../quality/modular-organization-review.md) and
[baseline corrections](../quality/baseline-remediation.md) for boundaries and evidence.

## Verification and evidence limits

Each reconstructed commit checkpoint passed TypeScript and its full Node suite:
78 tests before category extraction, 81 afterward and 93 with HTTP identity.
Authentication checkpoints also passed migration verification and eight database
artifact tests. Logs are local under `.cache/ordered-implementation-commits/`.

The final disposable integration completed at
`2026-10-23T17:05:15.278044+00:00`: 96 SQL cases, two races, eight migration
lifecycle cases, 16 role, 12 identity, 12 account, 17 ownership, 18 content,
seven public DB/HTTP and 12 new HTTP identity/throttle cases passed. Rechecking
after committing matched 44 source hashes and 35 built files. Fixtures rolled
back, both HTTP servers stopped and both disposable containers were removed.
Build/release/content checks and browser smoke passed; the 19 static output files
retained their preceding hashes. Full evidence and limitations are in
[validation](../data-platform/delivery/validation.md) and the identity runbook.

Ignored `.cache/` logs are local evidence, not published CI artifacts. Cookie
assertions for auth use a manual Node cookie jar; browser-native secure-cookie
acceptance is still pending. No production readiness claim follows from these
local results.

## Remaining work and continuation order

| Priority | Pending work | Completion evidence needed |
| --- | --- | --- |
| Next | Login and mandatory password-change UI | Browser flows for valid/invalid credentials, expired sessions, restricted access, password rotation and recovery |
| Then | Role entry/navigation and protected account, ownership and content management HTTP/UI | Capability/reauthentication checks, role-specific journeys, concurrency and review acceptance |
| Planned | Owner reports, staff inbox, dashboards/metrics and operational removal workflows | Implemented contracts and permission, lifecycle and operational verification against their approved designs |
| Deployment prerequisite | Trusted proxy/peer extraction, HTTPS and native browser cookie behavior | Explicit ingress trust configuration and end-to-end browser validation |
| Release gates | Media registration/processing, production Node packaging/configuration, backup/restore and removal handling, accessibility/device/performance acceptance | Environment-specific implementation and documented acceptance evidence |

Auth remains disabled by default and supports direct Node connections only when
explicitly enabled. Forwarded-peer headers are rejected. Real provisioning,
migration and deployment require their own concrete environment work; this
source push does not perform them.
