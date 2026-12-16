# Shared Workspace Presentation Components

Status: Implemented (Blocks A–E workspace presentation and form refinements).

## Purpose

The TinGO workspace modules (`AdminDashboard`, `ContentManagement`, `MediaManagement`, `OwnershipManagement`, `AccountManagement`, `PriceReports`, `OwnerBusinesses`, and `WorkspaceSettings`) historically defined independent CSS rules and markup for page headers, breadcrumbs, tabs, data tables, and dialog shells.

Block A extracts a shared presentation layer across `src/components/identity/` and `src/styles/workspace-components.css` so every workspace section shares consistent visual hierarchy, spacing, accessible focus/touch targets, and navigation behavior without changing any domain rules, API endpoints, or test selector contracts.

## Components and Scripts

* **`src/components/shared/WorkspacePageHeader.astro`** (`WorkspacePageHeader`)
  * Props: `titleId`, `titleKey`, `level?: 'h2' | 'h3'` (defaults to `'h2'`), `section?: WorkspaceMessageKey`, `breadcrumbId?: string`, `class?: string`, and optional `actions` slot (`<Fragment slot="actions">`).
  * Renders `<header class="workspace-page-header">` with `.workspace-page-heading` (containing `<WorkspaceBreadcrumbs>` when `section` or `breadcrumbId` is provided, plus the accessible `<h2>` / `<h3>` title) and `.workspace-page-actions`.
  * Adopted by:
    * Static breadcrumbs (`section` prop): `AccountManagement.astro`, `OwnershipManagement.astro`, `WorkspaceSettings.astro`.
    * Dynamic script-driven breadcrumbs (`breadcrumbId` prop): `ContentManagement.astro` (`#content-breadcrumbs` shared between Places and Media).
    * No breadcrumbs (overview sections): `AdminDashboard.astro`, `PriceReports.astro`, `OwnerBusinesses.astro`.

* **`src/components/shared/WorkspaceBreadcrumbs.astro`** (`WorkspaceBreadcrumbs`)
  * Props: `id?: string`, `section?: WorkspaceMessageKey`.
  * When `section` is passed, server-renders the two-level trail (`Inicio` -> `<section>`) with `data-workspace-breadcrumb-home` on the home button and `aria-current="page"` on the current page span.
  * When `section` is omitted (Places / Media), renders an empty `<ol></ol>` populated dynamically by the client controller.

* **Additional shared Astro primitives (`src/components/shared/`)**
  * `WorkspaceIcon.astro`, `ReauthGate.astro`, and `DirectoryPagination.astro`.

* **`src/ui/shared/breadcrumbs.ts`, `status-badge.ts`, `row-menu.ts`**
  * Shared browser UI helpers relocated into `src/ui/shared/` so identity and catalog controllers depend on one cohesive shared folder (`renderBreadcrumbs`, `createStatusBadge`, `setSidebarActionCount`, `createRowMenu`).

* **`src/ui/catalog/editor-fields.ts`**
  * Extracted reusable form-building primitives (`createFieldHelpers`: `field`, `rowGrid`, `textFields`, `attachQuickButton`, `setChoice`, `chip`) used by `src/ui/catalog/content-editor.ts`.

## Shared Styles (`src/styles/workspace-components.css`)

Imported right after `./tokens.css` in both `src/styles/workspace.css` and `src/styles/content-management.css` (because standalone test fixtures such as `/place-editor/` load `content-management.css` without `#access-entry[data-access-page="workspace"]`).

**Token fallback rule:** Every custom property reference inside `workspace-components.css` provides a literal fallback (for example, `var(--workspace-border, #d1ded5)`, `var(--workspace-action, #175e42)`), because `--workspace-*` tokens are scoped to `#access-entry[data-access-page="workspace"]`.

Shared classes provided:
* **Page headers:** `.workspace-page-header`, `.workspace-page-heading`, `.workspace-page-actions`
* **Breadcrumbs:** `.workspace-breadcrumbs`, `.workspace-crumb`, `.workspace-crumb-current` (including 44px touch target at `@media (pointer: coarse)` and single-parent mobile back chevron below `640px`)
* **Tabs:** `.workspace-tabs`, `.workspace-tab`, `.workspace-tab-count`
* **Data tables:** `.workspace-table-wrap`, `.workspace-table`
* **Dialog shells:** `.workspace-dialog`, `.workspace-dialog-actions`

## Home Breadcrumb Delegation

In `src/ui/identity/workspace-navigation.ts`, a single delegated click listener on `#access-entry` handles `[data-workspace-breadcrumb-home]`. Clicking the home crumb calls `.click()` on the sidebar's `a[data-workspace-home]` link. This guarantees that returning via breadcrumb passes through the exact same `mayLeave()` unsaved-changes confirmation (`guardLeave`) and cleanup/focus flow as clicking *Inicio* in the sidebar.

## Coexistence & Specificity Conventions

