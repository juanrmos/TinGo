# Components

Contents: buttons · links · record rows and lists · cards · badges · tables · forms · search and filters · date range · navigation · disclosure · dialogs · alerts and toasts · empty states · pagination

Template for every component: purpose → anatomy → variants/sizes → states → rules → ISO mapping.
ISO shorthand: AR appropriateness recognizability · LE learnability · OP operability · UEP user error protection · UIA user interface aesthetics/engagement · AC accessibility/inclusivity · SD self-descriptiveness · UA user assistance.

## Buttons
- **Variants and hierarchy**
  - Primary: solid brand fill. One per view or per dialog.
  - Secondary: outlined or tinted. Supporting actions.
  - Tertiary/ghost/text: low-emphasis (Cancel, Back, Clear filters).
  - Destructive: danger color, used only after confirmation context. Never the primary look.
- **Sizes**: sm 32 / md 40 / lg 48 px. Min width 64 px. Icon + label gap 8 px.
- **States**: default, hover, `:focus-visible` (2 px ring, 2 px offset), active, disabled (`aria-disabled` preferred when explaining why), loading (spinner, same width, `aria-busy`, blocks double submit).
- **Rules**
  - Label = verb + object: "Save changes", "Add place", "Propose withdrawal of Catarata Honolulu" (visible short label, full accessible name).
  - Group related actions; primary on the right in dialogs and forms (or leading edge, consistently).
  - Not every action is a bordered button. Use text/ghost for low-emphasis and menus for 3+ row actions.
  - A "Search" submit button sits inline with its input (same height) or is replaced by Enter-to-search plus an icon button.
- ISO: OP, UEP, SD, AC.

## Links
- Underlined or clearly differentiated; visited/hover/focus styles; external links indicated. Use links for navigation, never to trigger data changes. ISO: OP, LE.

## Record rows and lists (places, categories, proposals…)
- Purpose: show many records of the same kind with scannable info and actions.
- Anatomy: [leading media/icon] [primary text] [secondary text/meta] [status badge] [trailing actions].
- Rules
  - The row itself is a link to the detail when selection is the main action (single hit area, clear hover/focus). Not a bordered button.
  - Status goes in a badge; metadata in muted `--text-sm`.
  - Row actions: one visible primary row action max (text/ghost) plus an overflow menu (`aria-haspopup`, accessible name "More actions for {name}"). Do not stack a button under every row.
  - Dividers between rows (1 px) instead of a box around each row, unless rows are draggable/selectable.
  - Columns of unrelated lists (Places / Categories / Proposals) become tabs, segmented control or separate sections on narrow screens; no inner scrolling—paginate or "Show more".
  - Empty list shows an empty state with the next action.
- ISO: AR, OP, SD.

## Cards
- Types: informational, actionable (whole card is one link), metric/KPI, media/product, content/article.
- Anatomy: media (optional) → title → meta → body → actions.
- Rules
  - One primary action per card. If the whole card is clickable, use a stretched link on the title and do not nest buttons without care.
  - Padding 16–24, radius `--radius-md`, border or subtle elevation (not both heavy).
  - Same height in a row via grid (`align-items: stretch`), content truncation with `line-clamp` plus full text in the detail.
  - KPI card: label (muted), value (large, tabular numerals), delta/trend with sign and text, time range.
  - Do not turn all content into identical cards; use lists/tables for dense data.
- ISO: AR, UIA.

## Badges and status
- Pill or rounded-sm, 12–14 px text, text + color (+ icon). Vocabulary fixed per project: Draft, In review, Approved, Rejected, Published, Withdrawn.
- Never rely on hue alone; contrast ≥ 4.5:1 on its background. ISO: SD, AC.

## Tables
- Use `<table>` with `<caption>` or labelled heading, `<th scope>`.
- Align text left, numbers right (tabular numerals), headers sticky when long.
- Sorting/filtering indicated with `aria-sort`; row hover and selection states.
- Dense rows 40–48 px; comfortable 56 px.
- Mobile: horizontal scroll inside the table wrapper (`overflow-x: auto`) or transform to card list with label/value pairs.
- Pagination or "Load more" for > 50 rows. ISO: OP, AC.

