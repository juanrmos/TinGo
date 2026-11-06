# Design system guidance

Use the project's existing tokens first. Read `src/styles/` and `PRODUCT.md`
before proposing anything. Add tokens only where a value repeats without a name.

## Semantic tokens (propose only when missing)

| Group | Purpose | Rule |
| --- | --- | --- |
| Color: brand | Primary action, active navigation | Keep the TinGO green/orange identity; do not replace it. |
| Color: status | Success, warning, danger, info, neutral | Name by meaning, not hue. Never rely on color alone. |
| Color: surface | Page, panel, raised, overlay | Few levels; borders before shadows. |
| Text | Primary, secondary, disabled, inverse | Body text 4.5:1, large text and UI boundaries 3:1. |
| Spacing | 4/8-based scale | One step between related items, two between groups. |
| Radius, border, elevation | Small fixed set | Consistent across cards, inputs and dialogs. |
| Typography | Page title, section title, body, label, caption | One hierarchy per screen; avoid more than four sizes in a panel. |

## Visual hierarchy and density

- Each screen has one page heading, a short description and one primary action in a predictable place.
- Operational screens favor compact density; keep touch targets at least 24x24 CSS px (WCAG 2.2 target size minimum), larger on touch-first views.
- Group related controls; separate groups with space before adding lines or boxes.

## App shell

- Left navigation with the active section highlighted and permission-aware items.
- Header holds context (account, language, session), not page actions.
- Content uses a bounded container; wide tables scroll inside their own region, not the page.

## Process

Show a before/after rationale for each token or variant change, and list the
components that consume it. Variant consolidation belongs to
`02-design-system-engineering`.
