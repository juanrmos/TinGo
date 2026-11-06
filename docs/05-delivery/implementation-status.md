# Implementation status and traceability — updated 2026-10-29

## Workspace translations — 2026-10-29

| Requirement | Implementation | Evidence |
| --- | --- | --- |
| WORKSPACE-I18N-001 Spanish default and persistent es/en selector (`tingo.workspace.locale`) | `src/i18n/workspace-locale.ts`, `src/ui/settings/workspace-language.ts`, Settings component | [Unit](../../tests/unit/i18n/workspace-language.test.mjs), [browser](../../tests/browser/workspace-language-browser.py) |
| WORKSPACE-I18N-002 Every workspace text, error code and state keyed; identical keys/parameters | `src/i18n/workspace-*.json`, components and controllers | Parity and key-usage unit tests |
| WORKSPACE-I18N-003 Language change preserves values, drafts, focus and pending requests | Data-attribute re-render, no refetch | Browser scenario |

Verified locally on 2026-10-29: `npm run check`; `npm test` (244 pass, no failures; one
skipped); `npm run build:server`; against the isolated access fixture `access-entry`,
`account-management`, `workspace-layout`, `ownership-management` and the new
`workspace-language-browser.py` (Spanish default, persistence, three roles, preserved form values/
focus/dirty state, an in-flight request completing once, localized errors/dates/numbers,
320-1440px fit; no page errors or external requests).

Also run: the disposable PostgreSQL harness (`npm run test:integration:database`, content workspace
file) passes with the real Chromium scripts `admin-dashboard`, `management-directory`,
`content-management`, `media-management`, `owner-businesses` and `price-reports`, which exercise the
content editor, comparison and image views in Spanish-pinned-to-English mode. Its
`removal-execution` file failed with a Windows `EPERM` while renaming a backup directory
(`tools/database/backup.mjs`), unrelated to this change, and the shared-resource cases then failed
as a cascade; they passed in an earlier run of the same session.

Not run: `local-development` and `trusted-ingress` browser scripts (only pinned to English),
`test:application` and container suites. Language is changed from Settings; leaving a task for
Settings keeps its existing unsaved-change confirmation. Untranslated data and browser/server text
are listed in the [workspace translations guide](../03-design/frontend/workspace/workspace-i18n.md).

## Keyboard focus continuation - 2026-10-28

Corrected reproduced catalog focus loss after asynchronous controls were disabled
or forms replaced (UX-ISSUE-003). Search/error recovery retains its initiating
control; proposal transitions and review unlock have explicit focus destinations.
Draft-member removal keeps keyboard position in the remaining changes, with a
heading fallback. A held-response regression verifies that completion does not
steal focus from deliberate navigation elsewhere.

