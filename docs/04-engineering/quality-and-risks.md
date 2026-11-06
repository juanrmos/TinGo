# Quality priorities, risks, and approval — draft

## HTTP identity verification and remaining gates — 2026-10-23

Implemented locally: opt-in direct-Node HTTP identity with login, passive session,
mandatory own-password change, reauthentication/logout, signed CSRF, secure cookies
and shared PostgreSQL throttling. Default public behavior remains unchanged.
See [runbook and evidence](../../features/FEAT-004-identity-login/records/http-identity.md). Login/role UI, protected management HTTP and
trusted proxy integration remain pending. Work is uncommitted on `develop`, base
`f1f329b`; no push, deployment, real migration or account provisioning occurred.

Final disposable run: `2026-10-23T17:05:15.278044+00:00`, PostgreSQL 18.6/Node
24.22.0. Passed 96 SQL cases, two races, eight lifecycle cases over nine migration
versions, 16 role, 12 identity, 12 account, 17 ownership, 18 content, seven public
DB/HTTP and 12 new HTTP identity/throttle cases. All 44 source hashes and 35 built
files match; fixtures rolled back, both HTTP servers stopped and both containers
removed. TypeScript, 93 Node tests, artifact/build/release/content/verifier checks
and static-preview browser smoke passed. All 19 static files retain prior hashes.
The first forwarded-IP integration test exposed adapter header trust; the fixed
implementation rejects forwarded-peer headers. Browser-native secure-cookie and
trusted-ingress acceptance remain pending. Evidence: `.cache/http-identity-20261023/`.

## Baseline failure remediation, 2026-10-23

The owner continued after the consolidated review named B0-01/B0-02 as concrete
follow-up. Both failures are resolved in local verification; the historical
baseline descriptions below remain preserved. See the
[remediation report](../archive/quality/baseline-remediation.md) for cause, changes, commands,
regression cases and deployment limits. pg now loads externally through Node
instead of Vite SSR transformation. HTML/browser media assertions honor the
unchanged approval allowlist and explicit unavailable states.

Passed: dev/build integration, TypeScript, 81 Node tests, eight artifact tests,
migration verification, connected build, two release tests, one isolated content
build, ten-page HTML verification, three Python verifier cases and all nine
development-browser suites, including 18 mocked location and 23 recovery cases.
Direct root/catalog/detail requests returned 200. All 19 static files match
pre-fix output. Full PostgreSQL/HTTP integration finished successfully at
`2026-10-23T16:41:55.120537+00:00`; 39 source hashes and 35 executed built files
match, with fixture rollback and both containers removed. Python compilation and
`git diff --check` passed. The owned dev server was stopped.

Evidence is in `.cache/baseline-remediation-20261023/`. These results close the
two named local baseline failures, not real-device, screen-reader, native app,
production CSP/container, performance/capacity or production Node release gates.
No dependency download, schema/content/instruction change, commit/push or
deployment occurred. External pg requires the existing production dependencies
alongside the connected runtime.

## Consolidated modular organization review, 2026-10-23

The owner's continuation request led to a scoped quality review rather than
another unproven source move. See the [consolidated report](../archive/quality/modular-organization-review.md)
for module ownership, severity-ranked findings, retained boundaries and detailed
limits. Fresh AST-based analysis covered 75 source modules and 153 resolved
relative runtime edges, finding no cycles/unresolved imports and no domain
runtime imports outside domain or browser imports into server/database/filesystem
code. Framework/package internals and build aliases are outside this graph check.

Fresh static-preview browser smoke passed ten no-JavaScript routes and discovery/
selection/modal/catalog recovery, with zero external requests/page errors.
An independent dev probe without a concurrent build reproduced B0-01: adapter
source 200, root 500, server log `require is not defined` from pg. B0-02 remains
unresolved and was not rerun. Temporary servers were stopped and ports checked
closed. Recomparison of the stage-10 report matched 39 source hashes/35 built
files; no database suite or type/unit/build suite was rerun in this review.

Evidence: `.cache/modularity-baseline/final-review-20261023/` contains the source
graph helper/summary and development probe/log. `git diff --check` passed.
Documentation summaries were corrected, with no production source, configuration
values, dependency, schema, test, instruction, commit/push or deployment change.
The reorganization is at a review checkpoint, not an all-green release gate;
further work should target the concrete baseline failures and acceptance gaps.

## Modular organization stage 10, 2026-10-23

Owner request: continue after stage 9. Objective: keep pg driver/pool behavior in
infrastructure and make server runtime a composition module. Plan: snapshot
runtime/output and prior integration evidence, extract pool ownership with a
narrow configuration shape, preserve query/identity/close behavior, update input
hashes, run existing checks and fresh integration. Rollback restores the pool
body/imports to runtime without data/schema operations.

`createRuntimeDatabase` in `src/infrastructure/postgres/runtime-database.ts`
accepts connection string, expected database name, maximum connections and TLS
options. It returns the existing structural query object and pool close callback.
Pool options/timeouts, error listener, shared identity-check promise and failure
reset, identity SQL/conditions and query forwarding match their previous source
exactly after removing the added `PostgresDatabase` type annotation. Server runtime
retains configuration validation, public-store composition, factory shape and
lazy singleton. No connection starts earlier, no application port was replaced,
and no privilege, retry or transaction policy was redesigned.

Executed: TypeScript; 81 unit tests with zero failures/skips; migration/snapshot
verification; eight artifact tests; connected build; two release tests including
two static builds; isolated public-content build; integration Python compilation;
source preservation comparison; and `git diff --check` passed. The existing
dynamic-route warning remains. All 19 static output paths/hashes match stage 9
exactly. No permanent tests were added for the preserved implementation extraction;
existing configuration, adapter and built-runtime integration cases were retained.

The full disposable PostgreSQL/HTTP suite passed at
`2026-10-23T16:29:54.161244+00:00`: 96 SQL, two races, eight migration, 16 role,
12 identity, 12 account, 17 ownership, 18 content and seven public DB/HTTP cases.
All 39 recorded source hashes and 35 executed built archive files match the
checkout; fixtures were rolled back and both test containers removed. The archive
includes the new adapter through its PostgreSQL directory entry and public-input
hashes track it explicitly. Existing local images were used without downloads.

Local evidence: `.cache/modularity-baseline/stage-10-20261023/` retains runtime/
static snapshots, npm logs/commands/timestamps in `checks.json`, static comparison,
fresh integration report/comparison summary and prior report. Content fixture:
`.cache/public-place-review/content-fixture-OasvXA`. B0-01/B0-02 remain unresolved.
No new browser, real-device, performance, production CSP, real database/account
or deployment acceptance is claimed. No dependency, schema, content, configured
value, permanent instruction or commit/push change occurred. Prior work remains
preserved locally.

## Modular organization stage 9, 2026-10-23

Owner request: continue after stage 8. Objective: remove the shared query type's
ownership by the identity adapter. Plan: snapshot adapters/output and prior
integration evidence, extract/rename the existing interface, update all five
adapters and input hashes, verify emitted runtime code, run existing checks and
fresh PostgreSQL/HTTP integration. Rollback restores the type/imports without
data/schema operations.

