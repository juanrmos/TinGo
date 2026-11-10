# Workspace Visual Reference Alignment and Phase 1 Audit

Status: Phase 1 audit and implementation plan (awaiting owner approval; zero code changes made).

Scope: Alignment between the independent visual reference pack (`00-index-and-rules.md` through `05-states-and-interactions.md`, plus `design-manifest.md` reference rules) and the TinGO workspace implementation (`src/components/`, `src/ui/`, `src/styles/`, `src/i18n/`, `tests/`).

Precedence applied throughout this document:
1. **Repository contract** (`AGENTS.md`, `ADR-0012`, `ADR-0013`, `docs/04-engineering/coding-standards.md`, `docs/04-engineering/repository-structure.md`, `docs/03-design/data-platform/api-contract.md`, `docs/01-product/design-brief.md`, existing DOM/test contracts).
2. **Validation overrides** (`04-validation-overrides.md` Sections A, B, C).
3. **Visual reference pack** (`01-tokens-shell-components.md`, `02-screens-part1.md`, `03-screens-part2.md`, `05-states-and-interactions.md`).

Closed product decisions enforced without reopening:
- **Asignaciones** stays as a dedicated screen for business-owner linking.
- **Proposal review** lives inside **Lugares > Propuestas** (`#content-review`), not as a separate top-level sidebar route.
- **Analytics** on **Inicio** are secondary (mock/informational in reference, live optional metrics in repo) and the **review queue / pending work** is primary.
- **Empty categories** are visible only in **workspace management** (`Lugares > Categorías`), never on the public map/discovery view.
- **Sidebar badges** appear **only on items requiring action** (pending reviews/reports), never for total catalog counts.

---

## 1. Per-Screen Visual Differences and Preserved DOM Contract

### 1.0 App Shell (Topbar + Sidebar + Workspace Surface + Feedback Regions)
* **Current files:** `src/components/identity/AccessPage.astro`, `src/components/identity/AccessEntry.astro`, `src/components/identity/WorkspaceNavbar.astro`, `src/components/identity/WorkspaceNavigation.astro`, `src/components/feedback/AlertRegion.astro`, `src/ui/identity/access-entry.ts`, `src/ui/identity/workspace-navigation.ts`, `src/styles/workspace.css`.
* **Visual differences (Current vs. Reference `01-tokens-shell-components.md`):**
  * **Topbar (`WorkspaceNavbar.astro`):** Already uses a `56px` sticky header (`min-height: 3.5rem`) with `#workspace-menu-toggle` (`38×38px`), brand mark (`TinGO` + `"Espacio de trabajo"` subtitle), `#access-explore` public map pill link, `#access-change-open` text action, and `#workspace-avatar` (`34×34px`, `#175e42` circle) + `#access-signed-in` / `#access-role`. Reference adds an optional role switcher in prototype mode (which `04-validation-overrides.md` F7 forbids in production) and an inline `ES | EN` segmented pill in the topbar (`D9`).
  * **Sidebar (`WorkspaceNavigation.astro`):** Already uses a `232px` left rail collapsing to `60px` (`--workspace-sidebar-width: 14.5rem`, `.is-sidebar-collapsed: 3.75rem`) with 3 groups (`Principal`, `Catálogo`, `Administración`), active left bar (`3px` `#175e42` on `#dfece3`), `#workspace-settings-open`, `#access-logout` (`#922c15`), and `#workspace-collapse-toggle`.
  * **Sidebar differences to refine:**
    1. Reference specifies **action-only count badges** (`20px` pill, `#fff1e0` bg, `#a7470c`/`#9a4a00` text) on sidebar items that have pending work (`Lugares` when pending proposals > 0, `Multimedia` when awaiting rights review > 0, `Asignaciones` when pending requests > 0, `Reportes` when pending price reports > 0). Currently, sidebar items have no count badges.
    2. Currently, `#workspace-media-open` opens `<details id="media-management">` inside `#content-management` (`data-workspace-trigger="content-open" data-workspace-detail="media-management"`). Reference visually treats `Multimedia` as a peer workspace view (`D7`).
* **DOM Contract to Preserve (verified by grep):**
  * **IDs:** `#access-entry`, `#access-login`, `#access-email`, `#access-password`, `#access-description`, `#access-retry`, `#access-contact`, `#access-signed-in`, `#access-role`, `#access-explore`, `#access-change-open`, `#access-change`, `#access-current`, `#access-new`, `#access-confirm`, `#access-change-cancel`, `#access-logout`, `#workspace-sidebar`, `#workspace-navigation`, `#workspace-menu-toggle`, `#workspace-collapse-toggle`, `#workspace-settings-open`, `#workspace-media-open`, `#workspace-account-actions`, `#workspace-avatar`, `#account-title`, `#content-open`, `#ownership-open`, `#management-open`, `#workspace-alerts`, `#workspace-confirm`.
  * **Data attributes & state classes:** `data-access-page`, `data-navigation-open`, `data-workspace-home`, `data-workspace-trigger`, `data-workspace-detail`, `data-workspace-settings`, `data-alert-list`, `data-alert-kind`, `data-alert-kind-title`, `data-alert-message`, `data-alert-close`, `data-confirm-title`, `data-confirm-message`, `data-confirm-confirm`, `data-confirm-cancel`, `.is-authenticated`, `.is-sidebar-collapsed`, `.is-Changing-password`, `.is-viewing-settings`, `.is-managing`, `.is-assigning`, `.is-editing-content`.
  * **Tests & UI modules using them:** `src/ui/identity/access-entry.ts`, `src/ui/identity/workspace-navigation.ts`, `src/ui/feedback/alerts.ts`, `src/ui/feedback/confirm-dialog.ts`, `tests/browser/access-entry-browser.py`, `tests/browser/workspace-layout-browser.py`, `tests/browser/workspace-language-browser.py`, `tests/browser/trusted-ingress-browser.py`, `tests/browser/local-development-browser.py`.

---

### 1.1 Screen 1: Inicio (Workspace Overview & Admin Dashboard)
* **Current files:** `src/components/identity/AccessEntry.astro` (overview header `#account-title` + `.workspace-task-grid` for non-admin roles), `src/components/catalog/AdminDashboard.astro`, `src/ui/catalog/admin-dashboard.ts`, `src/ui/catalog/dashboard-chart.ts`, `src/styles/workspace.css`.
* **Visual differences (Current vs. Reference `02-screens-part1.md` §1 & `04-validation-overrides.md` A3):**
  * **Hierarchy & Layout:** Current `#admin-dashboard` already places the 2-column `.dashboard-split` (`1.35fr 1fr`) with **Pending work (`#dashboard-reviews`, `#dashboard-drafts`)** on the left and **Published catalog (`#dashboard-kpi-attraction`, `#dashboard-kpi-hotel`, `#dashboard-kpi-restaurant`)** on the right, followed by `#dashboard-metrics` (date range filter + 1-card Visits KPI + SVG line chart `#dashboard-chart-plot` + `#dashboard-top` ranking list).
  * **Differences to refine:**
    1. Reference (`02-screens-part1.md` §1) uses a primary CTA button (`+ Nuevo lugar`) in the page header and makes the **Pending work card** a rich actionable queue list (up to 4 items with title, author, date, type badge, and `Revisar →` action button) rather than only two aggregate counters (`Propuestas por revisar` and `Borradores en curso`). Note: we must **keep** `#dashboard-reviews`, `#dashboard-reviews-badge`, `#dashboard-drafts`, `#dashboard-drafts-badge`, and `[data-dashboard-open="content-open"]` intact for tests while enhancing visual presentation.
    2. Reference wraps the lower analytics section (`#dashboard-metrics` / `#dashboard-lower`) in a collapsible `<details>` disclosure or clearly marks analytics as secondary with a subtle status pill (`Métricas de referencia` / live collection status) so the operational queue dominates above the fold (`A3`).
    3. Reference uses a 4-card compact KPI strip above the chart (`Lugares publicados`, `Pendientes de revisión`, `Consultas (7d)`, `Reportes abiertos`). Current repo keeps catalog counts in the top split card and visits in `.dashboard-kpi-grid` (`#dashboard-kpi-views`). Any visual alignment must preserve `#dashboard-kpi-attraction`, `#dashboard-kpi-hotel`, `#dashboard-kpi-restaurant`, and `#dashboard-kpi-views`.
* **DOM Contract to Preserve (verified by grep):**
  * **IDs:** `#account-title`, `#admin-dashboard`, `#dashboard-title`, `#dashboard-status`, `#dashboard-refresh`, `#dashboard-reviews`, `#dashboard-reviews-badge`, `#dashboard-drafts`, `#dashboard-drafts-badge`, `#dashboard-kpi-attraction`, `#dashboard-kpi-hotel`, `#dashboard-kpi-restaurant`, `#dashboard-metrics`, `#dashboard-metrics-title`, `#dashboard-metrics-status`, `#dashboard-range`, `#dashboard-from`, `#dashboard-to`, `#dashboard-apply`, `#dashboard-kpi-views`, `#dashboard-kpi-views-context`, `#dashboard-lower`, `#dashboard-activity-title`, `#dashboard-total`, `#dashboard-chart-empty`, `#dashboard-chart`, `#dashboard-chart-max`, `#dashboard-chart-plot`, `#dashboard-chart-x`, `#dashboard-chart-legend`, `#dashboard-days`, `#dashboard-top-title`, `#dashboard-top-empty`, `#dashboard-top`.
  * **Data attributes:** `data-dashboard-open="content-open"`, `data-dashboard-count`, `data-dashboard-days="7|30|90"`, `data-tone="attention|neutral|ok"`.
  * **Tests & UI modules using them:** `src/ui/catalog/admin-dashboard.ts`, `tests/browser/admin-dashboard-browser.py`, `tests/browser/workspace-layout-browser.py`, `tests/browser/workspace-language-browser.py`.