## Forms
- Layout: single column by default; group related fields with `<fieldset>/<legend>`; two columns only for short related pairs (From/To, City/Postal code) and only ≥ 768 px.
- Field anatomy: label above (always visible) → optional help text → control → error text. Required/optional marked in text ("Optional"). Placeholder = example only.
- Controls
  - Radio: 2–5 mutually exclusive options. Checkbox: multiple/independent. Select: 6+ options. Toggle: immediate-effect setting. Textarea: multi-line with character count if limited. File upload: drag area + button + list with remove, type/size limits stated.
  - Use correct `type`, `inputmode`, `autocomplete`, `min/max/step`, `pattern` with a human message.
- Validation: on blur and submit, never on first keystroke. Error text adjacent, linked with `aria-describedby`, `aria-invalid="true"`. On submit failure focus the first invalid field or an error summary at the top (long forms).
- Actions: primary on submit side, secondary Cancel; sticky action bar for long forms; unsaved-changes guard.
- Preserve input on error; autosave drafts for long proposals. ISO: UEP, AC, UA, OP.

## Search and filters
- Search: labelled input (`type="search"`), inline submit or live search with debounce (250–400 ms), clear button, result count announced via `aria-live="polite"`, empty-result message with suggestion.
- Filters: chips or select group above the results; show active filters with remove buttons; "Clear filters" tertiary button.
- Keep search input width proportional (≥ 280 px, ≤ 480 px) and aligned with the toolbar actions. ISO: OP, SD.

## Date range
- Two labelled date inputs (From/To) with timezone stated, plus presets (Last 7 days, Last 30 days) as a segmented control with a pressed state, and apply-on-change or an explicit "Apply". Validate From ≤ To and range limits with inline error. Show the applied range as text near the results. ISO: SD, UEP.

## Navigation
- Top bar: logo, section name, global actions, account menu. Sticky is optional; keep ≤ 64 px.
- Sidebar: grouped items with group labels, icon + text, active item indicated by background plus `aria-current="page"`, ≤ 7 items per group visible, collapsible on < 1024 px (off-canvas with focus trap).
- Breadcrumbs for depth ≥ 3. Tabs for sibling views of one object (`role="tablist"` pattern, arrow-key support). Do not add a "Back" button that duplicates sidebar/breadcrumbs unless the flow is a deep wizard.
- Mobile: bottom nav (3–5 items) or hamburger drawer. ISO: LE, OP.

## Disclosure (details/accordion)
- Use `<details><summary>` or accessible accordion. Summary looks interactive (chevron rotates, hover state), shows count/state ("Daily page views (7 days)"), and keeps focus ring. Do not hide the primary task inside a collapsed section. ISO: SD, OP.

## Dialogs
- Modal only for blocking decisions or short focused tasks. `role="dialog"`/`<dialog>`, `aria-labelledby`, focus trap, Esc closes (unless data loss; then confirm), return focus to trigger, scroll lock, backdrop click optional.
- Confirm dialog: title states the action and object; body states consequence; buttons "Cancel" (default focus) and a specific destructive label ("Withdraw place"). ISO: UEP, AC.

## Alerts and toasts
- Inline alert for persistent, contextual messages (`role="status"` or `role="alert"` for errors). Toast for transient confirmation (5–8 s, pausable, has Undo when reversible, never the only place an error appears). Include icon + text. ISO: SD, UA.

## Empty states
- Illustration/icon (optional), one-sentence explanation, primary action to resolve ("Add place"). Distinguish "nothing yet" from "no results for this filter". ISO: LE, UA.

## Pagination and "show more"
- Show range and total ("1–20 of 143"), previous/next with labels, page size selector for admin tables, preserve scroll/focus on page change. ISO: OP.