The unchanged structural query signature now belongs to `PostgresDatabase` in
`src/infrastructure/postgres/database.ts`. All five adapters use type-only imports
from that module. No alias, new query abstraction or generic repository was added.
The obsolete comment claiming pg was installed only in database tools was removed
with the old interface. Integration packaging already includes the PostgreSQL
directory; its identity-input hash group now explicitly tracks the shared type.

Executed: TypeScript; 81 unit tests with zero failures/skips; migration/snapshot
verification; eight artifact tests; connected build; two release tests including
two static builds; isolated public-content build; integration Python compilation;
and `git diff --check` passed. All five existing adapters produce identical
JavaScript under TypeScript transpilation with comments removed. All 19 static
file paths and byte hashes match stage 8 exactly. No permanent tests were added
for the erased-type extraction.

An additional whole connected-output byte comparison was unequal: differences
were confined to the generated manifest content/name and the entry's manifest
reference. Full connected-build equality is not claimed. Instead, a fresh full
disposable PostgreSQL/HTTP suite passed at `2026-10-23T16:25:50.544043+00:00`:
96 SQL, two races, eight migration, 16 role, 12 identity, 12 account, 17 ownership,
18 content and seven public DB/HTTP cases. All 38 recorded source hashes and
35 executed built archive files match the current checkout; fixtures were rolled
back and both containers removed. Existing images were used without downloads.

Local evidence: `.cache/modularity-baseline/stage-9-20261023/` retains adapter/
static/connected snapshots, npm logs/commands/timestamps in `checks.json`, static,
adapter and connected comparison JSONs, the integration report/comparison summary,
and preserved prior report. Content fixture:
`.cache/public-place-review/content-fixture-FXOjPW`. No new browser, device,
performance, production CSP, real account/database or deployment result is
claimed. B0-01/B0-02 remain unresolved. No dependency, schema, configured value,
content, permanent instruction or commit/push changed. Prior work is preserved.

## Modular organization stage 8, 2026-10-23

Owner request: continue after stage 7. Objective: validate server configuration
without importing the database driver or runtime composition. Plan: snapshot
runtime/static output and prior integration report, extract the pure validator,
update callers/archive/hash inputs, verify unchanged code, run existing checks
and fresh integration, then compare executed sources/output. Rollback restores
the validator/imports to their previous module without a data/schema operation.

`serverConfig` now lives in `src/config/server.ts`, with no imports or process
environment access. Its complete text and the remaining runtime body match the
pre-extraction snapshot. Runtime and configuration tests import it directly;
integration packaging and public-input hashes include the new file. Rules for
database targeting, TLS, origin, connection budget and media root are unchanged.

Executed: TypeScript; 81 unit tests with zero failures/skips; migration/snapshot
verification; eight artifact tests; connected build; two release tests including
two static builds; one isolated public-content build; Python compilation; direct
standalone configuration import with synthetic input; and `git diff --check` all
passed. The connected build retains its prior dynamic-route warning. All 19
static output paths/hashes match stage 7 exactly. No permanent tests were added
for this unchanged validator extraction.

The full disposable PostgreSQL/HTTP suite passed at
`2026-10-23T16:21:56.406051+00:00`: 96 SQL, two races, eight migration, 16 role,
12 identity, 12 account, 17 ownership, 18 content and seven public DB/HTTP cases.
All 37 recorded source hashes and 35 built archive files matched afterward;
fixtures were rolled back and both test containers removed. Existing images
were used without downloads.

Local evidence: `.cache/modularity-baseline/stage-8-20261023/` retains runtime/
static snapshots, npm logs/commands/timestamps in `checks.json`, static comparison,
fresh integration report/comparison summary and the preserved prior report.
Content fixture: `.cache/public-place-review/content-fixture-GR8WVO`.
B0-01/B0-02 remain unresolved. No new browser, device, performance, production
CSP, real database/account or deployment result is claimed. No schema,
dependency, content, configured value, permanent instruction or commit/push
change occurred. Earlier stage work remains preserved locally.

## Modular organization stage 7, 2026-10-23

Owner request: continue after stage 6. Objective: separate filesystem derivative
access from HTTP handling. Plan: preserve the adapter and output snapshots,
relocate the adapter, update route/test and explicit archive/hash references,
verify source equality and existing behavior, rebuild both modes, then rerun the
disposable PostgreSQL/HTTP suite. Rollback restores the adapter path and imports;
it requires no data/schema operation.

`src/infrastructure/media/approved-images.ts` is byte-identical to the former
`src/server/media.ts`. Only route/test imports and integration inputs changed.
The route retains approved-asset eligibility, response status/headers and ETag
handling. The adapter retains path containment, file-read, size and format checks.
No new interface, storage backend, upload/processing feature or wrapper was added.

| Executed verification | Result |
| --- | --- |
| `npm.cmd run check` / `npm.cmd test` | Passed; 81 tests, including derivative rejection cases, zero failures/skips |
| `npm.cmd run db:verify` / `npm.cmd run test:database-tools` | Eight migrations/snapshot and eight artifact tests passed |
| `npm.cmd run build:server` | Passed; baseline dynamic-route warning retained |
| `npm.cmd run test:release` / `npm.cmd run test:public-content` | Two release checks with static rebuilds and one isolated content build passed |
| Static output and adapter comparisons | All 19 static file paths/hashes match stage 6; adapter bytes unchanged |
| Full disposable PostgreSQL/HTTP suite | 96 SQL, two races, eight migration, 16 role, 12 identity, 12 account, 17 ownership, 18 content and seven public DB/HTTP cases passed |
| Source/build evidence comparison | All 36 recorded source hashes and 35 built files match; fixtures rolled back and both containers removed |
| Integration Python compilation / `git diff --check` | Passed |

Local evidence: `.cache/modularity-baseline/stage-7-20261023/` retains adapter/
static snapshots, npm logs/commands/timestamps in `checks.json`, static comparison,
the fresh integration report and `integration-verification.json`; its
`prior-evidence/` preserves the previous report. Content fixture:
`.cache/public-place-review/content-fixture-qigzlk`. Integration finished at
`2026-10-23T16:17:57.133223+00:00` using existing images, without downloads.
No permanent tests were added for the unchanged adapter relocation.

No new browser, device or performance run is claimed. B0-01/B0-02 remain
unresolved; the successful built-server integration does not validate development
SSR or production Nginx/CSP. No schema, dependency, content, configured value,
permanent instruction, commit/push or deployment change occurred. Earlier stages
remain preserved locally.

## Modular organization stage 6, 2026-10-23

Owner request: continue after stage 5. Selected benefit: place the discovery
screen coordinator alongside its UI controllers rather than among map mechanics.
Plan: snapshot the entry and generated output, relocate it, adjust imports and
Astro entry/reference paths, verify unchanged runtime/resolved dependencies, run
existing checks and compare output. No new controller abstraction was introduced.
Rollback consists of restoring the entry's old location and relative paths.