---

### 1.2 Screen 2: Lugares (Catalog Management: Lugares, Categorías, Propuestas & Proposal Review)
* **Current files:** `src/components/catalog/ContentManagement.astro`, `src/ui/catalog/content-management.ts`, `src/ui/catalog/content-tabs.ts`, `src/ui/catalog/content-comparison.ts`, `src/ui/catalog/content-proposal-details.ts`, `src/ui/catalog/row-menu.ts`, `src/styles/content-management.css`.
* **Visual differences (Current vs. Reference `02-screens-part1.md` §2 & `04-validation-overrides.md` B2, F1):**
  * **Already aligned in repo:**
    * Header with `#content-title`, `#content-new-category` (secondary), `#content-new-place` (primary `#175e42`).
    * 3 WAI-ARIA tabs (`#content-tab-places`, `#content-tab-categories`, `#content-tab-proposals`) with count pills (`#content-count-places`, `#content-count-categories`, `#content-count-proposals`, plus `#content-count-pending` attention badge on Proposals).
    * Per-panel search/filter toolbars (`#content-query-places`, `#content-filter-places`, `#content-clear-places`; `#content-query-categories`, `#content-clear-categories`; `#content-query-proposals`, `#content-filter-proposals`, `#content-clear-proposals`).
    * **Proposal Review (`B2`):** Unlike the builder prototype (which forgot to build the review view), the repository **already implements** `#content-review` inside `#content-record` with `#content-comparison` (before/after field diff via `content-comparison.ts`), `#content-reauth` (`#content-password`), and `#content-decision` (`#content-outcome`, `#content-reason`, `#content-review-note`, `#content-confirm`, `#content-decide`).
  * **Differences to refine:**
    1. **Places table columns:** Current `#content-places` renders 4 columns (`Nombre`, `Categoría`, ` Estado`, `Acciones`). Reference (`02-screens-part1.md` §2) shows 6 columns (`Lugar` with thumbnail + address subtitle, `Categoría`, `Negocio vinculado`, `Estado`, `Actualizado`, `Acciones`). We can enrich the primary cell (place name + kind/category subtitle) or optional metadata while keeping the 4-column `<table>` contract expected by `content-management.ts` and `tests/browser/content-management-browser.py`.
    2. **Categories view:** Current `#content-categories` renders a 3-column table (`Nombre`, `Estado`, `Acciones`) plus `#content-category-dialog` for quick category creation. Reference (`02-screens-part1.md` §2 Tab 2) proposes a 3-column responsive card grid (`grid-template-columns: repeat(3, 1fr)`) with icon badge (`36×36px` `#dfece3`), name, slug, place count badge (`0 lugares — Solo visible en gestión` in amber when 0), and edit action. If we style `#content-categories` or its rows, we **must** preserve `<tbody id="content-categories">` and `<tr data-category-id>` / `.content-record-button` selectors used by `content-management.ts` and `content-management-browser.py`.
    3. **Comparison & Review visual polish (`B2`):** Style `#content-comparison` diff cards (`Antes` in warm neutral/red tint vs `Después` in green `#dfece3` tint) and `#content-review` decision bar to match the enterprise card aesthetic while keeping every `#content-*` ID untouched.
* **DOM Contract to Preserve (verified by grep):**
  * **IDs:** `#content-management`, `#content-breadcrumbs`, `#content-back`, `#content-title`, `#content-new-category`, `#content-new-place`, `#content-results`, `#content-catalog-title`, `#content-tablist`, `#content-tab-places`, `#content-tab-categories`, `#content-tab-proposals`, `#content-count-places`, `#content-count-categories`, `#content-count-proposals`, `#content-count-pending`, `#content-panel-places`, `#content-panel-categories`, `#content-panel-proposals`, `#content-query-places`, `#content-filter-places`, `#content-clear-places`, `#content-places`, `#content-query-categories`, `#content-clear-categories`, `#content-categories`, `#content-query-proposals`, `#content-filter-proposals`, `#content-clear-proposals`, `#content-proposals`, `#content-kind-dialog`, `#content-kind-title`, `#content-kind-close`, `#content-category-dialog`, `#content-category-title`, `#content-category-close`, `#content-category-form`, `#content-category-icon`, `#content-category-es`, `#content-category-en`, `#content-category-cancel`, `#content-category-confirm`, `#content-record`, `#content-record-back`, `#content-record-title`, `#content-dirty`, `#content-save`, `#content-submit`, `#content-reload`, `#content-reopen`, `#content-discard`, `#content-summary`, `#content-proposal-details`, `#content-proposal-title`, `#content-record-new-category`, `#content-record-new-place`, `#content-members`, `#content-editor`, `#content-source-options`, `#content-source`, `#content-source-title`, `#content-source-url`, `#content-review`, `#content-comparison-title`, `#content-comparison-status`, `#content-comparison-retry`, `#content-comparison`, `#content-reauth`, `#content-password`, `#content-decision`, `#content-outcome`, `#content-reason`, `#content-review-note`, `#content-confirm`, `#content-decide`.
  * **Data attributes:** `data-view="list|record"`, `data-tab="places|categories|proposals"`, `data-flow="place|proposal"`, `data-kind="attraction|lodging|restaurant|other"`, `data-state="published|draft|submitted|approved|rejected|discarded"`.
  * **Tests & UI modules using them:** `src/ui/catalog/content-management.ts`, `src/ui/catalog/content-tabs.ts`, `src/ui/catalog/content-comparison.ts`, `tests/browser/content-management-browser.py`, `tests/postgres/content-workspace.test.mjs`.

---

### 1.3 Screen 3: Nuevo Lugar / Editor de Lugar (5-Step Stepper)
* **Current files:** `src/components/catalog/ContentManagement.astro` (`#content-editor`, `#content-source-options`), `src/ui/catalog/content-editor.ts`, `src/ui/catalog/place-readiness.ts`, `src/ui/catalog/place-kinds.ts`, `src/styles/content-management.css`.
* **Visual differences (Current vs. Reference `02-screens-part1.md` §3 & `04-validation-overrides.md` B4):**
  * **Already aligned in repo (and ahead of the builder prototype):**
    * Horizontal 5-step stepper (`nav.editor-steps` with `button.editor-step[data-step]`) showing step index (`span.editor-step-index`), step title (`Ubicación`, `Información`, `Imágenes y fuentes`, `Contacto y precios`, `Revisión`), and live issue count badge (`span.editor-step-badge` with `data-tone="attention|ok"`).
    * Kind-adaptive Step 4 (`Contacto y precios` adapts labels and suggested features for `attraction`, `lodging`, `restaurant`, `other`).
    * Dynamic live readiness checklist in Step 5 (`place-readiness.ts`) with clickable `Corregir` buttons (`button.editor-review-fix`) that jump straight to the missing field, plus non-blocking tips (`#workspaceEditorTipsTitle`).
    * Real draft saving (`#content-save`) vs submitting for review (`#content-submit`).
  * **Differences to refine:**
    1. **Bilingual ES/EN field presentation (`D2`):** Currently, `content-editor.ts` renders `.editor-translations` as a 2-column grid (`grid-template-columns: repeat(2, minmax(0, 1fr))`) showing Spanish and English side by side (`fieldset.editor-locale`). Reference uses an `Español (obligatorio) | English (opcional)` pill switcher per translatable section. (See Section 7 `D2` for recommendation: keep side-by-side or CSS toggle without removing `.editor-locale` fieldsets or `[data-field]` inputs).
    2. **Coordinate map preview:** Reference shows a `200px` visual map preview placeholder with province bounds badge (`Dentro de Leoncio Prado`). Currently, coordinates are numeric inputs (`latitude`, `longitude`, `arrivalLatitude`, `arrivalLongitude`). If a visual coordinate helper box is added, it must be purely presentational or use existing local bounds check without external tile dependencies.
    3. **Step footer bar:** Ensure `.editor-step-footer` (`Anterior` / `Siguiente`) and `.content-record-bar` (`Guardar borrador` / `Enviar a revisión`) share consistent sticky/card spacing and button hierarchy.
* **DOM Contract to Preserve (verified by grep):**
  * **IDs:** `#content-editor`, `#content-source-options`, `#content-source`, `#content-source-title`, `#content-source-url`.
  * **Classes & Data attributes:** `.editor-steps`, `.editor-step`, `data-step="basic|visitor|media|details|review"`, `data-step-control="true"`, `data-section`, `data-field`, `data-editor-row`, `data-opener`, `data-suggestion`, `data-ready="true|false"`, `data-tone="attention|ok"`.
  * **Tests & UI modules using them:** `src/ui/catalog/content-editor.ts`, `src/ui/catalog/place-readiness.ts`, `tests/browser/place-editor-browser.py`, `tests/browser/content-management-browser.py`, `tests/browser/media-management-browser.py`.

---

