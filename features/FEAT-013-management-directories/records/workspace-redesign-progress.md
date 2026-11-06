# Workspace redesign — progress and next steps

Status as of 2026-10-30. Work up to the header simplification is committed on `develop`; the
"Places table columns" and "Catalog navigation and toolbar" sections below live on
`feature/places-catalog-navigation`.

## Done

### Inicio (administrator dashboard)

- `src/components/catalog/AdminDashboard.astro` and `src/ui/catalog/admin-dashboard.ts`
  now render a compact header ("Panel general", update time, refresh button),
  four KPI cards (attractions, hotels, restaurants, page views), a visit chart
  with 7/30-day presets and a custom range, a requests card (drafts and pending
  reviews kept separate), a top-places ranking (max five) and a scrollable daily
  history table.
- `src/ui/catalog/dashboard-chart.ts` holds the pure chart geometry. Days with
  no collection history (`views: null`) break the line and are drawn as gaps;
  zero-view days stay on the baseline. Unit test:
  `tests/unit/catalog/dashboard-chart.test.mjs`.
- On the overview, the generic intro (`#access-description`) is hidden and
  `#access-signed-in` and `#account-title` are visually hidden (not removed), so
  session-ready checks and the focus target keep working. This uses `:has()` in
  `src/styles/workspace.css`.
- Sidebar: `overflow-x: hidden` on `.access-discover` removes horizontal scroll.
  The root cause is the visually hidden footer labels, which are about 23 px wider
  than the column; they are clipped, not removed.
- No activity-history card: the project has no administrative activity log.
- Price reports were not moved: "Reportes" in the sidebar anchors to
  `#price-reports` on the same page, so they stay below the dashboard.

### Lugares (content management)

- `src/components/catalog/ContentManagement.astro`, `src/styles/content-management.css`
  and `src/ui/catalog/content-management.ts`: compact header with "Volver al
  resumen", four KPI cards, a toolbar (search plus Nueva propuesta, Añadir lugar,
  Añadir categoría), the media panel as a collapsible card, and Lugares /
  Categorías / Propuestas tabs with counts and status badges.
- `src/ui/catalog/content-tabs.ts`: WAI-ARIA tabs with roving tabindex.
- KPI and tab counts come from the loaded catalog and reflect the current search.
  "Borradores y en revisión" counts proposals in `draft` or `submitted` state.
- All previous element IDs were kept. Proposal buttons keep the accessible name
  "title · state" (the separator is visually hidden).

### Shared

- New workspace icons in `WorkspaceIcon.astro`; new message keys in
  `workspace-es.json` and `workspace-en.json`. The unused-key test requires every
  key to be referenced from `components/`, `ui/` or `i18n/`; the old
  `workspaceOverviewTopPlace` and `workspaceOverviewCatalogTitle` were removed.

## Verification run

- `npm run check`, `npm run build` and `npm test` pass (248 pass, 1 skipped).
- Browser scenarios on the isolated fixture pass: `workspace-layout`,
  `workspace-language`, `access-entry`. Start the fixture with
  `node scripts/astro.mjs dev --root tests/browser/fixtures/access-site --host 127.0.0.1 --port 4358`.
- Screenshots at 1440, 1024, 768, 375 and 320 px for both screens showed no
  horizontal page scroll. They used mocked API responses (Playwright routes), not
  real data.

## Not verified — do first next session

1. `tests/browser/admin-dashboard-browser.py` and
   `tests/browser/content-management-browser.py` need the disposable PostgreSQL
   harness (see `tests/postgres/README.md`). Both were edited for the new markup
   but never run. Do not use the developer's `tingo-dev-*` container.
2. Real-backend behaviour of search, clear search, Nueva propuesta, Añadir lugar,
   Añadir categoría and Volver al resumen on Lugares.
3. Loading, error and empty states of Lugares against real responses.
4. Automated accessibility check (axe or similar) on both screens.
5. Dashboard metrics compared with the real database.

## Candidate follow-ups

- Operator and business-owner home screens still use the old generic intro
  (title, description, role block); only the administrator overview was redesigned.
- Other task screens (Cuentas, Asignaciones) still use the old layout
  and could reuse the header, KPI and card styles (`--workspace-card-radius`,
  `--workspace-accent*` tokens in `workspace.css`).
- Stale CSS may remain in `src/styles/access-entry.css` (`#admin-dashboard`
  table/summary rules); audit before removing.
- Decide on committing: the two redesigns are separate concerns and could be two
  commits on this branch.

## Places refactor — 2026-10-29

- **Header**: the visible "Volver al resumen" button was removed because the sidebar
  already leads home. `#content-back` stays in the DOM as a `hidden` guard that the
  sidebar and account actions click to run the unsaved-change confirmation.
- **Cards**: totals now come from the last unfiltered catalog load, so searching no
  longer changes them. Cards 1–2 count catalog entities, cards 3–4 count proposals
  (total, and in `draft` or `submitted`); place/category statuses are never mixed
  with proposal states.