Moved `src/map/discovery.ts` to `src/ui/discovery.ts`. Catalog/language/location/
selection/details/recovery coordination stays intact. Map adapters, bounded pinch
and tile policy retain their existing locations. Updated the shell entry and
live-location/staging documents; the historical staging cause names its former
location explicitly. Every imported module resolves to its pre-move target, and
the complete runtime body matches the pre-move snapshot.

Executed: `npm.cmd run check` passed; `npm.cmd test` passed 81 tests with zero
failures/skips; `npm.cmd run build:server` passed with its existing warning;
`npm.cmd run test:release` passed two checks including two static builds;
`npm.cmd run test:public-content` passed its isolated build check. All 19 static
file paths and SHA-256 hashes match stage 5 exactly, including browser JS.
`git diff --check` passed. No permanent tests were added for the mechanical move.

Local evidence: `.cache/modularity-baseline/stage-6-20261023/` contains the
pre-move source/output, command logs/exit codes/timestamps in `checks.json`, and
`static-comparison.json`. Content fixture:
`.cache/public-place-review/content-fixture-wuPE21`.
No new browser, database/HTTP, device or performance run is claimed. Previous
stage-5 browser and stage-4 database evidence retain their original execution
scope. B0-01/B0-02 remain unresolved. No configured values, schema, dependencies,
content, permanent instructions, commit/push or deployment changed; prior stages
remain preserved locally.

## Modular organization stage 5, 2026-10-23

Owner request: continue after stage 4. Selected benefit: icon-only consumers no
longer import visitor-data summaries/fixtures and their translations. Plan:
snapshot stage-4 static output, extract shared icons, update direct callers,
verify preserved SVG/function text, types/tests/builds, compare output and smoke
test the generated browser bundle.

`src/ui/category-icons.ts` owns `iconPaths`, `categoryIconPath` and `categoryIcon`;
it imports only category configuration. Icon/path consumers use it directly,
including the discovery shell and map adapter. `src/ui/place-presentation.ts`
keeps visitor summaries and row rendering, importing the icon renderer. No
compatibility re-export, new abstraction, dependency, UI content or styling was
introduced. Rollback is limited to restoring the extracted definitions/imports.

| Executed verification | Result |
| --- | --- |
| `npm.cmd run check` / `npm.cmd test` | Passed; 81 tests, zero failures/skips |
| `npm.cmd run build:server` | Passed; existing dynamic-route warning retained |
| `npm.cmd run test:release` / `npm.cmd run test:public-content` | Two release tests including static rebuilds and one isolated content test passed |
| Static output comparison | 18 non-JS files match stage 4 after normalizing generated JS references only; JS bytes/name changed |
| Extracted SVG/function text comparison | Matches the original source exactly |
| Direct Node import and path lookup assertions | Imports without a DOM; configured paths retained; undefined/empty/unknown/prototype/HTML-like names use the pin fallback |
| `python tests/container-browser.py --origin http://127.0.0.1:4339` against Astro preview | Ten no-JavaScript routes, discovery/selection/modal and catalog recovery passed; zero external requests/page errors |
| `git diff --check` | Passed |

Local evidence is in `.cache/modularity-baseline/stage-5-20261023/`: npm command
logs/timestamps/exit codes in `checks.json`, static snapshot and comparison, and
the helper. Browser/lookup/text checks ran directly outside that helper. Content
fixture: `.cache/public-place-review/content-fixture-lLB3aj`. No permanent tests
were added for the mechanical extraction. The temporary preview was stopped.

The browser script ran against preview, so its production-CSP wording is not
header/CSP evidence. Full static byte equality is not claimed; normalized HTML
and other non-JS resources match. The stage-4 database report remains evidence
for its archived build; database/HTTP integration was not rerun for stage 5.
B0-01/B0-02 remain unresolved. No new development-browser, real-device,
performance, deployment, commit/push, schema, configured-value or instruction
change is included. Prior stage changes are preserved.

## Modular organization stage 4, 2026-10-23

Owner request: continue after stage 3. Objective: make the polygon algorithm
independent of the concrete provincial dataset. Plan: snapshot existing static
output and prior integration evidence, extract provincial composition, update
every consumer plus explicit archive/hash inputs, verify both builds and existing
behavior suites, rerun isolated database/HTTP integration, and review the diff.

`src/domain/region.ts` retains `createRegion`, `Position`, `GeographicBounds` and
the unchanged helpers. `src/data/province-region.ts` constructs the same frozen
province from the unchanged JSON. Source, unit tests, browser dynamic import,
synthetic fixture generator and database content tests use the new module.
The integration archive and `contentInputSha256` include it. No new abstraction,
compatibility wrapper or algorithm/geometry change was introduced. Rollback
requires restoring the instance/imports and archive inputs; no data migration.

| Executed command/check | Result |
| --- | --- |
| `npm.cmd run check` / `npm.cmd test` | Passed; 81 tests, zero failures/skips |
| `npm.cmd run db:verify` / `npm.cmd run test:database-tools` | Passed; eight migrations/snapshot and eight artifact tests |
| `npm.cmd run build:server` | Passed; existing dynamic-route warning retained |
| `npm.cmd run test:release` / `npm.cmd run test:public-content` | Two release checks including two static builds, plus one isolated content build passed |
| SHA-256 comparison of static output to stage 3 | All 19 file paths and byte hashes identical, including JS |
| Updated Python sources compiled with warnings as errors; fixture generator `node --check` | Passed |
| Full disposable PostgreSQL/HTTP command in the validation record | Passed; 96 SQL, two races, eight migration, 16 role, 12 identity, 12 account, 17 ownership, 18 content, seven public DB/HTTP cases |
| Report source hashes / executed archive build files | All 36 source hashes and 35 built files matched; both test containers removed |
| `git diff --check` | Passed |

Local evidence: `.cache/modularity-baseline/stage-4-20261023/` retains
`static-before/`, `static-comparison.json`, npm logs/commands/timestamps in
`checks.json`, `postgres-report.json`, `integration-verification.json` and the
previous integration report under `prior-evidence/`. The content fixture is
`.cache/public-place-review/content-fixture-8Icuxx`. Integration finished at
`2026-10-23T16:06:48.374461+00:00` using PostgreSQL 18.6 and the existing Node
image. Docker's configuration was sandbox-restricted, and its engine was stopped;
escalated inspection/start enabled the run without downloads. Docker Desktop was
left running. An ancillary raw Git-blob/checkout geometry comparison encountered
line-ending differences; the current working-tree bytes instead matched the
previous executed baseline SHA-256 exactly. Algorithm and instance expression
text were separately checked against their original versions.

No new browser, device or performance run is claimed. The updated dev-browser
import cannot close B0-01; B0-01/B0-02 remain unresolved. Static byte equality and
the fresh built-server integration do not establish development-browser or
production CSP acceptance. No database schema, dependency, content, instruction,
commit, push or deployment change was made. Existing stages remain preserved.

## Modular organization stage 3, 2026-10-23