* **"Add shared class, keep legacy class" rule:** All existing module classes (`.content-tabs`, `.content-tab`, `.content-tab-count`, `.content-table`, `.content-dialog`, `.content-dialog-actions`, `.assignment-tabs`, `.assignment-tab`, `.assignment-table`, `.workspace-confirm`, `.workspace-confirm-actions`) are preserved on elements alongside the `.workspace-*` classes so existing TypeScript controllers and Playwright browser tests continue matching reliably.
* **CSS specificity note:** Existing rules like `#access-entry button` (`access-entry.css`) or `#access-entry #content-management button` (`content-management.css`) carry high specificity `(2, 0, 1)`. Therefore:
  1. Interactive shared classes such as `.workspace-crumb` and `.workspace-tab` include scoped `#access-entry :is(#content-management, ...)` selectors so their transparent/underline button styles win cleanly over `#access-entry #content-management button`.
  2. Duplicated generic declarations from module stylesheets (`content-management.css`, `workspace.css`, `feedback.css`, `access-entry.css`) were removed while keeping module-specific deltas (such as `.content-tab-secondary`, column widths, responsive column hiding, `.content-item-dialog` / `.workspace-confirm` dialog widths, and confirmation button tones).

## Guide Copy Cleanup

Generic introductory paragraphs and redundant explanatory notes that clutter the workspace headers were removed from both markup and i18n dictionaries (`workspace-es.json` / `workspace-en.json`), keeping only essential accessibility descriptions (`aria-describedby` targets), legal/review warnings, and form-level field guidance.

## Implemented in Blocks B–E

* **Block B (`AdminDashboard` and `PriceReports`):**
  * `#price-reports` now carries `section={'workspaceNavigationReports'}` in `WorkspacePageHeader` and renders as a dedicated standalone view (`surface.classList.toggle('is-viewing-reports', ...)` in `src/ui/identity/workspace-navigation.ts`) when opened via the sidebar for administrators. Leaving Reports for a task/settings/home control clears `#price-reports` from the hash so breadcrumbs return to `Inicio` rather than `#price-reports`.
  * `#admin-dashboard` uses an aligned `7fr : 5fr` two-row grid across `.dashboard-row-main` and `.dashboard-row-lower`, framed chart and empty states, subtle status strips, and anchored request queue actions.
* **Block C (`AccountManagement` and `OwnershipManagement`):**
  * `#account-management` uses `.workspace-table-wrap.management-table-wrap` and `.workspace-table.management-table` with full-width spreadsheet/catalog borders, zebra rows, role column, and canonical status badges (`createStatusBadge`), replacing the `60ch` bulleted list while keeping the existing `#management-search-results` `button` contract and `workspaceAccountsResult` accessible labels.
  * `#ownership-management` groups `#ownership-create` and `#ownership-lookup` (`#ownership-request-id`) inside `.assignment-top-bar` directly above `.assignment-catalog`, wraps status feedback inside clean bordered banners, applies spreadsheet grid borders/striping to `.assignment-table`, and styles `DirectoryPagination` inside `.assignment-catalog` as a right-aligned table footer.

* **Block D (`MediaManagement`):**
  * Approving or rejecting rights in `src/ui/catalog/media-management.ts` automatically closes the detail review view (`closeRecord()`) after updating the list and returns the administrator to the `#media-management` catalog with `#content-breadcrumbs` restored to `Inicio > Multimedia`. Uploading while editing a place in `#content-record` emits the new upload cleanly via `available(rows, uploaded)` without interrupting an open place editor or image modal.
* **Block E (`ContentManagement` and 5-Step Place Editor):**
  * **Kind pre-fill (`place-kinds.ts`, `content-management.ts`, `content-editor.ts`):** Selecting a place kind (`attraction`, `lodging`, `restaurant`, `other`) displays its active profile banner in Step 1 and automatically pre-selects an unambiguous matching category (`matchingCategoryForKind`).
  * **Street-level coordinate mini-map (`src/ui/catalog/coordinate-map-picker.ts`, `src/types/leaflet.d.ts`):** Step 1 reuses the public map's **Leaflet 1.9.4 + OpenStreetMap** engine (`L.map`, `L.tileLayer`, `L.polygon` for the Leoncio Prado boundary, draggable SVG `L.divIcon` marker, and entrance reference `L.circleMarker`), synchronized two-way with latitude/longitude inputs, plus a quick paste bar (`parseCoordinatePair`) supporting Google Maps URLs (`!3d!4d`, `@lat,lng`, `q=`) and `"lat, lng"` pairs. External OSM tile requests are automatically skipped under headless browser automation (`navigator.webdriver`) or `?tiles=off`.
  * **Input type protection & data-entry helpers (`src/ui/catalog/place-inputs.ts`, `src/ui/catalog/content-editor.ts`):** Step 1–4 controls enforce PostgreSQL schema rules in the browser (6-decimal coordinate rounding, linked arrival/verified requiredness, `Ahora` timestamp button with `<= today` caps, `+51` E.164 phone normalization, `https://` URL normalization and pattern checks, room `guests` 1–50 bounds, dynamic bilingual `name`/`audience_label` requirements, and reactive `price_kind` field toggling/range validation `amount_max >= amount_min`).
  * **Compact bilingual information (`src/ui/catalog/bilingual-assistant.ts`):** Translatable sections use a side-by-side `.content-bilingual-grid` with a compact Step 2 visitor sub-grid and a one-click base Spanish-to-English draft helper (`Completar base desde español`).
  * **Modal polish, direct photo upload & source scoping (`content-editor.ts`, `content-management.css`):** Extended canonical form, custom select, checkbox-inline (`.content-field--checkbox-inline`), and field-row grid rules to `#content-management .content-item-dialog`; added direct photo upload/preview inside the Image modal with `"Imagen principal"` positioned below the upload zone and a compact checkbox on its right; and scoped `#content-source-options` visibility (`showsSources()`) to Step 3 (`media`) and the reference source dialog.
