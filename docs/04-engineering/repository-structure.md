# Repository structure and contributor guide

This is the current source map. Start here when joining TinGO or deciding where
a change belongs. Dated reviews record paths and evidence at their own checkpoints;
their old commands should be translated using this guide. The folder reorganization
does not change public URLs, database migrations, data, runtime configuration or UI behavior.

## Finding and maintaining documentation

The [documentation index](../README.md) groups documents into numbered phases:
`01-product`, `02-requirements`, `03-design`, `04-engineering` and `05-delivery`, plus
`decisions/` for ADRs and `archive/` for dated records. Feature work that needs its own
spec, plan and task list goes in `features/FEAT-NNN-<name>/` at the repository root.
The [connected-platform index](../03-design/data-platform/README.md) covers its design
package; capability plans, reviews and delivery evidence (identity, ownership, content,
removal and others) live in the [feature index](../../features/README.md).

Put new documents with the capability they describe and link to the owning
specification instead of duplicating it. Keep dates/status explicit. Existing
historical commands and source paths remain evidence of their own checkpoints;
Markdown navigation follows current document locations. Document generators must
write to the owning folder; the performance report writes to `docs/04-engineering/`.
The generated `docs/data-platform/schema.proposed.sql` remains a stable verification
input. Update both incoming and outgoing links when moving a document.

## How the application fits together

Astro pages compose rendered components. The discovery shell loads the browser
entry, which coordinates UI controllers, location and the map adapter. Static data
composition and browser HTTP loading both pass explicit inputs to domain validation.
Connected requests use server routes, application services and infrastructure
adapters. The browser must not reach private server or database modules.