Owner request: continue implementation after stage 2. Selected objective: remove
the configuration dependency from catalog validation and keep published-category
types/validation in the domain. Plan: preserve prior work, snapshot stage-2 static
output, move the category parser/type, require explicit catalog category definitions,
update callers, add independent-scope/validation tests, verify release and both
execution modes, then review changes and record remaining limits.

`parseCatalog(value, categories)` now accepts a required readonly collection of
category IDs (`Pick<Category, 'id'>[]`) rather than reading global configuration.
All production/direct test callers pass their existing definitions. There is no
default argument or compatibility wrapper hiding that dependency. The unchanged
`parsePublishedCategories` implementation and `PublishedCategory` type now live
in `src/domain/categories.ts`. Configuration keeps its original values, minimum,
active collection and setter. No new repository/service/interface was introduced.
HTTP category installation still occurs before place validation; changing its
failure/atomicity behavior is outside this refactor. Rollback requires restoring
the previous imports/signature/callers, without data/schema operations.

| Acceptance/risk | Executed verification | Observed result |
| --- | --- | --- |
| Every caller supplies definitions and type imports resolve | `npm.cmd run check` | Passed |
| Validation is scoped to the supplied catalog | New independent-definition test within `npm.cmd test` | Accepts only supplied IDs, interleaved scopes remain independent, empty definitions reject categorized records but permit uncategorized records |
| Category boundary preserves validation and public fields | Two new parser tests within `npm.cmd test` | Immutable allowlisted output, unchanged input, duplicate/invalid ID, translation and icon rejection |
| Existing static/connected, contact, location and catalog behavior | `npm.cmd test` | 81 passed, zero failures/skips |
| Public routes, canonical origin and approved media remain correct | `npm.cmd run test:release` | Two passed, including two static builds |
| Text escaping, fallback and private/draft exclusion | `npm.cmd run test:public-content` | One isolated build test passed |
| Connected compilation remains available | `npm.cmd run build:server` | Passed; existing dynamic-route warning retained |
| Existing public markup/data/assets remain equivalent | Compare stage-2 snapshot with static release output | 18 non-JS files match after normalizing HTML canonical/alternate links and generated JS references |
| Browser catalog/selection/modal/recovery still work | `python tests/container-browser.py --origin http://127.0.0.1:4339` against Astro preview | Passed ten no-JavaScript routes and interactive smoke; zero external requests/page errors |
| Whitespace/increment review | `git diff --check` | Passed |

The ignored `.cache/modularity-baseline/stage-3-20261023/` directory retains
`static-before/`, `static-comparison.json`, the build/release/content logs,
`checks.json` with their exit codes/timestamps, and the local helper. TypeScript,
unit tests and browser smoke were run directly; those command logs are not in
the helper's record. Isolated content fixture:
`.cache/public-place-review/content-fixture-ITn7kM`.

JavaScript bytes and generated script names changed with the explicit argument
and module relocation. The comparison excludes JS bytes, removes canonical/
alternate link tags (stage 2 had no site origin; release tests use
`https://tingo.example`), and normalizes generated JS references in HTML. It is
not a complete byte-equality claim. Browser smoke used Astro preview, not Nginx;
the script's production-CSP wording does not establish header/CSP verification.
The temporary preview server was stopped. No PostgreSQL/HTTP integration,
development-browser, real-device or performance result is claimed. B0-01/B0-02
remain unresolved. No dependency, schema, configured value, content, permanent
instruction, commit, push or deployment change was performed.

## Modular organization stage 2, 2026-10-23

The owner requested continuing after stage 1. Selected scope: relocate browser
catalog HTTP transport from local data to `src/infrastructure/http/`. This
provides a concrete ownership boundary for fetch/cancellation/transport errors
without introducing another service or interface. Plan: preserve stage-1 work,
capture its static output hashes, move the loader and update every caller,
run existing behavior tests and both builds, compare output and review the diff.

Implemented: `src/infrastructure/http/load-catalog.ts` replaces the previous data
location, with only its three relative imports adjusted. The discovery entry and
six test suites now import it directly. Export names, signatures, function bodies,
fetch injection, endpoints, error classification, abort propagation, category
installation, parsing, province/draft filtering and immutability are unchanged.
No compatibility module or new runtime dependency was introduced. Rollback of
this increment consists of restoring the loader location and these imports;
it requires no schema or data operation.

| Executed command/check | Result |
| --- | --- |
| `npm.cmd run check` | Passed |
| `npm.cmd test` | 78 passed, zero failures/skips; existing network/catalog/cancellation and connected-category cases retained |
| `npm.cmd run build` | Passed; 12 pages |
| `npm.cmd run build:server` | Passed; baseline dynamic-route warning retained |
| SHA-256 comparison of every static output file to stage 1 | All 19 paths and byte hashes identical |

The ignored directory `.cache/modularity-baseline/stage-2-20261023/` contains
`checks.json` (commands, timestamps, exit codes), individual command logs,
`static-before.json`, `static-comparison.json`, and the local verification helper.
No additional tests were added for a file relocation; existing tests now exercise
the new path. No browser, PostgreSQL/HTTP integration, device or performance suite
was rerun. Static byte equality and a connected build are not live acceptance.
B0-01/B0-02 remain unresolved. No dependency, configuration, database, content,
instruction, commit, push or deployment change is included. Earlier stage-1 stop
notes below are historical and superseded only for this continuation increment.

## Modular organization stage 1, 2026-10-23

Owner-authorized scope: separate the pure place model from static catalog
composition. Base: `develop` at `f1f329b`. Existing stage-0 documentation edits
were preserved. The only source changes are the extraction of the existing
fixture loading/filtering expression into `src/data/static-catalog.ts`, removal
of runtime dependencies from `src/domain/places.ts`, and imports in the three
static value consumers. Domain type imports remain unchanged. The concrete
benefit is that importing the model no longer selects a catalog or introduces a
dependency from that model to fixture data, catalog validation and geography.

| Executed command/check | Result |
| --- | --- |
| `npm.cmd run build`, before and after the refactor | Both passed; 12 pages each |
| SHA-256 comparison of every `dist` file | All 19 paths and byte hashes identical |
| `npm.cmd run check` | Passed |
| `npm.cmd test` | 78 passed, zero failures/skips |
| `npm.cmd run build:server` | Passed; baseline dynamic-route `getStaticPaths()` warning retained |
| `npm.cmd run test:public-content` | One isolated build test passed; escaping, fallback and draft/private exclusion |

Local output manifests are retained under
`.cache/modularity-baseline/stage-1-20261023/static-before.json` and
`static-comparison.json`. The isolated test fixture is
`.cache/public-place-review/content-fixture-YTYtDT`. These ignored files are
local evidence, not committed artifacts. No new tests were added for this
mechanical extraction: existing behavior tests and complete static output
comparison cover its public behavior without duplicating implementation.

B0-01/B0-02 below were not fixed or rerun. Development-browser acceptance remains
blocked by the recorded baseline; no new browser, device, performance or
PostgreSQL/HTTP integration result is claimed. The connected build checks
compilation, not live database behavior. No configuration, dependencies, content,
database schema, instructions, deployment, commit or push changed in this stage.
Stop after stage 1 for owner review; later stages need separate authorization.