- **Tourism catalog** card: tabs Places / Categories / Proposals with counts. Each
  tab has its own search field (shared query, live with 300 ms debounce, integrated
  clear button and Escape), a status filter, its primary action (Add place, Add
  category, New proposal) and a table. Columns use only data the API returns
  (see "Places table columns" below for the later addition of type, category and update time).
- **Row actions**: one accessible menu button per row (`src/ui/catalog/row-menu.ts`,
  arrows/Home/End/Escape/Tab) replaces repeated buttons. The name button still opens
  the record.
- **Media**: the sidebar's Media entry opens the same pane in a `data-view="media"`
  mode (title Media, catalog hidden); the in-Places "Upload and review images"
  panel is no longer shown in the catalog view. Upload/review code and its link to
  the editor image options are unchanged.
- Search no longer locks the page (`perform`); only the newest response is applied.

Verified: `npm run check`, `npm run build`, `npm test` (248 pass, 1 skipped);
`tests/browser/workspace-layout-browser.py` against the access fixture; a scratch
Playwright run with mocked catalog responses (live search, clear, shared query,
status filter, row menu keyboard, 1440/1024/768/375/320 no horizontal overflow,
media view). Not run: `content-management-browser.py`, `media-management-browser.py`
and `tests/performance/catalog-workspace.py` were edited for the new markup but
need the disposable PostgreSQL harness; real-backend CRUD, axe audit and screen
reader checks are pending.

## Place creation in steps — 2026-10-29

- Opening a proposal now takes over the pane (`data-view="record"`): KPIs and the catalog
  are hidden, with **Back to catalog** (existing unsaved-change guard, then refreshes the
  catalog) and **Add place / Add category** inside the record. Help text explains that
  places are saved inside a proposal.
- `src/ui/catalog/content-editor.ts`: a place is edited in five steps (Location,
  Information, Images and sources, Contact and prices, Review). Field rendering and
  `data-section` ids are unchanged; sections carry `data-step`. Validation on save shows
  every step, then opens the first invalid one. The source-registration form is mounted in
  the sources section and returned to its place on destroy.
- `src/ui/catalog/place-readiness.ts` (unit test `tests/unit/catalog/place-readiness.test.mjs`)
  mirrors the publication rules of `validate_content` (migration 1792627200006) as an
  advisory checklist with per-step badges. Province-boundary checks are not repeated.
- `#content-members` is hidden when the proposal has one member that has an editor.
- Terminology was not unified beyond the new strings.

Verified: `npm run check`, `npm test` (255 pass, 1 skipped), `workspace-layout-browser.py`
and a scratch Playwright run with mocked responses (steps, Next/Previous, review, Fix,
invalid-save jump, back guard, 768/375/320 without horizontal overflow). Not run:
`content-management-browser.py` and `media-management-browser.py` (edited to click the
step first; need the disposable PostgreSQL harness); real save/submit/approve not exercised.

## Breadcrumbs — 2026-10-29

- `src/ui/catalog/breadcrumbs.ts` renders one trail (`#content-breadcrumbs`) above the pane title; `content-management.ts` `view()` sets it per mode: Home › Places, Home › Places › Current proposal, Home › Media.
- Home goes through the same discard guard as the hidden `#content-back` button; the Places crumb inside a proposal runs `leaveRecord()`.
- At ≤640px only the parent level remains, as a "‹ Parent" back link. The overview has no trail (it is the root).
- Verified with a scratch Playwright run against mocked responses (trail per view, mobile, guard). `content-management-browser.py` was not run.

## Places table columns — 2026-10-30