### 1.4 Screen 4: Multimedia (Media Library, Upload Dialog & Rights Review)
* **Current files:** `src/components/catalog/MediaManagement.astro`, `src/ui/catalog/media-management.ts`, `src/styles/content-management.css`.
* **Visual differences (Current vs. Reference `03-screens-part2.md` §4 & `04-validation-overrides.md` B5):**
  * **Already aligned in repo (solving Builder Blocker `B5`):**
    * KPI strip (`.media-kpis`: `#media-kpi-total`, `#media-kpi-awaiting`, `#media-kpi-approved`, `#media-kpi-rejected`).
    * Filter toolbar (`#media-search`, `#media-query`, `#media-filter`, `#media-clear`, `#media-refresh`, `#media-new`).
    * Upload modal (`<dialog id="media-upload-dialog">`) with local image preview (`#media-local-preview`), credit (`#media-credit`), source URL (`#media-source-url`), license URL (`#media-license-url`), rights evidence (`#media-evidence`), attestation checkbox (`#media-attestation`), progress bar (`#media-progress`), and cancel transfer (`#media-cancel`).
    * Full Rights Inspection & Review View (`#media-record`) with `#media-server-preview`, `#media-origin-details`, `#media-evidence-details`, `#media-reauth` (`#media-password`), and `#media-decision` (`#media-outcome` approve/reject, `#media-reason-field`, `#media-reason`, `#media-decide`).
  * **Differences to refine:**
    1. **Container presentation (`D7`):** Currently, `#media-management` is a `<details class="content-media">` nested at the bottom of `ContentManagement.astro` and opened from the sidebar via `#workspace-media-open` (`data-workspace-trigger="content-open" data-workspace-detail="media-management"`). Visually, when opened from the sidebar, it scrolls to the `<details>` block below the Lugares table. We can style `#content-management` when `media-management` is targeted (or style `.content-media[open]`) so it presents cleanly as a full workspace card without breaking `media-management-browser.py` (which uses `#media-management` inside `#content-management`).
    2. **Table / Grid layout (`D1`):** Repo uses a 4-column table (`<tbody id="media-list">` with `44×44px` `.media-thumb`, credit button, status badge, date, and quick review icon button `.media-review-action`). Reference shows a 3-column card grid + side drawer. Following `04-validation-overrides.md` `B5` ("Either layout is acceptable if the review flow is complete"), keeping the semantic `<table>` (`#media-list`) and `#media-record` detail panel preserves 100% of `media-management-browser.py` while allowing refined thumbnail and badge styling.
* **DOM Contract to Preserve (verified by grep):**
  * **IDs:** `#workspace-media-open`, `#media-management`, `#media-new`, `#media-kpi-total`, `#media-kpi-awaiting`, `#media-kpi-approved`, `#media-kpi-rejected`, `#media-search`, `#media-query`, `#media-filter`, `#media-clear`, `#media-refresh`, `#media-status`, `#media-list`, `#media-upload-dialog`, `#media-dialog-title`, `#media-dialog-close`, `#media-upload`, `#media-file`, `#media-local-preview`, `#media-credit`, `#media-source-url`, `#media-license-url`, `#media-evidence`, `#media-attestation`, `#media-progress`, `#media-submit`, `#media-cancel`, `#media-record`, `#media-record-back`, `#media-record-title`, `#media-record-state`, `#media-record-meta`, `#media-server-preview`, `#media-origin-details`, `#media-evidence-details`, `#media-review`, `#media-reauth`, `#media-password`, `#media-decision`, `#media-outcome`, `#media-reason-field`, `#media-reason`, `#media-decide`.
  * **Data attributes:** `data-record`, `data-state="draft|submitted|approved|rejected"`, `data-pending="true|false"`.
  * **Tests & UI modules using them:** `src/ui/catalog/media-management.ts`, `tests/browser/media-management-browser.py`, `tests/browser/workspace-layout-browser.py`.

---

### 1.5 Screen 5: Asignaciones (Business Ownership Proposals & Directories)
* **Current files:** `src/components/catalog/OwnershipManagement.astro`, `src/ui/catalog/ownership-management.ts`, `src/styles/account-management.css`, `src/styles/workspace.css`.
* **Visual differences (Current vs. Reference `03-screens-part2.md` §5 & `04-validation-overrides.md` A1, F2):**
  * **Already aligned in repo (and ahead of the builder prototype):**
    * Reference only sketched a single flat table + static modal. Repo implements the full **3-tab directory** (`#ownership-tab-requests`, `#ownership-tab-businesses`, `#ownership-tab-owners`) plus the **Assignment Proposal Editor & Admin Review** (`#ownership-record` with `#ownership-member`, `#ownership-members`, `#ownership-reauth`, `#ownership-decision`).
  * **Differences to refine:**
    1. **Visual unification with `content-management.css`:** Currently, `OwnershipManagement.astro` uses `.account-management` classes from `src/styles/account-management.css`, giving it a slightly different header, tab bar (`.directory-tabs`), and table appearance than `Lugares` (`ContentManagement.astro`). Aligning `.directory-tabs`, `.directory-toolbar`, `.directory-table`, and `#ownership-record` with the canonical workspace card, tab, status pill, and toolbar tokens will make `Asignaciones` visually cohesive with `Lugares`.
* **DOM Contract to Preserve (verified by grep):**
  * **IDs:** `#ownership-open`, `#ownership-management`, `#ownership-title`, `#ownership-back`, `#ownership-create`, `#ownership-lookup`, `#ownership-request-id`, `#ownership-tab-requests`, `#ownership-tab-businesses`, `#ownership-tab-owners`, `#ownership-directory-requests`, `#ownership-query-requests`, `#ownership-search-state`, `#ownership-search-requests`, `#ownership-clear-requests`, `#ownership-feedback-requests`, `#ownership-results-requests`, `#ownership-first-requests`, `#ownership-next-requests`, `#ownership-directory-businesses`, `#ownership-query-businesses`, `#ownership-search-assignment`, `#ownership-search-businesses`, `#ownership-clear-businesses`, `#ownership-feedback-businesses`, `#ownership-results-businesses`, `#ownership-first-businesses`, `#ownership-next-businesses`, `#ownership-directory-owners`, `#ownership-query-owners`, `#ownership-search-owners`, `#ownership-clear-owners`, `#ownership-feedback-owners`, `#ownership-results-owners`, `#ownership-first-owners`, `#ownership-next-owners`, `#ownership-record`, `#ownership-record-title`, `#ownership-dirty`, `#ownership-metadata`, `#ownership-reload`, `#ownership-member`, `#ownership-business-name`, `#ownership-business-options`, `#ownership-business`, `#ownership-business-result`, `#ownership-business-id`, `#ownership-business-version`, `#ownership-owner-id`, `#ownership-save`, `#ownership-submit`, `#ownership-members`, `#ownership-reauth`, `#ownership-password`, `#ownership-decision`, `#ownership-outcome`, `#ownership-reason`, `#ownership-confirm`.
  * **Data attributes:** `data-request-id`, `data-directory-candidate="business|owner"`, `data-assignment-action="edit|remove"`, `data-assignment-index`, `data-state`.
  * **Tests & UI modules using them:** `src/ui/catalog/ownership-management.ts`, `tests/browser/ownership-management-browser.py`, `tests/browser/management-directory-browser.py`, `tests/browser/workspace-language-browser.py`, `tests/browser/workspace-layout-browser.py`.

---

### 1.6 Screen 6: Cuentas (Administrator Account Directory, Creation, Role/Status & Temporary Password)
* **Current files:** `src/components/identity/AccountManagement.astro`, `src/ui/identity/account-management.ts`, `src/styles/account-management.css`.
* **Visual differences (Current vs. Reference `03-screens-part2.md` §6 & `04-validation-overrides.md` F3, F8):**
  * **Already aligned in repo (solving `F3` and `F8`):**
    * Strictly rendered and gated for `administrator` only (`AccessEntry.astro` line 68).
    * Requires reauthentication unlock (`#management-reauth` / `#management-password`) before exposing `#management-tools`.
    * Full search & filter directory (`#management-query`, `#management-search-role`, `#management-search-status`), account creation (`#management-create` generating a one-time temporary password `#management-credential`), role/status editing (`#management-access` with `active` / `disabled`), and password reset (`#management-reset`).
  * **Differences to refine:**
    1. **Visual alignment of the unlock gate (`#management-reauth`), directory table, and detail card (`#management-record`):** Style `#management-reauth` as a centered security gate card with lock icon and clear explanation, unify the directory table and role/status badges with the canonical badge map (`administrator`, `operator`, `business_owner`, `active`, `disabled`), and style `#management-credential` (one-time temporary password banner) with high-contrast warning/copy affordance.
* **DOM Contract to Preserve (verified by grep):**
  * **IDs:** `#management-open`, `#account-management`, `#management-title`, `#management-back`, `#management-reauth`, `#management-password`, `#management-tools`, `#management-create-open`, `#management-create`, `#management-create-cancel`, `#management-email`, `#management-create-role`, `#management-directory`, `#management-search`, `#management-query`, `#management-search-role`, `#management-search-status`, `#management-search-clear`, `#management-search-feedback`, `#management-search-results`, `#management-search-first`, `#management-search-next`, `#management-lookup`, `#management-account-id`, `#management-credential`, `#management-expiry`, `#management-secret`, `#management-reveal`, `#management-dismiss`, `#management-record`, `#management-record-title`, `#management-record-id`, `#management-version`, `#management-restricted`, `#management-access`, `#management-role`, `#management-account-status`, `#management-own-password`, `#management-reset`.
  * **Tests & UI modules using them:** `src/ui/identity/account-management.ts`, `tests/browser/account-management-browser.py`, `tests/browser/management-directory-browser.py`, `tests/browser/access-entry-browser.py`, `tests/browser/trusted-ingress-browser.py`, `tests/browser/workspace-layout-browser.py`.

---