## Modular organization baseline: stage 0, 2026-10-23

The owner authorized baseline verification only before an incremental hybrid
modular-monolith reorganization. No source moves, import changes, dependency
installation, business-rule changes, permanent agent-instruction changes, commits
or push were performed. Stages 1 and later require separate authorization.

Baseline revision: `f1f329b61e71e28223c0796f2c9717efef457da4` on `develop`.
The working tree was initially clean. SHA-256 comparison of all 270 tracked files
confirmed no changes after the test runs, before this documentation update.
Host: Windows, Node `v24.15.0`, npm `11.12.1`, Python `3.12.10`, Playwright Chromium
`147.0.7727.15`. PostgreSQL integration used the already-installed PostgreSQL 18.6
image and the existing `tingo-build-review:security-remediation` Node image.

Local commands, exit codes, timestamps, logs and before/after source hashes are
retained under `.cache/modularity-baseline/stage-0-20261022/`. The directory name
reflects the start date; execution continued into 2026-10-23. Previous integration
and browser evidence was copied into its `prior-evidence/` directory before suites
that overwrite fixed evidence paths. This ignored directory is local evidence,
not a substitute for this checked-in baseline description.

### Executed checks

| Command or suite | Observed result |
| --- | --- |
| `npm run check` | Passed; `tsc --noEmit` |
| `npm test` | 78 passed, zero failed/skipped |
| `npm run db:verify` | Eight migration checksums, ordering and review snapshot passed |
| `npm run test:database-tools` | Eight tests passed |
| `npm run test:image-service` | One test passed; JPEG/WebP/AVIF transforms with Sharp 0.35.5 |
| `npm run build:server` | Passed; connected server/client output produced |
| `npm run test:release` | Two tests passed, including two static builds, canonical URLs, approved media and stale-output removal |
| `npm run test:public-content` | One isolated build test passed: escaped text, fallback and exclusion of drafts/private fields |
| `npm run test:dev-build` | Failed on final root-page request: HTTP 500 instead of 200; see B0-01 |
| Nine existing development-browser scripts | Blocked/failed against development HTTP 500; see B0-01 |
| `python tests/container-browser.py --origin http://127.0.0.1:4339` | Passed against Astro preview of the static build: ten no-JavaScript routes, discovery/modal and catalog failure/retry, zero external requests/page errors |
| `python tests/public-places-output.py --site https://tingo.example` | Failed on a one-image-per-page assertion incompatible with the approved-media release; see B0-02 |
| `git diff --check` | Passed after recording this baseline |

The nine development-browser scripts were `map-panel-browser.py`,
`place-card-browser.py`, `categories-browser.py`,
`category-presentation-browser.py`, `contacts-browser.py`,
`public-places-browser.py`, `geolocation-browser.py`, `province-browser.py` and
`recovery-browser.py`. Their failures are not nine independently demonstrated
functional defects: the development page fails before the required UI exists.

The complete isolated PostgreSQL/connected-HTTP suite was executed with:

```powershell
python tests/postgres/validate.py --image postgres@sha256:83148c0bc09eac4d598b70a61e1404d0212b76c95c504bfd6c81a4c59ec91792 --migration-node-image tingo-build-review:security-remediation
```

Passed: 96 SQL cases, two storage races, eight migration lifecycle cases, 16 role
cases, 12 identity cases, 12 account cases, 17 ownership cases, 18 content cases
and seven connected public database/HTTP cases. The run completed at
`2026-10-23T06:48:29.061808+00:00`. Its report confirms rollback/cleanup of synthetic
fixtures, removal of the PostgreSQL container and migration sidecar, and shutdown
of the built connected test server. No real database or account was used.
The three temporary host Astro servers were stopped and ports 4338, 4339 and
4340 were confirmed closed. Docker Desktop was started for these checks and left
running; unrelated containers were not stopped or modified.

### Known baseline failures and verification limits

- **B0-01: development SSR fails while loading pg.** The development server logs
  `ReferenceError: require is not defined` at `node_modules/pg/lib/index.js:3:16`.
  Reproduced on a separately started server at port 4340, with no concurrent build;
  `GET /?tiles=off` returned 500. The dev/build test reaches its final root-page
  assertion, so this result does not demonstrate invalidation of the Leaflet
  dependency URL. The static preview smoke and built connected runtime pass their
  stated checks. No configuration or compatibility fix was attempted.
- **B0-02: legacy HTML verifier assumes all fixture photographs are published.**
  `tests/public-places-output.py:62` requires an image for every place. The release
  intentionally publishes only the approved photograph; current release checks
  verify unavailable-photo output for the other places and pass. No media policy
  or assertion was changed to obtain a passing result.
- Astro warns that `getStaticPaths()` is ignored for the connected dynamic place
  route. The build succeeds; this is recorded as a warning, not a failing check.
- TypeScript checking does not establish equivalent template checking for Astro
  or JavaScript checking for the security MJS file. No tools were installed.
- The static browser script ran against Astro preview, not Nginx. Its success does
  not verify production CSP headers or container restrictions, despite wording in
  its console summary. `test:container`, live staging, physical devices, other
  browser engines and performance/capacity measurements were not executed.
- The local evidence helper initially could not print Unicode test-summary marks
  through the Windows console. The underlying unit/artifact commands returned
  zero and their complete logs were preserved; only the ignored helper's console
  encoding was corrected. A direct Astro CLI diagnostic attempt also hit disabled
  filesystem access for telemetry; the documented telemetry-disabled wrapper was
  used for the actual independent HTTP reproduction.

These failures precede any reorganization and must remain distinguishable from
future regressions. This baseline records current behavior; it is not an all-green
release gate. Review B0-01 before claiming development-browser acceptance for a
later stage. Permanent architecture rules and `AGENTS.md` remain unchanged.

## Basis and evidence limits

2026-10-19 measurement update: the owner authorized and the agent executed the
separate QR-004/005 synthetic 30/100/200 lab measurements on test/discovery-performance.
See [results and limitations](performance-review.md) and the
[reproduction method](../../tests/performance/README.md). All three sizes passed the
proposed lab budgets; this is not ISO certification, basemap/real-device validation
or proof of production capacity. Original planning-only restrictions and unmeasured
statements below describe the earlier document state, superseded for this authorized
measurement only. Current D-10 automatic entry on all devices supersedes historical
mobile-only wording in QR-008/014 and R-01; see automatic-entry-location.md.

Use ISO/IEC 25010:2023 as a product-quality reference model to structure requirements and evaluation. The standard defines quality characteristics; it does not supply TinGO's thresholds or establish compliance from a plan. This is not a certification or a completed code-quality audit. There is no application code, performance result, security assessment, or usability study yet. [ISO product quality model](https://www.iso.org/standard/78176.html)

Priorities proposed for review: maintainability first; interaction capability/usability for both confirmed usage contexts and mobile performance next; reliability and security as essential release gates. Remote desktop planning is first-class, not merely browser compatibility (F-13). Offline resilience is initially honest failure/recovery, with downloaded offline content deferred. Cost efficiency is a project constraint supported by performance and operational simplicity, not claimed as a standalone ISO characteristic.