TypeScript, connected build, 235 unit/HTTP tests (one skip) and the complete
disposable PostgreSQL/Chromium workspace harness pass. The new search-focus
assertion failed before correction. Refreshed administrator 360px and draft mobile
screenshots were inspected. See the [scope and evidence](../../features/FEAT-002-content-review/records/content-http-ui.md#keyboard-focus-continuation---2026-10-28).
CAT-ACCEPT-02 remains partial; managed authentication, actual screen readers,
native zoom/devices/other engines and field performance remain open. The previous
performance report describes its previous measured build; this increment did not
remeasure it. No managed account/data changes or full application acceptance
rerun. This continuation is uncommitted/unpushed on
`feature/workspace-frontend-refinement`, after committed `9b6a8b2`.

## Source delivery on Git Flow feature branch - 2026-10-27

The owner requested a feature branch based on the verified remote develop tip
and implementation-scoped commits. After `git fetch origin --prune`, local
`develop` and `origin/develop` both resolved to
`9978c7a7e3085bbeb3e5d978129594065342252c` (zero commits ahead/behind).
Created `feature/workspace-frontend-refinement` directly from that tip, preserving
the working implementation and leaving `develop` unchanged.

| Commit | Scope |
| --- | --- |
| `a19c0cf` | Frontend refinement and ISO quality skills, provenance and agent routing |
| `2a8cfbb` | Role navigation, responsive workspace/account navbar and browser fixtures |
| `0c5b9e2` | Catalog presentation, scoped tokens and accessible control corrections |
| `df727cb` | Startup layout stability and opt-in authenticated mobile performance lab |

The containing documentation commit records this delivery and its remaining
acceptance limits. Earlier uncommitted statements below describe historical
checkpoints; the implementation is now committed on this feature branch.
TypeScript and 235 unit/HTTP tests pass again (one skip). All source/build hashes
in the successful final five-run performance report still match the committed
implementation, preserving its documented build/PostgreSQL/Chromium evidence.
No new runtime source change required repeating those integration runs.
Manual/device/field-performance acceptance remains open. No push, merge,
deployment or real account/database mutation is included in this delivery.

## Authenticated catalog performance checkpoint - 2026-10-27

Added an opt-in five-run mobile lab through the disposable workspace harness
(`TINGO_CATALOG_PERFORMANCE=1`). Measured navbar/session and overview-message
shifts, then reserved their layout space. CLS fell from 0.24318 to 0.06248 in all
five samples; final workspace LCP is 1460-1476ms and maximum observed Event Timing
is 40-48ms under 360x800, 1.6Mbps/750kbps, 150ms latency and 4x CPU slowdown.
This is lab evidence, not field INP or target-host/device acceptance.

TypeScript, connected build, 235 unit/HTTP tests (one skip), five final measurements
and the complete PostgreSQL/Chromium workspace harness pass. Final measured
source/build hashes match; the 360px catalog screenshot was inspected.
See [commands, samples and limits](../../features/FEAT-002-content-review/records/content-http-ui.md#catalog-performance-continuation---2026-10-27).
CAT-ACCEPT-05 is now partial with reproducible lab evidence; CAT-ACCEPT-01/02/03
remain open for managed authentication and manual/device acceptance. Preserve
managed accounts/data. No dependencies, commit, push, deployment or full application
acceptance rerun. Earlier checkpoints retain their original dated scope.

## Accessibility correction checkpoint - 2026-10-27

Corrected two measured defects: shared control borders now provide 3.921:1
against white, and the keyboard bypass link paints above the sticky navbar.
The bypass regression failed before correction and passes afterward; five
rendered catalog controls pass border/text contrast assertions. Targeted search
keyboard focus passes forced-colors/reduced-motion emulation. The refreshed
360px administrator screenshot was inspected.

TypeScript, 235 unit/HTTP tests (one skip), connected build and the complete
disposable PostgreSQL/Chromium workspace harness pass after correction.
See [findings and evidence](../../features/FEAT-002-content-review/records/content-http-ui.md#accessibility-corrections---2026-10-27).
CAT-ACCEPT-02/03 remain partial for exhaustive states, screen readers, native zoom
and actual devices/engines; CAT-ACCEPT-01/05 remain open. Preserve managed accounts
and data. Work remains uncommitted/unpushed, with no deployment or full application
acceptance rerun. Earlier checkpoints retain their dated scope.

## Catalog token checkpoint - 2026-10-27

Completed CAT-ACCEPT-04 / T07 locally: catalog spacing, typography and repeated
control dimensions now use scoped tokens with existing workspace spacing reuse.
TypeScript, 235 unit/HTTP tests (one skip), connected build and the disposable
PostgreSQL/Chromium workspace harness pass. A synthetic computed-style probe
found no differences on 73 elements at eight widths from 320 to 1440px; the
refreshed 360px administrator screenshot was inspected.
See [catalog continuation evidence](../../features/FEAT-002-content-review/records/content-http-ui.md#token-consolidation-continuation---2026-10-27).

Next: CAT-ACCEPT-01/02/03 require managed authenticated, assistive-technology and
native/device acceptance; CAT-ACCEPT-05 requires representative measured Web
Vitals. Preserve existing accounts/data and do not run fixture resets on the
managed server. This increment remains uncommitted/unpushed, with no deployment
or full application acceptance rerun. Earlier checkpoints retain dated limits.

## Current frontend checkpoint - 2026-10-27

Catalog content presentation, accessible action names, search feedback, list
scrolling, state badges and time-zone assistance are implemented in the working
tree. API contracts, domain/publication rules, date conversion and migrations
were not changed. This checkpoint is uncommitted/unpushed and is separate from
the earlier erasure delivery recorded below.

See the [T00-T08 task traceability and acceptance backlog](../../features/FEAT-002-content-review/records/content-http-ui.md#task-traceability)
for completed work, partial tasks, source/test links and evidence limits.
T00, T07 and T08 remain partial. TypeScript/build passed; unit/HTTP results were
235 passes and one skip; the disposable PostgreSQL/Chromium workspace harness
passed. No full application acceptance rerun or deployment is claimed.



Earlier checkpoints (2026-10-23 to 2026-10-26: erasure, backups, S3 transport, runtime storage, PWA and accounts) are archived in [implementation-status-2026-10-23-to-26.md](../archive/implementation-status-2026-10-23-to-26.md).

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

> Counts and migration totals in this section date from 2026-10-23 and 2026-10-24. The latest verified results (for example `npm test`, 244 passing on 2026-10-29) are in the [live handoff](session-handoff.md).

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

See the [HTTP identity runbook](../../features/FEAT-004-identity-login/records/http-identity.md),
[connected runtime](../03-design/catalog/connected-server.md),
[modular review](../archive/quality/modular-organization-review.md) and
[baseline corrections](../archive/quality/baseline-remediation.md) for boundaries and evidence.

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
[validation](validation.md) and the identity runbook.

Ignored `.cache/` logs are local evidence, not published CI artifacts. Cookie
assertions for auth use a manual Node cookie jar; browser-native secure-cookie
acceptance is still pending. No production readiness claim follows from these
local results.

## Remaining work and continuation order

| Priority | Pending work | Completion evidence needed |
| --- | --- | --- |
| Delivered locally | Login and mandatory/voluntary password-change UI | [UI and native-cookie fixture evidence](../../features/FEAT-004-identity-login/records/login-ui.md); real HTTPS/ingress and cross-browser acceptance remain separate |
| Delivered locally | Protected administrator account management HTTP/UI | [Account workflow](../../features/FEAT-005-accounts/records/account-http-ui.md) and [implemented account lists/search](../../features/FEAT-013-management-directories/records/management-lists-search.md) |
| Delivered locally | Protected ownership proposal/review HTTP/UI | [Ownership workflow](../../features/FEAT-001-ownership/records/ownership-http-ui.md) and [implemented lists/candidate search](../../features/FEAT-013-management-directories/records/management-lists-search.md) |
| Delivered locally | Full-page role entry/navigation and protected catalog content HTTP/UI | [Access pages](../03-design/identity/access-pages.md) and [content workflow](../../features/FEAT-002-content-review/records/content-http-ui.md) |
| Delivered locally | Private image upload/processing and administrator rights review | [Media workflow and PostgreSQL/browser evidence](../../features/FEAT-011-media-upload/records/media-upload-http-ui.md); production resource/operational gates remain |
| Delivered locally | Owner public-page lookup | [Assigned businesses and PostgreSQL/browser evidence](../../features/FEAT-001-ownership/records/owner-business-http-ui.md); current authorization, pagination, bilingual links and empty/retry states |
| Delivered locally | Scoped owner price-status reports and staff inbox | [HTTP/UI and PostgreSQL/browser evidence](../../features/FEAT-010-price-reports/records/price-reports-http-ui.md); no public activation/date refresh |
| Delivered locally | Administrator catalog summaries and aggregate metrics | [Defined UTC ranges, privacy/allowlist, honest history and independent outage behavior](../../features/FEAT-012-admin-dashboard/records/dashboard-http-ui.md), verified in disposable PostgreSQL/Chromium |
| Delivered locally | Removal metadata status, independent manifest export and restore gate | [Prerequisite runbook and disposable SQL/runtime evidence](runbooks/removal-manifest-runbook.md) |
| Delivered locally | Reviewed whole-place removal, leased physical cleanup and offline replay | [Operational contract and actual older-dump verification](runbooks/removal-execution-runbook.md); shared/partial scopes require additional review |
| Deployment prerequisite | Trusted proxy/peer extraction, HTTPS and native browser cookie behavior | Explicit ingress trust configuration and end-to-end browser validation |
| Release gates | Production Node/native packaging/configuration, resource caps, backup/restore and removal handling, accessibility/device/performance acceptance | Environment-specific implementation and documented acceptance evidence |

Auth remains disabled by default; the default enabled path supports direct Node
connections and rejects forwarded identity. The optional checked middleware
transport is described above and requires separate deployed-topology acceptance.
Real provisioning,
migration and deployment require their own concrete environment work; this
source push does not perform them.
