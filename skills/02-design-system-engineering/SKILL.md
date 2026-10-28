---
name: 02-design-system-engineering
description: >
  Build or consolidate a project design system from an existing frontend. Trigger: UI inconsistency, duplicated style values, inconsistent component variants, or adoption of design tokens after business logic is complete. Do not redesign product flows or rewrite functional code.
metadata:
  author: paultb
  version: "1.0"
  upstream-version: "1.0.0"
---

# Design System Engineering

## Preconditions
Read AGENTS.md, existing brand/design documentation, theme variables, frontend-design and impeccable guidance when relevant. Inspect actual framework, CSS strategy and component library. Existing production UI and explicit brand constraints win over generic aesthetics.

## Workflow
1. Inventory current colors, type scales, spacing, radii, elevation, breakpoints, z-index, motion, icon usage and component variants with file references.
2. Separate semantic tokens (surface, text, border, action, danger, focus) from raw palette values. Prefer existing framework's token mechanism (CSS custom properties, Angular styles, Tailwind theme, etc.); do not impose a new framework.
3. Create a small proposal showing current-to-target token mappings, accessibility risks, compatibility impacts and migration order. Do not edit without authorization.
4. On approval, establish a single token source and apply it to a representative shared component first, then migrate incrementally. Preserve public APIs, events, routes, business validations, selectors relied on by tests, and existing states.
5. Verify light/dark only if supported, visual hierarchy, text scaling, keyboard focus, contrast, reduced motion and regression tests.

## Output
Token inventory; decision log; changed-file list; before/after screenshots when tools exist; actual checks and known gaps.

## Routing
Use 02-frontend-design for identity, 02-impeccable for critique/polish, 02-ux-usability-accessibility for accessibility, 05-component-composition for API composition, 06-responsive-visual-qa for viewport checks.

## Non-goals
No blanket rewrite, no new design library without approval, no unnecessary docs, no invented passing checks.
