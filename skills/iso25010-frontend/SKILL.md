---
name: iso25010-frontend
description: Build or refactor web UI (pages, dashboards, admin/workspace panels, forms, lists, cards, buttons, navigation, tables, landing pages) so it meets ISO/IEC 25010 quality, especially Usability (Interaction capability), plus accessibility, performance, reliability, maintainability and responsive behavior. Use this skill whenever the task involves creating, editing, restyling or reviewing any frontend/UI/layout/component/form/CSS/HTML/React/Vue/Astro code, even if the user does not mention ISO, UX or design. Defines tokens, sizes, component rules, page layouts, states and an acceptance checklist.
---

# ISO 25010 Frontend

Build interfaces that are verifiable against ISO/IEC 25010, not just good-looking. Every decision should be traceable to a quality characteristic and be checkable with yes/no criteria.

Edition note: ISO 25010:2011 calls the characteristic *Usability*; the 2023 edition calls it *Interaction capability*. Apply both vocabularies.

## Workflow

1. **Frame the task** (3 lines max): who the user is, their primary job on this screen, the one primary action.
2. **Pick the page pattern** from `references/layout-and-pages.md` (dashboard, list+detail, CRUD list, form page, settings, landing, auth, checkout).
3. **Define or reuse tokens** (`references/tokens-and-sizes.md`). If the project already has tokens/CSS variables/Tailwind config, reuse them. Never hardcode one-off values.
4. **Compose with components** following `references/components.md`. Choose the correct element for the job (button vs link vs list row vs menu).
5. **Cover all states** (`references/states-and-feedback.md`): default, hover, focus-visible, active, disabled, loading, empty, error, success, partial/stale, no-permission.
6. **Check accessibility/performance/security basics** (`references/quality-characteristics.md`).
7. **Run the acceptance checklist** (`references/checklist.md`). Fix every P0 and P1 item before declaring done; list remaining P2 items.
8. **Report** in a short summary: what pattern was used, which ISO characteristics were addressed, what remains.

## Non-negotiable rules

### Hierarchy and clarity (Reconocibilidad de idoneidad / Appropriateness recognizability)
- One `h1` per page. Do not repeat the same idea in h1, h2 and a subtitle (e.g. "Administration" / "Administrator" / "Overview"). Title says where you are; description says what you can do here.
- One primary action per view. Everything else is secondary, tertiary or inside a menu.
- Most important content first; secondary information is visually quieter, not hidden.

### Right element for the job (Operabilidad / Operability)
- Navigation → `<a>`. Action that changes data → `<button>`. Lists of records → rows/items, **never a column of outlined buttons**.
- Row actions (edit, withdraw, delete) go in a trailing action area or an overflow menu, not as a full-size button stacked under each item.
- Do not repeat the same button label N times in a list without context; use accessible names like "Withdraw Catarata Gloriapata".
- Touch/click targets ≥ 44×44 px (24×24 CSS px absolute WCAG 2.2 minimum).
- Avoid nested scroll containers. Let the page scroll; use sticky headers or pagination instead.

### Protection from errors (Protección contra errores del usuario / User error protection)
- Destructive or irreversible actions: confirm with a dialog that names the object and the consequence, or offer Undo. Destructive buttons never share the visual style of the primary action.
- Validate inline on blur and on submit; keep user input on error; error text states what happened and how to fix it.
- Disable submit only while submitting; never leave a form unexplained-disabled.

### Self-descriptiveness and consistency (Autodescriptividad / Self-descriptiveness)
- One language per interface. Data may be in another language, but UI labels, buttons, states, dates and numbers follow one locale. Flag mixed content instead of hiding it.
- Same action, same name everywhere (button "Publish" → toast "Published").
- Status is a **badge** (text + color + icon/shape), not plain inline text like "Untitled · draft".
- Sentence case, verbs in buttons ("Save changes", "Add place"), no "Submit"/"OK".
- Dates and units explicit (UTC, local, currency).

### Inclusivity (Accesibilidad / Inclusivity)
- WCAG 2.2 AA minimum: contrast 4.5:1 text, 3:1 large text and UI components; visible `:focus-visible` on interactive elements only; full keyboard operation; semantic landmarks; labels bound to inputs; `prefers-reduced-motion` and `prefers-color-scheme` respected; color never the only signal.
- Do not draw a heavy focus ring on non-interactive headings. If focus is moved programmatically to the h1 after navigation, use `tabindex="-1"` and a subtle or no outline.

### Space and sizes (distribución y tamaños)
- Body text 16 px (14 px only for dense secondary text, never below 12 px). Line length 45–75 characters for prose.
- Spacing on a 4/8 px scale; control heights 32/40/48 px; radii by hierarchy.
- Use the available width intentionally: define content max-width per page type; do not leave a large dead column on one side without purpose. Multi-column layouts collapse to one column below 768 px.

### Maintainability and consistency (Mantenibilidad)
- Tokens as CSS variables (or the project's equivalent). Component classes/props instead of repeated inline styles.
- No specificity wars: single-class selectors, BEM-like or utility naming, avoid `!important`.
- One component = one responsibility; variants via props/modifiers.

## Anti-patterns to reject on sight
- Lists of records rendered as outlined buttons of equal weight.
- Same secondary button style for "Back", "Add" and "Withdraw".
- Search with a full-width primary button under a short input.
- Nested scrollbars inside a column of a page that already scrolls.
- Status as muted inline text; empty-state as blank space.
- Heavy outline around a heading; duplicated headings; breadcrumb-like "Back to your account" button when the sidebar already provides it.
- Identical rounded cards for everything; decorative gradients; scattered fade-in effects.
- Placeholder as the only label; "Submit"; modals for non-blocking info.

## References (read only what the task needs)
- `references/tokens-and-sizes.md` – color roles, type scale, spacing, radii, control sizes, breakpoints, z-index, motion.
- `references/components.md` – buttons, links, list rows, cards, badges, tables, forms, search/filters, navigation, disclosure, dialogs, alerts/toasts, pagination, date range.
- `references/layout-and-pages.md` – page anatomy, grids, page patterns, responsive behavior.
- `references/states-and-feedback.md` – every state, loading/empty/error, confirmation/undo, validation timing, copy and i18n.
- `references/quality-characteristics.md` – how ISO 25010 characteristics map to frontend work (accessibility, performance, reliability, security, compatibility, maintainability, portability).
- `references/checklist.md` – pass/fail acceptance checklist with severities.