- Migration `1792627200023_catalog_workspace_columns.sql` replaces `tingo_review.workspace_catalog`: place rows now carry `kind`, `categoryName` (live Spanish name of the place's category) and `updatedAt`; category rows carry `updatedAt`. `updatedAt` is the `decided_at` of the change request behind the live revision.
- `catalogProjection` (`src/server/catalog/content-http.ts`) allowlists the new fields; `content-client.ts` validates them; `CatalogEntry` has them as optional.
- Places table: Name, Category, Status, Updated, Actions. Categories table: Name, Status, Updated. The Places toolbar gains a Category filter (options come from the loaded rows). The place type is still returned by the API and edited in the place editor, but it has no column or filter: with the current categories it duplicated the Category column. See "Catalog navigation and toolbar".
- Verified: `npm run check`, `npm test` (256 tests, 255 pass, 1 skipped), `npm run build`. New HTTP test covers the projection.
- Verified on the disposable PostgreSQL harness (`node --test tests/postgres/content-workspace.test.mjs`, after `npm run build:server` because the test serves `.cache/connected-dist`): the migration applies, the new `kind`/`categoryName`/`updatedAt` assertions pass, and `catalog-workspace.py` and `admin-dashboard-browser.py` pass. `npm run db:verify` passes with the new manifest entry and regenerated `docs/data-platform/schema.proposed.sql`.
- Table overflow at 360px was found by `content-management-browser.py` and fixed by also hiding the Category column at ≤640px.
- `node --test tests/postgres/content-workspace.test.mjs` now passes end to end, including `content-management-browser.py` and `media-management-browser.py`. Script repairs: `.first` for the ambiguous "Add source"; the withdrawal runs in its own proposal (`#content-record-back` closes the open proposal) and the place proposal is reopened from the Proposals tab; the hidden `#content-back` is driven with `dispatch_event`; the media script returns through the sidebar (`#content-open`, `#workspace-media-open`) and reopens the upload from the list.
- Two app defects found by that run and fixed: (1) the proposed-changes list hid itself for a lone member, leaving no control to remove it — it now stays while the proposal is editable (`members()` in `content-management.ts`); (2) opening Multimedia while the pane was still loading dropped the list request silently — `media-management.ts` now remembers it (`listPending`) and lists once the pane is idle.
- Remaining phases: pagination (load more), unit tests and accessibility audit. `workspace-layout-browser.py` was not run.

## Catalog navigation and toolbar — 2026-10-30

- **Tabs**: Places and Proposals are the primary tabs (left, 24px apart, active underline, live counts). Categories is a secondary outline button with a settings icon at the end of the bar; it stays a tab in the same tablist, so `bindContentTabs` (arrows, Home, End, roving tabindex) is unchanged and the tab order follows the visual order. Its selected state is a green outline with a tinted fill. Tab ids and panel ids are unchanged.
- **Search placeholders** are per tab ("Search places...", "Search proposals...", "Search categories..."); the query is still shared and the filtering logic is untouched. The visually hidden search label still reads "Search catalog and proposals" on every tab.
- **Toolbar**: search, filters and the primary action share one row when the catalog card is wide enough (Categories and Proposals above 36rem, Places above 48rem, which has two filters); below that the filters take a second row, and on narrow cards everything stacks. Layout follows the card width with container queries, not the viewport, because the sidebar narrows the card.
- **Density**: toolbar controls are 38px tall with 14px text (44px under `pointer: coarse`), the breadcrumb link is 28px with a mouse, KPI cards are smaller, and the Proposals intro text was removed.
- Fixed along the way: the page no longer shifts sideways when switching tabs (`scrollbar-gutter: stable`), tabs no longer show the global button hover fill, and headers no longer split words.
- Verified: `npm run check`, `npm run test:unit` (174 of 175 pass, 1 skipped) and a manual run in Chromium at 390px to 1920px (tab clicks, keyboard, placeholders, counters, category filter).
- **Open**: `content-management-browser.py` asserts a 44px minimum for `#content-new-place`; the compact toolbar is 38px there, so that assertion needs a decision (restore 44px on the button or relax the check). The browser and PostgreSQL suites were not run after these changes.

## Media follows the Places layout — 2026-11-03

- The Media view reuses the Places card language: a **Photo summary** KPI card (photos, awaiting rights, rights approved, rights rejected), then an **Uploaded photos** card with the same toolbar (search with clear button and 300 ms debounce, status filter, Refresh and the primary **Upload photo** action) and a `.content-table` (Photo with a 44px thumbnail, Status badge, Added). Selectors and container queries are shared with Places; the media-specific classes are `media-panel`, `media-actions`, `media-form`, `media-name`, `media-thumb`.
- `#media-management` is still a `<details>` so the sidebar's open state and the `toggle` hook keep working, but it is now an invisible container: its summary is only the hidden heading and focus target. Pane-level view rules use direct-child selectors (`> :is(.content-summary-card, .content-catalog, #content-record)`) so the media cards inside it are not hidden by them.
- Upload moved into a dialog (`#media-upload-dialog`, opened by `#media-new`); a finished upload closes it and opens the record. An upload in flight keeps the dialog (cancel button only).
- An open upload is a record view (`#media-management[data-record]`): trail Home › Media › Photo review, details, the administrator review forms and a sticky bottom bar with **Back to photos**. `media-management.ts` reports the change through a `changed` callback so `view()` in `content-management.ts` redraws the breadcrumb.
- Empty states distinguish "no photos yet" from "no matches". The status filter is applied on the loaded rows; the KPIs follow the unfiltered search result. Places-only handlers now target `.content-search[data-tab]` and `.content-filter[id^="content-filter-"]` so they do not bind to the media toolbar.
- Not done: tabs by status (a filter is used instead because one table does not need tab panels); a row menu (the name button is the only action); the place an upload belongs to is not shown because the upload record does not carry it.
- Verified: `npm run check`, `npm run test:unit` (201 of 202, 1 skipped), `npm run build`, and `media-management-browser.py` (new list, filter, dialog, record, back, approve and withdraw steps, 320/360/390px overflow checks) through the PostgreSQL harness after `npm run build:server`.
- Not verified, failing on a clean `develop` as well: `admin-dashboard-browser.py` ("The overview could not be loaded" toast covers the refresh button), the `content-management-browser.py` retry step (an error alert remains after a successful search retry, line 180), and the place-publication segment of `media-management-browser.py` (the place flow hides `#content-review`, so `#content-password` is not reachable). The media script was verified with that segment skipped in a temporary copy.
