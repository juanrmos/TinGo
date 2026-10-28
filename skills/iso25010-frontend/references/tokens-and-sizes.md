# Tokens and sizes

Contents: color roles · typography · spacing · sizes · radii and elevation · breakpoints · layers · motion

Define tokens once (CSS custom properties or the project's config) and consume them everywhere. If tokens already exist, extend them; do not create a parallel set.

## Color roles (name by role, not by hue)
| Token | Purpose |
|---|---|
| `--bg` | page background |
| `--surface` / `--surface-2` | panels, cards, raised areas |
| `--text` / `--text-muted` | primary and secondary text (muted must still be ≥ 4.5:1 on its surface) |
| `--border` / `--border-strong` | dividers, control outlines (control outline ≥ 3:1) |
| `--primary` / `--primary-hover` / `--on-primary` | main action |
| `--accent` | one secondary brand color, optional |
| `--success` `--warning` `--danger` `--info` + `-bg` variants | status badges, alerts |
| `--focus` | focus ring color, ≥ 3:1 against adjacent colors |

Rules: ~60% neutral, ~30% secondary surfaces, ~10% accent/primary. Provide light and dark values. Status color always paired with text or icon.

## Typography
- Families: 1 or 2, with real fallback stacks; `font-display: swap`.
- Base 16 px. Scale (ratio ≈ 1.2–1.25):

| Token | Size / line-height | Use |
|---|---|---|
| `--text-xs` | 12 / 16 | captions, legal (minimum) |
| `--text-sm` | 14 / 20 | table cells, helper text, dense UI |
| `--text-md` | 16 / 24 | body, inputs, buttons |
| `--text-lg` | 18 / 28 | lead text, h4 |
| `--text-xl` | 20–22 / 28 | h3 |
| `--text-2xl` | 24–28 / 32–36 | h2 |
| `--text-3xl` | 30–40 / 36–44 | h1 (use `clamp()`) |

- Weights: 400 body, 500 labels/buttons, 600–700 headings. Avoid more than 3 weights.
- Prose measure 45–75 ch. Serif body gets slightly more line-height.
- Use `rem`; never set body text in `px` inside components.

## Spacing (4 px base)
`--space-1: 4`, `2: 8`, `3: 12`, `4: 16`, `5: 24`, `6: 32`, `7: 48`, `8: 64`, `9: 96`.
- Inside a component: 8–16. Between related components: 16–24. Between page sections: 32–64.
- Proximity rule: related items closer to each other than to unrelated items.

## Control and target sizes
| Size | Height | Horizontal padding | Font | Use |
|---|---|---|---|---|
| sm | 32 px | 12 | 14 | dense tables, toolbars (still give 44 px hit area on touch) |
| md | 40 px | 16 | 16 | default |
| lg | 48 px | 20–24 | 16–18 | primary CTAs, mobile forms |

- Minimum interactive target 44×44 px on touch (24×24 px WCAG 2.2 absolute minimum). Spacing between adjacent targets ≥ 8 px.
- Icon-only buttons are 40–44 px square and carry an accessible name.
- Inputs: height 40 or 48 px, 1 px border, visible label above.

## Radii and elevation
- `--radius-sm: 4` (inputs, badges), `--radius-md: 8` (buttons, cards), `--radius-lg: 12–16` (dialogs, large panels), `--radius-full` (avatars, pills).
- Do not apply one radius to everything. Hierarchy decides.
- Elevation: at most 3 levels (flat, raised, overlay). Prefer borders for dense admin UIs, shadows for overlays.

## Container widths
| Context | Max width |
|---|---|
| Prose/article | 65–75 ch (~720 px) |
| Form | 560–640 px |
| App content area | 1200–1440 px |
| Marketing page | 1120–1280 px with full-bleed sections |
- Sidebar 240–280 px expanded, 64–72 px collapsed.

## Breakpoints (mobile-first)
`360` base · `640` sm · `768` md · `1024` lg · `1280` xl · `1536` 2xl. Use `min-width` queries; prefer container queries for components.

## Layers (z-index)
`base 0` · `sticky 100` · `dropdown 200` · `overlay/backdrop 300` · `modal 400` · `toast 500` · `tooltip 600`. No arbitrary values.

## Motion
- Micro feedback 100–150 ms, state transitions 150–250 ms, large layout 250–400 ms.
- `ease-out` entering, `ease-in` leaving. Animate `transform` and `opacity` only.
- Motion explains a change (open, expand, confirm). Disable or reduce under `prefers-reduced-motion`.
- At most one non-user-triggered animation per screen.