| Folder | Responsibility and placement rule |
| --- | --- |
| `src/pages/` | Astro routes and delivery composition; stable public paths remain here. |
| `src/components/discovery/` | Rendered discovery shell and map controls. |
| `src/components/places/` | Rendered place articles, approved connected details, hotel facts, contacts and text. |
| `src/components/shared/` | Cross-workspace Astro primitives (`WorkspacePageHeader`, `WorkspaceBreadcrumbs`, `WorkspaceIcon`, `ReauthGate`, `DirectoryPagination`). |
| `src/components/identity/` | Full-page account shell, workspace navbar/sidebar, login/own-password forms and role-filtered administrator account-management markup. |
| `src/components/catalog/` | Ownership, assigned businesses, price reports/staff inbox, catalog content and private image upload/rights workspace markup. |
| `src/components/feedback/` | Workspace alert region (toast templates with icons) and the shared confirmation `<dialog>`, mounted once by `AccessEntry.astro`. |
| `src/domain/catalog/` | Place/contact/category models, pure catalog validation and image format/size policy. |
| `src/domain/discovery/` | Geographic calculations, provincial membership and selection state. |
| `src/domain/identity/` | Pure password acceptance rules; account/session contracts stay with application services. |
| `src/domain/backup/` | Pure backup retention policy, age/hold selection and freshness checks; no filesystem or scheduling dependencies. |
| `src/domain/navigation/` | Stable place links and external directions URLs. |
| `src/domain/localization/` | Pure localized-content selection. UI dictionaries and locale preference remain in `src/i18n/`. |
| `src/ui/discovery/` | Browser entry `discovery.ts`, category/radius/location coordination and category icons. |
| `src/ui/places/` | Browser selection, cards, modal details, photos, contact actions and sharing. |
| `src/ui/settings/` | Language controls, map options and the workspace language binding (`workspace-language.ts`). Workspace dictionaries live in `src/i18n/workspace-*`; see [workspace translations](../03-design/frontend/workspace/workspace-i18n.md). |
| `src/ui/shared/` | Shared workspace UI helpers (`breadcrumbs.ts`, `status-badge.ts`, `row-menu.ts`) reusable across identity and catalog controllers. |
| `src/ui/identity/` | Session/login/password and administrator account workflows and workspace navigation through existing task close guards; no database or Node imports. |
| `src/ui/catalog/` | Administrator overview, business assignment and content draft/review interactions, snapshot-preserving editor (`content-editor.ts`, `editor-fields.ts`) and private view lifecycle. |
| `src/ui/feedback/` | Workspace feedback: success/information/warning/error alerts (`alerts.ts`, with the pure queue and timing policy in `alert-policy.ts`), the confirmation dialog that replaces `window.confirm` (`confirm-dialog.ts`) and the asynchronous leave guard used by workspace navigation (`leave-guard.ts`). Tasks receive a `Feedback` bundle from `access-entry.ts`; style in `src/styles/feedback.css`. |
| `src/application/catalog/` | Public projections, administrator summaries/aggregate metrics, ownership, assigned-business lookup, owner price reports/staff triage, content review and private image use cases/contracts. |
| `src/application/identity/` | Account/session use cases and store contracts. |
| `src/infrastructure/` | HTTP transport, PostgreSQL, security and filesystem/media adapters. |
| `src/infrastructure/backup/` | Bounded private media snapshots, backup receipts, filesystem integrity, authenticated encrypted exports and isolated bundle recovery; offline database orchestration stays in tools. |
| `src/infrastructure/removal/` | Bounded independent removal-ledger persistence and dataset-bound private media cleanup/reconciliation. PostgreSQL status/restore verification adapters remain in `src/infrastructure/postgres/`. |
| `src/infrastructure/removal/runtime-storage.ts` | Optional connected startup preflight for separate dataset-bound ledger/media stores and actual media writes; called before adapter import/listening, never provisions or removes catalog objects. See [persistent storage](../05-delivery/deployment/persistent-storage.md). |
| `src/server/` | Connected runtime composition, HTTP handling and routes. |
| `src/server/node-transport.ts`, `scripts/start-server.mjs` | Optional checked Node middleware entry, socket/header validation and bounded public asset delivery. See [ingress contract](../05-delivery/deployment/trusted-ingress.md). |
| `src/server/identity/` | Account lifecycle HTTP operations and access-page session guards behind the shared boundary in `src/server/auth.ts`. Connected login/workspace route composition stays in `src/server/routes/`. |
| `src/server/catalog/` | Ownership/content proposal HTTP operations, catalog lookup/search, field allowlists and private DTOs behind the shared auth boundary. |
| `src/data/`, `src/config/` | Concrete public fixtures/province instance and product/runtime configuration. |
| `src/map/`, `src/location/` | Map mechanics and location lifecycle/transport, independent of screen composition. |
| `src/styles/`, `src/types/` | Stylesheets and external-library type declarations. |

## Dependencies and module contracts

- Domain functions consume explicit arguments and have no runtime dependency on
  UI, application services, configuration, concrete data, infrastructure or map vendors.
  Existing type-only `Locale` imports are allowed; they do not load UI dictionaries.
- Application services define use cases against their contracts. Adapters implement
  those contracts; server composition supplies the actual database/security adapters.
  The public catalog projection explicitly uses approved provincial product policy.
- UI controllers may use domain functions, configuration, localization, map/location
  contracts and browser HTTP transport. Only the browser-safe HTTP adapter belongs
  in this dependency path; PostgreSQL, media filesystem and Node security do not.
- Astro components render markup. Keep browser event handling in `src/ui/` and
  domain validation in `src/domain/`. Components may reuse pure presentation
  helpers such as category icon paths; importing them must not access the DOM.
- Report an operation's outcome in the workspace with the shared alerts, never
  with a new status or error paragraph, and ask before discarding work with
  `confirm.discardChanges` or `confirm.ask`, never `window.confirm`. Alerts describe an
  event (saved, failed, cancelled); keep a result count, a loading line or a field
  or modal error inline, because it describes state or belongs to what covers the
  alerts. A task whose back guard may ask the user leaves through `guardLeave`.
