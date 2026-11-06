# Session handoff — updated 2026-10-29

## Where things stand

- The workspace translations (es/en) were merged into `develop` through PRs #57 and #58 (`fa0e93a`); the section below records the verification and its limits.
- The Windows `EPERM` rename failure in `removal-execution` (`tools/database/backup.mjs`) also occurs on `f0427c8`, before the translations; the other 13 database cases pass.
- Not run in the latest checkpoint: the `local-development` browser script and the container suites; `test:application` stops at `database-removal-recovery` only through that `EPERM`.
- Earlier checkpoints, including erasure, backups, PWA and the shapefile source record, are in the [handoff archive](../archive/session-handoff-2026-10-18-to-27.md).

## Continue here: workspace translations (es/en) - 2026-10-29

Branch `feature/workspace-i18n` (commits `982f0b0`, `cf7c435`, `321f285`, `da3a55c`, pushed to
`origin`, no PR/merge yet) translates the whole private workspace through key/value dictionaries:
`src/i18n/workspace-es.json` / `workspace-en.json` (655 keys), typed translator, preference
`tingo.workspace.locale` (Spanish default, independent of the public `tingo.locale`) and selector in
Settings > General for all roles. How to add keys and what stays untranslated:
[workspace translations](../03-design/frontend/workspace/workspace-i18n.md). Existing browser scripts pin
English through `use_english_workspace` (`tests/browser/browser_controls.py`).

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
(`tools/database/backup.mjs`); this change touches no backup code, but the failure was not
reproduced on the base branch, so it is unconfirmed whether it is purely environmental. The
shared-resource cases then failed as a cascade; they passed in an earlier run of the same session.

Not run: `local-development` and `trusted-ingress` browser scripts (only pinned to English),
`test:application` and container suites. Language is changed from Settings; leaving a task for
Settings keeps its existing unsaved-change confirmation. Untranslated data and browser/server text
are listed in the [workspace translations guide](../03-design/frontend/workspace/workspace-i18n.md).

Follow-up verification, 2026-10-29: PRs #57 and #58 merged the translations into `develop`
(`fa0e93a`). `removal-execution` fails with the same Windows `EPERM` rename on `f0427c8`
(before the translations), so it predates this work; the other 13 cases pass. The access-fixture
scripts (`workspace-language`, `access-entry`, `account-management`, `workspace-layout`,
`ownership-management`) pass. `test:ingress` had a translation regression (the SSR login now
renders Spanish; `trusted-ingress.test.mjs` expected `Sign in`), fixed on
`fix/ingress-test-spanish-login` and passing 4/4. `test:application` passes every stage up to
`database-workspace-browser` and fails at `database-removal-recovery` only through that `EPERM`.
Still not run: `local-development` browser script and the container suites.

Superseded pending list (kept for the unrun items):
1. ~~Open the PR~~ merged as #57/#58.
2. Rerun `npm run test:integration:database`; check `removal-execution` on `develop` to settle
   whether the Windows `EPERM` rename failure predates this branch. Run `npm run build:server`
   first (the harness uses `.cache/connected-dist`).
3. Run `local-development`, `trusted-ingress` (`npm run test:ingress`, then `npm run build:server`),
   `npm run test:application` and the container suites, none of which were run.
4. Fixture browser scripts: start the access fixture
   (`node scripts/astro.mjs dev --root tests/browser/fixtures/access-site --host 127.0.0.1 --port 4358`),
   then `python tests/browser/workspace-language-browser.py` and the other scripts in the fixture README.

Open ideas, not implemented: offer the selector also in the account menu or on the login page; sync
the language across tabs with a `storage` event; the selector lives only in Settings > General, so
changing language from inside a task means leaving it through its unsaved-change confirmation.
Still open from before: screen-reader and native-zoom acceptance, other browser engines, devices.

## Previous: workspace shell delivered - 2026-10-29

State: `develop` includes PR #55 (workspace shell) and PR #56 (focus-ring contrast and
screen titles), at `f0427c8`. Both feature branches are merged and deleted, locally and
on `origin`. Start the next increment from synchronized `develop` on a new branch.

Delivered: 64px navbar with an avatar menu (role, Sign out); 230px grouped sidebar
(Workspace, Management) with Settings (General, Account, Security) anchored at the
bottom; mobile overlay drawer with focus management and `inert` page content; thin
green focus ring (none on script-focused headings); task screens named Accounts and
Places with **Back to overview** buttons and one visible title. A desktop
collapse control was tried and removed. Evidence and commands:
[workspace shell, focus ring, contrast and titles](../../features/FEAT-002-content-review/records/content-http-ui.md#workspace-navigation-refinement---2026-10-29).

Next (owner-guided, step by step): review the remaining workspace screens the same way
(baseline screenshots at 375 and 1440, failing assertion, minimal change, evidence):
catalog/Places lists and editing, Business assignments, Accounts after unlock, Images &
rights, Reports, owner and operator variants (not captured individually), and the Settings
and password-change views on mobile.

Running browser checks:
- Start the fixture yourself and request `/login/` and `/workspace/` once before a
  script; `with_server.py` accepts the port before it serves, causing intermittent
  `ERR_CONNECTION_REFUSED` and an `ownership-management` `aria-busy` timeout (also on
  `develop`; passes warm). A readiness wait in `skills/06-webapp-testing` is a
  separate tooling improvement.
- After `npm run test:ingress`, run `npm run build:server` (not `npm run build`) to
  restore the default connected build before the PostgreSQL harness.
- Windows: a PowerShell process-kill command exits 255 and aborts chained commands.

Open: forced-colors rendering, other engines, screen readers, native zoom and devices
(CAT-ACCEPT-01/02/03/05 stay open); managed authentication acceptance; field
performance. Not run for the shell: `test:application` and container suites.
Earlier sections retain their dated scope.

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

## Catalog token continuation - 2026-10-27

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

## Continue here: catalog frontend refinement - 2026-10-27

The latest frontend work is uncommitted in the shared working tree. Preserve
pre-existing unrelated changes; do not stage or revert the entire tree.
The owning [task traceability and remaining acceptance](../../features/FEAT-002-content-review/records/content-http-ui.md#task-traceability)
records T00-T08, executed commands, source/tests and local screenshot locations.

Implemented: record-specific action names, grouped rows, explicit button
hierarchy, responsive page-scrolling lists, search/empty feedback, state badges
and browser-zone help. Existing editorial behavior passed the disposable
PostgreSQL/Chromium regressions, including draft withdrawal/removal, cancelled
navigation and UTC/Bogota snapshot preservation.

Next: close CAT-ACCEPT-01 through CAT-ACCEPT-03 with authorized authenticated
acceptance and accessibility/device evidence; then address the remaining token
and measured-performance work. Port 4321 has no accepted test session from this
run. Do not reset accounts, run fixture mutations against its database or treat
synthetic screenshots as production acceptance. T00/T07/T08 remain partial.
No commit, push, full application acceptance rerun or deployment was performed.
Earlier sections below are historical checkpoints with their original limits.



## Earlier checkpoints

Sections from 2026-10-18 to 2026-10-27 (erasure series, backup/storage/TLS/PWA operations, account directories, public server, identity, requirements closure and the first discovery increments) are archived in [session-handoff-2026-10-18-to-27.md](../archive/session-handoff-2026-10-18-to-27.md).