## Proposed quality requirements and traceability

All numerical quality targets and device profiles below are proposals, not stakeholder-supplied SLAs. Exception: QR-012 records the owner-confirmed $0 incremental software/service subscription ceiling (2026-10-18). Approval makes them acceptance targets; measurements must report environment and limitations. No production availability percentage is promised.

| ID | Attribute and proposed acceptance target | Verification |
| --- | --- | --- |
| QR-001 | Maintainability/modularity: catalog validation and publication have no dependency on map rendering or UI modules; map endpoint configuration and directions adapter can change without modifying catalog rules. No cycles across agreed capability modules. | Architecture review, dependency/static checks appropriate to chosen stack, and a map-provider configuration change exercise. |
| QR-002 | Maintainability/testability: every implemented FR maps to a verification result; all critical authorization, publication, radius boundary, language fallback, and network-recovery cases pass before release. Each bug fix adds a behavior regression check when meaningful. No arbitrary coverage percentage. | Trace matrix and risk-based automated/manual verification. |
| QR-003 | Analyzability/modifiability: setup, config, catalog validation, backup/restore, and deployment instructions allow a clean checkout to run with sample data without production secrets. No critical business rule exists only in a UI component. | Clean-environment run and documented module review. |
| QR-004 | Mobile performance, proposed targets: measure separately with synthetic load datasets of 30, 100 and 200 records, at 360 x 800, 1.6 Mbps down/750 kbps up, 150 ms latency and 4x CPU slowdown. At each size, propose primary discovery controls/first relevant markers within 4 seconds in at least 4 of 5 cold runs. Measure basemap readiness separately; report provider failure honestly. These are test sizes, not launch quantity gates; no artificial record cap. | Planned per-size cold traces with browser/machine/profile/region/cache state, serialized/transferred payload bytes and initial load/parse/filter/render timing. Report each run and pass/fail per size against proposed budgets; do not average across sizes or infer production capacity. Use test-only, never-publishable data separate from D-05. Reversal method in ADR-005/007 and the measurement plan below. |
| QR-005 | Interaction/resource use, proposed targets: after initial catalog load, measure radius filtering/selected-card feedback separately at 30, 100 and 200 synthetic records under QR-004 conditions. Propose <=200 ms in at least 4 of 5 interactions per size; no catalog request on every pointer move and no bulk image/tile preload. Evaluate load-once/local filtering as a candidate, not an approved architecture. | Planned per-size interaction traces and network inspection; record filter/feedback time, payload bytes, memory observations and loaded record count. Report five samples and pass/fail for each size independently; identify repeatable failures and derive a proposed review trigger rather than select a threshold now (ADR-005/007). Synthetic records never become launch content. |
| QR-006 | Interaction capability/accessibility: target WCAG 2.2 AA for TinGO-owned controls, cards, forms, and modal/list journeys; provide non-drag discovery. Propose 44 x 44 CSS-pixel primary touch targets, readable photo overlays, keyboard focus, and 200% zoom checks. Third-party map limitations must be documented with equivalent listing access. | Automated checks plus manual keyboard, mobile screen-reader, focus, contrast, and zoom review. Tool success alone is not conformance. |
| QR-007 | Usability, proposed: in an initial formative session with 5 representative tourists/planners, at least 4 find a place and identify Get directions within 60 seconds without coaching, including explicit Locate/denial, sparse-nearby recovery and category-grid visibility tasks. Include at least one remote-planner desktop task: enter without location, use categories, compare available place information, copy a contact and share/open a place link (J-07, UX prototype task 7). Record comparison needs without presuming a comparison feature. | Observed sessions covering both F-13 contexts, task completion/errors/time, and revisions; assess the remote task separately, including whether contact/link is usable without mobile handlers. Verify sparse/zero nearby versus catalog/network failure, widening/All places, threshold boundaries and all-hidden recovery (FR-004/009, R-19). Small-sample evidence, not a population claim (FR-009/016/017, R-16/R-17). |
| QR-008 | Reliability/recovery: confirmed D-10 explained mobile one-shot entry versus explicit Locate for desktop/denied/unknown permission state, granted/denied/unavailable/timed-out results, neutral outside-region planning, cold/warm network loss, catalog failure, tile failure, image failure, and reconnect all have distinct verified outcomes without falsely showing loading failures as zero results. | FR-002/014 failure-injection matrix, including 767/768 px coarse/fine pointers, tablets/touch laptops, prompt/granted/denied/unknown or missing Permissions API, session-only denial memory, no location persistence/server transmission and late results; outside-region location is a normal state, not a failure. Offline reload and downloaded maps are not release promises. |
| QR-009 | Security: public/direct requests cannot mutate catalog or read drafts/admin data; admin credentials/secrets never enter public assets/logs; validate uploads and destinations; maintained authentication, HTTPS, secure session handling and request-forgery protection where applicable. | Authorization and upload abuse checks, dependency review, configuration inspection; no unsupported claim of security certification. |
| QR-010 | Data integrity/freshness: only valid complete records publish; public changes receive a new revision; update and verification timestamps remain distinct; failed updates cannot expose mixed catalog state. Unpublishing withdraws subsequent authoritative responses (INV-11), including shared-link resolution; already loaded copies follow the proposed HTTP freshness/revalidation window of at most 5 minutes while online, subject to caching ADRs. Staleness thresholds and privacy-driven contact removal remain D-08/D-09. | Transaction/failure tests, category reference and photo-evidence checks (INV-12/13), direct-link withdrawal, and measured two-client publication propagation; cached/unknown freshness visibly distinguished. No promise of remotely erasing disconnected copies. |
| QR-011 | Compatibility/flexibility, proposed matrix: mobile Android Chrome and iOS Safari at 320/360 CSS-pixel width fixtures; tablet iPadOS Safari and Android Chrome at a 768-pixel width fixture; desktop Chrome and Firefox at 1440 x 900. Use current stable versions, pinned with OS/device versions in release evidence. Check orientation, touch versus mouse/keyboard, install mode where supported, and private/denied storage. | Execute and record each available matrix cell; disclose unavailable real-device coverage instead of claiming emulation proves Safari compatibility. Include FR-016's 1023/1024 boundary checks and FR-017 direct-link entry. Desktop task verification is QR-014; expand matrix based on visitor evidence. |
| QR-012 | Cost/operations: no paid dependency is enabled without an accepted cost estimate and owner approval; confirmed by owner 2026-10-18: $0 incremental software/service subscription ceiling for initial launch, excluding existing hardware, power, internet and domain costs. Provider usage limits and traffic assumptions must be explicit. | Cost worksheet and provider-policy review; no verified capacity or affordability claim until options are selected. |
| QR-013 | Recoverability/portability: propose daily catalog/media backups, recovery-point objective <=24 hours and recovery-time objective <=4 hours for data recovery on a functioning target host. Keep an encrypted copy outside the host, document restore, and demonstrate one restore before launch. | Restore drill plus functional/publication checks. These are proposed operating targets, not outage guarantees; confirm homelab/operator feasibility. |
| QR-014 | Desktop, proposed: on a 1440 x 900 CSS-pixel fixture with a proposed broadband lab profile of 20 Mbps down/5 Mbps up and 40 ms latency, complete remote planning by mouse and keyboard without a location prompt, mobile phone handler, or persistent sidebar. Target WCAG 2.2 AA for TinGO-owned controls and selected-place panel. Panel appears only on selection; focus is visible, logically ordered, and returned on close; hover-only information has a focus equivalent. Visible phone text and a place/locale URL are selectable/copyable; WhatsApp uses its validated destination. | Record machine/browser/profile and execute J-07/UX task 7 plus FR-016/017 acceptance checks. Manually review keyboard-only discovery, panel close/focus return, screen reader, 200% zoom, contrast, clipboard fallback and WhatsApp availability; supplement with automated accessibility checks. Measure desktop timing as a baseline; no desktop latency SLA or unapproved speed threshold is implied. R-16/R-17 verification included. |
| QR-015 | Discoverability, proposed acceptance details under confirmed D-07: every published place page delivers name, category, available localized description and structured basic public information without JavaScript or map execution; canonical URLs per locale, no private/unpublished content or unintended crawl blocks. No ranking guarantee. | Planned no-JavaScript raw fetch of both locale pages; map-disabled reading; search-engine structure/validity and canonical/locale/crawl checks; unknown/withdrawn fixtures and URL-migration checks (FR-017/018, W-09, UX task 8, R-16, ADR-011). No search ranking result is claimed. |