- Import the owning file directly. Its exports are the module contract. Keep
  helper functions private unless a real consumer needs them; no compatibility
  barrels, generic `utils` directory or forwarding copies are needed for these moves.
- Prefer cohesive capability folders over one folder per file. Add a capability
  when it has a distinct responsibility; do not create empty speculative layers.
  Check both runtime and type dependencies before introducing a cross-folder import.

## Tests and engineering tools

`skills/` owns the 30 numbered, versioned project workflow skills and their
supporting resources. Follow the [skill catalog](../../skills/README.md) and
the routing in [AGENTS.md](../../AGENTS.md); read project-local instructions
instead of relying on personal installation paths. The original 18 engineering
skills remain unchanged, while the additional snapshots carry source/checksum
evidence in `skills/sources.json`. Skill helpers are authoring/testing tools,
not application runtime dependencies or inputs to the default test runner.

| Folder | Contents and execution |
| --- | --- |
| `tests/unit/catalog/` | Pure catalog rules and isolated catalog/ownership/content service tests. |
| `tests/unit/backup/` | Backup integrity, safe filesystem handling, offline orchestration and child-process checks; included in the default test command. |
| `tests/unit/discovery/` | Radius, region, map policy and mocked location lifecycle. |
| `tests/unit/identity/`, `i18n/`, `places/` | Identity/security with fake stores, dictionaries/locale policy, links/selection/card geometry. |
| `tests/integration/http/` | In-process public/auth HTTP handling with injected stores; included in `npm.cmd test`. |
| `tests/integration/build/` | Development/build isolation, public-content builds and generated-HTML checks. Run separately because they start processes or build artifacts. |
| `tests/integration/build/discovery-browser.test.mjs` | Owns an isolated static-mode loopback dev server and runs the ten provider-free public browser suites; it clears inherited connected/runtime settings and never uses the managed local database. |
| `tests/integration/media/` | Installed native image-library integration. |
| `tests/browser/` | Playwright scenarios and their local `browser_controls.py` helper. |
| `tests/container/` | Linux image/runtime verification; requires local Docker. |
| `Dockerfile.connected`, `Dockerfile.connected.dockerignore`, `scripts/server-health.mjs` | Separate checked Node runtime image/context and TCP liveness probe. `tests/container/connected-server.test.mjs` owns its disposable database/TLS/browser/native-decoder fixture. See [packaging](../05-delivery/deployment/connected-container.md). |
| `scripts/runtime-files.mjs` | Bounded, private runtime file loading before server startup. Structural trust validation stays in `src/config/server.ts`. See [runtime secrets/TLS](../05-delivery/deployment/runtime-secrets.md); file/CA regressions live in `tests/integration/http/runtime-files.test.mjs`. |
| `tests/postgres/` | Disposable database runner, SQL and concurrent-storage checks. |
| `tests/performance/` | Separate synthetic discovery fixtures and performance measurements; opt-in authenticated catalog lab runs only through the disposable workspace harness (`TINGO_CATALOG_PERFORMANCE=1`). See its README for commands and evidence limits. |
| `tools/database/` | Stable database CLI entry points (`verify`, `migrate`, `roles`, administrator bootstrap) and isolated tool package/lockfile. |
| `tools/database/removal-manifest.mjs` | Offline independent-ledger initialization/export/verification with an explicit restricted migration connection; see the [runbook](../05-delivery/runbooks/removal-manifest-runbook.md). |
| `tools/database/removal-workflow.mjs` | Offline reviewed-place and grouped replacement resource preparation/execution, leased physical cleanup and restore replay/reconciliation; see the [operational runbook](../05-delivery/runbooks/removal-execution-runbook.md). |
| `tools/database/backup.mjs` | Offline coordinated snapshot/media backups and read-only verification; see the [backup runbook](../05-delivery/deployment/coordinated-backups.md). Excluded from the application image. |
| `tools/database/backup-maintenance.mjs` | Backup freshness/integrity checks, reviewed retention plans and journaled bounded expiry; see [retention](../05-delivery/deployment/backup-retention.md). No database credentials or scheduler installation. |
| `tools/database/backup-encryption.mjs` | Authenticated encrypted bundle export, read-only verification and isolated recovery; see [encrypted backups](../05-delivery/deployment/encrypted-backups.md). No database access, remote transfer or automatic restore. |
| `tools/database/backup-transfer.mjs`, `src/infrastructure/backup/s3-client.ts`, `src/infrastructure/backup/s3-files.ts` | Offline versioned S3 transport, explicit GOVERNANCE retention, complete readback and checkpoint-pinned download; see [off-host backups](../05-delivery/deployment/off-host-backups.md). AWS CLI adapter stays outside application/browser graphs. |
| `tools/database/validation/` | Artifact tests and synthetic migration/role/account/content/public/HTTP cases invoked by the disposable sidecar. These are not operational CLI commands. |
| `scripts/` | Application build/start/cache/media scripts used by package commands and Docker. Database tooling stays in `tools/`. |
| `scripts/testing/verify-application.mjs` | Sequential local application acceptance: hashes selected inputs, runs unit/HTTP/native/build/public-browser/disposable PostgreSQL checks and writes ignored private stage logs/report. No production origin, remote transfer or caller DSN. |
| `infra/systemd/` | Optional check-only service/timer and nonsecret configuration examples; destination validation/activation is operational work. |
| `infra/aws/` | Reviewable dedicated backup-operator IAM policy template; placeholders require actual destination review. No automatic account/bucket/policy provisioning. |
| `scripts/development/` | Local development configuration, private state, owned Docker database orchestration and atomic local reference-catalog/media bootstrap; reuses versioned database tooling. Never imported by production runtime. |
| `scripts/media/` | Isolated Sharp upload decoder worker. The connected Node package needs this worker, its pure domain policy and installed native Sharp dependencies; cwd is the package root. |
| `public/manifest.webmanifest`, `public/app-icons/` | Public installation metadata and existing-pin application icons; explicitly allowlisted in static/connected public output. Regenerate PNGs with `node scripts/generate-app-icons.mjs`. See [PWA foundation](../../features/FEAT-008-discovery/records/pwa-foundation.md). |
| `src/assets/brand/`, `scripts/generate-brand-logos.mjs` | Optimized WebP brand images (horizontal logo for the workspace navbar, circular jaguar mark for the login card) imported by `src/components/identity/` and bundled by Astro, so they need no `public/` allowlist entry. Regenerate with `node scripts/generate-brand-logos.mjs` from the heavy originals in `public/app-icons/tingo-*.png`, which are not shipped. |
| `tests/unit/development/` | Startup options, instance isolation and private state validation without Docker. |

