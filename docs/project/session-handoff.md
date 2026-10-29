# Session handoff — updated 2026-10-29

## Continue here: workspace translations (es/en) - 2026-10-29

Branch `feature/workspace-i18n` (commits `982f0b0`, `cf7c435`, `321f285`, `da3a55c`, pushed to
`origin`, no PR/merge yet) translates the whole private workspace through key/value dictionaries:
`src/i18n/workspace-es.json` / `workspace-en.json` (655 keys), typed translator, preference
`tingo.workspace.locale` (Spanish default, independent of the public `tingo.locale`) and selector in
Settings > General for all roles. How to add keys and what stays untranslated:
[workspace translations](../frontend/workspace/workspace-i18n.md). Existing browser scripts pin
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
are listed in the [workspace translations guide](../frontend/workspace/workspace-i18n.md).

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
[workspace shell, focus ring, contrast and titles](../data-platform/catalog/content-http-ui.md#workspace-navigation-refinement---2026-10-29).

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
screenshots were inspected. See the [scope and evidence](../data-platform/catalog/content-http-ui.md#keyboard-focus-continuation---2026-10-28).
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
See [commands, samples and limits](../data-platform/catalog/content-http-ui.md#catalog-performance-continuation---2026-10-27).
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
See [findings and evidence](../data-platform/catalog/content-http-ui.md#accessibility-corrections---2026-10-27).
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
See [catalog continuation evidence](../data-platform/catalog/content-http-ui.md#token-consolidation-continuation---2026-10-27).

Next: CAT-ACCEPT-01/02/03 require managed authenticated, assistive-technology and
native/device acceptance; CAT-ACCEPT-05 requires representative measured Web
Vitals. Preserve existing accounts/data and do not run fixture resets on the
managed server. This increment remains uncommitted/unpushed, with no deployment
or full application acceptance rerun. Earlier checkpoints retain dated limits.

## Continue here: catalog frontend refinement - 2026-10-27

The latest frontend work is uncommitted in the shared working tree. Preserve
pre-existing unrelated changes; do not stage or revert the entire tree.
The owning [task traceability and remaining acceptance](../data-platform/catalog/content-http-ui.md#task-traceability)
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


## Current local delivery: partial and literal erasure committed

At the owner's request, saved the implementation, five additive migrations,
tests and operating contracts in `5a14772`
(`feat(catalog): add reviewed partial and literal erasure`) on
`feature/partial-catalog-erasure`. The containing documentation commit records
this delivery and the preceding implementation checkpoints. No push, merge or
deployment was requested or performed. Earlier uncommitted statements below are
historical; continue from this delivery entry point after checking Git status.

Before committing, verified all 340 input hashes still match the successful
twelve-stage application report at `2026-10-26T00:22:25.370Z`: 154 unit/81 HTTP
passes, one POSIX skip and fourteen actual removal/recovery cases. Broad SQL
evidence remains passed at `2026-10-26T00:18:28.354695+00:00`; twenty-three migration
checksums/snapshot agree. Every staged implementation file matched its reviewed
working copy after line-ending normalization, and whitespace checks passed.
No source change required another full application run. Reports stay ignored in
`.cache/`; rerun relevant checks after changes or if local evidence is unavailable.

PLATFORM-FR-021 remains partial for nontext/standalone-resource/category metadata,
unlinked notes and external copies. Keep native device/PWA, accessibility,
measured performance, editorial and operational acceptance open. Preserve the
managed PostgreSQL volume and `.cache/local-development/`; no real erasure,
managed-local migration, AWS operation or dependency download occurred.

## Current entry point: reviewed snapshot-path literal erasure

Continued owner-authorized work on `feature/partial-catalog-erasure`, preserving
the preceding uncommitted increments. Migration twenty-three adds `literal:/path`
for one place and explicit `literal-group:/path` for dataset place snapshots. A
bounded source-revision path selects text without command-line values; literal
case-sensitive substring matching covers embedded/cross-field copies. Every
affected current head must belong to the approved clean replacement/withdrawal
group. Place public-ID matches refuse the plan pending separately reviewed
whole-place coverage. See the [literal contract](../data-platform/catalog/literal-removal.md).

Matching immutable snapshots and related notes are erased in full. Each affected
place receives independent opaque scope/known-retained-revision markers, so even
an unknown older draft in a group's second place keeps recovery closed. Text,
hashes and field values never enter the ledger. Single-place mode preserves
another place's copies; group mode preserves nonmatching case and unrelated data.
Nontext JSON sources, standalone resource/category metadata, unlinked notes and
external copies still require separately reviewed coverage; this is not a
future-value blacklist or arbitrary SQL/filesystem search. PLATFORM-FR-021 stays partial.

Focused type/artifact/selector checks and both final literal recovery cases pass.
They cover embedded metacharacter text moved to another field, an incomplete
approved group, public-ID collisions, missing/nontext/container paths, SQL/CLI path
validation parity, private helper denial and before/after dump replay. The group
case tests the second affected place's unknown-draft fence before any later
whole-place operation. All twenty-two prior migration entries remain unchanged.

Final `npm.cmd run test:application` passes all twelve stages at
`2026-10-26T00:22:25.370Z`: 154 unit/81 HTTP passes, one POSIX-only skip, native
media/build/public-browser/actual administrator workflows and all fourteen
disposable removal/recovery cases. All 340 recorded input hashes match the final
sources. Broad SQL verification passes at `2026-10-26T00:18:28.354695+00:00`:
96 SQL cases, two storage races, eight migration lifecycle, 16 role, 12 identity,
12 account, 17 ownership, 18 content, seven public and 24 HTTP cases. Twenty-three
migration checksums/snapshot and eight artifact tests agree; Markdown reference
and whitespace checks pass. All owned disposable containers/stores are removed.
Reports in `.cache/` remain ignored workstation evidence; rerun relevant checks
after source changes or if unavailable. No validator was weakened.

Changes remain uncommitted and unpushed on the same feature. No real erasure,
managed-local migration, dependency download, AWS operation or deployment occurred.
Preserve the managed PostgreSQL volume and `.cache/local-development/`. Review
standalone/nontext/unlinked-note coverage before further erasure extension. Keep
native device/PWA, accessibility, measured performance, editorial and operational
gates open in the [readiness matrix](../quality/application-readiness.md).
Earlier entries below retain their dated scope and do not supersede this entry point.

## Current entry point: reviewed source-menu erasure

Continued owner-authorized work on `feature/partial-catalog-erasure`, preserving
the preceding uncommitted increments. Migration twenty-two adds `menu`, selected
from an opaque place revision: source section/dish/child-quote identities and
section/dish names/features cover reused identities and exact menu-field text
copies across locales within the same place. A normal administrator-approved clean
replacement must pass publication rules, including a complete menu for a retained
restaurant, or the place must have a reviewed withdrawal. See the
[menu contract](../data-platform/catalog/menu-removal.md).

Matching immutable snapshots and related notes are erased in full. The clean
approved replacement, unrelated menu/place data, public place IDs, independent
resources and view totals survive. Existing opaque scope/retained-revision
metadata and unknown-draft restore fences apply unchanged. No menu text/hash is
retained in the independent ledger; copied numeric bounds and generic quote
audience/note text require their own reviewed scope. This is not a future-value
blacklist. Arbitrary paths and unrelated literal copies keep PLATFORM-FR-021 partial.

Focused type/artifact/selector checks pass. The final menu case passes with an old dish moved
to another item type, a child quote moved outside the menu, cross-field/locale
text copying and empty-restaurant submission denial. Empty source, privileged
helper access, old-dump replay, unrelated-menu survival and composed whole-place
removal are covered. All twenty-one prior migration entries remain unchanged.

Final `npm.cmd run test:application` passes all twelve stages at
`2026-10-25T23:43:47.702Z`: 153 unit/81 HTTP passes, one POSIX-only skip, native
media/build/public-browser/actual administrator workflows and all twelve
disposable removal/recovery cases. All 339 recorded input hashes match the final
sources. Broad SQL verification passes at `2026-10-25T23:39:20.065614+00:00`:
96 SQL cases, two storage races, eight migration lifecycle, 16 role, 12 identity,
12 account, 17 ownership, 18 content, seven public and 24 HTTP cases. Twenty-two
migration checksums/snapshot and eight artifact tests agree; Markdown reference
and whitespace checks pass. All owned disposable containers/stores are removed.
Reports in `.cache/` remain ignored workstation evidence; rerun relevant checks
after source changes or when that evidence is unavailable. No validator was weakened.

Work remains uncommitted and unpushed on the same feature. No real erasure,
managed-local migration, dependency download, AWS operation or deployment occurred.
Preserve the managed PostgreSQL volume and `.cache/local-development/`. Define
reviewed target/replacement/restore coverage before any arbitrary-path/literal-copy
extension. Keep native device/PWA, accessibility, measured performance, editorial
and operational gates open in the [readiness matrix](../quality/application-readiness.md).
Earlier entries below retain their dated scope and do not supersede this entry point.

## Current entry point: reviewed numeric-price erasure

Continued owner-authorized work on `feature/partial-catalog-erasure`, preserving
the preceding uncommitted scalar/category/contact increments. Migration twenty-one
adds `prices.PEN` and `prices.USD` from an opaque source place revision. Selected
numeric bounds are grouped by charging unit; copies in the same place/currency/unit
match despite quote/item aliases, audience/order changes or movement between
minimum and maximum. Clean approved replacements, other currencies/units and
other places survive. See the [price contract](../data-platform/catalog/price-removal.md).

The existing full-snapshot erase policy and independent opaque scope/retained
revision markers apply unchanged. No amount, quote text, currency/unit tuple or
value hash enters the ledger. Unknown older drafts keep recovery closed; a later
whole-place removal still composes. This is not a newly typed future-value
blacklist. Menu structures, arbitrary paths and unrelated literal copies remain
open under PLATFORM-FR-021.

Focused verification passes: TypeScript, twenty-one migration checksums/snapshot,
eight artifact tests, selector policy and all eleven actual disposable
erasure/recovery fixtures. PEN/USD cases include exact/range/zero amounts, decimal
scale equivalence, changed quote/item IDs/audience/order, moved range bounds,
empty numeric source denial, retained currency/unit/place copies and standalone
unknown-draft refusal before later whole-place erasure. All previous twenty
migration entries remain unchanged.

Final `npm.cmd run test:application` passes all twelve stages at
`2026-10-25T23:28:09.650Z`: 153 unit/81 HTTP passes, one POSIX-only skip, native
media/build/public-browser/actual administrator workflows and all eleven
disposable removal/recovery fixtures. All 338 recorded input hashes match the
final sources. The broad SQL run passes at
`2026-10-25T23:23:56.583153+00:00`: 96 SQL cases, two storage races, eight migration
lifecycle, 16 role, 12 identity, 12 account, 17 ownership, 18 content, seven public
and 24 HTTP cases. Twenty-one checksums/snapshot and eight artifact tests agree;
Markdown references and whitespace checks pass. All owned disposable fixture
containers/stores are removed. Reports in `.cache/` remain ignored workstation
evidence; rerun relevant verification after source changes or if unavailable.
No validator was weakened.

All changes remain uncommitted and unpushed on the same feature. No real erasure,
managed-local migration, dependency download, AWS operation or deployment occurred.
Preserve the managed PostgreSQL volume and `.cache/local-development/`. Continue
with reviewed menu scope; keep native device/PWA, accessibility, measured current
performance, editorial and operational gates in the
[readiness matrix](../quality/application-readiness.md). Earlier entries below
retain their dated verification scope and do not supersede this entry point.

## Current entry point: reviewed contact-number erasure

Continued owner-authorized work on `feature/partial-catalog-erasure`, preserving
the uncommitted scalar/category increment below. Migration twenty adds
`contacts.phone` and `contacts.whatsapp`: an opaque source revision selects all
numbers in its chosen channel, and SQL covers their appearances in either channel
of that same place. Renamed contact IDs, reordered entries or switching channel
cannot hide a selected number. The approved replacement must remove every selected
number or withdraw the place. See the [contact contract](../data-platform/catalog/contact-removal.md).

The existing whole-snapshot erase policy, independent opaque scope/retained-revision
markers, cleanup and restore gates apply unchanged. Numbers and hashes are not
retained in the ledger. A number in another place, unrelated free text or a newly
typed future revision remains a separate reviewed scope; this is not a blacklist.
Numeric prices, menus, arbitrary paths and unrelated literal copies remain open.

Focused verification passes: TypeScript, twenty migration checksums/review snapshot,
eight artifact tests, selector tests and all nine actual disposable erasure/recovery
fixtures. Phone and WhatsApp cases cover partial-overlap rejection after ID/order/
channel changes, empty source channel, erased private copies, unrelated contact
survival, dumps before/after replacement, standalone unknown-draft refusal and
later whole-place composition. All previous nineteen migration entries are
preserved, including the earlier uncommitted nineteenth migration.

Final `npm.cmd run test:application` passes all twelve stages at
`2026-10-25T23:14:18.327Z`: 153 unit and 81 HTTP passes, one POSIX-only skip,
native media/build/public-browser/actual administrator workflows and all nine
disposable removal/recovery fixtures. All 337 recorded input hashes match the
final sources. The final broad SQL run passes at
`2026-10-25T23:10:05.201224+00:00`: 96 SQL cases, two storage races, eight migration
lifecycle, 16 role, 12 identity, 12 account, 17 ownership, 18 content, seven public
and 24 HTTP cases. Its disposable container and all recovery fixture stores are
removed. Current reports stay in ignored `.cache/`; rerun relevant checks after
source changes or when workstation evidence is unavailable. Markdown reference
and whitespace checks pass. No validator was weakened.

Changes remain uncommitted/unpushed on the existing feature. No managed local
database migration, real erasure, dependency download, AWS operation or deployment
was performed. Preserve the managed PostgreSQL volume and `.cache/local-development/`.
Continue functional closure with prices/menu scope definition; retain native
device/PWA, accessibility, measured performance, editorial and operational gates
in the [readiness matrix](../quality/application-readiness.md). Earlier entries
below are historical verification/integration checkpoints.

## Current entry point: bounded scalar/category erasure implementation

Working on owner-requested `feature/partial-catalog-erasure`, created from clean,
synchronized `develop` at `a33f0a6` after PRs #48 and #49 merged. The owner then
authorized continuing the pending implementation. Changes are uncommitted and
the new branch has not been pushed; older integration checkpoints below remain
historical.

Migration nineteen extends offline reviewed removal to exact address/localized
text values selected from an opaque source revision, and grouped category
retirement. Matching historical/draft snapshots are erased in full; clean current
replacements and unrelated resources survive. Independent scalar scope/retained
revision markers keep recovery closed for unknown older draft identities, without
retaining values or hashes. See the [selector contract](../data-platform/catalog/scalar-category-removal.md).

Final `npm.cmd run test:application` passes all twelve stages at
`2026-10-25T23:02:16.000Z`: 153 unit passes, 81 HTTP passes, one POSIX-only skip,
native media/build/public-browser/actual administrator workflows and seven
disposable dump/restore cases. Those cases include unknown older draft coverage
refusal before any later whole-place removal, and composed whole-place replay.
All 336 recorded input hashes match the final working sources. Nineteen migration
checksums/snapshot and eight artifact cases pass; the previous eighteen entries
remain unchanged. All 475 checked local Markdown references resolve and whitespace
checks pass.

The final broad SQL run passes at `2026-10-25T22:54:50.241089+00:00`: 96 SQL cases,
two storage races, eight migration lifecycle, 16 role, 12 identity, 12 account,
17 ownership, 18 content, seven public and 24 HTTP cases. All owned disposable
containers/files are removed. Reports under `.cache/` remain ignored workstation
evidence. The first fixture expansion accidentally touched an unrelated test's
setup; that was corrected before passing recovery runs. A later acceptance run
passed every stage but correctly rejected changed input identity while the new
unknown-draft test was isolated from the whole-place gate. The final run above
used frozen inputs and passed both stages and identity; no validator was weakened.

Continue application closure before infrastructure. PLATFORM-FR-021 remains
partial for contacts, numeric prices, menus, arbitrary field paths and unrelated
literal copies. Native device/PWA, accessibility, measured connected performance,
editorial evidence and operational recovery/deployment gates remain open. Preserve
the managed PostgreSQL volume and `.cache/local-development/`; no managed local
migration, real erasure, AWS operation, commit/push or deployment was performed.

## Current entry point: shared-resource erasure merged into develop

Origin verification confirms PR #48 merged `feature/shared-resource-erasure`
through `ce38d18` into `develop` at `48560ab`. The published implementation is
`8b9ea54`, delivery notes are `379c6e3`, and GitFlow publication notes are
`ce38d18`. The original pre-transfer commits `6901d04` and `2183d4d` remain
historical references; the new feature's implementation tree matched them exactly.
This documentation follow-up uses `docs/shared-resource-handoff` from that updated
develop. Earlier instructions to continue on the merged feature are historical.

Resume with these steps:

1. Check Git status, fetch origin, read `AGENTS.md`, the
   [repository guide](../contributing/repository-structure.md) and
   [readiness matrix](../quality/application-readiness.md). Preserve user work.
   After this documentation follow-up is integrated, create the next feature
   from synchronized `develop`; do not continue implementation on merged branches.
2. Continue application closure before infrastructure. Shared media/source/business
   erasure is delivered. PLATFORM-FR-021 remains partial for scalar fields,
   categories and unrelated literal copies. Define their reviewed target,
   replacement and restore coverage before implementing another removal scope;
   use the [current removal contract](../data-platform/catalog/removal-execution-runbook.md).
3. Keep native-device/PWA, accessibility, measured current connected performance,
   photo rights and current price/address/arrival evidence open. Independent
   encrypted current-ledger custody, actual S3/IAM acceptance, scheduling/alerts
   and destination recovery/deployment checks remain operational follow-ups.
4. Existing evidence: the final 12-stage application run passed at
   `2026-10-25T10:09:02.067Z`, with 150 unit and 81 HTTP passes, one POSIX-only skip,
   four actual erasure/recovery cases and 333 recorded input hashes. The broad
   SQL run passed at `2026-10-25T10:06:00.067269+00:00`. Reports in `.cache/` are
   ignored workstation evidence; rerun relevant checks after source changes or
   if those reports are unavailable. `npm.cmd run test:application` requires the
   installed dependencies, Python Playwright/Chromium, Docker and cached images.
5. Preserve the managed PostgreSQL volume and `.cache/local-development/`.
   Start locally with `npm.cmd start`; credentials stay only in the private
   generated file. The local administrator workspace visual review remains open.

PR #48 is source integration, not production acceptance. No real erasure,
managed local database migration, AWS provisioning or deployment was performed
by this implementation/delivery work. The sections below are dated checkpoints
and do not supersede this entry point.

## GitFlow publication entry point

Continue on `feature/shared-resource-erasure`, created from updated `origin/develop`
at `3565b24`. PR #47 already merged the previous storage branch. The two new
local commits were replayed as `8b9ea54` (implementation) and `379c6e3` (delivery
notes), with a byte-identical Git tree to `2183d4d` before this documentation
follow-up. The owner requested normal publication of this new feature branch.
Its integration target is `develop`; no merge or deployment is included.
Earlier branch names and local-only delivery statements below are historical.

## Latest local delivery: reviewed shared-resource erasure

Continued application work on `feature/durable-storage-operations` from `a342103`.
At the owner's request, committed the complete implementation, tests and operating
contract locally as `6901d04` (`feat(catalog): add reviewed shared-resource erasure`).
The containing documentation commit records delivery and continuation priorities.
Migration eighteen adds offline shared `media`, `source` and `business` removal
after an administrator approves a grouped replacement/withdrawal for every
affected place. SQL derives exact historical/draft coverage; clean replacements,
public IDs, unrelated resources and place metrics survive. Exported independent
intent still precedes erasure and leased cleanup. Later whole-place erasure can
cover prior redacted envelopes without overwriting their irreversible markers.
See the [updated operating contract](../data-platform/catalog/removal-execution-runbook.md).

The extended disposable recovery suite has four passing cases: original whole-place
recovery plus each shared resource kind, with actual dumps before/after replacement,
private-history/note absence (including a reviewed withdrawn head), reference resurrection denial, retained publications/
files, metric conservation, alias/incomplete review refusal and composed whole-place
replay. The final full 12-stage application run passed at `2026-10-25T10:09:02.067Z`:
150 unit and 81 HTTP passes, one POSIX-only skip, native/build/public-browser and
real workspace/recovery checks. All 333 recorded input hashes still match.
The broad SQL suite also
passes after updating old migration-count assertions and synthetic failure versions
for eighteen migrations. Its prior failures were test bookkeeping, not waived
validators. The final SQL run passed at `2026-10-25T10:06:00.067269+00:00`.
Final source-identity acceptance is recorded in the ignored local report.

This is local source delivery. No push, real data erasure, managed local database
migration, AWS operation or deployment occurred. Owned disposable containers and
private fixtures are removed; preserve the managed local database and private state.
The earlier clean/pushed checkpoint below is historical. PLATFORM-FR-021 remains
partial for generic scalar/category selectors and unrelated literal copies; define
their reviewed coverage/replacement contract before further extension. Native
device/accessibility/performance, editorial evidence and operational recovery
remain open in the [readiness matrix](../quality/application-readiness.md).

## Next-session entry point: implementation pushed and priorities preserved

The owner-authorized push published all implementation commits through `778ae84`
to `origin/feature/durable-storage-operations`. Local HEAD and that remote-tracking
branch were verified equal at `778ae847c51658198a7f2f115732b34f13f8ed74`, with a clean
working tree. This containing documentation follow-up records the pushed state.
Earlier local-only, uncommitted and no-push statements below are historical.
No pull request, merge, deployment or live AWS resource was created.

Resume in this order:

1. Read `AGENTS.md`, the [repository guide](../contributing/repository-structure.md)
   and the [application readiness matrix](../quality/application-readiness.md).
   Check actual Git status/branch/log before editing; preserve any new user work.
2. Continue application implementation before further infrastructure features.
   The next functional gap is reviewed shared/partial permanent erasure for
   PLATFORM-FR-021. Read the [current conservative removal boundary](../data-platform/catalog/removal-execution-runbook.md)
   and define target/replacement rules before extending it. Test retained/shared
   resources, private/history absence, cleanup and actual older-backup replay.
3. Keep native-device/PWA, accessibility, current connected performance and real
   photo/price/arrival evidence explicitly open. S3 CLI/account/IAM acceptance,
   independently encrypted current-ledger custody and scheduling/alerts remain
   operational follow-ups. Do not describe the system as fully accepted.
4. Use `npm.cmd run test:application` for the sequential unit/HTTP/native/build/
   public-browser/disposable PostgreSQL/recovery checks. Its last complete run
   passed all 12 stages, with 150 unit-directory passes, 81 HTTP passes and one
   POSIX-only skip; the broad SQL suite also passed as recorded below.
   Existing dependencies, Python Playwright/Chromium, Docker and cached test
   images are prerequisites. Reports under `.cache/` are ignored workstation
   evidence; if unavailable or source changes, rerun the relevant checks.
5. Preserve the managed local PostgreSQL volume and `.cache/local-development/`.
   Local startup uses `npm.cmd start`; see [local development](../contributing/local-development.md).
   Administrator credentials stay in the private generated file, never tracked
   documentation. Local admin workspace visual review remains open.

## Latest delivery: all pending implementation increments committed

At the owner's explicit request, saved all pending work on the existing
`feature/durable-storage-operations` branch:

| Commit | Delivered scope |
| --- | --- |
| `0a72ea1` | Retained version-pinned S3 upload/download, complete readback, scoped IAM template and contract tests |
| `e83b474` | Exact content review, public restaurant/hotel presentation, requirement coverage and sequential application acceptance |
| `ac61017` | All 18 repository skill headers standardized in English with Apache-2.0, author paultb and version 1.0; bodies preserved |
| Containing documentation commit | Current delivery state, verification evidence and next priorities |

The preceding cipher and delivery commits `394b5d9` and `4d75377` remain on this
branch. All 332 inputs in the successful 12-stage application acceptance report
still match before delivery; broad PostgreSQL verification also remains passed.
The 18 skill frontmatters parse as valid YAML and their instruction bodies match
the prior revision. Staged whitespace checks pass. Test reports, private runtime
state, credentials and synthetic fixture evidence remain ignored and outside Git.

These are local commits only; no push, merge, remote resource, production change
or deployment. Earlier uncommitted statements below describe historical
checkpoints. Continue with the functional priorities in the
[application readiness matrix](../quality/application-readiness.md), beginning
with reviewed shared/partial erasure and its unit/SQL/restore proof. Native
device/accessibility/performance, real editorial evidence and operational
recovery/deployment acceptance remain open.

## Latest priority: application closure before infrastructure continuation

The owner explicitly prioritizes functional implementation and unit/integration
verification before further AWS/deployment work. Use the new
[requirement-to-test matrix and ordered gaps](../quality/application-readiness.md)
as the current closure map. It reconciles later access/role decisions and marks
partial erasure, device/accessibility/performance and operational gates explicitly;
neither an implemented feature list nor a test count proves full acceptance.

Closed two concrete application gaps: administrator content review now renders
exact old/new scalar values against matching protected base versions, blocking
approval when stale/unavailable while retaining rejection and safe retry/close;
approved restaurant/hotel pages now show menu heading, featured dishes and known
room capacity. No migration or new HTTP mutation is added. Nine new unit/client
cases and real PostgreSQL/browser/JSON/no-JavaScript subtype checks cover them.

Added `test:unit`, `test:integration:http`, `test:integration:database` and
`test:application`. The combined runner hashes selected inputs, runs 12 stages
sequentially and writes private ignored logs/report. The complete permitted run
passes at `2026-10-25T07:40:10.808Z`: 150 unit-directory and 81 HTTP cases pass
(one POSIX skip), native processing, release/content, ten public browser suites,
actual role/catalog/media/owner/report/dashboard workflows and real dump/restore/
current-removal replay. Source hashes match before/after. The first restricted
run stopped at Docker access; overlapping-build and incomplete fixture attempts
were corrected before the full passing result. No validator was weakened.

The broader real PostgreSQL suite also passes: 96 SQL/two storage races, eight
migration lifecycle, 16 role, 12 identity, 12 account, 17 ownership, 18 content,
seven public and 24 private HTTP/throttle/account cases. Its disposable containers
are removed. All 332 recorded application input hashes still match, and changed
Markdown file references/whitespace pass. Ignored synthetic browser evidence is
retained; no real local catalog/account/media was modified.

Next application priority: explicitly scoped shared/partial permanent erasure
and its unit/SQL/restore proof, then native device/accessibility and current
connected performance acceptance. Real content rights/prices/arrival evidence
remains a publication gate. Off-host current-ledger/S3 activation and scheduling
remain operational work after the functional priorities. The earlier S3 work is
preserved unchanged. All new application/S3 changes remain uncommitted on the
existing branch, with `394b5d9` and `4d75377` still local-only. No commit/push,
production data mutation, dependency download, real erasure or deployment.

## Latest continuation: version-pinned off-host S3 transport

After the requested local commits `394b5d9` and `4d75377`, continued implementation
as authorized. The owner delegated destination choice; selected Amazon S3 Standard
with versioning, blocked public access and per-version GOVERNANCE retention.
Added an optional reviewed AWS CLI v2 adapter and `backup-transfer.mjs` upload/
download commands, checksummed conditional writes, exact version/owner checks,
full encrypted readback before a final versioned receipt, trusted-checkpoint
download and a scoped IAM policy template. See [operating contract](../deployment/off-host-backups.md).

TypeScript and default connected build pass; the Windows default suite discovers
223 tests (222 pass, one POSIX case skipped). All 37 Linux backup/retention/
encryption/S3 contract cases pass using the existing image with no network.
The fixture now runs suites sequentially to preserve its 64-PID/256-MiB limits;
the initial concurrent attempt could not start a child. Real subprocess tests
and an injected versioned S3 backend cover actual ciphertext round-trip recovery,
failure/retention/version/corruption and private diagnostics. No AWS CLI/package
was downloaded, remote service contacted or managed database changed.

The new S3 implementation remains uncommitted; the two earlier delivery commits
are local and have not been pushed. Owned fixtures are removed. Next: separately
encrypt/retain the current independent removal ledger; provision/review the actual
AWS CLI/profile/account/bucket and run live acceptance; then host scheduling,
alerts, deployed recovery and device/PWA checks. The admin workspace visual review
remains pending. No bucket/policy provisioning, paid resource, remote retention
activation, remote deletion or deployment occurred.

## Latest source delivery: encrypted backup increment committed locally

At the owner's request, saved encrypted export, verification, isolated recovery,
its Windows/Linux/PostgreSQL tests and operating contract in `394b5d9`. The
containing documentation commit records this delivery and preserves the prior
local application review notes. Existing executed verification remains recorded
below. No source push, merge or deployment was requested or performed.
The owner also authorized continued implementation on the existing branch.
Remote destination selection is pending; continue independent recovery and
operational work while clarifying transport/provider details.

## Latest continuation: encrypted backup export and isolated recovery

Continued implementation on the existing storage branch with owner authorization.
Added `tools/database/backup-encryption.mjs` for explicit offline export of a
verified UUID bundle, read-only encrypted verification and recovery into a new
empty private root. Streaming AES-256-GCM with HKDF package keys authenticates
receipt/identity/member order and all payloads. Only fully verified output is
published; failures preserve private incomplete attempts. The key stays in a
separate protected file; current independent removal history stays outside the
bundle. See [contract and recovery procedure](../deployment/encrypted-backups.md).

TypeScript passes; the default Windows suite discovers 212 tests (211 pass, one
POSIX case skipped). The restricted networkless Linux fixture passes all 26
backup/retention/encryption cases. Real disposable PostgreSQL dump/restore passes
through encryption/recovery before replaying newer independent removal history;
removed bytes remain absent and the survivor remains usable. Seventeen migration
checksums, eight database artifacts and the default connected build pass.
Docker Desktop was started for the fixtures; their owned containers/private
keys/media are removed. Ignored evidence/images remain. No packages were added.

Changes are uncommitted; the earlier local application-review handoff edits were
preserved. No source push, remote transfer/expiry, production backup, scheduler
activation, credential change or deployment occurred. Next: choose the actual
off-host destination and transport/retention contract; preserve independent
current-ledger/key recovery copies; validate host scheduling/alerts and deployed
recovery/device/PWA behavior. Admin workspace visual review remains pending.
Earlier clean/committed-only statements below describe the prior checkpoint.

## Local application review and next-session entry point

The connected application was started with `npm.cmd start` on
`feature/durable-storage-operations` at `c148e54`. Its local PostgreSQL database
and existing reference catalog were reused; startup reported `already_imported`
and did not reset data. The public map at `http://127.0.0.1:4321/` was open and
showed catalog places. Start the app in a later session with `npm.cmd start` and
follow [local development](../contributing/local-development.md) if Docker or
the server is no longer running. Preserve the local database volume and
`.cache/local-development/` state.

The admin entry points are `/login/` and `/workspace/`. The generated local
administrator credential file is
`.cache/local-development/default/administrator.txt`; its initial password
expires after 24 hours and requires a change at first sign-in. Never copy the
credential into tracked documentation. The workspace UI still needs a visual
review after signing in. Browser automation was unable to continue in the
previous session, so the admin screen was not confirmed there.

Repository state is clean on `feature/durable-storage-operations`, tracking
`origin/feature/durable-storage-operations` at `c148e54`. The branch contains
the private-storage, coordinated-backup and retention/expiry implementation
commits below; it was previously pushed. Resume feature work from the existing
branch after reviewing the current status and pending operational acceptance.

## Latest source delivery: storage and backup operations committed locally

At the owner's request, saved the implementation on
`feature/durable-storage-operations` in dependency order:

| Commit | Scope |
| --- | --- |
| `be58f5a` | Dataset-bound private storage preflight, connected packaging and persistence tests |
| `b553671` | Coordinated PostgreSQL snapshot/media recovery bundles, integrity and actual restore regression |
| `5e8cd3f` | Retention/freshness/holds, reviewed resumable expiry and optional check-only scheduler templates |
| Containing documentation commit | Operating contracts, structure/index links, evidence and source-delivery traceability |

Each exact staged implementation tree was exported to an ignored isolated
checkpoint and passed TypeScript plus its full default suite: 186, 194 and 203
tests respectively. Staged whitespace checks pass. The previously executed
build/ingress/container/PostgreSQL/Linux evidence remains in the owning runbooks;
no production source changed while arranging the commits. The expiry guard in
the shared backup entry is included with retention. Documentation links were
checked at closure. Private media, credentials, reports, local images and staged
checkpoints remain outside Git.

This is local source delivery only: no push, merge, image publication, real
backup/expiry, scheduler activation, managed migration or deployment. Earlier
uncommitted statements below are historical implementation checkpoints. Continue
on this branch with encrypted off-host copies/retention and destination
scheduler/alert/recovery/device acceptance still pending.

## Latest continuation: retention checks and reviewed expiry

Continued on `feature/durable-storage-operations`, preserving prior uncommitted
storage/backup work. Added a pure bounded policy for latest recovery points,
minimum age, freshness and manual holds; a read-only scheduled CLI check; and
exact-inventory expiry plans bound to policy, receipt hashes and root identity.
Explicit UUID/hash plus stopped backup writers authorize resumable expiry.
A durable journal precedes retirement, known files are verified/unlinked with
nonrecursive directory cleanup, and protected/current media and ledger paths
remain outside targets. Completion receipts make retry idempotent. Pending
expiry blocks backup creation and checks. See [operational contract](../deployment/backup-retention.md).

Added optional Linux check-only service/timer/environment templates; nothing
installed or enabled. TypeScript/203 default tests, all 17 backup/retention cases
in an existing restricted Linux container, the real PostgreSQL dump/restore/
removal regression, 17 migration hashes, eight artifact tests and connected build
pass. Owned Linux container/private sources and PostgreSQL fixture are removed;
ignored reports/images remain. Native systemd validation/execution still needs
the destination host; no new image/package download was required.

All source remains uncommitted; no push, production expiry, host scheduling,
service stop/start or deployment. Next: reviewed encrypted off-host storage and
remote retention, destination scheduler/alert acceptance, actual restore drills
and deployed ingress/device/PWA validation. Keep pending journals/plans and never
clear locks or markers to bypass failed recovery.

## Latest continuation: coordinated offline backup and verified restore

Continued as authorized on `feature/durable-storage-operations`, preserving the
uncommitted storage-preflight increment. Added `tools/database/backup.mjs` for
explicit stopped-writer creation and read-only verification of a PostgreSQL
custom archive plus dataset-bound media. A repeatable-read exported snapshot
stays open through dump/copy; removal coverage, media completeness, file hashes
and current history are checked before atomic UUID publication. Failed attempts
remain private/incomplete; no existing backup/source data is recursively removed.
The current independent ledger remains outside the bundle. See the
[backup/recovery contract](../deployment/coordinated-backups.md).

TypeScript/194 default tests, eight database artifact tests, seventeen-migration
verification and the connected build pass. The real disposable PostgreSQL test
uses restricted migration membership, exported snapshot and custom dump; restores
the verified DB/media into fresh destinations; then replays newer independent
history, keeping removed bytes absent and retained catalog usable. Its owned
container, private bundle/media and synthetic accounts are removed. Host CLI
arguments/file loading and actual CLI verify are covered; real dump/restore use
existing Linux PostgreSQL tools, without host package installation. Native
Windows dump/provider TLS and encrypted off-host recovery remain unverified.

Source remains uncommitted, including the earlier storage increment; no push,
real managed backup/migration/erasure or deployment. Next: reviewed encrypted
off-host retention, explicit backup expiry and safe operational scheduling,
followed by deployed recovery/ingress and device/PWA acceptance. This increment
does not install a scheduler or automatically stop services/restore a database.

## Latest continuation: dataset-bound persistent storage

Fetched origin, confirmed PWA/connected delivery merged through PR #45, and
fast-forwarded local `develop` to `5019e56`. At the owner's request created
`feature/durable-storage-operations` and continued implementation. The older
local-only/no-push PWA statements below are historical checkpoints.

Added optional `TINGO_STORAGE_DATASET_ID` startup preflight for existing separate
private media/ledger directories, matching dataset identities, existing media
binding and actual bounded media write/sync/read-back. Invalid storage stops the
normal server entry before adapter import or listening with a private error.
The connected image includes the required source dependencies. See the
[storage contract and implementation plan](../deployment/persistent-storage.md).

TypeScript and 186 default tests pass. The Linux fixture passes eight Node
results with owned named media/ledger volumes, a read-only runtime ledger,
read-only-media/link refusal, app removal/replacement and retained synthetic
bytes, alongside existing TLS/PostgreSQL/Chromium/native-image/outage checks.
Four host ingress build/TLS/browser results pass. Reports remain ignored in
`.cache/connected-container-review/`; test volumes, containers, certificates and
synthetic credentials are disposable. No real data or managed migration changes.
The suite has finished and its labeled containers/volumes are confirmed removed.
The default standalone host connected build is restored and passes.

Work remains uncommitted on the new branch; no push or deployment. Next:
coordinated database/media backup and restore acceptance, independent off-host
ledger retention, explicit backup expiry and safe operational scheduling.
Dataset preflight does not prove underlying mount durability. Device/PWA and
deployed ingress acceptance remain pending. Restore the default connected host
build after future ingress checks.

## Latest delivery: implementation commits saved locally

At the owner's explicit commit request, delivered the accumulated work on
`feature/pwa-foundation` as two coherent implementation commits:

| Commit | Scope |
| --- | --- |
| `4c51224` | Public PWA manifest/icons/head metadata, exact static asset/Docker allowlists and release/container/browser checks |
| `011b36e` | Checked Node ingress, connected Linux image, bounded runtime secret files, verified PostgreSQL CA trust and HTTP/TLS/container/browser coverage |
| Containing documentation commit | Architecture, operating contracts, evidence, contributor/index links and this delivery record |

Each implementation's exact staged tree was exported to an ignored isolated
checkpoint and passed TypeScript plus its complete default suite: 169 tests for
the PWA tree and 181 for the final server tree. Staged whitespace checks pass.
The previously executed release/PostgreSQL/Chromium, seven-result connected
container and four-result ingress evidence remains recorded in the owning
runbooks; no production source changed while arranging commits. Documentation
references were checked at closure. Private keys, credentials, media, reports,
browser logs and staged-tree checkpoints remain ignored and uncommitted.

This delivery creates local commits only: no push, merge, image publication,
deployment, real credential change or managed database migration. Earlier
uncommitted statements below are historical implementation checkpoints. Continue
on this branch; durable storage/backup/removal scheduling, deployed environment
acceptance and device/PWA installation remain open.

## Latest continuation: mounted runtime secrets and verified PostgreSQL TLS

Added bounded file inputs for the database URL, signing secret and PostgreSQL CA
bundle through the standard startup entry. Direct/file conflicts, invalid paths,
nonregular/symlink files, malformed UTF-8 and oversized/control-bearing credentials
fail without echo. Explicit CA trust forces verified TLS even on loopback; URL
TLS overrides stay disallowed. The image packages the loader, not the secrets.
[Contract and evidence](../deployment/runtime-secrets.md).

TypeScript and 181 default tests pass. The real Linux container suite now passes
seven Node results with read-only secret mounts and TLS-only PostgreSQL: encrypted
runtime sessions, specific wrong-CA/hostname/non-TLS denials, linked-file refusal,
Argon2/Chromium login/SSR/logout, private files, native Sharp and readiness
outage/recovery. Four host ingress build/TLS/browser results also pass.

Latest test image: `tingo-connected-test:1792898902185`, ID recorded in the linked
runbook/report. Containers, temporary keys/certificates/secrets and listeners are
removed; ignored reports/images/cache remain. Continue on `feature/pwa-foundation`
with all PWA/ingress/packaging changes still uncommitted. Restore the default host
connected artifact after ingress tests. No commit, push, managed migration, real
credential/trust-store change or deployment. Next: durable media/independent
removal storage and backup/scheduling, deployed environment acceptance and devices.

## Latest continuation: connected Linux image and authenticated HTTPS fixture

Continued on `feature/pwa-foundation`, preserving PWA/ingress work. Added
`Dockerfile.connected` with a dedicated context allowlist, separate dependency/
build/runtime stages, UID 1000 and only the executable artifact/transport/decoder
source dependencies. Protected runtime configuration is checked before listening
without echoing malformed credential URLs. Known slashless page/health links now
normalize through relative 308 redirects.
[Image contract and evidence](../deployment/connected-container.md).

Actual Linux Docker validation passes six Node results: restricted runtime files,
native Sharp decoder, TLS ingress/readiness/private-file denial, real synthetic
Argon2/PostgreSQL administrator login/secure cookie/SSR reload/logout in Chromium,
and database-outage readiness/liveness distinction with recovery. Containers and
temporary TLS files are removed; image/cache and ignored reports remain. Host
TypeScript/177 tests and four host ingress build/TLS/browser results pass.

The final image is `tingo-connected-test:1792897380513`, with its ID in the linked
report. It uses a temporary loopback origin and is not a production release.
Restore the default host connected build after ingress tests. No managed local
migration, real account change, source commit, push, image publication or deployment.
Next: deployed proxy/secret/database TLS acceptance, persistent media/independent
removal storage/backup/scheduling and real-device/PWA installation; shared/partial
removal remains separate feature work.

## Latest continuation: optional checked Node ingress and local TLS

Continued implementation on `feature/pwa-foundation`, preserving all uncommitted
PWA/container changes. Added an opt-in middleware build/native entry that checks
the raw socket proxy, exact Host, one visitor IP and HTTPS scheme before Astro.
Private routes use validated server locals for peer throttling. The default
standalone/direct path remains available and still rejects forwarded identity.
[Contract, verification and deployment limits](../deployment/trusted-ingress.md),
with [ADR-014](../adr/ADR-014-node-ingress.md).

Six new HTTP/configuration cases pass; TypeScript and all 175 default tests pass.
`npm.cmd run test:ingress` builds the real middleware artifact and passes four
Node results, including native Chromium secure-cookie/CSRF/logout checks through
an owned one-day loopback TLS proxy. No real account/database is used by this TLS
fixture. The complete existing PostgreSQL/Chromium workspace regression separately
passes with default standalone access. Default connected and static release builds
pass; restore the default connected build after any future ingress build test.

Owned listeners/processes and temporary TLS files are cleaned up. Source remains
uncommitted; no push, production ingress, managed migration or deployment. Next:
connected production packaging, concrete deployed proxy-chain/network/certificate
acceptance and real-device/PWA installation; shared/partial removal stays separate.

## Latest continuation: PWA container delivery verified

Continued on `feature/pwa-foundation`, preserving the existing uncommitted PWA
work. Corrected the omitted Docker-context manifest/icon allowlist and explicitly
set Nginx's manifest MIME without changing its inherited cache/security policy.
[Container scope and evidence](../frontend/discovery/pwa-foundation.md#container-delivery-continuation--2026-10-24).

Host TypeScript and 169 default tests pass. The full local Linux container suite
with `TINGO_BROWSER_TESTS=1` passes all six Node results and three browser scripts,
including exact icon inventory, MIME/HEAD/ETag/304/no-cache, existing public and
restricted-file behavior, actual Nginx CSP and mocked staging-map/PWA journeys.
Chromium diagnostics contain no manifest/installability errors on three routes;
native installation and HTTPS ingress acceptance remain unverified.

The test container was removed; local image/cache and started Docker Desktop
remain. No production or managed-database changes, commit or push. Next: real
device/HTTPS acceptance and trusted ingress/connected production packaging, or
the separately reviewed shared/partial removal work.

## Latest continuation: develop synchronized and PWA foundation

Fetched origin and verified `dddf741` is included in remote `develop` through
PR #43, merge `54d692c`. At the owner's request, fast-forwarded local `develop`
to the same commit and created `feature/pwa-foundation`. The owner requested a
recommendation; selected the bounded FR-015 installation foundation and continued.

[PWA scope and verification](../frontend/discovery/pwa-foundation.md) records
manifest, existing-pin icons and metadata on public discovery/place pages, with
explicit asset allowlisting in both builds. No service worker or offline cache.
TypeScript, 169 default tests, two release checks, three output checks, connected
build/asset comparison and Chromium manifest/icon/mobile checks pass. Native
installation, real devices and HTTPS/production acceptance remain pending.

Changes remain local and uncommitted on the new branch. No push or deployment.
Prior management-list work is merged; earlier branch/continuation entries below
are historical. Next: native installation/HTTPS ingress acceptance, or the
separately reviewed shared/partial removal workflow.

## Latest continuation: account and assignment directories

The owner authorized updating local `develop` from the remote, creating a new
branch and implementing management lists/search. Fetch completed; `develop`
fast-forwarded from `af7eefa` to `origin/develop` at `9ccbfdb` (PR #42), with a clean
tree. Current branch: `feature/management-lists-search`.

[Implementation, contracts and verification](../data-platform/catalog/management-lists-search.md)
cover email/role/status account search, business/active-owner candidates,
author-scoped assignment proposals/state filters, 25-item UUID pages and safe
selection into existing forms. Migration seventeen and its two narrow grants
are additive; all previous migration checksums are preserved. The owner authorized
commit and normal push on this branch; the containing commit delivers this scope.
No real account/catalog edits, managed local migration or deployment.
Continue with production ingress/packaging, operational acceptance or separately
prioritized shared/partial removal and PWA; account/assignment lists are implemented.
Earlier continuation entries below are historical checkpoints.

## Source delivery: local feature branch and ordered commits — 2026-10-24

The owner requested commits and a new branch for a later push. Created
`feature/admin-metrics-removal-workflows` from local `develop` at `af7eefa`,
preserving its history and all implementation files. Source is delivered as:

| Commit | Scope |
| --- | --- |
| `d7d7adf` | Administrator catalog overview, aggregate public page views and migration fourteen |
| `007def2` | Independent removal manifests, administrator status, restore verification and migration fifteen |
| `663f6a8` | Reviewed offline erasure, safe physical cleanup, maintenance fencing, backup replay and migration sixteen |
| Containing documentation commit | Current product context and source-delivery records |

Each implementation's staged tree was exported to an isolated ignored checkpoint
and passed TypeScript, its default suite (154 / 161 / 165 tests), migration
verification (14 / 15 / 16 versions) and eight database artifact tests. Final
source matches the previously executed connected/release builds, PostgreSQL and
Chromium evidence below; no production code changed while arranging commits.
Staged whitespace checks pass. Private local state, credentials, media, screenshots
and validation checkpoints remain ignored and were not committed.

Earlier uncommitted/develop statements below are historical checkpoints. This
delivery creates local commits only: no push, merge, deployment, managed database
migration or real erasure. Continue on the new branch; push only when requested.
Remaining environment-specific gates are recorded in the operational runbooks.

## Current continuation: authorized cleanup and restore replay — 2026-10-24

The owner authorized the remaining removal/cleanup work. Implemented an
[offline reviewed whole-place workflow](../data-platform/catalog/removal-execution-runbook.md)
over a current administrator-approved single-place withdrawal. Explicit prepare
freezes all derived revisions/resources and enters maintenance. Shared usage
requires another reviewed plan; no unrelated payload is deleted. Execute persists
independent intent before atomic erasure/rebucketing/outbox creation. Narrow
filesystem cleanup validates dataset, containment, links and physical retained-file
identity; bounded leases, failed retries, missing-file recovery and nonrecursive
empty-parent cleanup preserve metadata-only completion.

Migration sixteen preserves prior fifteen hashes. Runtime checks maintenance on
every application query, including already initialized pools. Offline restore
replay imports missing opaque coverage, reapplies typed erasure, drains cleanup
and reconciles old orphan media against retained inventory. A reconciliation
receipt is required before restoring availability; ordinary cleanup cannot bypass
that gate. Missing actors, unsupported/shared scopes, unknown files and incomplete
surviving media remain closed for explicit repair. Public static/CDN operation,
generic partial-field UI, backup expiry and deployed scheduling are outside scope.

TypeScript, 165 default tests, eight artifact checks, sixteen-migration verification,
connected build and two release tests pass. `tests/postgres/removal-execution.test.mjs`
passes a real pre-erasure pg_dump restored into a new disposable database, lost
cleanup receipt, malicious locator, maintenance, shared resource and physical
reconciliation failure/retry cases. Existing complete PostgreSQL/Chromium workspace
journeys pass. Full PostgreSQL suite: 96 SQL/two races; eight lifecycle; 16 role;
12 identity; 12 account; 17 ownership; 18 content; seven public; 24 private HTTP.
Evidence: `.cache/postgres-migrations/report.json`. Owned test resources are removed.

Work remains uncommitted on `develop`, including prior increments. No real records
or private media were erased, no managed local migration sixteen, push or deployment.
`npm start` applies additive migrations/grants normally. For real operation, use
the explicit reviewed request/operation IDs and separate private stores in the
runbook; `TINGO_REMOVAL_OFFLINE=1` asserts all filesystem writers are stopped.
Next: environment-specific production ingress/packaging, independently durable
storage/backup expiry, operational scheduling and device/accessibility acceptance.

## Current continuation: product context and removal prerequisites — 2026-10-24

The owner requested updating `PRODUCT.md` and continuing implementation. The
product record now uses the current schema/web platform, preserving confirmed
facts and adding roles, operational context, constraints, evidence and principles.
No redesign, new product positioning claim or global build preference was added.

Implemented [removal status, independent manifest export and restore verification](../data-platform/catalog/removal-manifest-runbook.md).
Migration fifteen adds dataset binding, export receipts, immutable coverage and
completion guards, with two narrow runtime grants. Prior fourteen hashes remain
unchanged. The offline tool persists/validates metadata before acknowledgement;
refuses lost history, wrong datasets, competing locks and corrupt/oversized data;
and recovers uncertain acknowledgement. Configured runtime pools block application
SQL if independent coverage or covered payload absence fails, including after a
synthetic backup resurrection. Status HTTP is passive, admin-only and metadata-only.

The required next increment remains reviewed erasure execution, shared-use/copy
coverage, physical cleanup and replay. This foundation does not activate deletion
or supply a production independent store. `TINGO_REMOVAL_MANIFEST_DIR` opts into
the gate; existing development remains unchanged without it. The runbook records
initialization before removals, export, restore verification and platform limits.

TypeScript, 161 default tests, eight artifacts, migration verification, connected
build and real PostgreSQL/Chromium workspace journeys pass. The full PostgreSQL
suite passes 96 SQL/two races; eight lifecycle; 16 role; 12 identity; 12 account;
17 ownership; 18 content; seven public; 24 private HTTP cases. Evidence:
`.cache/postgres-migrations/report.json` and `.cache/content-workspace-integration/`.
Owned test resources are cleaned up. Work remains uncommitted on `develop`,
including the prior dashboard increment. No push/deployment, real erasure or
managed local migration fifteen; normal startup applies additive migrations.

## Current continuation: administrator overview and aggregate metrics — 2026-10-24

The owner requested the next increment. Unrestricted administrators now see live
published attraction/restaurant/hotel counts and draft/pending request counts in
`/workspace/`, with 7/30-day and custom bounded UTC page-view reports, daily totals
and up to ten currently eligible place rankings. Precollection dates are null,
not fabricated zeros; metrics-only outages preserve catalog summaries. Operators
and owners cannot read/render the overview. See [contract and evidence](../data-platform/catalog/dashboard-http-ui.md).

Migration fourteen adds collection metadata, narrow SQL functions and three
runtime EXECUTE grants; prior thirteen checksums remain unchanged. Anonymous
signals accept only discovery/eligible public places, omit cookies/referrer and
store only route/day aggregates. One signal per document/completed modal
navigation, no retries/queue. Four concurrent bodies per process and a shared
600/minute budget bound collection without visitor identifiers. Old buckets are
purged on collection; scheduled expiry during inactivity remains an operational
deployment task. Removal rebucketing/cleanup/restore remains separate.

TypeScript, 154 default tests, eight artifact checks, migration verification,
connected build, two release tests and complete disposable PostgreSQL/Chromium
workspace workflows pass. New database checks cover role/grant isolation,
concurrent increments, history, eligibility, quota, retention and metrics outage.
Browser checks cover real admin login, anonymous signaling and modal return to
discovery, UTC reporting,
320/360/1440px, outage/retry and password/logout privacy. Evidence/screenshots:
`.cache/content-workspace-integration/dashboard-*.png`. Complete PostgreSQL suite:
96 SQL/two races; eight lifecycle; 16 role; 12 identity; 12 account; 17 ownership;
18 content; seven public; 24 private HTTP cases pass. Evidence:
`.cache/postgres-migrations/report.json`. Owned resources were removed;
mobile/desktop screenshots inspected and mechanical UI detector has no findings.

Work is uncommitted on `develop`; no push/deployment, real accounts or managed
local migration fourteen. Normal `npm start` applies additive migrations/grants
without resetting existing passwords. The prior feature was merged in PR #41;
earlier branch/no-merge statements below are historical. Next: operational removal
workflows and production ingress/packaging/restore/device acceptance.

## Session closure: source pushed — 2026-10-24

The owner requested a normal push to end the session. After fetching origin and
confirming no divergence on this feature branch, `d0b71e4` (assigned businesses)
and `0ee9ad9` (owner price reports/staff inbox) were pushed successfully to
`origin/feature/authenticated-management-workflows` at
`https://github.com/paultarazona/TinGO.git`. The containing documentation commit
records this handoff. No merge, deployment or managed local migration is included.
Earlier no-push statements below describe their implementation checkpoints.

Verification remains the executed evidence below: TypeScript, 149 default tests,
eight artifacts, release/connected builds and complete disposable PostgreSQL plus
content/image/owner/report Chromium journeys. No source changes were made during
closure; whitespace checks pass. Private local data, credentials, media and
screenshots remain ignored. Start continuation with the current branch/status,
this handoff and the repository guide. `npm start` applies the thirteen additive
migrations/grants normally and preserves existing accounts/passwords.

Next: administrator catalog summaries and scoped aggregate page-view metrics.
Keep the accepted privacy/allowlist, UTC range, no fabricated historical figures
and independent metrics-outage behavior. Native-device/accessibility acceptance,
production ingress/native packaging and operational removal/restore remain pending.

## Current continuation: owner price reports and staff inbox — 2026-10-24

The owner authorized continuing the next increment. Owners now inspect the current
published reference prices from their assigned pages, send changed/unchanged status
and receive an internal receipt. Staff have pending/closed inbox views and explicit
acknowledge/dismiss/link-draft actions. Nothing in this workflow publishes prices,
changes public verification dates, submits a draft or bypasses administrator approval.
See [plan, HTTP/UI contract and verification matrix](../data-platform/catalog/price-reports-http-ui.md).

Additive migration thirteen `1792627200012_price_reports.sql` uses the existing
report/review/audit tables and adds four narrow runtime grants. Internal helpers
and raw private tables remain denied; first twelve migration hashes are unchanged.
SQL repeats current role/session/assignment/base checks and serializes new intent
and review with publication. Original-author history requires a current assignment.
Report quota is 20 new submissions per owner/hour; exact retries bypass the quota.
Stale reports remain historical and cannot link a draft against a newer public head.

TypeScript, all 149 default tests, eight database artifact tests, migration
verification, connected build and two release tests pass. The real disposable
PostgreSQL/Chromium content/image/owner/report workflow passes: two-connection
same-ID and competing-review races, actual new publication/staleness, scope,
draft linkage without publication, quota, assignment loss, rights withdrawal,
lost-success report/review retry and 320/360/1440px owner/staff screens. No external
browser requests or page errors. Screenshots inspected under
`.cache/content-workspace-integration/price-report-*.png`. The complete PostgreSQL
suite passes: 96 SQL/two storage races; eight migration lifecycle; 16 role; 12
identity; 12 account; 17 ownership; 18 content; seven public; 24 private HTTP cases.
Evidence: `.cache/postgres-migrations/report.json`. Owned test containers/servers
were cleaned up. Relative paths in changed documents and prior migration entries
were checked; whitespace checks pass.

Pending write recovery retains its UUID in memory while the current form remains
open. Leaving/hiding the screen clears private state; inspect history/inbox before
starting a replacement action after an uncertain write. No persistent browser queue.
The managed local migration thirteen is not applied in this turn; `npm start`
applies the additive migration/grants normally without changing existing passwords.
No real accounts/assignments/reports, push or deployment. The owner authorized
the containing local implementation commit on
`feature/authenticated-management-workflows`, based on `d0b71e4`.
Next: administrator catalog summaries and scoped aggregate page-view metrics;
production ingress/native packaging and operational removal/restore remain separate.

## Previous continuation: assigned-business public pages — 2026-10-24

Owners now see their current approved businesses in `/workspace/`, with stable
Spanish/English links to eligible public pages, no-page/empty states, pagination
and refresh/retry. [Contract, plan and boundaries](../data-platform/catalog/owner-business-http-ui.md).
The passive endpoint repeats current SQL role/session/assignment checks and uses
the existing public eligibility view; proposed assignments never grant access.
Private data clears on password flow/tab hiding/logout/exit and ignores late results.

Additive migration twelve, `1792627200011_owner_businesses.sql`, adds one narrow
runtime function grant, no tables or raw private reads. First eleven checksums
are unchanged. Managed local migration twelve has not been applied in this turn;
normal `npm start` applies migration/grants without resetting existing credentials.
No real assignments/accounts or production database were changed.

TypeScript, all 144 default tests, eight artifact checks, migration verification,
connected build and two release tests pass. The disposable PostgreSQL/Chromium
content/image/owner workflow passes, including 22 assignments, stable pagination,
pending-versus-approved access, second-owner isolation, reassignment, rights
withdrawal, disabled/revoked access and 320/360/1440px layouts with retry/password
privacy. Desktop/mobile screenshots inspected in `.cache/content-workspace-integration/`.
The complete PostgreSQL suite also passes: 96 SQL/two races; eight lifecycle;
16 role; 12 identity; 12 account; 17 ownership; 18 content; seven public; 24 private
HTTP checks. Evidence: `.cache/postgres-migrations/report.json`. Owned resources
were cleaned up; the linked contract records executable verification commands.

The owner authorized a local implementation commit on
`feature/authenticated-management-workflows`; the containing commit delivers this
increment. No push, merge or deployment. The previous content/image increment is committed as
`8e000e6`; its older uncommitted statement below is historical. Next: scoped owner
price-status reports and staff inbox; dashboard metrics and production ingress
remain separate increments.

## Current continuation: private photo uploads and administrator rights review

The owner authorized the next implementation. See
[image contract, processing boundaries and evidence](../data-platform/catalog/media-upload-http-ui.md).
The catalog workspace now provides bounded JPEG/PNG/WebP upload with local/private
previews, progress/cancel/recovery, attribution/evidence, creator/admin lookup and
explicit fresh administrator rights decisions. Attach processed pending images
to drafts; submit after rights approval, then approve content separately. Public
delivery requires both rights and eligible current place linkage. Rights withdrawal
denies new requests even with old ETags. No existing approvals/facts were invented.

Migration `1792627200010_media_uploads.sql` is additive; first ten hashes unchanged,
manifest/snapshot eleven versions, five narrow runtime grants and no private
table/helper access. Sharp is now a direct exact dependency. The isolated decoder
needs its script/domain policy/native dependency in any future Node package.
Resource/OS sandboxing and operational orphan/removal/restore work remain separate.
Vite now denies direct/raw/URL imports of private media and managed local state.

Passed TypeScript, 140 default tests, eight artifact tests, native image tests,
private dev-serving regression, release/connected builds, actual PostgreSQL/browser
content/image workflows and the complete PostgreSQL suite (same counts below).
The focused test adds cross-operator privacy, administrator lookup, creator-only
finalization, 100-reservation quota and immutable recovery. Screenshots inspected;
static detector reported two intentional hidden previews without initial src,
verified decoded by browser. Logs: `.cache/media-*.log`,
`.cache/content-workspace-integration/`, `.cache/postgres-migrations/report.json`.
Owned servers/containers cleaned up. Changes remain uncommitted; no push/deployment.

Managed local migration eleven is applied, reference import remains already_imported,
the five-place public/local browser smoke passes with --skip-login, and the owner's
chosen password remains unchanged. Next: assigned-business public-page lookup,
then scoped owner reports/staff inbox; metrics and production ingress remain pending.

## Previous continuation: protected catalog content editing and review

The owner requested continuing pending implementations. Catalog content now
provides searchable live entries/own proposals, complete category/place draft
forms, grouped save/submit, explicit administrator review and proposed withdrawal.
Typed snapshots preserve unedited room/menu/quote/contact/source data. References
can be registered, but images must already be approved; upload remains separate.
Existing reference places still need actual arrival checks and missing hotel
rates before normal publication. Never fill them with invented facts.

See [content HTTP/UI contract and evidence](../data-platform/catalog/content-http-ui.md).
New migration `1792627200009_catalog_workspace.sql` adds passive staff metadata,
live snapshot lookup and immutable source registration, with three narrow runtime
EXECUTE grants and no private-table access. Manifest/snapshot now cover ten
migrations; first nine hashes are preserved. Existing migration/role assertions
and injected failure timestamps were advanced without changing previous SQL.

Passed TypeScript, 135 default tests, eight artifact tests, release/connected builds,
the real PostgreSQL/Chromium editor workflow and the complete disposable suite:
96 SQL/two races; eight lifecycle; 16 role; 12 identity; 12 account; 17 ownership;
18 content; seven public; 24 private HTTP cases. Browser verifies draft privacy,
freeze, real approval, owner/operator denials, safe registry selection, localized
output, hotel child preservation, honest publication validation and mobile reflow.
Evidence `.cache/content-workspace-integration/` and
`.cache/postgres-migrations/report.json`; resources cleaned up. Screenshots
inspected; mechanical UI detector empty. Current changes are uncommitted.
Continue with media upload/rights processing or assigned-business lookup. Owner
reports, dashboard metrics and production ingress remain separate work.
Managed local migration ten is applied and the app runs on port 4321; the
real local browser smoke passes with all five places and unchanged credentials.

## Previous source delivery: owner-authorized local commits

The owner requested committing the accumulated implementations on the existing
`feature/authenticated-management-workflows` branch. `c1e3743` delivers managed
local startup/catalog bootstrap and map/directions corrections. `4f96667` delivers
separate public discovery and protected full-page account workspaces. The
containing documentation commit updates requirements, runbooks and handoff.
Fresh TypeScript, all 130 default tests and whitespace checks pass. Credentials,
private local state/media and screenshots are ignored and were not staged.
No push/merge/deployment. Continue with protected catalog content editing HTTP/UI;
owner business lookup, role dashboards/metrics and production ingress remain
separate increments. Earlier uncommitted statements are historical checkpoints.

## Current continuation: public root and full-page account workspaces

The owner requested separate full-page private access and confirmed `/` as the
public tourist link. `/login/` and `/workspace/` are connected-only injected
routes. `src/server/identity/access-pages.ts` reuses the existing passive session
handler, fixed redirects, no-store headers and origin/cookie/forwarded-peer checks.
Server rendering emits account forms only for admins and ownership forms only
for admins/operators. Public discovery contains no account forms/controllers.
The private pages load no map or geolocation; anonymous discovery and localized
public place links remain available. All task API/SQL authorization/CSRF/version
checks remain; operator submissions still require administrator approval.

See [access-page requirements and evidence](../data-platform/identity/access-pages.md).
TypeScript, 130 default tests, release/connected builds, all three isolated browser
access/account/ownership scenarios and the real local PostgreSQL discovery/login
smoke pass. Role/expiry/restricted-account denials, native cookies, reauthentication,
approval/conflicts and 320/360/1440px layouts were checked. Screenshots inspected;
mechanical UI detector empty. Actual private-password login was skipped. No real
account/password/schema/grant changes. Source commits are recorded above, with
no push or deployment. Continue with protected content editing
HTTP/UI; dashboard metrics and assigned-business lookup remain separate work.

## Previous continuation: connected local catalog and map recovery

The owner authorized continuing after the missing login/map/catalog diagnosis.
Managed startup now imports the five reference places once into an empty owned
local database using `scripts/development/catalog.mjs`. Stable request/audit IDs,
one transaction and advisory locking preserve subsequent edits, withdrawals and
accounts. Existing independent catalogs are skipped. No configured/production
seed or schema/grant change. Reference dates remain unchanged, arrival stays
unverified and unknown room prices stay on request. The cave photo is allowlisted;
other places use a project-authored neutral PNG, not their pending photos.
The [local runbook](../contributing/local-development.md) documents the direct
legacy bootstrap boundary and restart behavior. The default local database has
been imported; the owner's chosen password has not been reset.

Empty valid catalogs now initialize Leaflet; connected directions use the shared
marker fallback. Passed TypeScript, 126 default tests, two release tests,
disposable PostgreSQL import/grant/rollback/restart checks and the expanded local
browser smoke (login entry, five markers, modal/media/directions, ten localized
pages, mocked empty response). Actual private-password login was skipped, and
tiles were disabled for that browser smoke. A separate real-provider browser
check loaded 14 tiles with five markers and no request failures; the screenshot
at `.cache/local-catalog-map.png` was visually inspected. Work remains uncommitted alongside
the earlier local-startup changes. Continue with content HTTP/UI and role
destinations/lists. No commit/push/deployment is included.

## Previous continuation: connected local startup correction

The owner's `corrijelo` request fixes the default npm startup after login was
invisible in static mode. `npm start` now prepares owned local Docker PostgreSQL,
reuses existing migrations/roles, bootstraps one development administrator and
starts connected Astro with authentication. Private ignored credentials are in
`.cache/local-development/default/administrator.txt`; do not print or commit them.
See the [local runbook](../contributing/local-development.md). Restart preserves
data and credentials; no automatic reset or static catalog import is performed.
`dev:public` retains static discovery; `dev:connected` accepts explicit external
configuration without provisioning/migrations. Fixed the public catalog browser
URL to include Astro's required trailing slash.

TypeScript, 123 default tests, two release tests, dev/build cache isolation and
the real database/browser smoke before/after restart pass. No password was changed.
The correction is uncommitted on `feature/authenticated-management-workflows`;
earlier platform changes are committed/pushed as `279e7bf`. No production database
or deployment was touched. Continue feature work with catalog content editing
and role destinations/lists, preserving the modularity rules.

## Previous source delivery: owner-authorized local commits

The owner requested committing the accumulated implementations. `d044419` records
the permanent AGENTS.md modularity rule. The containing `feat(platform)` commit
delivers login/own-password UI, protected administrator account management and
ownership proposal/review HTTP/UI, including tests/contracts/current structure
documentation. Delivery stays on the existing `develop` branch. Earlier local/
uncommitted statements below are historical checkpoints, not current Git status.

Fresh pre-commit checks pass TypeScript, all 117 default tests and whitespace
validation. Prior browser/static/connected/PostgreSQL evidence retains its stated
limits. No push, merge, release, real provisioning/migration or deployment is
included. Continue with catalog content editing/review and owner public-page
lookup, preserving the documented module boundaries.

## Current implementation: business ownership proposals/review

The owner's continuation requested the next implementation increment. The
[ownership HTTP/UI report](../data-platform/catalog/ownership-http-ui.md) records
business reservation, operator/admin draft preparation/save/submission and
administrator approval/rejection over existing SQL/services. Active relationships
stay unchanged until approval. Submitted work is frozen; stale versions/bases
require explicit reload/review. Business-owner/restricted roles are denied.

Passed: TypeScript, 117 default tests, release/connected builds, desktop/mobile
ownership browser journey plus existing login/account scenarios, and full
disposable PostgreSQL with 24 private built-server HTTP cases (six new ownership
cases). The actual browser client parses real PostgreSQL-backed draft/approved
DTOs. Both disposable containers and HTTP servers were removed/stopped. Evidence:
`.cache/postgres-migrations/report.json`, `.cache/ownership-management-ui/`.
The fixture read-author expectation was aligned to the existing SQL 403 behavior.
A final UI-only disclosure refinement passed browser checks and a fresh build.

No real relationships, accounts, migrations, dependencies, commit/push or deployment
were performed. Earlier local login/account/AGENTS.md work is preserved. Continue
with catalog content editing/review and owner public-page lookup; full role
destinations, lists/candidate search and production HTTPS/ingress remain pending.

## Current implementation: administrator account HTTP/UI

The owner requested continued implementation after making repository organization
permanent in AGENTS.md. [Administrator account management](../data-platform/identity/account-http-ui.md)
now provides reauthentication, create/read/access/reset endpoints and responsive
UI using existing services/stores. Manage accounts is shown only for unrestricted
administrators; server and SQL repeat authority/version checks. Temporary passwords
are masked/revealable and cleared when leaving/hiding the workspace. Account
listing/email search and full role/catalog/ownership workspaces remain pending.

Passed: TypeScript, 108 default tests, nine migration checksums, eight artifact
tests, two release tests, connected build, synthetic-store/native-cookie access
and admin browser journeys, public-place and 23 recovery browser scenarios.
Full disposable PostgreSQL passes all preceding suites and 18 built-server
auth/account cases (six new account HTTP cases). Both disposable containers and
HTTP servers were removed/stopped. Evidence: `.cache/postgres-migrations/report.json`
and `.cache/account-management-ui/`. Earlier fixture-date and promotion-isolation
failures were corrected in test preparation; no production SQL was changed.

All work remains local and uncommitted, including the preceding login UI and
AGENTS.md rule. No dependencies, real accounts, migrations, push or deployment
were added. Next: catalog/ownership management and role destinations; account
lookup/list recovery and production HTTPS/ingress remain open.

## Current implementation: login and password changes

The owner authorized implementing login and password changes. The
[UI report](../data-platform/identity/login-ui.md) describes the local implementation,
verification and limits. Opt-in connected entry supports passive sessions,
login, required/voluntary password rotation and logout. Static/public-only entry
and direct-place access remain public. Pages with access entry use explicit
location requests; reopening access pauses an existing watch. Role management
workspaces are explicitly not yet available.

TypeScript, 99 default tests, two release tests, connected build, the synthetic
identity/native-cookie Chromium fixture, public-place browser regression and all
18 location and 23 recovery scenarios pass. Evidence is local in `.cache/access-ui/` and existing
browser evidence folders. No real accounts, migrations, dependency installation,
commit, push or deployment was performed. Next: role entry/navigation and protected
management HTTP/UI. Earlier instructions to start login UI below are historical.

## Current local follow-up: documentation folders — 2026-10-23

The owner requested documentation categorization before further implementation.
The [documentation index](../README.md) is the new entry point. It separates
project/contributor/product/architecture/frontend/quality/history responsibilities;
the connected-platform package now has capability subfolders. All 59 document
moves update incoming/outgoing Markdown links while retaining historical command
blocks, dates and status. The performance report generator writes to
`docs/quality/performance-review.md`; the generated SQL snapshot path is stable.

Verification: 599 relative links/fragments resolve, with no orphan documents from
the index; historical blocks are preserved. The report generator reproduces the
relocated performance review. Nine migration checksums and eight artifact tests
pass; the snapshot is byte-identical. No application/browser/connected database
suite was rerun for this documentation change. Evidence: `.cache/docs-layout/`.

The owner approved commit and normal push to the existing tracked
`origin/feature/modular-refactor-http-identity`. The containing commit delivers
this documentation follow-up; the preceding source-folder refactor was committed
and pushed as `6063835`. No product implementation, real migration, merge or
deployment is included.
Continue with login/password-change UI after this documentation review.

## Current follow-up: capability folders and closure — 2026-10-23

The owner requested extending folder categorization to components, domain, UI,
tests and tools. The local change moves 76 files into capability/suite folders,
updates all runtime/test/sidecar references and adds the
[current contributor guide](../contributing/repository-structure.md). Default tests now discover
unit/HTTP files; expensive suites retain explicit commands. See the guide for
current paths; historical sections below preserve their original checkpoint paths.

TypeScript, 93 default tests, eight artifact tests, all nine migration checksums,
dev/build isolation, isolated public-content build, two release tests, native
image integration, three generated-HTML verifier tests and connected build pass.
Browser verification passes ten no-JavaScript pages, mobile/desktop modal flows,
18 location and 23 recovery scenarios with zero external requests/page errors.
The full disposable PostgreSQL/role/identity/content/public/HTTP suite also passes;
both temporary containers were removed. The source import review finds zero
cycles or unresolved runtime imports and no forbidden domain/browser dependencies.

The owner subsequently invoked `feature-finish`, authorizing documentation,
commits and normal push to the existing tracked
`origin/feature/modular-refactor-http-identity`. The commit containing this update
delivers the layout and current contributor documentation. No merge, deployment,
real migration or account provisioning is included. Login/password-change UI and
management/ingress work remain the next feature scope.

## Current handoff: published implementation and remaining work — 2026-10-23

The owner authorized push after the ordered source delivery. All 14 commits
through `9a8d19a` are published on `origin/feature/modular-refactor-http-identity`,
with upstream tracking configured. See [current implementation status](implementation-status.md)
for the commit-to-scope map, verification evidence and ordered pending work.
Earlier no-push/uncommitted statements below describe their historical checkpoints.
Next implementation: login and mandatory password-change UI. Management HTTP/UI,
trusted ingress and production acceptance remain pending. No merge, deployment,
real migration or account provisioning has occurred.

## Source delivery: ordered commits on a new branch — 2026-10-23

The owner authorized committing all accumulated implementations in order and
creating a new branch. Delivery branch: `feature/modular-refactor-http-identity`,
from `develop` at `f1f329b`. The sequence contains 14 commits: baseline, ten
modular increments, baseline corrections, HTTP identity and consolidated delivery
documentation. Earlier uncommitted/develop statements below record their original
checkpoints and are superseded by this source delivery.

Each reconstructed checkpoint passed TypeScript and its full Node test suite in
an isolated copy: 78 tests before category extraction, 81 afterward and 93 with
HTTP identity. The last two checkpoints also passed migration verification and
all eight database artifact tests. Logs: `.cache/ordered-implementation-commits/`.
Previous actual PostgreSQL/HTTP evidence remains valid; production code is
unchanged by this delivery. No push, merge, deployment, real migration or account
provisioning is included. Continue with login and mandatory password-change UI;
direct-Node-only auth and trusted-ingress limitations remain in force.

## Historical handoff: opt-in HTTP identity — 2026-10-23

Implemented locally: opt-in direct-Node HTTP identity with login, passive session,
mandatory own-password change, reauthentication/logout, signed CSRF, secure cookies
and shared PostgreSQL throttling. Default public behavior remains unchanged.
See [runbook and evidence](../data-platform/identity/http-identity.md). Login/role UI, protected management HTTP and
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

## Historical handoff: baseline failures resolved - 2026-10-23

The owner's continuation request after the named baseline follow-up authorized
the scoped B0-01/B0-02 fixes. Both pass locally; see
[remediation and evidence](../quality/baseline-remediation.md). Astro now externalizes pg
for SSR so Node loads its installed CommonJS/ESM package normally. The HTML
verifier and public-place browser assertions match the approved-media policy.
Three separate Python verifier regression cases cover valid output, an existing
unapproved photo and a missing unavailable state. Publication rights are unchanged.

Passed: dev/build cache integration, TypeScript, 81 Node tests, eight artifact
tests, migration verification, connected build, two release tests, isolated
content build, the ten-page verifier, three verifier regression cases and all nine
development-browser suites. Root/catalog/detail probes returned 200. All 19
static files match the pre-fix output. Fresh full PostgreSQL/HTTP integration
passed at `2026-10-23T16:41:55.120537+00:00`; 39 source hashes/35 built files match,
fixtures were rolled back and both test containers removed. The owned dev server
was stopped and port 4338 checked closed. Evidence:
`.cache/baseline-remediation-20261023/`.

The ten implementation increments, review and fixes remain local on `develop`,
base `f1f329b`, without commit/push or deployment. No packages were downloaded,
no schema/content/configured values/instructions changed, and no real account
or database was provisioned. Connected Node output now loads pg externally and
must run with the existing pinned production dependencies installed. Physical
device/accessibility/native handoff, production CSP/container, performance and
production Node release acceptance retain their documented limits. Older stop/
unresolved-baseline notes below describe their original checkpoints.

## Historical handoff: consolidated modular organization review - 2026-10-23

The owner's continuation request was used to review the accumulated ten increments
instead of adding unsupported file moves. See the
[consolidated review](../quality/modular-organization-review.md) for the current module map,
ranked findings, retained boundaries and verification limits. No additional
production-code change was justified; stale architecture/platform summaries were
corrected in documentation only. All prior source work remains preserved.

Fresh source analysis covered 75 TS/MJS/Astro modules and 153 relative runtime
edges: no cycles/unresolved imports, no domain runtime dependency outside domain,
and no server/database/filesystem dependency reachable from the browser entry.
Static-preview browser smoke passed ten no-JavaScript pages and discovery/modal/
catalog recovery with zero external requests/page errors. Development root still
returns 500 with pg `require is not defined`; B0-01 was reproduced without a
concurrent build. B0-02 remains unchanged and was not rerun. Both temporary
servers were stopped; ports 4338/4339 were checked closed.

Stage-10 integration evidence still matches all 39 source hashes/35 built files;
this was comparison only, not another database execution. The last successful
full run remains `2026-10-23T16:29:54.161244+00:00`. Current review evidence lives
under `.cache/modularity-baseline/final-review-20261023/`.

The ten implementation increments and consolidated review are ready for owner
review locally on `develop`, base `f1f329b`, without commit/push or deployment.
This is not an all-green release gate. Concrete follow-up is a scoped B0-01
compatibility fix, B0-02 verifier alignment, then development-browser acceptance.
Do not invent additional architecture layers or install permanent instructions
merely to continue the stage numbering. No such fix/instruction change occurred.

## Historical handoff: modular organization stage 10 - 2026-10-23

The owner's continuation request extracted pg pool ownership into
`src/infrastructure/postgres/runtime-database.ts`. The adapter owns pool options,
runtime database/role checks, shared check promise/reset, query forwarding and
close callback. `src/server/runtime.ts` now composes configuration, database and
public store, preserving its factory return shape and lazy singleton. The
extracted code matches the original aside from its explicit shared database type.
The new adapter is tracked in public integration hashes and included by the
existing PostgreSQL directory archive entry.

TypeScript, 81 unit tests, eight artifact tests, migration verification, connected
build, two release tests and isolated content build passed. All 19 static files
match stage 9 byte for byte. Fresh full PostgreSQL/HTTP integration passed at
`2026-10-23T16:29:54.161244+00:00`; 39 recorded source hashes and 35 executed built
files match the current checkout. Fixtures were rolled back and both containers
removed. See [stage-10 evidence](../quality/quality-and-risks.md#modular-organization-stage-10-2026-10-23).

All stages remain local on `develop`, base `f1f329b`, without commit/push or
deployment. B0-01/B0-02 remain unresolved. No new browser/device/performance run,
dependency, schema, content, configured value or permanent instruction change is
included. This completes the selected runtime-composition increment.

## Historical handoff: modular organization stage 9 - 2026-10-23

The owner's continuation request extracted the existing query interface into
`src/infrastructure/postgres/database.ts` as `PostgresDatabase`. All five adapters
import the shared type directly; none depends on the identity adapter for this
contract. The query signature is unchanged. No alias or generic repository was
added. The archive includes the new file via its existing directory entry, and
the identity-input hash manifest now tracks it explicitly.

Passed: TypeScript, 81 unit tests, eight artifact tests, migration verification,
connected build, two release tests and isolated public-content build. The five
adapters emit identical JavaScript with types/comments removed; all 19 static
output files match stage 8 byte for byte. Whole connected-output comparison
differed in its generated manifest and entry reference, so full byte equality
between builds is not claimed. Fresh PostgreSQL/HTTP integration passed at
`2026-10-23T16:25:50.544043+00:00`; 38 recorded source hashes and 35 executed built
files match the current checkout. Fixtures were rolled back and both containers
removed. See [stage-9 evidence](../quality/quality-and-risks.md#modular-organization-stage-9-2026-10-23).

All stages remain local on `develop`, base `f1f329b`, without commit/push or
deployment. B0-01/B0-02 remain unresolved. No new browser/device/performance run,
dependency, schema, content, configured value or permanent instruction change is
included. This completes the selected PostgreSQL type-ownership increment.

## Historical handoff: modular organization stage 8 - 2026-10-23

The owner requested continuation. `serverConfig` moved to `src/config/server.ts`,
with its validator text unchanged and no driver/process-state dependency.
`src/server/runtime.ts` imports it; the runtime body is unchanged. Updated the
configuration test import and integration archive/public-input hash list.

TypeScript, 81 unit tests, eight artifact tests, migration verification, connected
build, two release tests and isolated public-content build passed. All 19 static
output files match stage 7 byte for byte. Fresh PostgreSQL/HTTP integration passed
at `2026-10-23T16:21:56.406051+00:00`; all 37 recorded source hashes and 35 built
files match. Fixtures were rolled back and both test containers removed. See
[stage-8 evidence](../quality/quality-and-risks.md#modular-organization-stage-8-2026-10-23)
and [database validation](../data-platform/delivery/validation.md).

All stages remain local on `develop`, base `f1f329b`, without commit/push or
deployment. B0-01/B0-02 remain unresolved. Configuration rules/defaults, database
schema, dependencies, content and permanent instructions are unchanged. No new
browser, device or performance result is claimed. The selected increment is complete.

## Historical handoff: modular organization stage 7 - 2026-10-23

The owner's continuation request moved approved derivative file reading from
`src/server/media.ts` to `src/infrastructure/media/approved-images.ts`. The file
is byte-identical to its prior version. Its route/test imports and the integration
archive/input-hash manifest now use the new location. HTTP eligibility, ETags,
responses and errors remain in the route; filesystem safeguards stay unchanged.

TypeScript, 81 unit tests, eight artifact tests, migration verification, connected
build, two release tests and isolated public-content build passed. All 19 static
files match stage 6 byte for byte. A fresh full disposable PostgreSQL/HTTP run
passed at `2026-10-23T16:17:57.133223+00:00`, including seven public DB/HTTP cases.
All 36 recorded source hashes and 35 built files match the current checkout.
Fixtures were rolled back and both test containers removed. See
[stage-7 evidence](../quality/quality-and-risks.md#modular-organization-stage-7-2026-10-23)
and [database validation](../data-platform/delivery/validation.md).

Prior stages remain preserved locally on `develop`, base `f1f329b`, without
commit/push or deployment. B0-01/B0-02 remain unresolved. No new dependencies,
schema, content, configured values or permanent instructions were introduced.
No browser/device/performance rerun is claimed for this storage relocation.
This completes the selected filesystem/HTTP separation increment.

## Historical handoff: modular organization stage 6 - 2026-10-23

The owner requested continuation. The screen entry moved from `src/map/discovery.ts`
to `src/ui/discovery.ts`; its Astro import and live-location/staging references
were updated. It coordinates catalog, language, location, selection, details and
recovery alongside the existing UI controllers. Map-specific adapters/policy
remain in `src/map/`. Runtime body and resolved import targets are unchanged.

TypeScript, 81 unit tests, connected build, two release tests and the isolated
public-content build passed. All 19 static output paths and hashes match stage 5
exactly, including JS. No new browser or PostgreSQL/HTTP integration run is
claimed. See [stage-6 evidence](../quality/quality-and-risks.md#modular-organization-stage-6-2026-10-23).

All stages remain local on `develop`, base `f1f329b`, without commit/push or
deployment. B0-01/B0-02 remain unresolved. No dependencies, schema, content,
configured values or permanent instructions changed. This completes the selected
screen-orchestration increment; preserve prior stage work when continuing.

## Historical handoff: modular organization stage 5 - 2026-10-23

The owner's continuation request produced a focused presentation split:
`src/ui/category-icons.ts` now owns the unchanged SVG paths, allowlisted path
lookup and icon DOM rendering. The discovery shell, map entry/adapter and category
UI import it directly. Place summaries/row rendering stay in
`src/ui/place-presentation.ts`, using the icon module. Icon-only imports no longer
pull in visitor fixture summaries, prices or translation code. DOM access remains
inside the renderer; server-side path lookup imports safely without a DOM.

Passed: TypeScript, 81 unit tests, connected build, two release tests and isolated
public-content build. Static-preview browser smoke passed ten no-JavaScript
pages, discovery/selection/modal and catalog recovery with zero external requests
or page errors. All 18 non-JS output files match stage 4 after normalizing only
generated JS references in HTML; JS bytes/name changed. The extraction text and
safe fallback lookup were separately checked. Preview port 4339 was stopped.
See [stage-5 evidence](../quality/quality-and-risks.md#modular-organization-stage-5-2026-10-23).

Changes remain local on `develop`, base `f1f329b`, preserving prior stages.
No commit/push, deployment, new dependency, content, schema, configuration value
or instruction change occurred. B0-01/B0-02 remain unresolved. The stage-4
database/HTTP report applies to its own archived build; that suite was not rerun
for stage 5. No production CSP, development-browser, device or performance
acceptance is implied. This completes the selected presentation increment.

## Historical handoff: modular organization stage 4 - 2026-10-23

The owner requested continuation. Stage 4 separates the pure polygon algorithm
and geographic types in `src/domain/region.ts` from the approved provincial
instance in `src/data/province-region.ts`. All province consumers, the development
browser import, performance fixture generator and database content cases now use
the data module. The isolated integration archive and content-input hash manifest
include it. No algorithm, polygon coordinate, filtering rule or public contract
changed; no compatibility re-export was added.

Passed: TypeScript, 81 unit tests, eight database artifact tests, migration
verification, two release tests, isolated public-content test and connected build.
All 19 static output files are byte-identical to stage 3. The full disposable
PostgreSQL/HTTP suite passed at `2026-10-23T16:06:48.374461+00:00`: 96 SQL cases,
two storage races, eight migration lifecycle, 16 role, 12 identity, 12 account,
17 ownership, 18 content and seven public DB/HTTP cases. All 36 recorded source
hashes and 35 executed built files match the current checkout. Both test
containers were removed; Docker Desktop was started and remains running.
See [stage-4 evidence](../quality/quality-and-risks.md#modular-organization-stage-4-2026-10-23)
and [database validation](../data-platform/delivery/validation.md).

Existing stages remain preserved locally on `develop`, base `f1f329b`, without
commit, push or deployment. No schema, dependency, content or permanent
instruction change was made. B0-01/B0-02 remain unresolved. No new browser/device
or performance acceptance run is claimed; the development browser script's
updated import was syntax-checked, not executed against the blocked dev server.
The selected increment is complete; continue only with justified module changes.

## Historical handoff: modular organization stage 3 - 2026-10-23

After the owner's request to continue, the next selected increment separates
catalog/category validation from configuration. `parseCatalog(value, categories)`
now requires explicit category definitions and no longer imports configuration.
Static composition, the HTTP loader and every direct test caller supply them.
`PublishedCategory` and its unchanged parser moved to `src/domain/categories.ts`.
Defaults, threshold and active-category state/setter remain in configuration;
the HTTP loader retains its existing category update order and error behavior.

Passed: TypeScript, 81 unit tests (three new category tests), two release tests
including static rebuilds, one isolated public-content build test and the
connected build. A static-preview browser smoke passed ten no-JavaScript pages,
discovery/selection/modal and catalog failure/retry with zero external requests
or page errors. This ran against Astro preview, not production Nginx/CSP.
All 18 non-JS static files match stage 2 after normalizing HTML canonical/
alternate links (release tests use an explicit origin) and generated JS names.
JS bytes changed as expected; complete byte equality is not claimed for stage 3.
See [verification](../quality/quality-and-risks.md#modular-organization-stage-3-2026-10-23).

Prior changes remain preserved on `develop` at base `f1f329b`, without commit,
push or deployment. No schema, dependency, configuration values, content, skills
or instruction changes were made. B0-01/B0-02 remain unresolved; no development
browser or PostgreSQL/HTTP integration rerun is claimed. Temporary preview port
4339 was stopped. The selected increment is complete; further changes should
continue to demonstrate a concrete modularity benefit and preserve both modes.

## Historical handoff: modular organization stage 2 - 2026-10-23

The owner requested continuing implementation after stage 1. The selected next
increment is complete locally: move the browser HTTP catalog loader from
`src/data/` to `src/infrastructure/http/load-catalog.ts`, separating network
transport from local catalog data. The discovery entry and six importing test
suites now use that path. Function bodies, exports, fetch injection, endpoints,
cancellation, errors, filtering and connected category installation are unchanged.
There is no compatibility re-export or additional abstraction.

Executed: `npm.cmd run check`, `npm.cmd test` (78 passing), `npm.cmd run build`
and `npm.cmd run build:server` passed. All 19 static output files are byte-identical
to the stage-1 output, which was itself compared to the baseline. Logs, command
exit codes and output manifests are retained locally under
`.cache/modularity-baseline/stage-2-20261023/`. See the
[stage-2 record](../quality/quality-and-risks.md#modular-organization-stage-2-2026-10-23).

Stages 0/1 changes remain preserved and uncommitted on `develop`, base `f1f329b`.
No commit, push, deployment, dependency/configuration/schema/instruction change
or fix for B0-01/B0-02 was performed. No new browser, PostgreSQL/HTTP or device
acceptance run is claimed. This checkpoint completes the selected increment;
further moves require a concrete benefit and a bounded verification plan.

## Historical handoff: modular organization stage 1 - 2026-10-23

The owner authorized stage 1 after reviewing the baseline. It is complete locally
on `develop` at base `f1f329b`, without commit or push. This authorization
supersedes the historical stage-0 stop below only for stage 1. Stop here; later
stages, baseline fixes, permanent instruction changes and delivery remain outside
this authorization.

`src/domain/places.ts` now contains only the `Place` interface and its type-only
contact import. `src/data/static-catalog.ts` owns the unchanged fixture parsing,
draft exclusion, provincial filtering and frozen array. The three value consumers
(discovery shell, catalog endpoint and localized place route) import the data
module directly. Type consumers retain their existing domain imports. No barrel,
compatibility re-export, new abstraction, content or contract change was added.

Executed: TypeScript, 78 unit tests, static build, connected server build and the
isolated public-content build test passed. SHA-256 comparison of all 19 static
output files before/after the refactor was identical. The connected build retains
the baseline `getStaticPaths()` warning. B0-01/B0-02 remain unresolved; development
browser and PostgreSQL/HTTP suites were not rerun for stage 1. See the
[stage-1 verification record](../quality/quality-and-risks.md#modular-organization-stage-1-2026-10-23).

Existing stage-0 documentation edits were preserved. Architecture references now
describe the separated modules. No dependencies, configuration, database files,
tests, skills or `AGENTS.md` changed. Next: owner review of this checkpoint.

## Historical handoff: modular organization baseline - 2026-10-23

The active owner request is incremental modular organization, not the historical
authentication implementation next steps below. A hybrid modular monolith is
accepted as a direction; moves remain conditional on a concrete benefit.
**Stop after stage 0. Do not begin stage 1, fix baseline failures, change permanent
instructions, commit or push without separate owner authorization.**

Stage 0 is complete on `develop`, baseline revision
`f1f329b61e71e28223c0796f2c9717efef457da4`. The
[baseline report](../quality/quality-and-risks.md#modular-organization-baseline-stage-0-2026-10-23)
is the source for exact commands, environment, results and evidence limits;
[project progress](project-progress.md#modular-organization-stage-0-completed---2026-10-23)
records the architecture agreement and stage status. Local raw evidence is in
`.cache/modularity-baseline/stage-0-20261022/summary.json` and adjacent logs/hashes;
it is ignored and may not exist in another checkout.

TypeScript, 78 Node tests, migration/artifact checks, image transforms, static and
connected builds, isolated public-content verification, static-preview browser
smoke and the full disposable PostgreSQL/connected-HTTP suite passed their stated
checks. Development-browser acceptance is blocked by **B0-01**, HTTP 500 with
`require is not defined` from pg, reproduced without a concurrent build. The
legacy generated-HTML verifier has **B0-02**, an image assertion inconsistent with
the approved-media release. Neither issue was fixed; do not report an all-green
baseline or count their failures as new reorganization regressions.

Source/configuration/dependencies/skills/`AGENTS.md` are unchanged. The existing
baseline edit in `docs/quality-and-risks.md` is intentionally preserved; this
traceability update also changes `docs/project-progress.md` and this file.
Temporary Astro ports 4338/4339/4340 were closed, test containers were removed,
and Docker Desktop remains running. Unrelated containers were left untouched.

Next action: present this checkpoint for owner review and wait for the selected
next scope. If a stage is authorized, preserve public behavior and both execution
modes, update every affected reference, distinguish baseline defects from new
regressions, and report checks and remaining risks before requesting the next
stage. Do not treat older commit/push approvals in this file as new authorization.

## Content and public server delivery checkpoint - 2026-10-22

The owner authorized commits and push of the content review and connected public
server on `feature/catalog-content-review`, tracking the same branch on `origin`.
Ownership `35bdf37` has already been merged into `origin/develop` by PR #34
(`e7c0ce7`). Earlier local/uncommitted and no-push statements below are historical;
check the live branch refs for the delivery result. Implementation and traceability
are delivered as separate commits without changing the published history.
Implementation commit: `009104f`
(`feat(catalog): add content review and connected public server`).

Delivery checks passed: 78 unit tests, TypeScript, migration/snapshot verification,
eight artifact tests, two static release checks and one public-content build test.
The previous PostgreSQL/HTTP evidence was reused only after matching 35 recorded
source hashes, 911 archived non-Markdown files and 35 built files. No integration
rerun or deployment occurred during delivery. [Validation](../data-platform/delivery/validation.md)
records the prior run and current checks.

Next: secure HTTP identity with cookies, origin/CSRF validation, shared atomic
throttling and body/time limits, then login and protected role/account/review/report
flows. Media registration/processing, erasure/restore, production Node deployment
and device/performance validation remain pending. Use the existing plans and
runbook linked below; do not treat the public read-only server as completed
authentication or production deployment.

## Latest continuation: connected public Node runtime - 2026-10-22

Continued on `feature/catalog-content-review`, preserving its uncommitted content
review slice. Last commit remains ownership `35bdf37`; no new commit/push/branch
switch was requested. Installed pinned app `@astrojs/node` 9.5.5, `pg` 8.23.1 and
dev `@types/pg` 8.23.1 after explicit dependency download approval, without scripts.

Delivered opt-in isolated server build, bounded runtime pg pool with explicit
target/privilege/TLS checks, eighth migration/public projection, anonymous catalog
and detail JSON, shared localized SSR articles, authorized local derivatives,
content-derived revalidation, generic 404/503 and dynamic approved categories.
Connected browser bundles/public output exclude static visitor prices and fixture
photographs; approved arrival is used for directions. Default static build and
existing Nginx deployment remain available. No authentication or management HTTP
operation is exposed. The existing backend identity/review services remain trusted
server primitives awaiting their complete HTTP controls.

Final PostgreSQL 18.6 / Node 24.22.0 disposable run finished
`2026-10-22T21:45:13.483012+00:00`: **7 public DB/HTTP cases**, 18 content cases,
17 ownership cases, 12 account cases, 12 identity cases, 16 role cases, eight
migration lifecycle cases, 96 SQL cases and two storage races passed. The real
built Node process ran only in the networkless test namespace and was stopped;
both containers, scratch databases, fixtures and test roles were removed. All
reported source hashes and **35 built files** were matched to the executed archive.
Also passed **78 unit tests**, **8 artifact tests**, TypeScript, artifact verification,
static/server builds and **2 static release checks**. No browser/device acceptance
or capacity result is claimed. [Runbook](../data-platform/catalog/connected-server.md),
[plan](../data-platform/catalog/public-server-plan.md) and [evidence](../data-platform/delivery/validation.md).

Next: secure HTTP identity (session cookies, origin/CSRF validation, shared atomic
throttle/body/time limits), then login/role UI and protected account/review/report
routes. Media registration/processing, erasure worker/manifests/restore, production
Node image/ingress/secrets/resources and real-device/performance checks remain.
Do not provision real users or migrate/import a real catalog at this checkpoint.
All new content/server work remains local/uncommitted; no image download, real
account/database migration/import, public ingress or deployment occurred.

## Latest continuation: typed content and grouped review ? 2026-10-22

Owner requested committing the ownership slice and continuing on another branch.
Created `35bdf37` (`feat(catalog): add reviewed ownership transactions`) on
`feature/ownership-review-workflow`, then created dependent branch
`feature/catalog-content-review` at that commit. No push or merge was requested.
Earlier no-commit/next-content statements below are historical.

Implemented locally: typed content service/port and PostgreSQL adapter, seventh
forward-only migration, private logical-ID registry and four narrow runtime
functions. Draft saves normalize complete category/place snapshots and preserve
ownership members. Submission freezes a validated complete set; administrator
approval atomically activates exact reviewed category/place heads and ownership
with one catalog increment and audit. Rejection and decision retries preserve
public state/history. Stable public IDs, category dependencies, subtype PEN/USD
prices, required media/source evidence, verified provincial marker/arrival,
stale/ABA bases, removal blocks and cross-place logical IDs are enforced.
The six prior migration hashes remain unchanged. Trigger search-path fixes are
contained in the new migration; private ring coordinates exactly match the
existing GeoJSON. Pre-service item lineage is seeded during upgrades.

Final disposable PostgreSQL 18.6 / Node 24.22.0 run finished
`2026-10-22T20:42:58.086749+00:00`: **18 content cases**, 17 ownership cases,
12 account lifecycle cases, 12 identity cases, 16 role cases, eight migration
lifecycle cases, 96 SQL cases and two storage races passed. Both containers,
scratch databases, test roles and fixtures were removed. Final source hashes
match the report; six baseline hashes were independently checked. Also passed
**72 unit tests**, **8 artifact tests**, TypeScript, artifact verification, Node
syntax, warning-as-error Python compilation and the final static build (12 pages).
[Plan](../data-platform/catalog/content-review-plan.md), [runbook](../../database/README.md),
[evidence](../data-platform/delivery/validation.md) and test guide record limits.

Next: scoped Astro Node/pg integration and shared approved public projections,
with cookie/origin/CSRF/throttle/body limits before exposing authentication; then
role/mobile screens, media/source registration, reports/metrics and operational
erasure/restore. Content services reference pre-registered assets/sources only.
Ownership editing in mixed drafts still uses the explicit reconciliation sequence
in the runbook. No HTTP/browser/real content verification is claimed. The current
static deployment cannot execute these backend services.

Content changes remain local/uncommitted on the new branch. No dependency/image
download, real bootstrap/account/migration/import or deployment occurred.

## Latest continuation: reviewed ownership transactions ? 2026-10-22

Implemented locally on `feature/ownership-review-workflow`, from clean `develop`
at merged PR #33 (`efcabda`). Earlier next-ownership statements below are historical.
Typed service/port, PostgreSQL adapter and sixth forward-only migration now support
private business preparation, ownership request creation/read, expected-version
full-set draft saves, frozen submission, administrator approval/rejection and exact
decision retries. Transfers/releases resolve account ownership conflicts without
rewriting frozen proposals. Operators access their own requests; administrators
can edit drafts with separate author/actual-actor attribution. Approval rechecks
active owner roles and every business base, then atomically changes assignments,
business versions, catalog revision and audit. Mixed place/category requests fail
closed until their whole-graph validator is implemented. Six explicit runtime
entry points; four helpers and raw private tables remain denied.

Final disposable run finished `2026-10-22T20:19:12.450407+00:00` on PostgreSQL
18.6 / Node 24.22.0: **17 ownership cases**, 12 account cases, 12 identity cases,
16 role cases, eight migration lifecycle cases, 96 SQL cases and two storage races
passed. Both containers, scratch databases, fixture data and test roles were
removed. Report source hashes and all five prior migration hashes were verified.
Also passed 69 unit tests, seven artifact tests, TypeScript, artifact verification
and the final static build (12 pages). Node syntax, warning-as-error Python
compilation and `git diff --check` passed. No browser/HTTP acceptance run.
See [plan](../data-platform/catalog/ownership-workflow-plan.md),
[runbook](../../database/README.md) and [evidence](../data-platform/delivery/validation.md).

Next: typed place/category draft snapshots and grouped content+ownership review,
including final-graph subtype/pricing, media-rights, geographic/arrival, source,
removal and dependency checks. Replace the ownership-only mixed-member guard
only with that complete validator. Then integrate Node/pg HTTP/SSR and security
controls, public approved projections, role/mobile screens, reports/metrics and
operational erasure/restore. Current static deployment cannot run these services.

No real account/database migration/import, dependency/image download, commit,
push or deployment occurred. Changes remain local/uncommitted on the feature
branch. The user requested continued implementation; commits/push are not inferred.

## Feature finish checkpoint — 2026-10-22

Owner invoked global `feature-finish` after committing implementation/tests/docs
as `58db09d` on `feature/admin-account-lifecycle`. Documentation review retains
the accepted reference/runbook structure and completed/pending scope. Current
identity/role source hashes match the passing disposable report; five migration
artifacts and 149 local links were reverified. Unit/build/database suites below
are prior executed results for the unchanged source, not a fresh test execution.
This documentation checkpoint records the requested normal push to configured
`origin`; verify live remote refs when resuming. No force, PR merge, real account,
real migration or deployment is included. Next remains frozen draft/submission/
approval with reviewed ownership transfers, then controlled HTTP/SSR integration.

## Account lifecycle source delivery — 2026-10-22

Owner requested committing the completed account lifecycle implementation, tests
and documentation on `feature/admin-account-lifecycle`. This commit supersedes
the local/uncommitted statements in the continuation below. Validation results
remain those recorded there; no new database test run, push, merge, real account
or deployment is part of this delivery. Next remains frozen draft/submission/
approval and reviewed ownership transfers, followed by controlled HTTP/SSR.

## Latest continuation: administrator account lifecycle — 2026-10-22

Owner requested a branch and continuation after PR #32 was merged. Current work
is local/uncommitted on `feature/admin-account-lifecycle`, created from clean
`develop` at `0a364a5`. Older source delivery statements below are historical.

Delivered typed account service/port, PostgreSQL adapter and fifth forward-only
migration: protected account lookup, temporary account creation/reset, versioned
role/status changes, all-session revocation, atomic attributed audit and concurrent
last-active-administrator protection. Eleven explicit runtime identity/account
entry points; internal administrator/projection helpers and raw private tables
remain denied. All four published migration hashes are preserved. Incompatible
current/draft/submitted ownership blocks role changes with `assignment_conflict`;
no frozen request is rewritten. Owner disabling retains recovery associations.
See [plan](../data-platform/identity/account-lifecycle-plan.md), [runbook](../../database/README.md)
and [evidence](../data-platform/delivery/validation.md).

Final disposable PostgreSQL 18.6 / Node 24.22.0 run finished
`2026-10-22T16:21:38.626192+00:00`: 12 new account cases, 12 identity cases,
16 role cases, eight migration lifecycle cases, 96 SQL cases and two storage
races passed. Also passed 66 unit tests, seven artifact tests, TypeScript,
artifact/syntax checks, Python compilation and static build. Both containers,
scratch databases, test roles and fixtures were removed. Preliminary test-budget
and stale-history-assertion failures/corrections are recorded in validation.

Next: frozen draft/submission/approval transactions, including reviewed ownership
assignment/transfer needed to resolve account role conflicts. Preserve atomic audit,
current role/assignment checks, optimistic bases, frozen versions and safe retries.
Ownership activation must lock/recheck owner account before writing; follow the
documented lock ordering when combining identity and business mutations. Then
integrate Astro Node/pg and HTTP cookie/origin/CSRF/throttle/body-limit controls
before exposing authentication, followed by role/mobile screens and operations.

No new dependency/download, real account/migration/import, HTTP route, commit,
push or deployment occurred. Existing static deployment cannot execute these
services; do not provision real users yet. Runtime remains trusted server authority.

## Source delivery checkpoint — 2026-10-22

The owner requested one commit per implementation followed by branch push.
Created these source commits on `feature/database-role-isolation`:

- `c491039` — `feat(database): isolate migration and runtime roles`.
- `c30546f` — `feat(identity): add administrator bootstrap and session transactions`.

The role commit was independently tested from an isolated export against the
three baseline migrations: 16 role cases, eight migration lifecycle cases, 96 SQL
cases and two storage races passed. The final identity source matches the passing
four-migration report (12 identity cases plus the retained suite). Also verified
63 unit tests, seven artifact tests, TypeScript, static build, preserved baseline
hashes, 14 public output files and 112 local documentation links. No raw reports,
dependencies, credentials or cache exports are included in source delivery.

This documentation commit preserves the previously pending checkpoint notes and
records continuation. Earlier local/uncommitted/no-push statements below describe
their original implementation steps and are superseded by this source delivery.
Check live Git refs for remote synchronization when resuming; no PR merge or
deployment is included. No real database, administrator or other account was
provisioned. Next remains administrator account lifecycle/last-admin safeguards,
then frozen draft/submission/approval and controlled HTTP/SSR integration.

## Latest continuation: identity use cases and session transactions — 2026-10-22

The owner requested continuing pending backend work after discussing the modular
architecture. Continued on `feature/database-role-isolation`, preserving all
earlier local work. Source is local/uncommitted; no new branch/commit/push or real
database/account/deployment was performed.

Delivered: `src/application/identity` use cases/ports, pure password policy,
PostgreSQL/security adapters and a private-TTY offline first-administrator CLI.
Native async Node Argon2id supplies the selected floor without a new dependency.
The new fourth versioned migration isolates identity functions, denies PUBLIC
and allows runtime only seven explicit credential/session/password entry points;
bootstrap/internal context helpers remain denied. No raw runtime table writes,
private SELECT or catalog mutation grant was added. All three baseline hashes
are preserved. See [identity plan](../data-platform/identity/identity-implementation-plan.md),
[runbook](../../database/README.md) and [evidence](../data-platform/delivery/validation.md).

Validated bootstrap/audit atomicity and observed competing bootstrap locks,
temporary password restriction/expiry, token digest storage, idle/absolute expiry,
current role/status, credential-version checks, reauthentication, password-change
audit rollback, all-session revocation/token rotation and concurrent password
change. Final run finished `2026-10-22T15:56:34.203708+00:00`: 12 identity cases,
16 role cases, eight migration lifecycle cases, 96 SQL cases and two storage
races passed on PostgreSQL 18.6 / Node 24.22.0. Also passed 63 unit tests, seven
artifact tests, TypeScript, Node syntax, Python compilation and static build.
Temporary databases/test roles/fixtures/containers were removed. Initial shell
quoting and LF/CRLF comparison failures/corrections are recorded in validation.

Resume with:

1. Finish administrator-controlled operator/owner provisioning, password reset,
   status/role changes, assignment reconciliation and last-active-administrator
   safeguards. Use advisory lock `(846207,1)` before account locks; reuse existing
   account/session/audit transactions and narrow grants. No public registration.
2. Implement frozen draft/submission/approval with atomic audit, current-role/
   assignment checks, optimistic bases, reviewed versions and safe retries.
3. Integrate Astro Node/pg runtime and approved shared HTML/API projections;
   implement cookie/origin/CSRF/throttle/body-limit controls before exposing login.
   Preserve anonymous map behavior, stable localized URLs and no-JS public pages.
4. Continue the role/mobile screens, owner inbox, metrics and full operational
   erasure/restore/host/device gates already recorded in prior checkpoints.

Trust boundary: runtime is a trusted server credential and can call the granted
identity functions; the application verifies passwords before SQL. Database
privileges do not protect identity from a compromised server. Previously resolved
principals must not replace current session/role checks inside future mutations.
No real administrator bootstrap or HTTP route/cookie exists in the current static
deployment; the CLI must not be used for real onboarding at this checkpoint.
No downloads or runtime dependency installation occurred. Existing source/media,
license/currency, device and production-validation gaps remain open.

## Latest continuation: database role isolation — 2026-10-22

The owner requested a fresh branch after synchronization, then confirmed Docker
was running and authorized continuation. A fresh fetch verified `develop` and
`origin/develop` had zero divergence at `0b71b48`; created
`feature/database-role-isolation` and carried the two existing uncommitted
documentation edits forward. This section supersedes the next-step role work and
current-branch statements in earlier checkpoints below.

Delivered locally: transactional explicit-target bootstrap of `tingo_migrator` and
`tingo_runtime` NOLOGIN groups; owner-specific default privileges before migrations;
CLI enforcement of a restricted login and effective migration-group ownership.
Bootstrap rejects nonempty databases, reused cluster role names and wrong expected
database names. Runtime has reference-table reads only, no private reads or raw
writes. Future scoped transaction grants must be added with service tests.
Published SQL migrations/manifest/snapshot and app dependencies are unchanged.
See [plan](../data-platform/identity/database-role-plan.md), [runbook](../../database/README.md)
and [executed evidence](../data-platform/delivery/validation.md).

Passed on PostgreSQL 18.6 / Node 24.22.0: 16 actual separate-login role/permission
cases, eight migration lifecycle cases, 96 SQL cases and two storage races. Run
finished `2026-10-22T15:28:32.813216+00:00`. Seven artifact tests, TypeScript and
58 existing unit tests also passed; Node syntax and warning-as-error Python
compilation passed. The initial sandbox Docker config/context read failed with
Access is denied; the authorized outside-sandbox run passed. Role test database,
all created login/group roles, migration scratch databases and both containers
were removed. No network, image/dependency downloads, binds or published ports.

Next: controlled synthetic administrator provisioning/session policy and the first
draft/submission/approval transaction slice. Choose narrowly scoped database entry
points/grants that preserve frozen submissions and audit rather than granting
runtime blanket table DML. Validate current role/assignment, optimistic bases,
atomic audit, retries and concurrent decisions before enabling backend writes.
Then proceed with scoped Astro Node/pg integration and approved public projections.

Current changes are local and uncommitted on `feature/database-role-isolation`;
no commit/push, real migration/login/application account, catalog import or
deployment was performed. Existing source/license/media/manual-device and
operational erasure/restore gaps remain open. Raw reports stay ignored under
`.cache/postgres-migrations/`; the runbook/evidence retain reproducible commands.

## Latest continuation: delivered, merged and develop synchronized — 2026-10-22

This is the current checkpoint; earlier uncommitted, push-pending and branch
statements below describe historical steps. The owner requested documentation
of completed/pending work and synchronization of local develop with the remote.

Delivered source commits on `feature/access-platform-requirements`:

- `943dfc8`: shared links open public places directly; price alerts use an internal
  staff inbox. Optional report notes remain outside the initial contract.
- `45ff294`: stack ADR, report/metrics/removal design, versioned SQL migrations,
  isolated tool package, tests and traceability documentation.
- `c0993a7`: preexisting k6 summaries and script, explicit target configuration and
  provenance limits. No live performance run was performed in this work.
- `aaaf96e`: preexisting staging-basemap documentation checkpoint correction.

Push completed and the live remote feature ref was verified at
`aaaf96e36c5d5f45ec9cc734827ff91ec463ec7a`. A subsequent fresh `git fetch origin`
confirmed [PR #31](https://github.com/paultarazona/TinGO/pull/31) merged the work.
Switched to clean local `develop` and fast-forwarded it from `766975a` to
`0b71b48` (the PR merge). Local and fetched remote develop are synchronized;
this session did not perform the remote PR merge or a deployment.

Completed scope: Astro/TypeScript/Leaflet retained; Node 24 + compatible Astro
Node adapter selected for the future server; PostgreSQL 18, pg 8.23.1 and
node-pg-migrate 9.0.0 selected. Three versioned migrations, normalized checksum
manifest, generated review snapshot, explicit-target CLI and isolated lockfile
are implemented. The 48-table schema supports report/review metadata, aggregates,
erasable typed content, internal UUIDs/public-ID mappings and redaction guards.
See [ADR-013](../adr/ADR-013-connected-platform-stack.md),
[runbook](../../database/README.md) and [evidence](../data-platform/delivery/validation.md).

Recorded checks: seven artifact tests, eight migration lifecycle cases, 96 SQL
cases, two independent-connection storage races, TypeScript and 58 existing unit
tests passed. Temporary containers/scratch databases/fixtures were removed.
These are prior executed results; this documentation/synchronization checkpoint
does not rerun the database suite or claim a new performance/browser result.

Resume in this order:

1. Verify Git state and create the next feature branch from synchronized develop
   when starting implementation. Preserve these local documentation edits.
2. Implement and test separate migration/runtime database roles with least
   privilege, including protection of schema, audit and frozen submissions.
3. Build the first synthetic backend transaction slice: controlled administrator
   provisioning/session policy, then draft/submission/approval with atomic audit,
   current-role/assignment checks, stale bases and safe retries. No real account
   bootstrap or catalog migration has been performed.
4. Integrate the selected Astro Node adapter/pg into the application in a scoped
   server-rendering change. Preserve anonymous discovery, stable localized URLs,
   readable no-JS place pages and identical approved HTML/API projections. Current
   Nginx/static deployment cannot execute the planned backend.
5. Implement the confirmed entry/login and mobile role journeys, owner inbox,
   report workflows and administrator dashboard/aggregate collection. Proposed
   analytics/freshness/triage defaults still need engineering validation; do not
   claim unique visitors or invent historical metrics.
6. Finish all-copy erasure, blocked-approval enforcement, shared-media handling,
   immediate serving denial, cleanup worker, independently durable removal
   manifest and a restore drill before enabling removal on real content.
7. Validate host resources, deployment secrets/proxy/CSP/cookies, actual device/
   accessibility behavior and measured performance. Real catalog import and
   deployment remain separate authorized steps; boundary-source terms/currency
   investigation remains deferred and existing source/media gaps remain open.

This checkpoint edits only `docs/session-handoff.md` and
`docs/project-progress.md`, locally and uncommitted on develop. No new source
commit/push, branch deletion, dependency installation, real migration or deployment
is included. `.atl/`, dependencies and raw `.cache/` evidence remain ignored and
preserved on disk. Next feature work must carry these notes forward safely.

## Authorized commit delivery — 2026-10-22

The owner requested committing all work to prepare for push. Delivery groups are:
the connected-platform design/versioned migrations/tooling/storage evidence;
the preexisting k6 script and historical summaries with provenance limitations;
and the preexisting staging-basemap documentation correction. Commit hashes are
recorded in Git history. No push, merge, deployment or real migration is performed
by this commit-preparation request.

The generated `.atl/` registry/cache contains workstation paths and is now ignored;
its files remain on disk. node_modules, bytecode and raw `.cache/` evidence remain
ignored. Existing performance summaries are included as supplied artifacts, not
newly verified capacity evidence. Their script now requires an explicit target;
syntax and both JSON summaries passed checks, with no traffic generated.
Previous uncommitted/excluded-work notes below describe earlier checkpoints and
are superseded only for this authorized source delivery.

## Stack selection and versioned migrations — 2026-10-22

The owner requested a system-appropriate scalable/maintainable stack, versioned
migrations and full traceability. [ADR-013](../adr/ADR-013-connected-platform-stack.md)
selects the Astro/TypeScript modular monolith on Node 24, compatible Node adapter
9.5.5 for the future SSR slice, PostgreSQL 18, pg 8.23.1 and node-pg-migrate 9.0.0.
Compatibility metadata and official lifecycle documentation were checked; actual
SSR build/deployment remains unimplemented. ADR-012's working frontend is retained.

Implemented three [versioned migrations/runbook](../../database/README.md), checksum
manifest, exact generated review snapshot, guarded opt-in CLI and isolated
`tools/database` package/lockfile. Authorized dependency installation added 36 tool
packages without lifecycle scripts; app runtime dependencies are unchanged. No
image download occurred. The [implementation plan](../data-platform/delivery/migration-plan.md)
and [validation evidence](../data-platform/delivery/validation.md) distinguish delivered scope.

Passed: seven artifact tests; eight actual migration lifecycle cases; 96 SQL cases;
two real storage races; TypeScript check and all 58 existing unit tests. The full
database run finished `2026-10-22T14:25:21.854396+00:00` on
PostgreSQL 18.6 / Node 24.22.0. Both exact test-created containers, scratch databases
and concurrency fixtures were cleaned up; no network, ports or host binds. The
read-only-root Docker cp failure was corrected by streaming into tmpfs. Evidence
is isolated in `.cache/postgres-migrations/`; earlier storage reports are retained.

Branch remains `feature/access-platform-requirements`, last commit `943dfc8`;
the implementation is uncommitted and no push was requested. Unrelated staging
basemap, `.atl/` and performance-test work remains preserved. No real environment
database, account provisioning, frontend/runtime behavior or deployment changed.
Next: least-privilege migration/runtime roles and the first synthetic transactional
backend slice with the selected pg driver, then controlled SSR adapter integration.
Do not mark old unversioned databases as migrated or restore erased values via Down.

## Revised disposable SQL and concurrency evidence — 2026-10-22

On `feature/access-platform-requirements`, implemented the storage subset of the
[report/metrics/removal design](../data-platform/requirements/reports-metrics-removal-design.md):
48 tables, 27 explicit indexes and four revision redaction guards. Internal UUIDs
separate retained metadata from erasable public-ID mappings and typed payloads.
The schema also models report reviews, daily counts, removal metadata, cleanup
tasks and transient locators. Controlled rejection codes replace retained free
text; optional explanatory notes are separately erasable.

The pinned PostgreSQL 18.6 suite passed 96 SQL cases and two independent-connection
storage races (aggregate upserts and redaction versus resurrection). Final run
finished `2026-10-22T14:06:26.713460+00:00`; all nonseed public tables were empty and
the exact temporary container/anonymous volumes were removed. Docker Desktop was
started; the image was already cached. No network, binds or published ports.
The initial SQLSTATE expectation correction and hashes are recorded in
[validation](../data-platform/delivery/validation.md). Python warning-free compilation passed.

No real migration, catalog import, new dependency, backend/HTTP service, account
provisioning, commit/push or deployment occurred in this step. Prior 51-case and
design-only statements below are historical. Unrelated `.atl/`, performance-test
and staging-basemap work remains preserved. Next: select runtime/driver/migration
tooling, prepare versioned migrations and one synthetic transactional slice with
restricted grants; complete mobile screens and validate the full assignment,
approval, all-copy erasure and restore workflows before real use.

## Scoped commit and report/metrics/removal continuation — 2026-10-22

Committed the six confirmed-decision documents at `943dfc8` on
`feature/access-platform-requirements`, based on synchronized develop `766975a`.
No push was requested or performed. Existing staging-basemap, `.atl/` and
`performance-tests/` changes were excluded and preserved.

The new [technical proposal](../data-platform/requirements/reports-metrics-removal-design.md)
defines report/review stores and authorization/retry rules, aggregate route/day
metrics, erasable typed payloads, metadata envelopes, removal outbox and independent
restore manifest. It includes proposed HTTP operations, mobile/direct-entry
acceptance, compatibility, migration sequence and planned failure/race cases.
Optional notes are excluded from the first DTO; analytics/triage defaults remain
engineering proposals. SQL and application files are unchanged; the previous 51
SQL cases do not validate this extension. This continuation remains uncommitted
after the requested decision commit unless a later checkpoint records otherwise.

Next: revise disposable SQL/fixtures to reflect the proposal, validate constraints
and transactional races, then finish screen flows and runtime/tooling selection.
Real migration/deletion, dependency installation and deployment remain outside
this design continuation. Serving denial, independent manifest storage and backup
operator depend on the chosen environment.

## Shared-link and report-channel confirmation — 2026-10-22

The owner confirmed that shared links open the public place directly for better
visitor experience, bypassing the ordinary welcome/login gate, and accepted the
internal staff inbox for owner price-status reports. Optional short notes remain
a proposal, not an owner-confirmed requirement. These answers supersede the
pending direct-link/channel statements in historical checkpoints below.

Updated the entry/report requirements, decision record, closure review and contract
context. Direct-entry acceptance covers anonymous/authenticated sessions, preserved
target/locale, no automatic public-page GPS and unavailable-target privacy.
Gitflow continuation: fetched origin, verified PR #30 merged the previous design,
fast-forwarded local develop to `766975a` and created
`feature/access-platform-requirements` from that commit. All pending tracked and
untracked work was restored without conflicts. The owner subsequently authorized
a scoped commit of these decisions and continued design; push is not requested.
Next: design report/aggregate stores and contracts, erasable revision payloads and
mobile journeys. This checkpoint changes documentation only; no application/SQL
changes, SQL test rerun or deployment is claimed. Unrelated staging-basemap,
`.atl/` and `performance-tests/` work is excluded from the scoped commit.

## Authorized design delivery — 2026-10-21

The owner requested a separate branch, scoped commits and push. Created
`feature/access-data-platform-design` from `develop` at `f1c238c`; a fresh
`git fetch origin` confirmed local/remote develop had zero divergence before
branch creation. This supersedes historical no-commit/no-push restrictions for
the scoped design/test delivery only; no merge, deployment or real database
migration is requested.

Commit groups: requirements/owner decisions (`91b3008`), PostgreSQL architecture/
revision/contracts (`f70d2dd`), then isolated SQL tests, evidence/quality and this
continuation record. Git history records the third commit's hash. The authorized
push target is `origin/feature/access-data-platform-design`; remote success is
verified after push rather than assumed by this pre-push checkpoint.

Checks for delivery: static structure (32 tables, 51 compatible FKs, 20 indexes),
local documentation links and whitespace passed. The recorded PostgreSQL 18.6
51-case inputs/hashes are unchanged and match the successful fixture rollback/
container cleanup report; SQL was not rerun for documentation-only edits. New
dashboard/report/redaction scope remains unimplemented and outside that result.
Two UI/report clarifications remain pending as recorded below.

Excluded preexisting local work is preserved: `.atl/`, `performance-tests/` and
`docs/deployment/staging-basemap.md`. Ignored `.cache/` helpers and raw workstation
reports are not part of source delivery. No production application files changed.

## Landing, dashboard, owner alerts and audit retention — 2026-10-21

Owner answered the closure review: common initial landing/login over existing map
for every role/tourist; administrator catalog overview and website metrics;
operator category/item/content/image tasks on mobile; owner changed/unchanged
price alerts; audit metadata only for removed information; quality delegated.
The [extension](../data-platform/requirements/landing-dashboard-alerts.md) defines PLATFORM-FR-017–021,
data flows, minimal aggregate-metric proposal, owner alert handling and redaction
implications. PLATFORM-QR-010–016 select measurable initial quality targets.

Two asynchronous clarifications remain: direct shared-link welcome behavior and
internal alert inbox/optional note. Recommendations remain proposals until answered.
Owner reporting supersedes absolute read-only language, but gives no direct
catalog editing/publication or admin analytics access. The 51-case SQL snapshot
has no report/metric stores and retains payloads; redesign is required for the
new metadata-only policy before complete migration readiness. No SQL/app test,
account, telemetry collection, real deletion, source delivery or deployment occurred.

Next: incorporate the pending answers, then design the added stores/contracts,
erasable revision payloads and mobile journeys. Bulk migration remains deferred.

## Requirements closure review — 2026-10-21

Owner explicitly requested `01-requirements-engineering` review of remaining
definitions. The [assessment](../data-platform/requirements/requirements-review.md) finds the
backend foundation sufficiently defined, but not the full access UI/public
release. Remaining gaps: entry/direct-link lifecycle, role destinations/mobile
flows, stale-content behavior, private history/contact/backup retention and
measurable operating acceptance. Submitted-request cancellation may be deferred.
Technical library choices and missing real content/device evidence are engineering
or validation work, not reasons to reopen confirmed business rules. Corrected
stale access-document open-rule text and the quality record's old 50-case sentence.
This review changes documents only; no new SQL/app tests or implementation.

## Confirmed access/content decisions and extended SQL validation — 2026-10-21

The [owner decision record](../data-platform/requirements/owner-decisions.md) is authoritative over
earlier proposals: first admin via controlled database bootstrap; admin creates
operators/owners; operator proposes owner-business/place-business assignments for
administrator activation; one owner per business, several businesses per owner.
Administrator has full application authority, including self-approval and audited
editing of others' drafts; submitted snapshots remain frozen.

Required content: name/primary image and relevant description, room prices for
hotels, accessible restaurant menu/highlighted dishes, explicit free/paid entry
and prices when charged. PEN/USD are explicit quote currencies, not tied to locale
or automatically converted. Delegated policies select image/location evidence,
30-minute idle/8-hour absolute sessions, recent reauthentication, Argon2id and
admin-managed expiring temporary credentials. No real account/bootstrap was run.

Updated draft SQL has 32 tables, 51 typed/keyed FKs and 20 indexes; all 51 SQL cases
passed on the pinned disposable PostgreSQL 18.6 image. Fixtures rolled back and
the exact test container/database was removed. The [validation record](../data-platform/delivery/validation.md)
records the current hashes. Earlier 29-table/32-case checkpoints below are history.
No public runtime, production database, real catalog migration, dependency,
commit/push or deployment changed. This remains schema/design/test work.

Next: implementation planning for versioned migrations, the selected runtime/driver
and transactional account/review slices. Mobile/direct-link entry UX and environment
resources still need resolution. Bulk migration remains deferred.

## Isolated PostgreSQL validation and confirmed policies — 2026-10-21

The owner confirmed administrator self-approval with recorded authorship/decision,
and draft retention without automatic deletion. Requirements and contracts now
reflect both choices; editing other authors' drafts and provisioning remain open.

The new [database suite](../../tests/postgres/README.md) applies the SQL draft to a
fresh PostgreSQL 18.6 container and passed 32 SQL cases. This includes actual
constraint failures, illustrative approved-head queries and an explicit direct-DML
freeze bypass demonstration. It does not deliver or validate backend authorization,
approval transactions, concurrent writers or frontend integration. See the
[validation record](../data-platform/delivery/validation.md) for environment and scope.

Docker initially required sandbox elevation and its engine was stopped. Docker
Desktop was started, and the official pinned PostgreSQL image was downloaded
with command approval. Test execution used no network, published ports, host bind
or named volume. Temporary fixtures rolled back and the created container/database
was removed. Docker Desktop and the cached test image remain available.
No existing project database, runtime package, real catalog import, commit/push
or deployment was changed. Bulk migration remains deferred. Branch is `develop`.

Next: select migration/driver/runtime tooling and provisioning; prepare versioned
migrations and one synthetic transactional slice. Keep current public behavior
while building the backend. Prior design-only statements below are historical.

## Revision design continuation — 2026-10-21

The owner asked to continue from the PostgreSQL/access design. Updated the SQL
review artifact with change requests, typed place/category revisions, public head
pointers and revision-scoped children (including prices and media alt text).
The [revision design](../data-platform/design/revision-design.md) records grouped submissions,
frozen snapshots, base-version conflicts, atomic activation/rejection, decision
retry attribution, deletion/recovery and planned acceptance. Management HTTP
contracts now target proposals instead of live rows. No application/runtime,
database, migration, import, dependency, commit, push or deployment was changed.

Current local branch is `develop`, HEAD `f1c238c` (merge PR #28). Earlier staging
branch/integration checkpoints below are historical. Existing local documentation,
`.atl/` and `performance-tests/` work was preserved. Conversation is Spanish by
owner request; engineering artifacts remain English.

Static verification passed: 29 tables, 42 typed/keyed FKs, 19 indexes and 25 local
Markdown file links; no obsolete live-write contract routes. `git diff --check`
passed. The local checker needed index-format matcher corrections before passing;
see quality-and-rollout.md. No PostgreSQL parser/execution, constraint or concurrency
tests were run, and no application regression results are claimed for this design.

Next: review grouped requests, administrator direct-edit/self-approval and draft
retention; resolve account provisioning and PostgreSQL/runtime/tool choices before
isolated migration validation. Bulk migration remains deferred. The SQL describes
storage constraints; application enforcement and backend tests are not delivered.

## Staging basemap continuation checkpoint — 2026-10-20

The owner requested saving and documenting progress. At inspection, the tree was
clean on `chore/dokploy-preparation`, HEAD
`2b0586477188007adf3b90a59446a921cfb7e4ee`
(`fix(map): enable OpenStreetMap basemap in private staging`). Its 13-file change
contains the implementation, regression tests and [basemap review/runbook](../deployment/staging-basemap.md).
The local `origin/chore/dokploy-preparation` tracking ref matches HEAD; no fresh
remote query was made for this documentation checkpoint. This turn creates no
commit, push, merge, branch change, deployment or infrastructure change.

The existing OSMF Standard raster provider is retained. Previously, a development
mode/loopback gate disabled production tiles and Nginx CSP independently blocked
external tile images. The fix allows the exact `tingo-staging.zentrycorp.dev`
hostname plus loopback development, preserves `?tiles=off`, and adds only
`https://tile.openstreetmap.org` to CSP img-src. Attribution, provider privacy/terms
links, request controls and all other security directives remain in place.

Recorded final verification: TypeScript passed; 58 unit tests; two release-build
tests; image-service, public-content and dev/build-isolation checks; five container
results including both browser scripts; two province viewports, 18 geolocation,
four category and 23 recovery scenarios. Production-host browser tests exercised
mobile/desktop maps, filters, simulated GPS, navigation, retries and negative CSP
checks using synthetic intercepted tiles, with no live OSMF/staging traffic.
Initial test failures, corrections and the isolated recovery rerun are documented
in the basemap review. These results are not rerun by this documentation-only turn.

Next: review/authorize integration of this commit into `release/v1.0.0`; recheck
the live branch tip rather than relying on stale tracking refs. After separately
authorized source delivery/deployment, build with the real staging origin and new
approved source SHA, then perform a bounded manual HTTPS/provider/cache/GPS smoke
check. Real private-ingress denial, effective upstream CSP, residual security-risk
acceptance (proposed expiry 2026-10-27), build controls and restricted-source-media
rights remain open. GO for scoped integration review; deployment is a separate
gated decision. Existing staging deployment is owner-reported, not inspected here.

This checkpoint supersedes earlier uncommitted and tile-disabled statements for
the named staging host only. Earlier sections remain historical. Follow the
current AGENTS.md English communication convention over historical preferences.

## Local commit authorization — 2026-10-20

The owner approved a local commit of exactly the 24 files in the
[final review manifest](../deployment/commit-review.md), on `chore/dokploy-preparation`,
with message `build(deploy): prepare hardened static container for Dokploy`.
This checkpoint is included in that commit; Git history records its full SHA.
Only this traceability note changes the approved snapshot. Earlier review-only
and uncommitted statements below describe historical checkpoints and are superseded
for this local commit. Push, merge, branch changes, deployment and external
infrastructure changes remain unauthorized. Security exceptions remain pending
owner acceptance, with proposed expiry 2026-10-27; private deployment remains blocked.

## Previous review checkpoint — 2026-10-20

Final [commit review](../deployment/commit-review.md) completed with an exact 24-file
manifest and fresh passing local regressions. Corrected one stale runbook sentence;
production code is unchanged in this review. The owner authorized review only;
security exceptions, commit, push and deployment still need their stated approvals.

Latest: authorized local [security remediation](../deployment/security-remediation.md)
completed; all functional checks pass. Runtime scan: no findings. Builder and
lockfile retain 37 distinct critical/high IDs including a manually verified Go
coverage supplement; see the [116-row matrix](../deployment/security-findings.csv).
Node 24.22.0 / Trixie, Nginx 1.30.6 slim + zlib patch, Astro 5.18.2 and scoped
Sharp/esbuild overrides are uncommitted. No index, commit/push or infrastructure
changes. GO for commit review; NO-GO for deployment until owner accepts temporary
scoped build risks (expiry 2026-10-27) and private ingress is verified. Stop for
owner authorization; do not assume the clean native scan resolves embedded Go CVEs.

Prepared uncommitted container work on `chore/dokploy-preparation` from `d94a0c9`.
Read [Dokploy runbook](../deployment/dokploy.md) and [verification](../deployment/verification.md)
before continuing. Local Linux container/HTTP/browser, unit, content, dev/build and
release checks passed. No push, commit, deployment or homelab change authorized.
Four unlicensed photos are excluded from build/context and rendered as unavailable;
originals remain local/in Git. Production tiles remain disabled. Next: owner review,
then explicit approval before source delivery or any infrastructure change.

The 2026-10-18 session stopped at the owner's request; work resumed on 2026-10-19.
Resume from this file and AGENTS.md.
The owner prefers Spanish conversation; project source, documentation and commits remain English.

## Delivery checkpoint: recovery commit and push authorized — 2026-10-19

The owner requested commit, push and traceability of completed and pending work.
This supersedes historical uncommitted/no-push statements below. Delivery targets
`origin/develop`, including live location (`db1cfbd`), contacts (`f4ebcb1`) and the
recovery commit containing this checkpoint:
`feat(recovery): add independent resource retry and connectivity feedback`.
The exact recovery hash and remote delivery state are recorded in Git history
and the delivery response; this note records authorization rather than assuming
a network operation has succeeded before it runs.

The [progress register](project-progress.md) links each delivered increment to
its evidence and orders remaining work. Next is INC-30 integrated acceptance.
Native phone/WhatsApp handoff, Safari/screen-reader/GPS/battery checks, image
publication rights, verified arrival/content details and production domain/tile/
hosting validation remain open. Admin/authentication/persistent publication data
and the installable PWA are later MVP implementation. Full offline downloads,
in-app routing, analytics and visitor accounts remain deferred.

The recovery verification matrix below passed on the final implementation.
Subsequent checkpoint edits only document delivery and pending work. No deployment,
production release or additional feature implementation was requested in this turn.

## Implementation checkpoint: independent recovery implemented — 2026-10-19

The owner requested committing contacts and continuing the next implementation.
Contacts were committed on `develop` as `f4ebcb1`:
`feat(contacts): add public phone and WhatsApp actions`. The tree was clean after
that commit. No push was performed. The preceding live-location commit is
`db1cfbd`; local `develop` is two commits ahead of its remote-tracking reference.

Continued with INC-25 / FR-014. Resource recovery is now implemented locally and
uncommitted. See [implementation and evidence](../frontend/recovery/recovery-review.md).

- Catalog retry is single-flight, owns cancellation/deadline, builds the returned
  list and does not confuse errors with empty results. Reconnection can retry an
  unusable initial catalog once; already loaded sessions are preserved.
- Offline/online text is advisory. Loaded cards/articles/contacts stay readable.
- Photo error/timeout has a readable fallback and same-URL explicit retry.
- Detail request failure preserves map/camera/selection and any loaded article,
  with retry/cancel instead of forced document navigation. Identity/locale/title/
  required controls are checked before replacement. Selection/locale/history and
  cancellation guards suppress old replies, even if a transport ignores abort.
- Basemap failures are tracked per tile; explicit current-viewport redraw can
  recover without replacing the map. Pending photo/tile/catalog/detail loads
  become retryable after the shared 15-second deadline. No automatic provider
  retries, cache-busting, background prefetch or new dependency.

Verification for this increment:

- `npm.cmd run check`: passed.
- `npm.cmd test`: 57 unit tests passed.
- `python tests/recovery-browser.py`: 23 scenarios passed, including cold/warm
  failures, malformed/incomplete/wrong detail responses, changing returned
  catalog size, single-flight and reconnect rules, resource deadlines, late
  responses after locale/selection changes, history recovery and local mock tiles.
- `python tests/contacts-browser.py`: five viewport sizes and no-JavaScript/
  clipboard/keyboard regressions passed.
- `python tests/public-places-browser.py`: ten no-JavaScript pages and mobile/
  desktop modal/history/sharing passed.
- `python tests/place-card-browser.py`, `python tests/geolocation-browser.py`
  (18 mocked cases), `python tests/province-browser.py` (two viewports),
  `python tests/map-panel-browser.py` (three sizes) and
  `python tests/categories-browser.py` (four cases): passed.
- `npm.cmd run test:dev-build`: passed, including production build and live
  development dependency preservation.
- `npm.cmd run test:public-content`: isolated content build/private-data scan passed.

All browser checks used loopback traffic and mocked geolocation; tiles were
disabled or served as local test SVGs. Zero external requests/page errors;
recovery tests assert no document reloads. Failed/recovered screenshots and the
report are ignored under `.cache/recovery-review/` and were visually inspected.
The existing server at `http://127.0.0.1:4337/` served the checks.

Testing caught mobile overlap of detail warnings with Settings and of selected
cards with basemap retry. Warnings now live inside their card/modal and card
placement observes bottom controls/reserves height for recovery. Fieldset and
aria-disabled assertions and pending-language automation were adjusted to the
actual interactions. Stalled tile recovery required explicitly arming the retry
deadline even when Leaflet emits no new loading event; the mock also releases
previously stalled/coalesced image transport when simulating server recovery.

Next: owner review of the uncommitted recovery increment, then INC-30 integrated
acceptance and outstanding manual/device/accessibility/content/provider evidence.
No durable offline cache, service worker, download feature, fresh-publication
protocol, admin/auth/database or deployment was introduced. Those remain separate
increments. No new commit or push was requested for the recovery implementation.

## Latest checkpoint: public contacts implemented locally — 2026-10-19

Subsequent owner request authorizes the local contacts commit containing this
checkpoint and continuation with image/network/reconnect recovery (INC-25).
This supersedes the uncommitted/no-new-commit statements below. No push.

The owner's preceding commit request was completed at `db1cfbd` on `develop`
(`feat(discovery): add live visitor location and nearby filtering`). No push.
The owner then requested continuing implementation; the next scoped increment
is public contacts (INC-24 / FR-008/016), now implemented locally and uncommitted.
See [contact contract, sources and verification](../frontend/places/contacts-review.md).

Optional public contacts now have stable IDs, phone/WhatsApp type, canonical
international number and deterministic order/ID tie-breaking. Malformed data
fails validation; extra/private evidence is stripped. The shared catalog drives
both map-card actions and no-JavaScript public details. Numbers remain visible
and selectable; copy has a labelled manual fallback on missing/denied clipboard.
Late clipboard callbacks cannot steal focus after selection/locale/close changes.

Retained sourced phone numbers for both hotels; added Villa Rosa's explicitly
published WhatsApp destination. No WhatsApp inferred for Shushupe and no invented
attraction contacts. No phone call/message was made, new dependency installed,
or persistence/admin functionality introduced. Duplicate hotel-only phone data
was removed in favor of the catalog contract.

Executed verification: `npm.cmd run check`; `npm.cmd test` (57 passing);
`npm.cmd run test:dev-build` (including production build); and
`npm.cmd run test:public-content` (including private-contact sentinel exclusion).
`tests/contacts-browser.py` passed no-JavaScript es/en pages, five viewports
(320x568, 360x800, 1023x800, 1024x800, 1440x900), keyboard, copy success/denial/
missing API, stale clipboard callbacks and test-only multiple/tied channels.
Context-card, public-place/modal and all 18 mocked live-location cases passed.
All browser checks had zero external requests/page errors, disabled tiles and
mocked location. Screenshots visually reviewed under `.cache/contact-review/`.

The first unit run needed the old catalog-key whitelist updated for optional
contacts; original coordinate/name assertions remain. Visual review caught
stretched copy controls from a general dialog rule; explicit 44px dimensions
fixed it and are asserted. A brief extra server started on 4338 after a listener
check missed the existing 4337 server; only that extra process was stopped.
The existing 4337 server returned HTTP 200 and served all browser checks.

Next: owner review, then full image/network/reconnect recovery and integrated
acceptance (INC-25/30). Native phone/WhatsApp handoff/service availability,
screen-reader/device/battery tests, media rights, dataset terms, production
tiles/domain/hosting remain open. Admin/auth/persistence and installable PWA
remain later MVP increments. No new commit/push/deployment was requested here.

## Latest checkpoint: live location implemented locally — 2026-10-19

The owner requested implementation of the accepted live-location proposal.
Repository inspection found clean `develop` at `1cfb478`, with public-links work
already merged in PR #25. This increment is local and uncommitted on `develop`;
no branch switch, commit, push, merge or deployment was performed.

Subsequent owner request: create the local commit and report remaining work.
The local commit containing this checkpoint is now authorized and supersedes
the uncommitted status above; no push, merge or deployment was requested. See
the updated pending-work section in project-progress.md for first-increment
contacts/recovery/acceptance gaps versus later admin/persistence/PWA work.

Live location IS now implemented. One owned watch updates an actual blue visitor
dot, reported accuracy halo and nearby origin; camera panning never changes the
origin. Browsing/inspection pauses following; Locate me restores it without a
second watch. Selected places remain inspectable outside the results, with a
visible explanation and counts that exclude them. Explicit All places remains
province-wide across subsequent fixes. The crosshair and camera-radius hooks
were removed. See [implementation and policies](../frontend/location/live-location-review.md).

Pause/Resume is in Settings. Hidden documents/page exit clear the watch and
reject late callbacks; returning resumes only enabled sessions. A manually paused
session stays paused. Fixes become last known after 30 seconds; stale, paused,
temporary-error, absent or outside-province locations offer the provincial
catalog. Outside coordinates remain unchanged and are never substituted. Direct
public pages/map place links remain opt-in through Locate me. No location history,
persistence or TinGO upload was added. No new dependency or download was needed.

Verification completed for this increment:

- `npm.cmd run check`: passed.
- `npm.cmd test`: 52 passing unit tests, including deterministic permission,
  timestamp/accuracy/order, freshness, jitter, follow intent and lifecycle cases.
- `npm.cmd run test:dev-build`: one passing integration test, including the final
  production build and unchanged live development dependency URL.
- `npm.cmd run test:public-content`: one passing isolated content build.
- `python tests/geolocation-browser.py`: 18 passing mocked live-location cases,
  including 320x568, 360x800 and 1440x900, movement, camera separation, radius and
  categories/empty recovery, retained inspection/modal/focus, timestamps/staleness,
  pause, visibility/page lifecycle, permissions, direct links and privacy.
- `python tests/province-browser.py`: two viewport regressions passed.
- `python tests/map-panel-browser.py`: three control/layout sizes passed.
- `python tests/categories-browser.py`: four catalog/category scenarios passed.
- `python tests/category-presentation-browser.py` and
  `python tests/place-card-browser.py`: passed category/card regressions.
- `python tests/public-places-browser.py`: ten no-JavaScript public pages plus
  mobile/desktop modal/history/focus/share/image checks passed.

All browser checks used mocked location and disabled/mock tiles, with zero
external requests and no page errors. Live-location screenshots/report are
ignored under `.cache/live-location-review/`; the compact dot, Settings, retained
inspection and last-known screenshots were visually reviewed. Development server
is running at `http://127.0.0.1:4337/`; inspect before starting another instance.

The first browser run exposed an unbound timer call (`TypeError: Illegal
invocation`), fixed with wrapped default clock functions. Exact label assertions
also caught shell-pipeline accent corruption, corrected with UTF-8 patches. The
stale test clock was moved before timer creation. Corrected suites passed.
The final keyboard review also fixed focus return when the inspected place is
outside nearby results: closing now focuses the places summary instead of a
hidden row. The live-location suite verifies this. A concurrent card run once
read an absent control bounding box (`TypeError: 'NoneType' object is not
subscriptable`); that check now awaits each visible control before reading its
dimensions, and the corrected standalone card suite passed.

Next: owner review of the local increment. Real-device/Safari precision, jitter,
battery and screen-reader testing remain unverified. Media rights, dataset terms,
production tiles/hosting and broader administration/backend scope remain open.
The earlier checkpoint's assertion that live location is unimplemented is now
historical and superseded by this section.

## Latest checkpoint: save and push for the next session — 2026-10-19

The owner explicitly asked to stop implementing live location, document the
proposal and progress/pending work, create commits and push this feature branch.
Resume on `feature/discovery-public-links` from this file and
[project progress](project-progress.md). The compact panel and gear are committed
as `d34720e`. Public modals: `e0c09aa`; hotels/category UX: `6113fc6`; contextual
cards: `4b712d4`. This documentation commit records the deferred next increment.

**Critical distinction:** live location has NOT been implemented. After its
approval, only source inspection occurred before the owner stopped the work.
The application still uses one-shot acquisition and camera-centre nearby
filtering, with the crosshair. The approved replacement is documented in
[live-location proposal](../frontend/location/live-location-proposal.md): visitor-based nearby origin,
blue dot/accuracy halo, live fixes, camera-follow separation, pause and lifecycle.
Do not confuse this pending direction with the shipped local code.

The latest explicit request authorizes commits and a push, not a merge, PR or
deployment. Historical checkpoint statements below describe earlier states;
this checkpoint and project-progress.md govern current status. A fresh session
must check Git status and remote tracking before continuing.

Latest check: types, 49 unit tests and production build passed after the gear
change. Detailed browser results and outstanding media/hosting/content limits
are recorded in project-progress.md. Local server was at port 4337; inspect
before starting another instance. Ignored research/screenshots are local only.

## Previous checkpoint: compact map controls — 2026-10-19

After commit `4b712d4`, the owner requested a less noisy tourist-focused top-left
panel. Explore and Locate me remain primary; native Settings contains language
and distance controls. Location feedback is inline, and its explanation is shown
before acquisition and retained in Settings afterward. Existing controllers and
map/modal features remain. See [panel review](../frontend/discovery/map-panel-review.md). These changes
were subsequently committed as `d34720e`, including the accessible gear refinement.

## Previous checkpoint: contextual selection card — 2026-10-19

After commit `6113fc6`, the owner approved replacing the bottom-right selection
card with a mini card beside the marker. Implemented one shared contextual card
with category, summary and all existing actions; the full modal remains. Normal
layouts follow the marker without recentering; missing/offscreen anchors and
short narrow screens use a compact fallback. See
[context card review](../frontend/places/context-place-card-review.md). The owner approved the local
result and requested a commit; this checkpoint accompanies that commit. No push
requested.

## Previous checkpoint: category UI and map markers — 2026-10-19

The owner approved category SVGs, names, visible All/Attractions/Hotels filters
and synchronized map/list selection. Implemented over the uncommitted hotel
extension below. The category minimum is now one published place, superseding
the former three-place default. Filters compose with radius; catalog discovery
remains province-wide. See [category review](../frontend/discovery/category-presentation-review.md).
The owner approved the local result and requested a commit for the hotel and
category UX changes. This checkpoint accompanies that commit; no push requested.

## Previous checkpoint: two hotel details — 2026-10-19

The owner selected Shushupe Hotel and Grand Hotel Villa Rosa. Both now have
catalog records, local reference photographs and hotel-specific room, amenity,
contact and rate content in the existing shared modal. See
[hotel content and source review](../frontend/places/hotel-content-review.md) for evidence, address
ambiguity, rate limitations and photo release restrictions. Shushupe has no
verified current numeric rate; Villa Rosa's local source snapshot starts at
S/120 per room/night. Both are accessible through All places and direct links.
The existing three-place category threshold is preserved, so Hotels stays hidden
with two entries. Current changes are not committed or pushed.

## Previous checkpoint: tourist place modal — 2026-10-19

Current branch remains `feature/discovery-public-links`. The owner approved the
finished local result and requested a commit; this checkpoint accompanies that
implementation commit. The owner reviewed the pages and requested a modal over the existing
blurred map, relevant tourist information, admission references, directions and an
Internet photograph per place. See [modal implementation, image provenance and review](../frontend/places/place-modal-review.md).

Implemented one shared DiscoveryShell and a prerendered PlaceDetails article. Opening
View place fetches only the article and pushes the stable URL without recreating the
map; closing restores focus and preserves camera/selected place/radius. Direct URLs
open the same modal, with no automatic geolocation. Locale changes replace the modal
history entry. Escape/close/backdrop, keyboard focus cycling, history and reload work.
No-JavaScript content remains readable. Coordinates are removed from the article;
description, photograph, admission/hours references and directions lead. Sources,
dates and image credits are collapsed. Reference prices are now expressly in scope
by this request; they are not live prices or a booking feature.

Three photographs are served locally under `public/images/places/`. Cave image:
Iselakatharine, CC BY-SA 4.0 with source/license credit. The two Civitatis waterfall
photos are local evaluation references with source credit, not approved production
media; permission must be secured or the photographs replaced before publication.
No new app dependency was installed. The separately owner-requested Impeccable update
completed at user level, reporting v4.7.0/engine v0.1.16. PRODUCT.md captures the
existing product strategy and this explicit tourist-focused direction.

Verified after the redesign: types, 46 unit tests, build, build/cache integration,
isolated content build (escaping/fallback/private/draft exclusion), raw generated
output and all six no-JavaScript modal pages/images. Browser coverage at 360x800 and
1440x900 verifies modal dimensions, blur, Tab cycling/Escape, direct entry, unchanged
document/camera/radius, close/forward/reload, locale and sharing. Four category,
two viewport and 21 mocked geolocation scenarios passed; no external requests/page
errors. Screenshots inspected under ignored `.cache/public-place-review/modal-*.png`.

The first modal browser attempt overlapped fixture creation, causing Astro's dev
config watcher to restart and briefly refuse connections. The isolated fixture now
uses an explicit custom config filename; its Windows config argument is relative to
the fixture root. Corrected tests passed. No application failure was hidden.

The owner confirmed the visual result. Local review remains available through the
existing server at `http://127.0.0.1:4337/` or `/es/places/sample-01/`; verify server
existence before starting another.
Production domain/hosting, image permission for the two waterfalls, field-verified
arrivals/current tariffs, Safari/screen-reader/native-device checks and production
tiles remain pending. Boundary-source licensing investigation remains deferred.
A local commit was authorized; no push, merge or public deployment was requested.

## Previous checkpoint: public place pages and sharing - 2026-10-19

Owner requested implementation and a new branch from develop. Fetch succeeded;
develop and origin/develop matched at 6e83d7c (PR #24). Current branch:
`feature/discovery-public-links`. Changes are local and uncommitted; no push/merge
was requested. Conversation is now explicitly Spanish; engineering artifacts remain English.

Implemented static `/{es|en}/places/{id}/` pages with owner-supplied names,
categories and marker coordinates. On continuing, the owner explicitly requested
Internet research for all three places. Added original sourced es/en descriptions
and attributed reference visit information, public source links and consultation
dates. See [research, contact references, photo candidates and conflicts](../frontend/places/place-content-research.md).
No verified-arrival or current-open-status claim is made; no media is integrated.
Public pages do not import the map or request location. Map cards provide View place
and Share place; native sharing/clipboard has a selectable URL fallback. Direct
map entry `/?place=ID&lang=es|en` selects/centers before automatic-location entry,
with explicit-link locale precedence. Unknown public pages recover via bilingual 404.
See [contract, implementation and verification](../frontend/places/public-place-plan.md).

Verified: types, 46 unit tests, build, build/cache integration, six no-JavaScript
public pages, static canonical/alternate output with and without a test origin,
mobile/desktop clipboard success/denial and native-share cancellation, direct
reload/history and locale behavior; four category, two viewport and 21 geolocation
regression scenarios passed. Browser suites reported zero external requests/page errors.
After sourced content was added, types, all 46 unit tests, build, generated-output
inspection, public-page browser journeys and four category cases passed again.
`npm.cmd run test:public-content` passed an isolated copied-source build checking
missing descriptions, Spanish fallback/language, hostile-text escaping and absence
of draft/private content from generated HTML/JSON/JS. Fixtures remain ignored.

Local review server started at `http://127.0.0.1:4337/`; verify it still exists
before starting another. Example: `/es/places/sample-01/`. Evidence is ignored in
`.cache/public-place-review/`. Canonical test origin `https://tingo.example` was
used only in a separate ignored build; it is not the public domain.

Owner confirmed local review for now; a future company subdomain is possible but
none is selected. `PUBLIC_SITE_URL` configures absolute canonicals/locale alternates
once supplied. Next: owner review of local pages/URL contract and sourced content.
Integrated photos/rights, field-verified entrances/place contacts, actual host redirects/404
configuration, Safari/native-device sharing and screen-reader checks remain pending.
No hosting, launch or production tile source is authorized; license investigation
stays deferred. Older statements below about unimplemented pages are historical.

## Previous checkpoint: category discovery - 2026-10-19

Branch: `feature/category-content-discovery`, from develop `8595c5a` (PR #23).
Owner supplied the single natural-attractions category, assigned all three places,
confirmed localized names and corrected Honolulu to Catarata Honolulu. Coordinates
and IDs stay unchanged. Implementation commit: `2b51bc7`
(`feat(discovery): browse places by category`). The owner tested the local map,
places and category discovery and confirmed they work.

The owner subsequently requested a traceability commit, push of this branch and
branch cleanup. Delivery order: commit this checkpoint, push with upstream tracking,
verify the remote tip, switch to develop and delete only the local feature branch.
Retain `origin/feature/category-content-discovery` for review/integration. No PR
creation, merge or remote branch deletion is included. Verify actual remote state
when resuming; a pushed feature is not evidence that develop contains it.

Implemented catalog-wide category/All places discovery in a native dialog, configured
minimum 3, bilingual names throughout the map/list/card, draft exclusion and
all-hidden/unavailable-category recovery. Browsing/closing preserves nearby state;
selection centers the map and opens the card. See [implementation](../frontend/discovery/category-discovery-plan.md).

Verified: types, 38 unit tests, build, four category browser scenarios, two viewport
regressions and 21 mocked geolocation scenarios. Browser checks had no page errors
or external requests. Earlier lab timings remain historical, not new performance evidence.
Next: complete owner-supplied content and the delivery/locale/URL contract for public
place pages/share links. No production publishing/hosting or new content was invented.
Earlier checkpoints below are historical; category input is now supplied.

### Resume from this checkpoint

1. Inspect `git status --short --branch`, fetch origin and check whether the category
   feature has been merged. After the requested cleanup, the expected checkout is
   develop; the feature and this handoff remain on the remote feature branch until
   integration. Do not start new implementation from stale develop by assumption.
2. Define the public-place delivery/locale/URL contract (FR-017/018,
   INC-14/26/27/28) and collect complete real content before implementing public pages
   and stable share links. Public place pages must not start discovery geolocation;
   direct-link selection must survive late location callbacks.
3. Collect owner-verified arrivals/entrances, photographs and usage rights, available
   Spanish/English descriptions and optional public contacts via `docs/content.md`.
   Current samples have marker coordinates and confirmed names/categories only.
   Add categories or places only when supplied; do not pad the category threshold.
4. Keep dataset license/currency investigation deferred. Production tiles/hosting,
   public launch, real-device/Safari checks and screen-reader review remain open.
   Dense-marker overlap remains an open usability finding; no clustering was added.
5. Historical synthetic performance evidence predates category rendering. Re-measure
   after meaningful rendering/content/media changes as appropriate; do not treat
   the existing measurements as category/media or production acceptance.

Local review: `npm.cmd run dev -- --host 127.0.0.1 --port 4337`, then open
`http://127.0.0.1:4337/` for the development basemap. `?tiles=off` deliberately
disables basemap tiles for provider-free automation; it is not a map-loading defect.
Check for an existing server before starting another. Automated scripts:
`tests/categories-browser.py`, `tests/province-browser.py` and
`tests/geolocation-browser.py`; all accept `--origin http://127.0.0.1:4337`.

## Previous checkpoint: performance evidence

Current branch: test/discovery-performance, from develop/origin/develop at 48a4ff1
(PR #22 merged automatic-entry location). Owner authorized continuing the pending
performance task. Created test-only fixture generation, a local production-build
measurement server/runner and a report renderer under tests/performance.

Executed five independent browser-cold samples per size (30/100/200), at 360 x 800,
1.6 Mbps down/750 kbps up, 150 ms latency and 4x CPU slowdown. All sizes passed
the proposed 4 s load and 200 ms interaction budgets 5/5. See the
[performance review](../quality/performance-review.md) for every run, payload, heap and caveats.
Basemap and real geolocation were disabled; zero external requests/page errors.
No production source, catalog or dist content changed; generated fixtures/traces/PNGs
remain in ignored .cache/performance. Types, all 35 unit tests and build passed.
The runner shuts down its ephemeral loopback server automatically.

The owner requested commit/push and a saved handoff for the next session. Performance
work was committed as 097ab8a (`test(performance): measure discovery with synthetic
catalogs`) and pushed successfully to origin/test/discovery-performance. This handoff
is saved in a separate documentation commit on the same branch. No PR creation or
merge was performed by the agent. Verify actual remote state next session instead of
assuming integration into develop. The first lab attempt failed on a test-only CSP evaluation restriction;
corrected before any valid sample. Do not infer production/Safari/media performance,
usability or ISO compliance from the passing lab. Dense markers overlap visually.

Next: owner-supplied categories and representative real content for FR-009/INC-18.
Do not invent categories or tourism records. Public place pages/share URLs still need
their contract and complete content. Source license/currency investigation stays
deferred. Earlier checkpoints and ordered plans below are historical; the performance
measurement step is now complete for this bounded lab scope.

### Resume in the next session

1. Read AGENTS.md, this latest checkpoint, performance-review.md and requirements.md.
   Inspect `git status --short --branch` and `git log -3 --oneline`. Check whether the
   branch has since been merged before creating another branch; no new branch, merge
   or PR is authorized by this session-stop request.
2. Next feature: category/content discovery, FR-009 / INC-18. Obtain the owner's
   actual category list, Spanish/English category labels and a category assignment
   for each representative real place. Use docs/content.md for verified content and
   photo/arrival evidence. Existing sample names/coordinates stay unchanged; resolve
   the Honolulu heading/name discrepancy with the owner before renaming anything.
3. Preserve FR-009's catalog-wide published count, configurable visibility minimum
   (proposed default 3), independence from nearby radius, and All places recovery when
   every category is hidden. Do not fabricate categories/records to meet the minimum.
4. Subsequent public place pages and stable share URLs (FR-017/018) require the
   delivery/locale/URL contract and complete real content. Public place pages must
   not start discovery location; direct-link selection must survive late location results.
5. Record dense-marker overlap as an open usability finding. No marker clustering
   or redesign was implemented/approved by the performance measurement. Re-measure
   after meaningful media/content/rendering changes; do not rerun solely to seek faster samples.

Verification completed in this increment: `npm.cmd run build`, `npm.cmd run check`,
`npm.cmd test` (35/35), fixture generation and the 15 cold browser runs with 15 samples
each of radius/card feedback. All 15 timeline traces contain the measurement milestones;
production artifact hashes stayed unchanged. JavaScript/Python syntax and
`git diff --check` passed. Existing geolocation/viewport suites were not rerun in this
test/documentation-only increment; their earlier results remain historical evidence.

To reproduce, follow tests/performance/README.md with the already-installed dependencies.
The script starts/stops its own ephemeral server; do not assume an old dev server on
4337 is still running. Raw evidence remains locally under .cache/performance/evidence
and is excluded from the pushed branch; the committed report retains summaries/hashes.
No new dependencies, live tile requests, real geolocation, deployment or tourism content
were added. Dataset terms/currency remain deferred; production tile provider/hosting,
real-device/Safari, screen-reader checks and broader production acceptance remain open.

## Previous revision: automatic entry location

The owner requested fetching develop and creating a new branch before adjusting entry
location. Fetched origin/develop, confirmed PR #21 merged at 7f7c981, fast-forwarded
local develop and created feature/automatic-entry-location from that commit.
The pre-existing local handoff edits below were preserved through a temporary stash
and restored successfully. Earlier checkpoint branch/PR statements below are historical.

The owner now requests automatic location on discovery entry on all devices, then
nearby places and directions from the device's current position. See
[revised scope and verification](../frontend/location/automatic-entry-location.md), which supersedes the
earlier mobile-only policy. The owner manually confirmed the behavior and authorized
commit/push on 2026-10-19; no merge was requested for this revision. Directions origin
was clarified and accepted: Google Maps uses the current device location independently
of the entry coordinates acquired by TinGO. Verify Git state for the final revision
commit/push checkpoint. Performance evidence remains the next planned task.

Revision checks passed: types, 35 unit tests, build/cache integration, 21 mocked
geolocation/UI scenarios and mobile/desktop viewport regression, with no external
browser requests or page errors. Development server started on port 4337.

## Session stop and repository checkpoint

The owner requested saving progress before continuing in another session. No further
feature implementation was started after this request.

- Current branch: `feature/discovery-geolocation`, tracking
  `origin/feature/discovery-geolocation`.
- Latest implementation commit: `287da5a` —
  `feat(discovery): add geolocation and province-wide coverage`.
- Commit and push completed successfully. Local HEAD and the remote-tracking branch
  both resolved to `287da5a699cc31dbe7784062f987f68c41ae11c6`.
- Working tree was clean after the implementation push. This handoff update is saved
  locally afterward; it has not been committed or pushed by this save request.
- No PR creation or merge was performed for this branch. Do not assume it is already
  on develop; verify remote state at the start of the next session.
- The owner confirmed the implementation works and then approved the 15 km default.

Delivered in this checkpoint: one-shot geolocation and explicit Locate, bounded
recentering and outside-province fallback, protection against late location results,
15 km initial radius, whole-province maximum coverage, and Google Maps directions
from the current device location when available. Localized feedback, unit/browser
regressions and implementation documentation accompany these changes.

## Completed and merged

- `develop` and the last fetched `origin/develop`: `1bf962a` (PR #20).
- Provincial discovery and bounded viewport: `1a523a3`, merged in PR #20 (`1bf962a`).
  The boundary branch was pushed at the owner's request, then develop was fetched/fast-forwarded
  and feature/discovery-geolocation was created from it at the owner's request.
- First discovery map slice: checkpoints A/B/C; merged in PR #14 (`c77e7e8`).
  Full-screen Astro/Leaflet map, three unchanged owner-supplied markers, accessible list,
  selection card, encoded Google Maps directions, focus return, radius filtering and error states.
- Spanish/English interface: `dc82140`, merged in PR #15 (`eb1fefb`).
  Language changes preserve map context, radius and selection; denied preference storage works.
- Development/build cache fix: `6e45143`, merged in PR #16 (`727e751`).
  Astro/Vite caches are separated by command under ignored `.cache/`.
  Regression test checks the same live Leaflet dependency URL before and after a build.
- End-of-2026-10-18 checks passed: `npm.cmd run check`, `npm.cmd test` (19 tests),
  `npm.cmd run test:dev-build` (1 integration test, including a build), and `npm.cmd run build`.
  The owner also confirmed the manual dev/build/reload check passed.
- Retained stack: Node.js 24.15.0; Astro 5.16.6; TypeScript 5.9.3; Leaflet 1.9.4.
- INC-11 stopped after Step 2. Its closure/preflight commits remain on `feature/map-prototype`;
  do not merge or push that branch. No INC-11 live inspection, provider comparison or radius analysis.

## Latest owner decisions

- Follow-up 2026-10-19: the owner authorized proceeding with local boundary preparation
  and deferred the license investigation. Reuse terms remain unverified, not approved by inference.
  Discovery/catalog scope is Leoncio Prado only; the reference center must represent central
  Tingo Maria. The owner then approved all review points and authorized implementation.
  See [boundary review](../frontend/location/boundary-review.md) for the implementation, provenance and verification.
- The owner explicitly approved `latitude: -9.29532`, `longitude: -75.99574` as the fallback center.
  This supersedes its earlier analysis-only status; it is now used in application code.
  Original attribution: GeoNames, reviewed 2026-10-18.
- The owner approved proceeding with the supplied Leoncio Prado polygon after point review.
  Provincial catalog constraints are implemented locally on feature/province-boundary.
  Subsequent owner revision removes the mask/outline and tile intersection filtering:
  background tiles fill the rectangular viewport with neighboring context visible.
  Latest owner zoom/UX revision: bound the entire viewport to the province's rectangular
  extent, remove polygon-center snapping, enforce viewport-dependent minimum zoom,
  centered zoom and solid dragging, and prevent intermediate pinch overshoot. Neighboring
  camera centers inside the frame are allowed. Resize recalculates limits in both directions.
  No whole-world download, prefetch or offscreen buffer. Net performance remains to be measured;
  simpler browser processing can trade off against additional neighboring tile requests.
  The subsequent owner radius decision is recorded below.
- Latest owner scope: maximum discovery is the whole approved province for now, superseding
  the 20 km ceiling. The owner-adjusted default is 15 km; the geometry-derived finite control ceiling is
  currently 174 km and selects all provincial places without a radius circle. All places
  uses the same mode. Smaller radii restore nearby filtering; map bounds are unchanged.
- Get directions now requests current-device-location navigation in Google Maps, with
  dir_action=navigate and no explicit origin. Never use the TinGO camera/fallback as origin.
  Google Maps handles its own permission/starting-point fallback. See
  [coverage/directions update](../frontend/location/province-coverage-directions.md).

## Boundary source inspected read-only

- Owner-supplied directory: `%USERPROFILE%\Downloads\PROVINCIALES_LIMITES`.
  Original files remain unchanged and outside Git. Following approval, only the extracted
  Leoncio Prado Polygon was incorporated into src/data/leoncio-prado-boundary.json.
- Shapefile set: `PROVINCIAS.shp/.shx/.dbf/.prj`, plus `.CPG/.sbn/.sbx/.shp.xml`.
- `.prj`: geographic WGS84; `.CPG`: UTF-8.
- Matching DBF record: `OBJECTID=93`, `CODDEP=10`, `DEPARTAMEN=HUANUCO`,
  `CODPROV=06`, `PROVINCIA=LEONCIO PRADO`, `CAPITAL=TINGO MARIA`, `FUENTE=INEI`.
  In this file CODPROV is the two-character provincial component; do not assume a four-digit field.
- XML lineage mentions `LÍMTES REFERENCIALES\PERU_PROVINCIAS_2022` and processing on 2024-03-14.
  These are provenance clues, not verified geometry currency or a legal boundary certification.
- SHA-256 of `PROVINCIAS.shp`:
  `1D4522E15FAD1A2BFA27AFAF98BAD157077531ED7A18C1CF406F3A754157C015`.
- No license or reuse notice was included in the supplied folder.
- Candidate resource page: <https://www.datosabiertos.gob.pe/dataset/resource/ac9bc756-e41f-4c08-b4a3-a168a8874e98>.
  Search-index metadata describes referential boundaries at 1:100,000 and a 2025-06-24 upload timestamp.
  Direct access returned HTTP 403; upload date is not a verified geometry update date.
- Earlier IGN service metadata mixed 2018/2011 dates; detailed metadata requests failed.
  A MIDAGRI alternative timed out. Do not silently retry failed commands or assume reuse permission.

## Resume next

1. Delivered increment: one-shot geolocation on feature/discovery-geolocation, authorized
   by the owner's instruction to continue the pending implementation order. See
   [scope](../frontend/location/geolocation-plan.md) and [review/evidence](../frontend/location/geolocation-review.md).
   Owner confirmed the behavior, approved the 15 km default, and requested commit/push;
   both completed at `287da5a`.
   License/terms investigation remains deferred.
2. Dataset currency and publisher/terms verification remain pending; lineage is documented.
3. Current checks: type checking, 35 unit tests, build/cache integration, provider-free viewport
   regression and 21 mocked geolocation/coverage/directions UI scenarios passed. Rectangular zoom/drag/pinch/rotation
   behavior is preserved; no real visitor location or live tiles were used for automated checks.
4. Geolocation implements FR-002/D-10 for this discovery page: one-shot location, device/permission
   rules, session-only denial memory, neutral outside-region fallback to Tingo Maria, no location
   persistence/server transmission, and protection against late results. Real-device/Safari,
   screen-reader and future public-place-page/shared-link integration remain unverified.
5. D-01's current maximum scope is approved as the whole province; source terms/currency
   and future usability refinements remain pending. D-03/final production tile source is open.
   Public OSMF tiles are local-development-only. No hosting or production launch is authorized.
6. Proper place names and marker coordinates stay unchanged. The Honolulu heading/name difference
   remains pending owner confirmation. No invented places, arrivals, photos, contacts or results.

Continue in this order after checking the repository state:

1. Prepare the proposed QR-004/005 performance evidence using separate, clearly labeled
   synthetic datasets of 30, 100 and 200 records. Read
   [quality budgets and measurement requirements](../quality/quality-and-risks.md) first; report
   each size independently, including timings, payload and limitations. Functional
   checks already passed, but performance budgets and ISO/IEC 25010:2023 quality
   attributes have not been demonstrated by those checks. Keep synthetic data out of
   publishable content and do not automate live tile traffic.
2. Expand category/content discovery (FR-009 / INC-18) when owner-supplied categories
   and representative content are available. Do not invent tourism records or categories.
3. Implement public place pages and stable share URLs (FR-017/018,
   INC-14/26/27/28) after defining their delivery/URL contract and obtaining complete
   real content. Public place pages must not start discovery geolocation; direct links
   must preserve selected-place and locale behavior.

Keep dataset license/currency verification deferred as instructed. Production tile
provider, hosting/launch, real-device/Safari checks, screen-reader review and the
Honolulu name discrepancy remain open; they are not completed by this checkpoint.
Earlier task-table dependencies describe the broader production plan, not completion
of every task by this slice.

## Starting another session

1. Read AGENTS.md, this handoff, [requirements](../product/requirements.md),
   [geolocation review](../frontend/location/geolocation-review.md) and
   [coverage/directions update](../frontend/location/province-coverage-directions.md).
2. Inspect `git status --short --branch` and the current commit before making changes.
   Preserve any pending handoff edits. Fetch remote state when resuming Git integration;
   do not overwrite work or assume a PR was merged. A later merge/new branch needs the
   owner's direction; the prior push request was fulfilled.
3. If local verification is needed, use the existing dependencies and wrapper:
   `node scripts/astro.mjs dev --host 127.0.0.1 --port 4337`.
   Check whether that server is already running before starting another. The session's
   server was at `http://127.0.0.1:4337/`; it may not survive into a new session.
4. Automated browser checks must use `?tiles=off` and mocked geolocation. Existing
   scripts: `tests/province-browser.py` and `tests/geolocation-browser.py`, each accepting
   `--origin http://127.0.0.1:4337`. Evidence remains in ignored `.cache/`; no downloads
   or new packages are needed for the existing checks.

Latest verified results: `npm.cmd run check`; `npm.cmd test` (35 passing);
`npm.cmd run test:dev-build` (one passing integration test, including production build);
province browser checks at 360 × 800 and 1440 × 900; and 21 mocked geolocation/UI
scenarios. Browser checks made zero external requests and reported no page errors.
These checks were executed during this session; rerun as appropriate after new changes.

## Working constraints

- Use small local Conventional Commits and stop at agreed checkpoints for owner review.
- No push, merge or tag without explicit owner authorization; retained merged branches need not be deleted.
- Before requesting command approval, show the full script. If a command fails, report the exact error
  and stop for owner direction; do not silently retry. Expected Ctrl+C server termination is accepted.
- Ask before additional downloads or dependencies. No new package was added for i18n or the cache fix.
- Automated browser tests use `?tiles=off`; never request live tiles or automate live-provider pan/zoom.
- Private evidence and the original national dataset stay out of Git; the owner-approved
  extracted provincial geometry is included in this local implementation.
- Existing README/planning documents contain historical pre-implementation statements;
  do not mistake those for the later owner-authorized implementation state recorded here.