### Proposed synthetic measurement and radius-count evidence plan

Confirmed scope update 2026-10-18: document three load sizes, 30/100/200, for QR-004/005 only; these are test data, never publishable and separate from D-05's real 3-5-place sample. The owner's explicit D-01 density analysis additionally uses synthetic distributions as sensitivity evidence; it is not a general functional/UX fixture or proof of real coverage. This task creates no dataset/generator or application code and runs no benchmarks.

Proposed method: keep record/media payload shape and environment comparable across sizes, label assumptions and distributions, and record total raw/transferred bytes. Include synthetic sparse and clustered coordinate distributions for D-01 counts, without claiming real locations. In a later explicitly authorized prototype, report cold-load and interaction samples independently per size; keep network/provider delays separate from catalog parse/filter/render costs. Map/photo assets must be rights-cleared test assets with no unauthorized preloads.

| Synthetic records | QR-004 cold-run evidence | QR-005 interaction evidence | Payload / reversal review |
| --- | --- | --- | --- |
| 30 | 5/5 <=4 s; 1,547.6-1,581.5 ms | Radius 5/5 and card 5/5 <=200 ms | Payload/heap in performance-review.md; no reversal threshold derived |
| 100 | 5/5 <=4 s; 1,651.4-1,741.2 ms | Radius 5/5 and card 5/5 <=200 ms | Reported independently; initial processing grows with size |
| 200 | 5/5 <=4 s; 1,865.8-1,913.9 ms | Radius 5/5 and card 5/5 <=200 ms | Bounded lab evidence; overlapping markers remain a usability concern |

Proposed trigger derivation: identify the smallest measured size/payload with repeatable QR-004 or QR-005 budget failures after isolating provider effects, compare the last passing case, and propose an owner-reviewed operating margin. If all sizes pass, do not extrapolate a maximum or invent a threshold. Bring measured evidence to ADR-005/007 before deciding whether server-side filtering/spatial queries are warranted; no such implementation is included now.

For D-01, report counts within candidate radii around the fallback center and each real place for the real sample; separately produce equivalent test-point count tables for synthetic distributions at each size. Label sample incompleteness, include the confirmed 1 km baseline, and compare sparse/empty frequency with usability findings for FR-004/009 recovery. Neither a synthetic point nor a candidate radius becomes an approved geographic fact or Rmax.

WCAG reference for QR-006: [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/). The 44-pixel proposal is a TinGO design target, not a statement of the AA minimum.

## Risk register

Ratings are preliminary qualitative judgments, not measured probabilities. Residual risks must be reviewed after technical exploration and content collection.