The root `npm.cmd test` discovers all `*.test.mjs` files under `tests/unit/` and
`tests/integration/http/`. Add tests there without editing a filename list. Keep
build, media, browser, database, container and performance suites explicit so a
normal test run does not start Docker or mutate build output unexpectedly.

Common checks from the repository root:

`npm start` now runs the connected application with persistent local PostgreSQL;
see [local development](local-development.md) for prerequisites and credentials.
Use `npm run dev:public` for the static discovery catalog without login.

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run test:unit
npm.cmd run test:integration:http
npm.cmd run test:application
npm.cmd run test:database-tools
npm.cmd run db:verify
npm.cmd run test:dev-build
npm.cmd run test:public-content
npm.cmd run test:image-service
node --test tests/integration/media/upload-images.test.mjs
node --test tests/integration/build/private-media-dev.test.mjs
npm.cmd run test:release
npm.cmd run test:ingress
npm.cmd run test:container:connected
python tests/integration/build/public-places-output.test.py --site https://tingo.example
```

Run build-producing checks sequentially. `test:release` writes a canonical test
origin into `dist`; the following Python verifier checks that same build.
For browser checks, start a loopback dev/preview server and run, for example:

```powershell
python tests/browser/public-places-browser.py --origin http://127.0.0.1:4337
python tests/browser/geolocation-browser.py --origin http://127.0.0.1:4337
python tests/browser/recovery-browser.py --origin http://127.0.0.1:4337
```

Use mocked/disabled tiles as the scripts prescribe. See
[database validation](../../tests/postgres/README.md) and
[performance measurements](../../tests/performance/README.md) for their separate
prerequisites and limits. Browser helpers stay beside the executable scenarios
so direct Python execution works without modifying `PYTHONPATH`.

## Making a change

1. Find the owning capability above and read its exports, callers and tests.
2. Put validation/calculations in the domain, use-case coordination in application
   services, external I/O in infrastructure, rendered markup in components and
   browser events in UI controllers.
3. Add or update tests at the relevant level. Start with the smallest relevant
   suite, then run TypeScript and the default suite. Changes to Astro imports or
   scripts also need build and browser checks.
4. When moving a file, update imports, Astro script entries, browser source URLs,
   package commands, Python repository-root calculations and sidecar archives/hash
   inputs. Update this guide if responsibility or execution changes.

The 2026-10-23 migration moved the former flat component/domain/UI files into
the capability folders above; flat tests moved to the corresponding suite, and
database `*-cases.mjs` plus `verify.test.mjs` moved to `validation/`. Existing npm
command names and operational database entry points remain available. There is
no data migration. To reverse the layout, move files back together with their
imports and runner references; no runtime data recovery is needed.

## Verification of the folder migration — 2026-10-23

All checks below were executed locally after the move:

- `npm.cmd run check` and `npm.cmd test`: TypeScript passes; 93 tests pass,
  matching the pre-move baseline.
- `npm.cmd run db:verify`, `npm.cmd run test:database-tools` and
  `npm.cmd test --prefix tools/database`: nine migration checksums/snapshot agree;
  eight artifact tests pass through both package entry points.
- `npm.cmd run test:dev-build`, `test:public-content`, `test:image-service`,
  `test:release` and `build:server`: all pass (one dev/build, one isolated content,
  one native image and two release tests, plus the connected build).
- `python tests/integration/build/public-places-output.test.py --site https://tingo.example`:
  three positive/negative generated-output checks pass against the release build.
