# Layout and page patterns

Contents: page anatomy · grid · patterns (dashboard, CRUD list, list+detail, form, settings, landing, auth, checkout) · responsive rules · reading flow

## Page anatomy for app/workspace UIs
```
┌ top bar: logo | section | global actions | account ┐  ≤ 64 px
├ sidebar 240–280 ┬ page header ─────────────────────┤
│ grouped nav     │ h1 + 1-line description │ primary │
│                 ├ toolbar: search | filters | bulk │
│                 ├ content (panels, table, cards)   │
│                 └ footer / pagination              │
```
- Page header: h1 (title = where I am), one-line description (what I can do), primary action aligned to the end. Breadcrumb above only when depth ≥ 3.
- Toolbar groups: left = search/filter, right = actions. Same heights (40 px).
- Content width: app content max 1200–1440 px, centered or left-anchored consistently. If the layout uses 3 columns, columns share equal gutters (24–32 px) and all columns align on a common top edge.
- Footer: only if useful (legal, version, support).

## Grid
- 12 columns ≥ 1024 px, 8 at 768, 4 at 360. Gutter 16 (mobile) / 24 (desktop). Page margin 16 mobile, 24–32 desktop.
- Use CSS Grid for 2-D layout, Flexbox for 1-D rows. `gap` instead of margins between siblings.
- Auto-fit card grids: `grid-template-columns: repeat(auto-fill, minmax(280px, 1fr))`.

## Patterns

### Dashboard / overview
1. Header with period/filter controls.
2. KPI row (3–5 metric cards): label, value, delta, range.
3. Primary chart/table panel (2/3 width) + secondary panel (1/3).
4. Recent activity / pending items with direct links.
Rules: label-to-value pairs are placed next to each other or use a table with aligned columns (avoid a 600 px empty gap between a label and its number); charts have title, unit, accessible text summary; filters apply to all panels or the scope is stated per panel.

### CRUD list (catalog of places, users, orders)
Header → toolbar (search, filters, "Add …") → table or list rows with status badges → pagination. Row click opens detail; row menu holds secondary actions. Bulk selection bar appears when rows are selected. Empty and no-results states included.

### List + detail (master–detail)
≥ 1024 px: list 320–400 px + detail panel. < 1024 px: separate routes (list → detail with back link). No inner scroll duplication: the list scrolls with the page or the pane scrolls with a clear boundary and sticky header, never both.

### Multi-entity workspace (Places / Categories / Proposals)
Prefer tabs or a segmented control to switch entity, one list at a time, with the primary action of the current tab ("Add place"). Use three columns only if the user must compare or cross-reference them at once, and then each column has a header with count, its own add action, and equal vertical alignment.

### Form page
Single column ≤ 640 px, sections with headings, sticky actions bar, progress/steps for > 7 fields, summary of errors at top, draft status ("Draft saved 10:42"), confirm on leaving with unsaved changes.

### Settings
Left sub-nav or tabs; each section is a form with its own Save; destructive actions in a "Danger zone" at the bottom, separated and confirmed.

### Landing / marketing
Hero states what it is, for whom, primary CTA; proof; features; pricing/steps; FAQ; final CTA. Content width 1120–1280; sections separated by space not by repeated cards. Hero uses the most characteristic element of the subject.

### Auth
Centered card ≤ 400 px, labelled fields, show/hide password, error messaging that does not leak which field was wrong, link for recovery, password manager friendly (`autocomplete`).

### Checkout / multi-step
Visible steps, summary persistent, edit previous step without losing data, final review, clear total and taxes.

## Responsive rules
- Mobile-first. At < 768 px: sidebar → drawer; multi-column → single column; toolbars wrap with primary action first; tables → scroll wrapper or card list; dialogs → full-screen sheets.
- Never hide critical actions on mobile; move them to a menu or sticky bottom bar.
- Test widths: 360, 768, 1024, 1440; zoom 200%; text-only zoom 150%.
- Images: `srcset`, explicit `width/height` or `aspect-ratio`, `object-fit`.
- Avoid horizontal page scroll; wide content scrolls inside its own container.

## Reading and scanning flow
- Content pages: F-pattern. Landing: Z-pattern/vertical sections. Left-align text; center only short headings or CTAs.
- Group by proximity; separate groups with space first, dividers second, boxes last.
- Limit visible choices (Hick): max ~7 nav items, 1 primary CTA, progressive disclosure for the rest.