| ID / priority | Risk or constraint | Response / verification | Owner and phase |
| --- | --- | --- | --- |
| R-01 High | Geolocation requested unexpectedly or denied, unavailable, slow, or inaccurate | Apply confirmed D-10 hybrid timing: explained eligible-mobile entry, desktop/denied/unknown explicit Locate, session-only denial memory and no automatic re-prompt; nonblocking fallback and explicit retry/recenter. Test pointer/viewport/permission matrix, no tracking/persisted location/server transmission, late results and location drift. Outside-region planning is normal, not a location failure (FR-002, QR-008) | Product/UX, MVP |
| R-02 High | Rural poor connectivity prevents catalog, images, tiles, or external directions | Separate failures, preserve loaded content, retry, optimize payload; state that offline navigation is not guaranteed | Engineering/UX, MVP |
| R-03 High later | Safari/iOS or other browser quota, eviction, private mode, or failed persistence removes downloads | Estimate storage, catch write failures, bound areas/zooms/photos, show download completeness, allow removal/redownload; test real devices. Never promise permanent browser storage | Engineering, offline phase |
| R-04 High | Admin updates conflict with browser caches; withdrawn places remain visible | Versioned catalog and explicit online freshness policy; later per-block revisions/verification times and deletion markers. No cached 'current' claims | Catalog/engineering, MVP then offline |
| R-05 High | Manual collection, bilingual editing, photo permission and destination verification take more effort than expected | Confirmed 2026-10-18: about 30 is a target, not a cap or quality gate; launching fewer complete verified places (for example 20) is acceptable; no artificial record cap. Verify field completeness, rights and arrival evidence per real place; review incomplete records/owner effort and launch readiness independently of quantity. Proposed category mix is guidance, never a quota | Owner/admin, content preparation |
| R-06 High | Tile/API quotas, provider policy, attribution, traffic cost, or termination | Verify terms; configurable source; bounded requests; no unauthorized downloads; cost/usage monitoring once a host is selected | Architecture/operations, before integration |
| R-07 High | Homelab power/network outage, dynamic IP/CGNAT, or ISP restrictions interrupt access | Inventory connectivity; evaluate proxy/tunnel versus VPS, health checks, restart procedure and rollback. Accept residual uptime risk explicitly | Owner/operations, before hosting |
| R-08 High | Public admin/host exposure, stale software, secrets leakage, unsafe uploads | Minimal exposed services, HTTPS, maintained authentication, server authorization, patching, upload validation, secrets isolation, least-privilege access | Engineering/operations, before exposure |
| R-09 High | Host/disk loss or backups that cannot restore | Off-host encrypted backups; restore drill including media and database consistency; document recovery credentials/access separately | Owner/operations, before launch |
| R-10 Medium | Map-only UI, icons without labels, overlapping markers, or heavy photos prevent discovery | Equivalent category/list access, named icons, clustering, responsive card, accessible focus and measured mobile payload | UX/engineering, prototype/MVP |
| R-11 High | Google routes stop at incorrect entrances or lack rural access paths | Store independent verified coordinates and arrival destinations; manually test a rural sample; distinguish handoff from route assurance | Owner/admin, before publication |
| R-12 Medium | Future roles, ownership or promotions lead to premature complexity or accidental authority | Stable identities and capability boundaries now; no future-role UI/tables/workflow until requirements are approved; contacts do not establish ownership | Architecture, all iterations |
| R-13 Medium | Scope re-expands through offline/price/detail/analytics assumptions | Maintain confirmed/proposed/deferred labels and review changes before implementation | Product owner, all iterations |
| R-14 Medium | Coordinates/map requests or future analytics reveal visitor behavior | Prefer local filtering/no persisted location under A-07; disclose third-party map traffic, review actual data flows, define analytics retention/consent needs when scoped | Product/engineering, integration then analytics |
| R-15 Medium | Unverified province boundary, too-large radius or unrestricted panning produces confusing empty results | Verify geographic source; D-01 tabulates counts at candidate radii around fallback center and every place using real sample and separate synthetic distributions. Do not choose Rmax or mistake synthetic counts for real coverage. Verify few/zero-nearby neutral messaging, Widen radius/All places and distinct catalog/network errors (FR-004/009/014, R-19) | Product/UX, before map implementation |
| R-16 Medium | Remote planners cannot reach/share places, or the public site is not discoverable because its delivery/indexability behavior is undefined | D-07 confirms indexability; choose delivery only through ADR-011. Stable place/locale URLs under FR-017/018. Verify fresh-session direct entry, reload/history, unknown/unpublished recovery and hosting-migration links; inspect no-JavaScript delivered place content, canonical locale URLs, metadata and crawl/withdrawal behavior (QR-015). Include remote-planner task (QR-007/014) | Product/architecture/UX, discovery review and first increment |
| R-17 Medium | Desktop phone/WhatsApp actions fail or differ from mobile, preventing provider contact | Proposed FR-016 visible/copyable numbers with no mandatory tel handler; validated WhatsApp destination under FR-008. Verify mouse/keyboard, multiple ordered contacts (INV-14), selection/copy, missing contacts, unavailable handlers and clipboard fallback in QR-011/014 matrix | UX/engineering, first increment |
| R-18 Medium | Even a roughly 30-place launch target omits prices and non-fixed-location services, solving only part of the original problem: cost, distances, how to get there and guides | Confirmed D-11 excludes prices/non-fixed services under BR-02; fixed verified-location providers remain eligible. External directions support arrival but do not promise TinGO route-distance or cost information. In prototype interviews/tasks, record unanswered cost/distance/guide needs and review whether the remaining discovery value is sufficient. Prices, guides, transport and rentals are first next-iteration candidates, requiring new domain/verification rules before scope expansion (A-05, FR-007, QR-007) | Product owner/UX, prototype review and next-iteration prioritization |
| R-19 Medium | Province-wide distribution leaves few or no places near the 1 km Tingo Maria fallback, making a valid catalog look empty; sparse category-grid hiding may further reduce apparent choice | D-01/R-15 density-count evidence; neutral nearby count/message with Widen radius and All places, obeying undecided Rmax. Verify real-sample sparse/zero versus catalog/network errors, at-limit widening, and category threshold boundaries including all categories hidden while All places retains all published records (FR-004/009/014, INV-15, QR-007/008). Synthetic radius counts are test-only sensitivity evidence, not real coverage | Product/UX, first-increment prototype and D-01 review |

Browser quota/eviction basis: [WebKit storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/). Tile policy basis: [OSMF raster tile policy](https://operations.osmfoundation.org/policies/tiles/). External routing behavior: [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started). Policies reviewed 2026-10-18; recheck before use.

## Proposed review sequence and explicit approval gate

1. Record owner confirmation dated 2026-10-18: F-13, A-01–A-10, D-07 indexability, D-10 location timing, D-11 catalog exclusions and D-04's $0 ceiling. D-08/D-09 keep their original open lifecycle meanings at the owner's request. AGENTS.md remains untouched.
2. Resolve D-01 geographic/radius evidence, D-03 map/tile evidence and D-05 owner-provided 3–5-place fixture, then obtain owner-approved ADR-001/002/005/008/011. ADR-012 stack selection was accepted on 2026-10-18 and is no longer pending. Review proposed quality targets, UX and INV-11–INV-15. D-06 is deferred, D-08/D-09 remain open outside this increment. No code-writing spike is authorized.
3. Review the [first increment proposal](../03-design/architecture/architecture.md#first-increment-proposal): read-only anonymous fixture discovery for mobile and desktop, FR-001–008, FR-010/014/016/017/018 plus supporting FR-009 by owner clarification. Include hybrid location, categories, external directions/contact, locale, network recovery, desktop panel, stable links and indexable public pages. FR-011–013 admin/database and FR-015 PWA installation are outside this increment. No hosting, deployment or homelab activity.
4. Review the requirement-linked verification plan and definition of done in that proposal: scoped ACs, QR-001–009 as applicable and QR-011/012/014/015, UX tasks 1–5/7/8, R-01/R-02/R-05/R-10/R-11/R-14–R-19. QR-004/005 use separate synthetic load datasets of 30, 100 and 200 records, never publishable; report each size independently and propose evidence-derived reversal triggers in ADR-005/007. Only the explicitly requested D-01 count analysis also uses synthetic distributions; D-05 remains real content. Prototype quality thresholds remain proposed until measured/reviewed. QR-010 production propagation and QR-013 restore drills are later work.
5. Obtain explicit written approval for implementation after these prerequisites. Documentation and ADR approval alone authorize no application code. Hosting, production admin/persistence, installation/full offline behavior and later lifecycle policies need separate scoped review; QR-012 remains a cost gate across increments.

## Specification review performed

- Confirmed later answers supersede the original 200-place and guaranteed-offline assumptions; 30 is a launch target, not a cap or quality gate; fewer complete verified places may launch; no artificial record cap. A 200-record synthetic measurement case is not a restored launch quota.
- Incorporated the explicit answer that radius moves with map center.
- Incorporated confirmed F-13 and D-10 location policy; replaced explicit-only entry statements across the five documents. Added desktop/contact/share/public-page verification (FR-016–018, QR-014/015, R-16–R-18).
- D-07 indexability and A-10 language exception are confirmed. Stale verification marking (D-08), contact-removal privacy (D-09) and all technology/hosting choices remain open. ADR-003/004 remain separate. No IDs were renumbered; D-10/D-11 record new decisions.
- Kept prices, View/business details, analytics, extra accounts, ownership workflow, monetization, and full offline downloads out of the MVP.
- Added error, invalid, boundary, anonymous/admin, and freshness acceptance paths with planned verification. Quality targets are labeled proposals.
- Distinguished renderer choice from tile hosting and Google directions handoff; identified public OSM offline policy limitations.
- Recorded all material unknowns as decisions or assumptions. No application tests, benchmarks, prototype sessions, deployment, or infrastructure changes were executed.