- `public-places-browser.py`, `geolocation-browser.py` and `recovery-browser.py`
  under `tests/browser/`, against the temporary loopback dev server on port 4347:
  ten no-JavaScript pages and modal/history/locale flows, 18 location scenarios
  and 23 recovery scenarios pass. Zero external requests or page errors. The
  temporary server was stopped.
- The pinned `tests/postgres/validate.py` command documented in its README, with
  `--migration-node-image tingo-build-review:security-remediation`: 96 SQL checks,
  two storage races, eight migration lifecycle, 16 role, 12 identity, 12 account,
  17 ownership, 18 content, seven public database/HTTP and 12 HTTP auth/throttle
  cases pass. Both disposable containers were removed.
- Source comparison confirms all 79 TS/MJS/Astro modules differ only in resolved
  import paths; all 76 moved files have exactly one destination. A scoped
  TypeScript-parser runtime graph covers 77 executable source modules and 160
  edges: zero cycles, unresolved imports, nonliteral dynamic imports, domain
  runtime dependencies outside the domain or forbidden browser dependencies.
  All 19 Python test files parse successfully. `git diff --check` passes.

Local audit helpers/results are in ignored `.cache/modularity-layout/review/`;
database evidence is in `.cache/postgres-migrations/report.json`. The graph checks
source imports, Astro frontmatter and inline scripts; it does not model framework
internals or prove every possible dependency boundary. Container image/CSP,
performance and real-device suites were not rerun for this folder-only change.
The owner subsequently invoked `feature-finish` to authorize the containing
commit and normal push on the existing feature branch. Production acceptance
retains its existing limits; source delivery does not merge or deploy the change.
