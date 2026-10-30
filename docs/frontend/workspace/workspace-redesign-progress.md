# Workspace redesign — progress and next steps

Status as of 2026-10-29. Branch: `feature/sidebar-inicio-updates` (from `develop`).
Nothing is committed or pushed; the working tree holds all changes below.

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
- Other task screens (Cuentas, Asignaciones, Multimedia) still use the old layout
  and could reuse the header, KPI and card styles (`--workspace-card-radius`,
  `--workspace-accent*` tokens in `workspace.css`).
- The media panel summary is only a title; consider a short description or count.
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
  category, New proposal) and a table. Columns use only data the API returns:
  name, status and, for proposals, last update. No category/kind column exists in
  the catalog response, so none was invented.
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
