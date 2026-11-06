# Catalog content HTTP and workspace — 2026-10-23

Current delivery: frontend refinement is committed on
`feature/workspace-frontend-refinement`, based on synchronized `develop` at
`9978c7a`. See the [source delivery checkpoint](../../../docs/05-delivery/session-handoff.md#source-delivery-on-git-flow-feature-branch---2026-10-27).
Earlier local/uncommitted statements retain their historical checkpoint scope.
No push, merge or deployment is included.

## Workspace navigation refinement - 2026-10-29

Navbar/sidebar refinement on `feature/workspace-navigation-refinement`, from
`develop` at `5a27891`: `c8db2ef`, `327e0b6`, `5d26f5b`, `136e202` (steps below),
then `0f8d218` (shell and Settings) and `129cb1b` (focus ring). No domain logic,
API or data change.

### Shell and Settings (`0f8d218`)

The navbar is 64px: logo, Workspace label and an avatar menu holding the role
and Sign out (disclosure with `aria-expanded`; Escape, outside click and leaving
focus close it). View public places and Change password moved to Settings.
The 230px sidebar has Workspace (Overview, Places, Images & rights, or Assigned
businesses for owners) and Management (Business assignments, Accounts, Reports)
groups with Settings anchored at the bottom; items keep their server-filtered
role visibility, ids and routes. Settings (General, Account, Security) is a view
of the same page, closes active tasks through their existing unsaved-change
guard, and starting a password change returns to the overview. The mobile
drawer from the steps below now includes Settings. A desktop collapse control
was tried and removed; there is no collapsed state. Server-side authorization is
unchanged. Existing browser scripts open the avatar menu or Settings before
Sign out or Change password.

Evidence: `workspace-layout-browser.py` asserts navbar height, avatar menu,
sidebar width and bottom Settings, Settings content and focus, and no collapse
control; `access-entry`, `account-management` and `ownership-management` pass
on the fixture, and the PostgreSQL harness (`content-workspace`) and
`test:ingress` pass. After `test:ingress`, run `npm run build:server` to restore
the default connected build before the harness.

### Focus ring (`129cb1b`)

Login and workspace used a duplicated 3px `#a7470c` outline on `:focus-visible`,
which matched every click on text fields. It is now one 2px `#175e42` outline,
offset 0 on fields and 2px elsewhere (kept for keyboard and forced-colors use).
Computed styles and a focused-field screenshot were checked. Contrast against
the green selected sidebar item was measured afterwards (see below). Headings with `tabindex="-1"`
(focused by script, not controls) draw no ring; a login assertion failed before
this rule and passes now.

| Step | Change | Evidence |
| --- | --- | --- |
| Mobile layout | At 800px and below the open menu is a fixed panel below the measured navbar height, with a scrim; it no longer pushes content. The account role stays visible in the navbar. | New assertions failed before the change (role hidden); now check role visibility, fixed position, unchanged content offset, panel inside the viewport and scrim close. |
| Hierarchy | Sidebar groups use `role="group"` named by their label; labels use a small uppercase style; items keep 15px on mobile. | Group-name and font-size assertions failed before the change. |
| Accessibility | Opening the menu focuses the current item and makes page content `inert`; Escape, scrim and toggle return focus to the Menu button; selecting a task releases the page first; resizing to desktop closes the panel. | Focus, `inert` and focus-return assertions failed before the change. |
| Coherence | Chrome color, hover, scrollbar, scrim, shadow and navbar height are `--workspace-*` tokens; the sidebar offset and height share one value (the previous 89px/85px mismatch overflowed a 800px viewport by 4px); duplicate `scroll-margin-top` removed. | Sidebar-geometry assertion failed (bottom 804 in 800) before the change. |

TypeScript and 235 unit/HTTP tests (one skip) pass. Against the isolated
loopback fixture, `workspace-layout`, `access-entry`, `account-management` and
`ownership-management` browser suites pass; refreshed 375px (menu open) and 1440px
screenshots were inspected. Start the fixture server and request `/login/` and
`/workspace/` once before running a script: a cold dev server accepts the port
before it serves and caused intermittent `ERR_CONNECTION_REFUSED` and an
`ownership-management` `aria-busy` timeout (also seen on `develop`; not
reproduced against a warm server). Not run: the disposable PostgreSQL/Chromium
harness for the four steps; the later shell commit ran it (above). CAT-ACCEPT-02/03
remain open (no screen reader, native zoom, device or other-engine claims).
The three-row mobile navbar was superseded by the single-row shell.

## Task screen titles - 2026-10-29

Task screens now match the sidebar names: **Accounts** (was Manage accounts) and
**Places** (was Catalog content); Business assignments is unchanged, and the
price-report hint says "in Places". Back buttons read **Back to overview**, which
is where they lead. Task and Settings screens showed two stacked titles
(Administration plus the task title); the page `h1` is now visually hidden while
a task or Settings is open and stays in the accessibility tree and focus
target, and the overview keeps it visible. `workspace-layout-browser.py` asserts
the new titles, button text, the hidden `h1` (about 1px) and the visible `h1` on
the overview; it failed on the old titles first. TypeScript, 235 unit/HTTP tests
(one skip), the fixture browser suites and the PostgreSQL workspace harness pass.
Historical sections keep the old names. Business-owner and operator screens were
not captured individually.

## Focus ring contrast - 2026-10-29

Measured the `#175e42` 2px focus ring against its backgrounds: white 7.73:1,
sidebar surface `#edf4ef` 6.92:1, nav hover `#dfece3` 6.35:1, button hover
`#e2eee5` 6.48:1 (WCAG 1.4.11 needs 3:1). Against the same-colored selected sidebar
item or avatar the ring is 1:1, but a 2px outline offset leaves a visible gap of
the surrounding surface, so the ring is still distinguishable; computed styles
(2px width, 2px offset on items and avatar, 0 offset on fields) and a
zoomed screenshot of the focused selected item confirm it. No stylesheet change was
needed; `workspace-layout-browser.py` now asserts the 2px ring, 2px gap and a 3:1
ratio against the sidebar surface. Not measured: forced-colors rendering, other
engines and screen readers; CAT-ACCEPT-02 stays open.

## Keyboard focus continuation - 2026-10-28

UX-ISSUE-003: catalog operations disabled the active search/editor/review control
and sometimes replaced its form without restoring focus. The new authenticated
Chromium regression failed on Enter-to-search before the correction: the search
field was no longer focused after completion.

The catalog controller now restores focus after re-enabling controls. Search and
recoverable failures retain the initiating control; opening, creating, saving,
submitting or deciding a proposal moves focus to Current proposal. Unlocking
administrator review moves focus to Decision. Removing a draft member focuses
the next member, the previous member at the end, or the proposal heading when
empty. Completion preserves deliberate focus movement elsewhere during a request,
and the existing generation guard prevents stale operations from moving focus
after the workspace closes or changes session. No API, domain, publication,
credential or persistence contract changed.

Validation: `npm.cmd run check`, `npm.cmd test` (235 passes, one skip),
`npm.cmd run build:server` and
`node --test tests/postgres/content-workspace.test.mjs` passed. The real disposable
PostgreSQL/Chromium scenario covers Enter-to-search, Space-to-clear, HTTP 503
recovery, deliberate navigation during a held response, new-place/save/submit
focus, member removal, incorrect-password recovery, review unlock and decision
focus. Existing approval/privacy/conflict, media, owner and price-report flows
also pass with no external browser requests or page errors. The refreshed
`catalog-admin-360.png` and `draft-mobile.png` screenshots under
`.cache/content-workspace-integration/` were inspected.

This increment improves CAT-ACCEPT-02 / keyboard operability (ISO B1 and F2) with
scoped automated evidence; it does not close the full checklist. Actual
screen-reader announcements, exhaustive states/contrast, native 200% browser
zoom, other engines, physical devices and target-host/field performance remain
open. Port 4321 was not running and was not authenticated. Docker Desktop was
started for the owned disposable harness; existing managed accounts/data were
not changed. Changes remain uncommitted/unpushed, with no deployment or full
application acceptance rerun. Earlier performance samples belong to the previous
build and were not remeasured for this focus-only increment.

## Presentation refinement - 2026-10-27

Catalog content now gives repeated actions record-specific accessible names and
groups them in trailing row actions. Search has a Clear search action and a
separate live result count that survives completion feedback. Counts describe
the returned entries, not total catalog size; truncation remains explicit.
Empty results suggest recovery or the existing creation action.

Button emphasis follows the existing draft state instead of HTML submit type.
Lists use page scrolling, collapse to one column at narrower widths, and reuse
workspace palette/radius tokens through scoped catalog variables. Proposal state
badges use the same editorial vocabulary as the selected proposal summary.
Verification date fields describe the browser time zone without changing
conversion, validation, snapshot, API or publication behavior.

### Task traceability

This table maps the owner-approved frontend plan to the working implementation.
Implemented means source changes exist with the evidence below; it does not
close every accessibility or release gate. These changes are uncommitted and
unpublished. Earlier implementation checkpoints below retain their own scope.

| Task | Status | Delivered scope and evidence | Remaining boundary |
| --- | --- | --- | --- |
| T00 - Establish baseline | Partial | Existing TypeScript and unit/HTTP checks passed before editing; disposable authenticated catalog harness identified and used. | No pre-change authenticated screenshots; no authenticated acceptance on port 4321. A before-change visual baseline cannot be reconstructed from current captures. |
| T01 - Accessible row actions | Implemented / automated local | Record-specific withdrawal/removal names and trailing action groups in content-management.ts; browser checks identify every returned place action and exercise category withdrawal/removal. | Screen-reader behavior and exhaustive keyboard traversal remain open. |
| T02 - Action hierarchy | Implemented / locally reviewed | Explicit primary class follows existing draft state; source and administrator screenshots show secondary search and primary creation. Disabled/busy business conditions remain unchanged. | Full visual inventory of every review/loading/error state remains open. |
| T03 - Page-scrolling lists | Implemented / automated local | No inner list height limit; four-width overflow checks, 320px administrator reflow and synthetic 24-row long-name checks pass. | Physical-device and other-engine acceptance remain open. |
| T04 - Search feedback | Implemented / automated local | Separate live result count, Clear search and explanatory empty results; keyboard search/clear and explicit truncated-response feedback pass. | Actual assistive-technology announcement behavior remains open. |
| T05 - Editorial state presentation | Implemented / locally reviewed | List badges use Draft, Awaiting administrator review, Approved and Rejected; labels agree with the existing detail summary. Submitted proposals still open through their updated accessible names in the real workflow. | Exhaustive visual review of every possible state remains open. |
| T06 - Time-zone assistance | Implemented / automated local | Visible, described browser-zone help; original verification instants preserved after unedited saves in UTC and America/Bogota. | No change to conversion or date validation policy was requested or made. |
| T07 - Scoped style consolidation | Implemented / automated local | Catalog palette, radii, spacing, type and control dimensions use scoped variables; workspace spacing/section tokens are reused. Computed-style equivalence and authenticated responsive regressions pass. | This is scoped to catalog styles; no project-wide design-system migration is claimed. |
| T08 - Regression and acceptance | Partial | TypeScript, unit/HTTP, connected build, disposable PostgreSQL/Chromium, source detector and four administrator screenshots passed/reviewed as detailed below. | Remaining acceptance gates are listed below; no full ISO/WCAG certification, full application acceptance run, commit or deployment. |

Primary changed files:
- [Catalog markup](../../../src/components/catalog/ContentManagement.astro)
- [Browser controller](../../../src/ui/catalog/content-management.ts)
- [Editor assistance](../../../src/ui/catalog/content-editor.ts)
- [Catalog styles](../../../src/styles/content-management.css)
- [Executable browser regressions](../../../tests/browser/content-management-browser.py)

### Executed validation

- TypeScript check and connected server build passed.
- Unit/HTTP suite: 235 passed, one skipped, no failures.
- Disposable PostgreSQL/Chromium workspace harness passed, including the existing
  approval/conflict/privacy/media/owner regressions.
- Added operator and administrator checks at 360, 768, 1024 and 1440 CSS pixels,
  administrator 320px reflow, keyboard search/clear and visible focus on those
  search actions.
- A synthetic GET response exercises 24 long-name rows, truncation feedback,
  page overflow, list scroll behavior and representative 44px action targets.
  It creates no corresponding catalog records.
- Draft category withdrawal/removal leaves the public catalog unchanged;
  cancelled navigation retains the edited hotel name. Unedited verification
  instants survive saves in UTC and America/Bogota contexts.
- Impeccable source detector returned no findings for ContentManagement.astro.
  This is a scoped source check, not an accessibility certification.

Administrator screenshots are ignored local evidence under
`.cache/content-workspace-integration/catalog-admin-{360,768,1024,1440}.png`.
The live managed server on port 4321 was not authenticated for acceptance;
browser checks used the harness-owned disposable server and synthetic accounts.
Screen-reader announcements, exhaustive contrast, native 200% browser zoom,
physical touch, other engines, color preferences and Web Vitals remain
unverified. There is no pre-change authenticated screenshot baseline.


### Token consolidation continuation - 2026-10-27

CAT-ACCEPT-04 is implemented locally in `src/styles/content-management.css`.
Spacing uses the existing 4px scale (4/8/12/16/20/24/32), retaining the 10px
control inset; small/heading type and normal/strong weights have shared roles.
Control, search, checkbox and textarea minimum dimensions retain 44/46/22/120px.
The catalog reuses workspace 8px spacing and 32px section tokens. Breakpoints,
content-width bounds, routes, markup and editorial logic are unchanged by this
increment. No dependencies were added.

Validation after this increment: `npm.cmd run check`, `npm.cmd test` (235 passes,
one skip), `npm.cmd run build:server` and
`node --test tests/postgres/content-workspace.test.mjs` passed. The last command
owns a disposable database/server and covers actual authenticated editing,
approval, privacy, media, responsive layouts and unchanged UTC/Bogota dates.
The refreshed 360px administrator screenshot was visually inspected.

An additional synthetic source-markup probe compared all standard computed CSS
properties on 73 elements before/after token substitution in Chromium
156.0.8078.4 at 320/360/640/768/1024/1100/1101/1440px: no differences.
Ignored local baseline/report: `.cache/catalog-token-refinement/before.css` and
`computed-styles.json` in that directory. This probe supplements the authenticated
regression; it does not establish production, screen-reader or physical-device
acceptance. CAT-ACCEPT-01/02/03/05 remain open. Changes remain uncommitted;
no managed data, account reset, deployment or full application acceptance run.

### Accessibility corrections - 2026-10-27

Two observed defects were corrected in this continuation:

| Finding | Impact and correction | Verification |
| --- | --- | --- |
| UX-ISSUE-001 | Enabled control borders used `#879d8c`, only 2.904:1 against white. Shared access controls now use `--access-control-border: #708675`; catalog controls inherit it. The border ratio is 3.921:1 on white (3.508:1 on the workspace surface). | Authenticated browser assertions measure computed border/background and text/background colors for catalog search, Clear search, editor input/select and review password. Each sampled border passes 3:1 and text passes 4.5:1. This is not an exhaustive contrast audit. |
| UX-ISSUE-002 | The keyboard bypass link had z-index 1 below the sticky navbar at 20. It is now fixed at z-index 30, retaining its visible focus style and existing target. | The new browser regression failed before correction because hit testing found the link obscured. After correction, center-point hit testing and Enter-to-heading focus pass. |

The shared border token also applies to existing login, account, ownership and
price-report controls. No business rules, API, markup or credentials changed.
Targeted keyboard focus remains visible on catalog search under Chromium
forced-colors and reduced-motion emulation, and after restoring normal settings.
This checks focus only; native OS preference and screen-reader acceptance remain
open. The refreshed 360px administrator screenshot was inspected.

After correction, `npm.cmd run check`, `npm.cmd test` (235 passed, one skipped),
`npm.cmd run build:server` and
`node --test tests/postgres/content-workspace.test.mjs` pass. The disposable
harness includes actual account/directory, editing/review, owner, price-report,
media, privacy and responsive workflows. Rendered contrast measurements are
ignored local evidence at `.cache/content-workspace-integration/catalog-contrast.json`.
CAT-ACCEPT-02/03 remain partial; no screen-reader, native zoom, other-engine,
physical-device or exhaustive state coverage is claimed. CAT-ACCEPT-01/05 also
remain open. No managed database mutation, commit, push or deployment occurred.

### Catalog performance continuation - 2026-10-27

Added an opt-in authenticated lab in
[tests/performance/catalog-workspace.py](../../../tests/performance/catalog-workspace.py),
executed through the existing disposable PostgreSQL workspace harness with
`TINGO_CATALOG_PERFORMANCE=1`. The
[performance README](../../../tests/performance/README.md#authenticated-catalog-lab)
records reproducible commands, observer definitions and evidence limits.
The normal application acceptance runner strips this optional flag.

Five fresh Chromium contexts use 360x800 touch/mobile emulation, 1.6Mbps download,
750kbps upload, 150ms network latency and 4x CPU slowdown. Actual synthetic
administrator authentication precedes measurements; each navigation restores its
session against the owned five-place database. HTTP cache is disabled and
external requests/service workers are blocked. Server/OS/browser-process caches
remain warm; no concurrent benchmark or real-device result is claimed.

The baseline recorded CLS 0.24318 in all five samples. Numeric shift attribution
identified navbar growth after passive session lookup and overview status text
reflow after the dashboard response. Workspace CSS now reserves the hidden navbar
action geometry using visibility (controls remain invisible and outside keyboard
navigation), and reserves a two-/three-line overview status slot at desktop/mobile
widths. Existing session checks, hidden states, APIs and editorial rules remain.

Final samples (milliseconds except unitless CLS):

| Run | Workspace LCP | CLS | Maximum observed Event Timing | Catalog open to ready | Search to ready |
| --- | --- | --- | --- | --- | --- |
| 1 | 1460 | 0.06248 | 40 | 384.0 | 311.6 |
| 2 | 1464 | 0.06248 | 40 | 408.8 | 295.4 |
| 3 | 1472 | 0.06248 | 48 | 382.0 | 297.3 |
| 4 | 1460 | 0.06248 | 48 | 406.9 | 312.5 |
| 5 | 1476 | 0.06248 | 48 | 428.1 | 315.3 |

The final CLS is 0.06248 in all five samples. LCP belongs to initial workspace
navigation, before the menu/catalog interaction; it is not catalog-open latency.
Maximum Event Timing is a sampled lab interaction observation, not field INP or
a field percentile. Open/search readiness includes automation transport, API wait
and two animation frames, not only synchronous handler work. Results do not
establish a capacity, deployment SLA or full Web Vitals acceptance.

After correction, TypeScript, the connected build, 235 unit/HTTP tests (one skip)
and the complete disposable PostgreSQL/Chromium harness pass, including its
optional five-run lab and all normal privacy/editorial/media/owner regressions.
The final 360px catalog screenshot was visually inspected. All report source/build
hashes were rechecked against the final measured inputs. Ignored workstation
evidence: `.cache/catalog-performance/report.json`, `initial-baseline.json`,
`attributed-baseline.json` and `catalog-mobile-{1..5}.png`. These are local reports,
not published CI artifacts. No dependencies, managed account/data changes, commit,
push, deployment or full application acceptance rerun are included.

CAT-ACCEPT-05 is partial: reproducible lab LCP/CLS and interaction evidence now
exists; representative target-host/device and field INP evidence remain open.
CAT-ACCEPT-01/02/03 retain their manual/authenticated acceptance boundaries.

### Remaining acceptance and next actions

| ID | Priority | Open work | Closure evidence |
| --- | --- | --- | --- |
| CAT-ACCEPT-01 | P1 | Accept the changes on the managed port-4321 server with an authorized test session. Preserve existing accounts and data; never reuse fixture reset/mutation scenarios there. | Authenticated administrator inspection with recorded origin, role and supported viewports. |
| CAT-ACCEPT-02 | P1 | Complete assistive-technology and exhaustive contrast/focus coverage across editing/review/error states; sampled control contrast and bypass-link corrections now pass locally. | Measured contrast, keyboard/focus results and actual screen-reader announcements; update the affected ISO checklist items with evidence. |
| CAT-ACCEPT-03 | P1 | Check native 200% browser zoom, preferences and representative physical devices/other engines. | Explicit browser/device/version, scenario and observed outcomes. Existing 320px reflow does not replace these checks. |
| CAT-ACCEPT-04 | Closed locally | Consolidated catalog spacing/type and repeated control dimensions into scoped tokens while preserving existing values. | Chromium computed-style equivalence at eight widths and disposable authenticated PostgreSQL/browser regression passed; see continuation evidence below. |
| CAT-ACCEPT-05 | Partial / lab measured | Five-run authenticated mobile lab now records LCP, CLS and Event Timing; corrected measured startup shifts. | Representative target-host/device and field INP evidence remain open; see lab conditions and all samples above. |

Do not mark the complete ISO A-H checklist as passed from this scoped increment.
The initial chat audit contains the item-level matrix; this document records
which tasks were implemented and which acceptance evidence still needs work.
The full application acceptance runner and unrelated deployment/operational
gates were not rerun or closed by the frontend checks above.

## Application closure continuation — 2026-10-25

Administrator review now includes a safe-text before/after comparison for every
category/place member, satisfying the explicit old/new-value part of
PLATFORM-FR-011. Normalized rows match stable IDs and locale/foreign-key identities,
not incidental array position; decimals remain exact strings. Existing public
values are accepted only when the protected live-read identity/public ID and head
version match the submitted member's base. New entries compare against absence;
withdrawals clearly compare against removal from publication, not permanent erasure.

Unavailable or stale bases block the approval action while preserving rejection.
Retry is read-only. Closing/changing the request invalidates pending comparison
callbacks and clears private rendered values. PostgreSQL still repeats current
authority/version/publication checks on decision; this UI comparison never grants
permission or bypasses a race. No migration or new HTTP endpoint is introduced.

Evidence: [comparison unit/client cases](../../../tests/unit/catalog/content-comparison.test.mjs)
and the extended [real PostgreSQL/browser content workflow](../../../tests/browser/content-management-browser.py).
The workflow verifies exact old/new values, safe markup, stale/unavailable-base
approval denial, rejection availability, mobile reflow and late-response cleanup.
Current full-suite outcome and remaining functional gates are in the
[application readiness matrix](../../../docs/05-delivery/application-readiness.md).

## Initial implementation checkpoint

Status: owner-authorized continuation after separate public/account pages.
Implements the next catalog editing/review increment over the existing content
service, typed revision storage and atomic administrator approval. No production
deployment or account reset is included.

## Scope and acceptance

- Unrestricted administrators/operators open Catalog content from `/workspace/`.
  Owners receive no content forms and cannot call the private endpoints.
- Search/select existing live categories and places without entering logical IDs.
  Create categories/places, group changes in a proposal, explicitly save drafts,
  submit, inspect every saved member and approve/reject as an administrator.
  Propose withdrawal without changing the public head until approval.
- Edit Spanish/English text, reference/entrance coordinates and actual verification
  dates, contacts, approved media and alt text, sources, hotel rooms/stay facts,
  restaurant menu sections/dishes, admission prices, currencies and service facts.
  The editor clones the whole snapshot and preserves fields/children not changed.
  Removing an item explicitly removes its related translations/quotes.
- Unsaved state survives switching members/search within the open workspace.
  Saving validates the active form; the service/SQL validates the complete set.
  Incomplete publication facts can remain drafts. Leaving the page clears private
  state and warns about unsaved work; no credentials or drafts use Web Storage.
- Submissions are read-only. Administrator review requires recent password
  confirmation and a separate explicit decision over the saved/submitted versions.
  Reauthentication never replays a decision. Operators cannot approve themselves.
- Concurrent saves/stale public bases require explicit reload/review. Uncertain
  writes are not replayed automatically. A failed creation can be found by
  refreshing the proposal list. Mixed ownership/content proposals are not edited
  or reviewed in this UI, preventing hidden assignment changes from being approved.

The subsequent [private image workflow](../../FEAT-011-media-upload/records/media-upload-http-ui.md) provides uploads,
processing and explicit administrator rights review. Processed pending images can
be attached to drafts; submission requires approved rights. Existing reference records retain their missing arrival verification
and unknown prices; editing one never fabricates those facts. The local bootstrap
exception does not bypass normal submission/approval checks for later edits.

## Private HTTP contract

All paths below are under `/api/v1/`, have a canonical trailing slash, use the
existing Secure/HttpOnly session and `Cache-Control: no-store`. Mutations require
the existing exact Origin and session-bound CSRF token. Role/capability is checked
before processing a write and again by the database transaction.

| Method and path | Request | Result |
| --- | --- | --- |
| `GET manage/catalog/?q=TEXT` | Optional one `q`, at most 80 characters | Bounded category/place/business/media/source/proposal choices; each collection at most 100, with a truthful truncation flag. Literal case-insensitive search, not SQL wildcards. |
| `GET manage/catalog/{category\|place}/{id}/` | UUID identity | Current immutable head snapshot and exact base version; never a never-published or redacted payload. |
| `POST manage/content-sources/` | `{url,title}` | Registered/deduplicated immutable source reference; public content is unchanged. No server URL fetch. |
| `POST manage/content-requests/` | `{}` | Server-created request envelope, `201` and Location. |
| `GET manage/content-requests/{id}/` | UUID | Explicit typed content DTO. Operators can read their own requests; administrators can review all. |
| `PUT manage/content-requests/{id}/members/` | `{version,categories,places,title}` | Full typed member set saved with exact optimistic version. `title` is an optional trimmed single line of at most 120 characters; `null` clears it. Existing ownership members are preserved by SQL. |
| `POST manage/content-requests/{id}/submission/` | `{version}` | Frozen submitted version after full publication validation. |
| `POST manage/content-requests/{id}/discard/` | `{version}` | Moves a current draft to `discarded` for its author or an administrator. The request, audit and reserved identities stay; a sent or decided proposal answers `409`. |
| `POST manage/content-requests/{id}/decision/` | `{version,submittedVersion,outcome,reasonCode,note}` | Administrator-only atomic approval/rejection after exact reviewed-version comparison and revalidation. `note` is an optional trimmed reviewer note of at most 500 characters, kept with the erasable review text and shown to the author and administrators; a retried decision keeps the first note. |

Members use the existing `entityId/publicId/baseHeadVersion/action/snapshot`
contract; the UI generates stable draft identities without exposing ID fields.
Category/place snapshots have an explicit field allowlist at the HTTP boundary;
unknown actor, registry, storage or nested fields are rejected. Responses allowlist
fields again. Media choices expose IDs/credit/dimensions, never storage keys or
private rights evidence. Metadata lists show live entries, while request metadata
is author-scoped for operators. Search/lookup reads do not renew session idleness.

Standard errors remain: `401` for missing/expired sessions, `403` for role/CSRF/
origin/assurance denials, `409` for optimistic/stale conflicts, `422` for invalid
input/publication/dependencies, and sanitized `503` for unavailable service.
Content-member bodies are limited to 256 KiB, other private bodies remain 8 KiB;
the existing five-second read deadline remains. No body/secret is logged.

## Persistence and permissions

Migration `1792627200009_catalog_workspace.sql` adds a passive staff reader,
bounded workspace projection, current-head lookup and immutable source
registration. The first nine migrations retain their checksums. Runtime receives
EXECUTE only on the three public management entry points; the helper and raw
private tables remain denied. Source registration uses the existing ordered
actor/advisory-lock transaction and records a metadata-only audit event.
The original content services and SQL continue to own snapshots, logical ID
lineage, freezes, base validation, publication policy and all-or-nothing activation.

Modules follow the repository guide: application workspace contract/service,
PostgreSQL adapter, server content HTTP projection, browser HTTP client, catalog
editor/controller and rendered catalog markup. Private forms are absent from
public pages; the public client chunk does not import management behavior.

## Verification and limits

Executed: TypeScript, 135 default unit/HTTP tests, ten migration checksums/snapshot,
eight database artifact tests, static release tests and connected build.
Five new HTTP tests cover projected data, typed writes, frozen review, roles,
restricted/anonymous sessions, Origin/CSRF/proxy checks, exact fields, body bounds,
queries, unsafe source URLs and no automatic mutation replay.

`node --test tests/postgres/content-workspace.test.mjs` creates only its own
disposable PostgreSQL container and built-server process. Real restricted runtime
checks cover metadata search, passive session expiry, private table/helper denial,
source deduplication and safe projections. Its real Chromium journey verifies
draft privacy → frozen submission → denied operator approval → explicit admin
approval → bilingual public pages, plus source/image selection, escaped content,
owner denial, hotel child-snapshot preservation and 320/360/1440px layouts. It
does not use the owner's accounts. Container/server/browser are removed/stopped.
Evidence/screenshots are in ignored `.cache/content-workspace-integration/`.
Screenshots were visually inspected; the mechanical UI detector returned no findings.

No production proxy/HTTPS acceptance, cross-browser certification, media upload,
owner-specific page lookup, dashboards/metrics or operational erasure is claimed.