### 1.7 Screen 7: Reportes de Precios & Mis Negocios (Price Reports & Owner Businesses)
* **Current files:** `src/components/catalog/PriceReports.astro`, `src/components/catalog/OwnerBusinesses.astro`, `src/ui/catalog/price-reports.ts`, `src/ui/catalog/owner-businesses.ts`, `src/styles/workspace.css`.
* **Visual differences (Current vs. Reference `03-screens-part2.md` §7 & `04-validation-overrides.md` B3, F4):**
  * **Current implementation:**
    * For `business_owner`, `AccessEntry.astro` renders `<OwnerBusinesses />` (`#owner-businesses`, listing linked businesses and an inline `Reportar cambio de precios` trigger) and `<PriceReports mode="owner" />` (`#price-reports` with `#price-report-compose` form + `#price-report-list` history).
    * For `administrator` and `operator`, `AccessEntry.astro` renders `<PriceReports mode="reviewer" />` (`#price-reports` with `#price-report-state` filter `pending | closed` and inline review form per pending report with outcomes `acknowledged | dismissed | proposal_created` + `#price-report-draft` UUID input).
  * **Differences to refine:**
    1. **Card list and inline review styling:** Currently, `#price-report-list` (`<ol class="workspace-report-list">`) and `#owner-business-list` (`<ol class="workspace-owner-list">`) use basic list styling in `workspace.css`. Styling each `<li data-report-id>` and owner business item as structured enterprise data cards with clear status pills (`Pendiente`, `Cerrado`, `Los precios cambiaron`, `Los precios siguen vigentes`), structured metadata rows, and a clean inline review toolbar will match `03-screens-part2.md` §7 while preserving the exact DOM structure tested by `price-reports-browser.py` and `owner-businesses-browser.py`.
* **DOM Contract to Preserve (verified by grep):**
  * **IDs:** `#owner-businesses`, `#owner-businesses-title`, `#owner-business-refresh`, `#owner-business-status`, `#owner-business-list`, `#owner-business-next`, `#price-reports`, `#price-reports-title`, `#price-report-refresh`, `#price-report-state`, `#price-report-status`, `#price-report-compose`, `#price-report-place`, `#price-report-base`, `#price-report-prices`, `#price-report-send`, `#price-report-choice`, `#price-report-note`, `#price-report-confirm`, `#price-report-submit`, `#price-report-cancel`, `#price-report-list`, `#price-report-next`.
  * **Data attributes:** `data-report-mode="owner|reviewer"`, `data-report-id`.
  * **Tests & UI modules using them:** `src/ui/catalog/price-reports.ts`, `src/ui/catalog/owner-businesses.ts`, `tests/browser/price-reports-browser.py`, `tests/browser/owner-businesses-browser.py`, `tests/browser/workspace-layout-browser.py`.

---

### 1.8 Screen 8: Configuración & Cambio de Contraseña (Settings & Password Change)
* **Current files:** `src/components/identity/WorkspaceSettings.astro`, `src/components/identity/AccessEntry.astro` (`#access-change` form), `src/ui/settings/workspace-language.ts`, `src/styles/workspace.css`.
* **Visual differences (Current vs. Reference `03-screens-part2.md` §8 & `04-validation-overrides.md` F5, F6):**
  * **Current implementation:**
    * `#workspace-settings` has two clean cards: **General** (`#workspace-language-select` ES/EN + `#workspace-language-status` live region) and **Seguridad** (account email, role, and a button `#access-change-open` that opens the `#access-change` password form).
    * `#access-change` (`AccessEntry.astro` lines 48–62) has `#access-current`, `#access-new`, `#access-confirm`, `#access-change-cancel`, and password policy help (`workspaceAccessPasswordHelp`: 15–128 characters).
  * **Differences to refine:**
    1. Reference (`03-screens-part2.md` §8) adds a 2-column vertical sub-navigation (`General`, `Seguridad` — after `F6` removes non-functional `Notificaciones` and `Sesiones activas`). Keeping both cards visible in a clean 2-card layout (or adding a lightweight anchor/tab switcher that never hides `#workspace-language-select` from tests) and refining the card visual hierarchy will match the reference cleanly without breaking `workspace-language-browser.py` or `access-entry-browser.py`.
* **DOM Contract to Preserve (verified by grep):**
  * **IDs:** `#workspace-settings`, `#settings-title`, `#workspace-language-select`, `#workspace-language-status`, `#access-change-open`, `#access-change`, `#access-current`, `#access-new`, `#access-confirm`, `#access-change-cancel`.
  * **Data attributes:** `data-workspace-settings`, `data-workspace-language`.
  * **Tests & UI modules using them:** `src/ui/settings/workspace-language.ts`, `src/ui/identity/workspace-navigation.ts`, `tests/browser/workspace-language-browser.py`, `tests/browser/workspace-layout-browser.py`, `tests/browser/access-entry-browser.py`.

---

## 2. Token Mapping: Reference Values vs. Existing CSS Variables

### 2.1 Existing CSS Variables vs. Reference (`01-tokens-shell-components.md` §1)

| Semantic Role | Reference Value (`01`) | Existing CSS Variable & Location | Existing Repo Value | Match / Difference Analysis |
| --- | --- | --- | --- | --- |
| Primary ink / text | `#18392d` | `--workspace-ink` (`workspace.css`), `--access-ink` (`access-entry.css`) | `#18392d` | **Exact match.** |
| Secondary / muted text | `#47634f` | `--workspace-muted` (`workspace.css`), `--access-muted` (`access-entry.css`) | `#47634f` | **Exact match.** |
| Primary action (green) | `#175e42` | `--workspace-action` (`workspace.css`), `--access-action` (`access-entry.css`) | `#175e42` | **Exact match.** |
| Primary action hover | `#124b35` | `--workspace-action-hover` (`workspace.css`) | `#124b35` | **Exact match.** |
| App canvas / surface | `#edf4ef` | `--workspace-surface` (`workspace.css`), `--access-surface` (`access-entry.css`) | `#edf4ef` | **Exact match.** |
| Workspace grid gap / table head | `#e6ece8` | `--workspace-gap` (`workspace.css`) | `#e6ece8` | **Exact match.** |
| Card / panel background | `#ffffff` | `--workspace-chrome` (`workspace.css`), `--access-card` (`access-entry.css`) | `#ffffff` | **Exact match.** |
| Card / structural border | `#d1ded5` | `--workspace-border` (`workspace.css`), `--access-border` (`access-entry.css`) | `#d1ded5` | **Exact match.** |
| Form control border | `#708675` | `--access-control-border` (`access-entry.css`) | `#708675` | **Exact match** (≥3:1 contrast against `#fff`). |
| Active / hover green tint | `#dfece3` | `--workspace-hover` (`workspace.css`) | `#dfece3` | **Exact match.** |
| Interactive bar / pill tint | `#cfe3d5` | `--content-bar` (`content-management.css`) | `#cfe3d5` | **Exact match.** |
| Interactive bar border | `#9fc3ad` | `--content-bar-border` (`content-management.css`) | `#9fc3ad` | **Exact match.** |
| Warm accent / attention | `#a7470c` | `--workspace-accent` (`workspace.css`) | `#9a4a00` | **Minor difference:** Repo uses `#9a4a00` (5.7:1 contrast on `#fff1e0`); reference uses `#a7470c` (5.0:1). Keep `--workspace-accent: #9a4a00` (higher contrast). |
| Warm accent surface | `#fff1e0` | `--workspace-accent-surface` (`workspace.css`) | `#fff1e0` | **Exact match.** |
| Warning text | `#704112` | `--content-warning` (`content-management.css`), `--feedback-warning` (`feedback.css`) | `#704112` | **Exact match.** |
| Warning surface | `#fff4e5` | `--content-warning-surface` (`content-management.css`), `--feedback-warning-surface` (`feedback.css`) | `#fff4e5` | **Exact match.** |
| Danger / error text | `#922c15` | `--content-danger` (`content-management.css`), `--access-error-ink` (`access-entry.css`), `--feedback-error` (`feedback.css`) | `#922c15` | **Exact match.** |
| Danger / error surface | `#fdf2ef` / `#fff2ee` | `--access-error-surface` (`access-entry.css`), `--feedback-error-surface` (`feedback.css`) | `#fff2ee` | **Near-identical** (`#fff2ee` vs `#fdf2ef`). Keep `#fff2ee`. |
| Danger / error border | `#d58a78` | `--access-error-border` (`access-entry.css`), `--feedback-error-border` (`feedback.css`) | `#d58a78` | **Exact match.** |
| Control radius | `8px` | `--workspace-radius` (`workspace.css`) | `8px` | **Exact match.** |
| Card radius | `12px` | `--workspace-card-radius` (`workspace.css`) | `12px` | **Exact match.** |
| Font family | `'Plus Jakarta Sans', system-ui, sans-serif` | `font-family` (`access-entry.css`, `workspace.css`) | `'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif` | **Difference:** Repo uses zero-external-dependency system sans-serif stack for offline/privacy compliance (`ADR-0012`). |

### 2.2 Proposed New CSS Variables (For Owner Approval — None Added Silently)

Currently, `--content-bar`, `--content-bar-border`, `--content-danger`, `--content-warning`, and `--content-warning-surface` are scoped to `#content-management` inside `src/styles/content-management.css`, so `OwnershipManagement.astro`, `AccountManagement.astro`, and `PriceReports.astro` cannot use them for shared badges, toolbars, and banners.

We propose promoting/defining the following canonical workspace tokens on `.access-main--workspace` in `src/styles/workspace.css` (and aliasing the existing `--content-*` variables to them):

| Proposed CSS Variable | Proposed Value | Purpose |
| --- | --- | --- |
| `--workspace-subtle-surface` | `#f5f9f6` | Subtle zebra/row hover, secondary card headers, and read-only metadata boxes (`01-tokens-shell-components.md`). |
| `--workspace-bar` | `#cfe3d5` | Promoted from `--content-bar` for active filter pills, count badges, and selected tab indicators across all screens. |
| `--workspace-bar-border` | `#9fc3ad` | Promoted from `--content-bar-border` for interactive badge/pill borders across all screens. |
| `--workspace-warning` | `#704112` | Promoted from `--content-warning` for `submitted` / `pending` / `stale` status badges across all screens. |
| `--workspace-warning-surface` | `#fff4e5` | Promoted from `--content-warning-surface` for warning banners and pending status pills. |
| `--workspace-warning-border` | `#d89b52` | Promoted from `--feedback-warning-border` for warning cards and temporary credential callouts. |
| `--workspace-danger` | `#922c15` | Promoted from `--content-danger` for destructive buttons and `rejected` / `disabled` status badges. |
| `--workspace-danger-surface` | `#fff2ee` | Promoted from `--access-error-surface` for `rejected` / `disabled` status badges and diff removal highlights. |
| `--workspace-danger-border` | `#d58a78` | Promoted from `--access-error-border` for destructive/rejected borders. |
| `--workspace-shadow-sm` | `0 1px 2px rgba(24, 57, 45, 0.05)` | Subtle elevation for canonical data cards (`01-tokens-shell-components.md`). |

