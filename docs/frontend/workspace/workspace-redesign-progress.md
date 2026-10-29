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