---

## 3. i18n Mapping Against `design-manifest.md` and Reference Copy

### 3.1 Availability of `design-manifest.md` and Audit Methodology
* **Note on file attachment:** `00-index-and-rules.md` (§File Map) references `design-manifest.md` (345 bilingual keys generated in the external builder), which was not present in `c:\Users\juana\Downloads\FrontEndTingo\`.
* **Complete audit performed:** We cross-referenced **every Spanish and English UI string, heading, tab, status badge, button, table column, empty state, and helper message** in `00-index-and-rules.md` through `05-states-and-interactions.md` against the repository's **655 existing keys** in `src/i18n/workspace-es.json` and `src/i18n/workspace-en.json` (plus `src/i18n/workspace-labels.ts`).
* **Strict test invariant (`tests/unit/i18n/`):** Every key in `workspace-es.json` and `workspace-en.json` must have identical names and `{param}` placeholders, non-empty values, and **zero orphan keys** (every key in JSON must be referenced in `src/components/`, `src/ui/`, or `src/i18n/`).

### 3.2 Existing Matched Keys in `workspace-es.json` / `workspace-en.json`
All core screens and flows in the reference pack already have exact, production-tested keys in the repository:
* **Shell & Navigation (`workspaceNav*`, `workspaceRole*`):** `workspaceBrandSubtitle`, `workspaceExploreMap`, `workspaceChangePasswordOpen`, `workspaceNavGroupMain`, `workspaceNavGroupCatalog`, `workspaceNavGroupAdmin`, `workspaceNavOverview`, `workspaceNavPlaces`, `workspaceNavMedia`, `workspaceNavAssignments`, `workspaceNavAccounts`, `workspaceNavReports`, `workspaceNavMyBusinesses`, `workspaceNavPriceReports`, `workspaceNavSettings`, `workspaceNavSignOut`, `workspaceNavCollapse`, `workspaceNavExpand`, `workspaceRoleAdministrator`, `workspaceRoleOperator`, `workspaceRoleBusinessOwner`.
* **Inicio / Overview (`workspaceOverview*`):** `workspaceOverviewTitle`, `workspaceOverviewSubtitle`, `workspaceOverviewPendingTitle`, `workspaceOverviewPendingReviews`, `workspaceOverviewDrafts`, `workspaceOverviewReviewLink`, `workspaceOverviewCatalogTitle`, `workspaceOverviewAttractions`, `workspaceOverviewLodging`, `workspaceOverviewRestaurants`, `workspaceOverviewMetricsTitle`, `workspaceOverviewPreset7`, `workspaceOverviewPreset30`, `workspaceOverviewPreset90`, `workspaceOverviewKpiViews`, `workspaceOverviewActivityTitle`, `workspaceOverviewTopTitle`.
* **Lugares & Editor (`workspacePlaces*`, `workspaceEditor*`, `workspaceReady*`, `workspaceComparison*`):** Complete coverage of all 3 tabs, search/filter controls, 5 editor steps, readiness checklist (`workspaceReadyArrival` through `workspaceReadyQuote`), and before/after comparison fields (`workspaceComparisonBefore` through `workspaceComparisonFeatureReference`).
* **Multimedia (`workspaceMedia*`):** Complete coverage of KPIs (`workspaceMediaKpiTotal`, `workspaceMediaKpiAwaiting`, `workspaceMediaKpiApproved`, `workspaceMediaKpiRejected`), upload dialog, and rights review (`workspaceMediaReviewTitle` through `workspaceMediaCancelled`).
* **Asignaciones (`workspaceAssignments*`):** Complete coverage of 3 directory tabs (`requests`, `businesses`, `owners`), proposal metadata, and review outcomes.
* **Cuentas (`workspaceAccounts*`):** Complete coverage of reauthentication gate, directory filters, account creation, temporary password reveal, and role/status management.
* **Reportes & Mis Negocios (`workspaceReports*`, `workspaceBusinesses*`):** Complete coverage of owner business directory, price report composition, and reviewer workflow.
* **Configuración (`workspaceSettings*`):** Complete coverage of `workspaceSettingsTitle`, `workspaceSettingsGeneralTitle`, `workspaceSettingsLanguageLabel`, `workspaceSettingsSecurityTitle`.

### 3.3 Missing Keys (Required Only If Approved Visual Enhancements Are Added)
If the owner approves the visual enhancements in Sections 1 and 4 (such as sidebar action count aria-labels or category place-count badges), only the following new keys would be needed in **both** `workspace-es.json` and `workspace-en.json`:

| Proposed Key | Spanish (`workspace-es.json`) | English (`workspace-en.json`) | Where Used |
| --- | --- | --- | --- |
| `workspacePlacesCategoryPlaceCount` | `{count, plural, one {# lugar publicado} other {# lugares publicados}}` | `{count, plural, one {# published place} other {# published places}}` | `Lugares > Categorías` row/card subtitle (`02-screens-part1.md` §2). |
| `workspacePlacesCategoryEmptyHint` | `Sin lugares publicados (solo visible en gestión)` | `No published places (visible in management only)` | `Lugares > Categorías` empty category badge (`A4`, `02-screens-part1.md` §2). |

*(Note: No new keys will be added unless the corresponding UI element is rendered in `src/`, so the orphan check never fails.)*

### 3.4 Orphan Key Risks & Prevention
* **Current orphan keys in repository:** **0** (verified by `npm run test:unit`).
* **High-risk areas during Phase 2 visual refinement:**
  1. **Do not remove references to `workspaceOverview*` keys** in `AdminDashboard.astro` / `admin-dashboard.ts` when refining the `Inicio` layout (`workspaceOverviewBadgeDrafts`, `workspaceOverviewBadgeNone`, `workspaceOverviewBadgePending`, `workspaceOverviewBadgeClear`, `workspaceOverviewHistoryCaption`, `workspaceOverviewColDate`, `workspaceOverviewColViews`).
  2. **Do not remove references to `workspaceTask*` keys** in `AccessEntry.astro` (`workspaceTaskAccountsTitle`, `workspaceTaskAccountsDescription`, `workspaceTaskAssignmentsTitle`, `workspaceTaskAssignmentsDescription`, `workspaceTaskPlacesTitle`, `workspaceTaskPlacesDescription`), because those task cards remain the overview landing content for `operator` and fallback views.
  3. **Rule:** Every increment must run `node --test "tests/unit/i18n/*.test.mjs"` to guarantee zero missing and zero orphan keys.

---

## 4. Shared Patterns to Unify (One Canonical Variant Each)

To eliminate visual drift across `workspace.css`, `content-management.css`, and `account-management.css`, we define **one canonical CSS pattern** per component:

### 4.1 Page Header (`.workspace-section-header` / `.content-header`)
* **Canonical structure:** Flex row (`justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 1rem`), bottom border `1px solid var(--workspace-border)`, `padding-bottom: 1rem`.
* **Left side:** Kicker (`0.8125rem` / `13px`, `font-weight: 700`, `color: var(--workspace-accent)`) + `<h2>` title (`1.375rem` / `22px`, `font-weight: 700`, `color: var(--workspace-ink)`) + subtitle (`0.9375rem` / `15px`, `color: var(--workspace-muted)`, `max-width: 65ch`).
* **Right side:** `.workspace-toolbar-actions` (`display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center`) with at most **one** primary CTA button (`background: var(--workspace-action); color: #fff; min-height: 2.5rem; padding: 0.5rem 0.95rem; border-radius: var(--workspace-radius); font-weight: 700`) and secondary ghost/outline buttons (`background: #fff; color: var(--workspace-ink); border: 1px solid var(--access-control-border)`).

### 4.2 Stat Card — Two Canonical Variants (`default` vs. `compact`)
* **Default Stat Card (`.dashboard-card` / `.workspace-stat-card`):** Used on `Inicio` split cards (`Trabajo pendiente`, `Catálogo publicado`). White background (`#fff`), `1px solid var(--workspace-border)`, `border-radius: var(--workspace-card-radius)` (`12px`), `padding: 1.15rem 1.25rem`, header row + structured metric rows (`1.5rem` bold tabular numerals).
* **Compact KPI Tile (`.media-kpi` / `.dashboard-kpi-card`):** Used in 4-column strips (`Multimedia` KPIs, `Inicio` visits KPI). Background `var(--workspace-surface)` (`#edf4ef`) or `#fff`, `1px solid var(--workspace-border)`, `border-radius: var(--workspace-radius)` (`8px`), `padding: 0.75rem 0.9rem`, label (`0.8125rem` / `13px` muted) + value (`1.375rem` / `22px`, `font-weight: 700`, `font-variant-numeric: tabular-nums`).

### 4.3 Data List Card (Toolbar + Table + Pagination/Status Footer)
* **Canonical structure:**
  * **Toolbar (`.content-toolbar` / `.directory-toolbar`):** `display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin-bottom: 0.75rem`. Search `<input type="search">` (`flex: 1 1 14rem; min-height: 2.5rem; padding: 0.45rem 0.75rem; border: 1px solid var(--access-control-border); border-radius: var(--workspace-radius)`) + `<select>` state/role filter (`min-height: 2.5rem`) + secondary action buttons (`Buscar`, `Limpiar`).
  * **Table wrapper (`.content-table-wrap`):** `overflow-x: auto; border: 1px solid var(--workspace-border); border-radius: var(--workspace-radius); background: #fff`.
  * **Table (`.content-table` / `.directory-table`):** `width: 100%; border-collapse: collapse; font-size: 0.9375rem (15px)`.
    * `<thead> th`: `background: var(--workspace-surface); color: var(--workspace-muted); font-size: 0.8125rem (13px); font-weight: 700; padding: 0.65rem 0.85rem; border-bottom: 1px solid var(--workspace-border); text-align: left`.
    * `<tbody> th, <tbody> td`: `padding: 0.7rem 0.85rem; border-bottom: 1px solid var(--workspace-gap); vertical-align: middle`.
    * Primary cell button (`.content-record-button`): `font-weight: 700; color: var(--workspace-ink); text-align: left` with hover underline and `#175e42` color.

### 4.4 Status Badge — Single Canonical Status Map (`.content-state` / `[data-state]`)
All status pills across `Lugares`, `Multimedia`, `Asignaciones`, `Cuentas`, and `Reportes` will share one canonical pill style (`display: inline-flex; align-items: center; min-height: 1.5rem; padding: 0.125rem 0.55rem; border-radius: 999px; font-size: 0.8125rem (13px); font-weight: 700; white-space: nowrap`) and one unified semantic color map:

| Canonical `data-state` / Tone | Domain States Mapped | Background | Text Color | Border |
| --- | --- | --- | --- | --- |
| `published` / `approved` / `active` (`ok`) | Place/Category `published`, Proposal `approved`, Media `approved`, Account `active`, Report `closed`/`unchanged` | `#dfece3` (`--workspace-hover`) | `#18392d` (`--workspace-ink`) | `1px solid #9fc3ad` (`--workspace-bar-border`) |
| `submitted` / `pending` / `awaiting` (`attention`) | Proposal `submitted`, Media `awaiting` (`rightsStatus: pending`), Price Report `pending` / `changed` | `#fff4e5` (`--workspace-warning-surface`) | `#704112` (`--workspace-warning`) | `1px solid #d89b52` (`--workspace-warning-border`) |
| `draft` / `uploading` (`neutral`) | Proposal `draft`, Media `pending` (bytes uploading) | `#edf4ef` (`--workspace-surface`) | `#47634f` (`--workspace-muted`) | `1px solid #d1ded5` (`--workspace-border`) |
| `rejected` / `disabled` (`danger`) | Proposal `rejected`, Media `rejected`, Account `disabled` | `#fff2ee` (`--workspace-danger-surface`) | `#922c15` (`--workspace-danger`) | `1px solid #d58a78` (`--workspace-danger-border`) |
| `discarded` (`muted`) | Proposal `discarded` | `#e6ece8` (`--workspace-gap`) | `#47634f` (`--workspace-muted`) | `1px solid #d1ded5` (`--workspace-border`) |

### 4.5 Row Actions (`.content-col-actions` / `.row-menu`)
* **Canonical pattern:** Right-aligned cell (`text-align: right; white-space: nowrap`).
* For single-action rows (e.g., `Asignaciones` directory selection, `Cuentas` row selection, `Multimedia` quick review): compact secondary button (`min-height: 2.125rem; padding: 0.3rem 0.65rem; border-radius: 6px`).
* For multi-action rows (`Lugares` catalog rows): canonical `createRowMenu` (`src/ui/catalog/row-menu.ts`) with `<button class="row-menu-trigger" aria-haspopup="menu">` (`36×36px`) and keyboard-navigable `<div class="row-menu-popup" role="menu">`.

### 4.6 Form Field (`.workspace-field` / `label`)
* **Canonical structure:** Vertical flex stack (`display: grid; gap: 0.35rem`), label (`font-size: 0.875rem / 14px; font-weight: 600; color: var(--workspace-ink)`), control (`min-height: 2.625rem / 42px; padding: 0.5rem 0.7rem; border: 1px solid var(--access-control-border); border-radius: var(--workspace-radius); background: #fff; color: var(--workspace-ink); font-size: 0.9375rem / 15px`), focus ring (`outline: 2px solid var(--workspace-action); outline-offset: 1px`), invalid state (`[aria-invalid="true"]` with `border-color: var(--workspace-danger); background: var(--workspace-danger-surface)`), and helper/error caption (`font-size: 0.8125rem / 13px`).

### 4.7 Tabs (`[role="tablist"]` — `.content-tabs` & `.directory-tabs`)
* **Canonical structure:** Unified horizontal tab bar (`display: flex; flex-wrap: wrap; gap: 0.25rem; border-bottom: 1px solid var(--workspace-border)`), tab button (`padding: 0.6rem 0.9rem; border: none; border-bottom: 2px solid transparent; background: transparent; color: var(--workspace-muted); font-weight: 600; font-size: 0.9375rem`), selected tab (`[aria-selected="true"]` with `color: var(--workspace-ink); font-weight: 700; border-bottom-color: var(--workspace-action)`), and embedded count pill (`.content-tab-count`: `background: var(--workspace-surface); border-radius: 999px; padding: 0.05rem 0.45rem; font-size: 0.75rem`). Apply this identical styling to both `.content-tabs` (`Lugares`) and `.directory-tabs` (`Asignaciones`).

### 4.8 Dialogs (`<dialog class="content-dialog" | "workspace-confirm">`)
* **Canonical structure:** Native `<dialog>` (`border: 1px solid var(--workspace-border); border-radius: var(--workspace-card-radius); padding: 1.25rem; background: #fff; color: var(--workspace-ink); max-width: 32rem; width: calc(100vw - 2rem); box-shadow: 0 16px 40px rgba(24, 57, 45, 0.18)`) with `::backdrop { background: rgba(24, 57, 45, 0.42); }`, header row (`.content-dialog-header` with title + `36×36px` `×` close button), body stack (`gap: 0.85rem`), and right-aligned footer actions (`.content-dialog-actions`).

---

## 5. Verification of Every Item in `04-validation-overrides.md` (Sections A, B, and C)

### Section A: Closed Product Decisions (`A1`–`A6`)
| ID | Override Rule | Applies to Current Repo? | How Addressed in Implementation |
| --- | --- | --- | --- |
| **A1** | Keep `Asignaciones` as a dedicated screen for business ownership. | **Yes — already implemented** (`OwnershipManagement.astro`). | Keep `#ownership-open` and `#ownership-management` intact; unify its visual styling with `Lugares`. |
| **A2** | Proposal review lives inside `Lugares > Propuestas` (`#content-review`), not a separate top-level screen. | **Yes — already implemented** (`ContentManagement.astro` lines 159–179). | Keep `#content-review` inside `ContentManagement.astro`; polish diff cards (`#content-comparison`) and decision bar (`#content-decision`). |
| **A3** | Analytics on `Inicio` are secondary; the review queue / pending work is primary. | **Yes — already structured** (`AdminDashboard.astro` puts Pending Work first). | Keep Pending Work (`#dashboard-reviews`, `#dashboard-drafts`) as the primary hero card above the fold; style `#dashboard-metrics` as secondary below. |
| **A4** | Empty categories appear in workspace management (`Lugares > Categorías`), hidden on public map. | **Yes — already implemented** (`category-discovery.ts` filters public categories; `content-management.ts` lists all categories). | Preserve existing behavior; optionally show published place count / empty hint in `Lugares > Categorías`. |
| **A5** | Sidebar badges only for items needing action (not total catalog size). | **Yes — applies.** | Never show total place count (`48`) on `Lugares`; if sidebar badges are rendered (`D6`), bind them strictly to pending action counts (`pending > 0`). |
| **A6** | Keep high-level `Tipo de lugar` (`attraction`, `lodging`, `restaurant`, `other`) + specific `Categoría`. | **Yes — already implemented** (`#content-kind-dialog` + `categoryId` select in Step 1). | Preserve two-level classification (`kind` + `categoryId`) in `content-editor.ts`. |

### Section B: Critical Blockers from Builder Prototype (`B1`–`B5`)
| ID | Builder Blocker | Applies to Current Repo? | How Addressed in Implementation |
| --- | --- | --- | --- |
| **B1** | **Text size violations (`7px`–`11px` in builder):** Enforce minimum `12px` (`0.75rem`) for badges/captions, `13px–14px` for table cells/labels, `14px–15px` for body/inputs. | **Repo already complies** (`workspace.css` uses `0.75rem` minimum for nav group headers/chart axis, `0.8125rem` for badges, `0.875rem–0.9375rem` for tables/inputs). | **Strict guardrail:** Never port any `font-size` below `0.75rem` (`12px`) from `01`–`03`. Audit all new/modified CSS rules to ensure `>= 0.75rem` (`12px`) for labels/badges and `>= 0.875rem` (`14px`) for table cells and form controls. |
| **B2** | **Missing Proposal Review screen in builder:** Need side-by-side comparison (`Actual` vs `Propuesto`), reauthentication, outcome, rejection reason, and review note. | **Already implemented in repo** (`ContentManagement.astro` `#content-review` + `src/ui/catalog/content-comparison.ts`). | Retain 100% of `#content-review`, `#content-comparison`, `#content-reauth`, and `#content-decision`. Enhance the CSS styling of `.content-comparison-group` and `.content-comparison-change` (`Antes` vs `Después`) for faster visual scanning. |
| **B3** | **No `business_owner` experience in builder:** Need `Mis negocios` and `Reportes de precios` for `business_owner`. | **Already implemented in repo** (`OwnerBusinesses.astro` + `PriceReports.astro` with `mode="owner"`). | Retain `#owner-businesses` and `#price-reports[data-report-mode="owner"]`; refine their card list and compose form visual presentation to match the canonical design system. |
| **B4** | **`Nuevo lugar` issues in builder:** (1) Builder lacked `other` place kind; (2) Builder had static Step 5 checklist; (3) Builder had no `Guardar borrador`; (4) Builder had no post-submit state; (5) Builder had non-functional `Subir nueva` in Step 3. | **Already solved in repo:** (1) `#content-kind-dialog` includes `attraction`, `lodging`, `restaurant`, `other`; (2) `place-readiness.ts` computes live Step 5 readiness with `Corregir` buttons; (3) `#content-save` saves drafts and `#content-submit` submits for review; (4) `content-management.ts` updates state and alerts on submit; (5) `#media-management` is embedded in `ContentManagement.astro` so operators can upload without losing their place draft. | Preserve all 5 working capabilities in `content-management.ts`, `content-editor.ts`, and `place-readiness.ts`. Add a convenient shortcut button in Step 3 (`Imágenes y fuentes`) that opens `#media-upload-dialog` directly if the operator needs to upload a new image while editing a place. |
| **B5** | **Multimedia flow in builder:** Builder used a decorative dropzone and lacked rights approval/rejection workflow. | **Already solved in repo:** `MediaManagement.astro` uses `<dialog id="media-upload-dialog">` with real file input, local preview, rights fields, attestation checkbox, and `#media-record` with admin reauthentication and rights approval/rejection (`approved | rejected` + `#media-reason`). | Preserve the repo's table + `#media-upload-dialog` + `#media-record` architecture; refine visual styling of the KPI strip, thumbnail cells, and `#media-record` inspection view. |

### Section C: Functional & Domain Corrections (`F1`–`F10`)
| ID | Functional Correction | Applies to Current Repo? | How Addressed in Implementation |
| --- | --- | --- | --- |
| **F1** | **Lugares tabs:** Keep 3 tabs (`Lugares`, `Categorías`, `Propuestas`), row actions (`Editar`, `Proponer retirada`, `Ver público`), and category create/edit modal. | **Already implemented in repo** (`ContentManagement.astro` + `content-management.ts`). | Preserve all 3 tabs, `createRowMenu` actions, and `#content-category-dialog`. |
| **F2** | **Asignaciones:** Support multi-tab directory (`Solicitudes`, `Negocios`, `Propietarios`), proposal creation, and admin approval/rejection with reauth. | **Already implemented in repo** (`OwnershipManagement.astro` + `ownership-management.ts`). | Preserve all 3 tabs and `#ownership-record` workflow; unify CSS with `content-management.css`. |
| **F3** | **Cuentas:** Admin-only access, reauth unlock (`#management-reauth`), role/status edit (`active`/`disabled`), last-admin protection, temporary password generation/reset. | **Already implemented in repo** (`AccountManagement.astro` + `account-management.ts`). | Preserve all security gates and account flows; refine visual layout of `#management-reauth`, `#management-credential`, and `#management-record`. |
| **F4** | **Reportes de precios:** Reviewer outcomes (`acknowledged`, `dismissed`, `proposal_created` with draft UUID), stale indicator (`staleReason`), and owner submission flow. | **Already implemented in repo** (`PriceReports.astro` + `price-reports.ts`). | Preserve all reviewer outcomes, UUID link input, stale warnings, and owner compose flow; upgrade list items (`<li data-report-id>`) to styled enterprise cards. |
| **F5** | **Configuración — Password rules:** Never use builder's "12 chars, 1 uppercase, 1 number". Use repo's actual password policy. | **Already implemented in repo** (`workspaceAccessPasswordHelp`: 15 to 128 Unicode characters, spaces allowed, Argon2id). | Keep `workspaceAccessPasswordHelp` untouched; never port the builder's 12-character copy. |
| **F6** | **Configuración — Non-functional tabs:** Remove builder's fake `Notificaciones` and `Sesiones activas` tabs. | **Repo already complies** (`WorkspaceSettings.astro` only has `General` and `Seguridad`). | Keep only `General` and `Seguridad` in `WorkspaceSettings.astro`. |
| **F7** | **Prototype-only role switcher:** Never ship the builder's topbar role switcher in production. | **Repo already complies** (`WorkspaceNavbar.astro` displays the authenticated user's real role `#access-role`). | Never add a role switcher to `WorkspaceNavbar.astro`. |
| **F8** | **Operator permissions:** Operators must not see `Cuentas` or approve/reject buttons in `Propuestas`, `Multimedia`, or `Asignaciones`. | **Repo already enforces this** in both server (`AccessEntry.astro`) and client controllers (`content-management.ts`, `media-management.ts`, `ownership-management.ts`). | Preserve all role checks (`principal?.role === 'administrator'`) and server-side conditional rendering. |
| **F9** | **Language switch (`ES | EN`):** Must switch workspace UI strings live via `src/i18n/workspace-es.json` and `workspace-en.json` without losing form state. | **Repo already implements this** (`src/ui/settings/workspace-language.ts`). | Preserve `data-i18n` / `language.set(...)` on all existing and refined elements; optionally add a synchronized topbar language toggle if `D9` is approved. |
| **F10** | **Unsaved-changes guard:** Leaving `Nuevo lugar` or an edited proposal with unsaved changes must trigger confirmation (`#workspace-confirm`). | **Repo already implements this** (`src/ui/feedback/leave-guard.ts` + `workspace-navigation.ts`). | Preserve `guardLeave` and `#workspace-confirm` across all task back buttons and sidebar navigation. |

---

## 6. Conflicts Between the Visual Reference and Repository Spec, Stack, Data Model, Permissions, or API Contract

Wherever the visual reference (`01`–`03`, `05`) conflicts with the repository's domain rules, API contract (`docs/03-design/data-platform/api-contract.md`), or engineering standards (`ADR-0012`, `ADR-0013`, `coding-standards.md`), **the repository contract wins**:

| Area | Visual Reference (`01`–`03`, `05`) | Repository Spec / API Contract / Domain Model | Resolution (Repo Wins) |
| --- | --- | --- | --- |
| **1. Phone & WhatsApp format** | `02-screens-part1.md` §3 shows formatted local strings with spaces (`+51 962 451 820`) and an `Email / Web` contact channel in Step 4. | `src/domain/catalog/contacts.ts` & `api-contract.md` enforce strict **E.164 format without spaces** (`^\+[1-9]\d{6,14}$`, e.g., `+51999999999`) and only two contact channels (`phone` and `whatsapp`). Website URLs belong in `bookingUrl` (lodging) or `sources`. | Keep strict E.164 validation (`+51999999999`) and `phone | whatsapp` channels in `content-editor.ts`. |
| **2. Geographic bounds (Leoncio Prado polygon)** | `02-screens-part1.md` §3 shows a static coordinate box (`-9.2950, -75.9980`). | `src/domain/discovery/region.ts` & `api-contract.md` enforce that both map coordinates (`latitude`, `longitude`) and visitor arrival coordinates (`arrivalLatitude`, `arrivalLongitude`) fall inside the **Leoncio Prado province polygon** with `<= 6` decimal places. | Keep domain polygon and coordinate validation untouched. |
| **3. Place types (`kind`)** | `02-screens-part1.md` §3 only lists 3 cards (`Atractivo`, `Hospedaje`, `Restaurante`); `AdminDashboard.astro` uses `hotel` for dashboard KPI counts while `content-service.ts` uses `lodging`. | `src/ui/catalog/place-kinds.ts` and `ContentManagement.astro` (`#content-kind-dialog`) define **4 place kinds**: `attraction`, `lodging`, `restaurant`, `other` (while the dashboard API returns `published.hotel` mapped to `#dashboard-kpi-hotel`). | Keep all 4 `data-kind` buttons (`attraction`, `lodging`, `restaurant`, `other`) in `#content-kind-dialog` and keep `#dashboard-kpi-hotel` in `AdminDashboard.astro`. |
| **4. Verification dates required for publication** | `02-screens-part1.md` §3 omits verification dates from Step 1. | `place-readiness.ts` & `api-contract.md` require **three `YYYY-MM-DD` dates** (`verifiedAt`, `arrivalVerifiedAt`, `sourcesCheckedOn`) plus per-source/per-quote `checkedOn` dates before a draft can be approved for publication. | Keep all verification date inputs in Step 1 (`#workspaceEditorGroupVerification`), Step 3 (`checkedOn`), and Step 4 (`priceChecked`). |
| **5. Password policy** | `03-screens-part2.md` §8 states `"Mínimo 12 caracteres, 1 mayúscula, 1 número"`. | `src/domain/identity/password-policy.ts` and `workspace-es.json` (`workspaceAccessPasswordHelp`) enforce **15 to 128 Unicode code points** (spaces allowed, no arbitrary character-class rules, Argon2id hashing). | Keep the 15–128 character rule and `workspaceAccessPasswordHelp` copy. |
| **6. Account statuses & roles** | `03-screens-part2.md` §6 uses `"Desactivado"` and shows a self-contained `"Invitar usuario"` modal with a temp-password toggle. | `api-contract.md` & `account-management.ts` use `status: 'active' | 'disabled'` (`Activa` / `Deshabilitada`), require **reauthentication (`#management-reauth`)** before any account directory/mutation action, and always generate a server-issued temporary password on account creation (`POST /api/accounts`). | Preserve `#management-reauth`, `#management-create`, and `#management-credential`. |
| **7. Reauthentication gates on destructive/approval actions** | `02`–`03` show direct `Aprobar` / `Rechazar` buttons without password confirmation. | `api-contract.md` requires `POST /api/auth/reauthenticate` (`#content-reauth`, `#media-reauth`, `#ownership-reauth`, `#management-reauth`) before any administrator approval/rejection or account management session. | Preserve all 4 `#*-reauth` forms and unlock states. |
| **8. Fonts & external assets** | `01-tokens-shell-components.md` references Google Fonts `'Plus Jakarta Sans'`. | `ADR-0012` and CSP/privacy rules forbid third-party font CDNs. | Keep the local system sans-serif stack (or self-hosted font if ever added in the future; no external font requests). |
| **9. HTML injection (`innerHTML`)** | Prototype builders often render templates with `innerHTML`. | `docs/03-design/frontend/workspace/workspace-i18n.md` and `tests/unit/i18n/` strictly forbid `innerHTML` in `src/ui/`; all DOM nodes must be built with `document.createElement` and `language.set(...)`. | Never use `innerHTML` or `insertAdjacentHTML`. |

---

## 7. Recommendations for Open Decisions (`04-validation-overrides.md` Section D)

All 10 items below are marked as **PROPOSALS FOR OWNER APPROVAL** before Phase 2 code changes begin:

| ID | Open Question in `04-validation-overrides.md` | Recommendation (Proposal for Approval) | Rationale |
| --- | --- | --- | --- |
| **D1** | **Multimedia layout:** Card grid + side drawer (builder) vs. table + upload dialog + detail record view (repo)? | **PROPOSAL: Keep the repo's Table (`#media-list`) + Upload `<dialog>` (`#media-upload-dialog`) + Detail Record View (`#media-record`), enhanced with larger `48×48px` rounded thumbnails and refined KPI cards.** | `tests/browser/media-management-browser.py` directly tests `<tbody id="media-list">`, `<dialog id="media-upload-dialog">`, and `#media-record`. Keeping this DOM structure avoids breaking 100% of media browser tests while achieving the clean visual hierarchy of the reference. |
| **D2** | **Bilingual fields (`ES`/`EN`) in `Nuevo lugar`:** Segmented tab toggle per field vs. side-by-side 2-column inputs (`.editor-translations`)? | **PROPOSAL: Keep the side-by-side 2-column `.editor-translations` grid on desktop (`> 680px`, stacking on mobile), styled with clear `Español (obligatorio)` and `Inglés (opcional)` header badges.** | Side-by-side comparison lets editors see missing translations at a glance without extra clicks, and preserves synchronous DOM visibility for `place-editor-browser.py` and `content-management-browser.py`. |
| **D3** | **Proposal review layout:** Embedded in `Lugares > Propuestas` (`#content-review`) vs. full-screen takeover? | **PROPOSAL: Keep `#content-review` inside the `#content-record` view of `ContentManagement.astro`, styled as a prominent 2-column comparison + sticky decision card.** | Matches Closed Decision `A2` and preserves all selectors in `content-management-browser.py`. |
| **D4** | **Price report outcome `proposal_created`:** Manual draft UUID input vs. searchable draft selector / auto-create button? | **PROPOSAL: Keep the existing `<input id="price-report-draft" pattern="...">` required by the API contract, and enhance it only with clearer helper styling (no API change).** | The constraint for this task forbids API or data-flow changes; `price-reports-browser.py` tests the UUID input directly. |
| **D5** | **Dashboard analytics:** Collapsible `<details>` disclosure vs. visible secondary section with status badge? | **PROPOSAL: Keep `#dashboard-metrics` visible below the primary Pending/Catalog split cards (not collapsed by default), with a clear secondary section divider and status pill.** | `admin-dashboard-browser.py` asserts that `#dashboard-metrics`, `#dashboard-total`, `#dashboard-days`, and `#dashboard-kpi-views` become visible automatically once the dashboard loads. Collapsing them inside a closed `<details>` would break `admin-dashboard-browser.py`. |
| **D6** | **Sidebar counters:** None vs. action-required only vs. all items? | **PROPOSAL: Action-required only (warm amber pill `#fff1e0` / `#9a4a00`, hidden when `0`).** | Matches Closed Decision `A5`. When a task's pending count is loaded (or known), show a compact badge only if `count > 0`. |
| **D7** | **Multimedia entry point:** Separate top-level screen vs. section inside `Lugares`? | **PROPOSAL: Keep `#media-management` inside `ContentManagement.astro` (so place drafts are never lost when uploading media), and use a CSS state on `#content-management` when `#workspace-media-open` is active so `Multimedia` visually appears as a focused workspace panel.** | Gives the user the clean visual experience of a dedicated `Multimedia` view when clicking `Multimedia` in the sidebar, while preserving 100% of `media-management-browser.py` and draft-preservation behavior. |
| **D8** | **Sidebar collapse:** Keep `232px` ↔ `60px` collapse toggle (`#workspace-collapse-toggle`) vs. fixed `232px`? | **PROPOSAL: Keep the `232px` ↔ `60px` collapse toggle (`#workspace-collapse-toggle`).** | Already implemented in `WorkspaceNavigation.astro` and explicitly tested in `tests/browser/workspace-layout-browser.py`. |
| **D9** | **Language switcher placement:** Topbar (`ES | EN` pill), `Configuración > General` (`#workspace-language-select`), or both synchronized? | **PROPOSAL: Keep `#workspace-language-select` in `Configuración > General` as canonical, and optionally add a compact synchronized `ES | EN` button in `WorkspaceNavbar.astro` that delegates to `#workspace-language-select`.** | Preserves `workspace-language-browser.py` (which tests `#workspace-language-select` inside `#workspace-settings`) while offering quick access from the topbar. |
| **D10** | **Avatar upload in `Configuración`:** No upload (initials only) vs. image upload? | **PROPOSAL: Initials avatar only (`#workspace-avatar`, no image upload).** | Uploading user avatars would require new API endpoints, database columns, and storage policies, which are out of scope and forbidden by the task constraints. |

---

## 8. Migration Order (One Screen per Increment) and Verification Suite

Each increment is strictly bounded to **one screen or shared foundation layer**, preserves all DOM IDs and `data-*` contracts, and must pass its verification gates before moving to the next increment:

| Increment | Scope & Files to Modify | Unit & Type Checks | Playwright Browser & Integration Tests to Run |
| --- | --- | --- | --- |
| **Increment 1: Shared Tokens, Canonical Status Map & App Shell** | Promote shared CSS tokens in `src/styles/workspace.css`; unify status badge map (`[data-state]`), page headers, tabs, and dialogs across `workspace.css`, `content-management.css`, `account-management.css`; refine `WorkspaceNavbar.astro` and `WorkspaceNavigation.astro`. | `npm run check`<br>`npm run test:unit`<br>`node --test "tests/unit/i18n/*.test.mjs"` | `python tests/browser/workspace-layout-browser.py`<br>`python tests/browser/access-entry-browser.py`<br>`python tests/browser/workspace-language-browser.py` |
| **Increment 2: Screen 1 — Inicio (Overview & Admin Dashboard)** | Visual refinement of `src/components/catalog/AdminDashboard.astro`, `src/components/identity/AccessEntry.astro` (overview cards), and dashboard rules in `src/styles/workspace.css`. | `npm run check`<br>`npm run test:unit` | `python tests/browser/admin-dashboard-browser.py`<br>`python tests/browser/workspace-layout-browser.py` |
| **Increment 3: Screen 2 — Lugares (Catalog, Categories, Proposals & Proposal Review)** | Visual refinement of `src/components/catalog/ContentManagement.astro` (tabs, toolbars, tables, `#content-review`, `#content-comparison`) and `src/styles/content-management.css`. | `npm run check`<br>`npm run test:unit` | `python tests/browser/content-management-browser.py`<br>`node --test tests/postgres/content-workspace.test.mjs` |
| **Increment 4: Screen 3 — Nuevo Lugar / Place Editor (5-Step Stepper)** | Visual refinement of `.editor-steps`, `.editor-step`, `.editor-section`, `.editor-translations`, and Step 5 readiness checklist in `src/styles/content-management.css` and `src/ui/catalog/content-editor.ts`. | `npm run check`<br>`npm run test:unit` | `python tests/browser/place-editor-browser.py`<br>`python tests/browser/content-management-browser.py` |
| **Increment 5: Screen 4 — Multimedia (Library, Upload Modal & Rights Review)** | Visual refinement of `src/components/catalog/MediaManagement.astro` and `.content-media` / `.media-*` styles in `src/styles/content-management.css`. | `npm run check`<br>`npm run test:unit` | `python tests/browser/media-management-browser.py`<br>`python tests/browser/workspace-layout-browser.py` |
| **Increment 6: Screen 5 — Asignaciones (Ownership Directory & Proposal Review)** | Visual unification of `src/components/catalog/OwnershipManagement.astro` and `src/styles/account-management.css` with the canonical workspace card, tab, toolbar, and table styles. | `npm run check`<br>`npm run test:unit` | `python tests/browser/ownership-management-browser.py`<br>`python tests/browser/management-directory-browser.py` |
| **Increment 7: Screen 6 — Cuentas (Admin Reauth Gate, Directory & Credentials)** | Visual refinement of `src/components/identity/AccountManagement.astro` (`#management-reauth`, directory table, `#management-credential`, `#management-record`) in `src/styles/account-management.css`. | `npm run check`<br>`npm run test:unit` | `python tests/browser/account-management-browser.py`<br>`python tests/browser/management-directory-browser.py`<br>`python tests/browser/access-entry-browser.py` |
| **Increment 8: Screen 7 & Screen 8 — Reportes de Precios, Mis Negocios & Configuración** | Visual refinement of `src/components/catalog/PriceReports.astro`, `src/components/catalog/OwnerBusinesses.astro`, `src/components/identity/WorkspaceSettings.astro`, and `src/styles/workspace.css`. | `npm run check`<br>`npm run test:unit`<br>`npm run build` | `python tests/browser/price-reports-browser.py`<br>`python tests/browser/owner-businesses-browser.py`<br>`python tests/browser/workspace-language-browser.py`<br>`python tests/browser/workspace-layout-browser.py` |
