---
name: 06-responsive-visual-qa
description: >
  Audit and verify existing frontend appearance across viewports using browser evidence. Trigger: UI polish, responsive bugs, visual regressions, overflow, spacing, alignment, typography, focus, empty/loading/error states. Do not claim screenshot validation without screenshots.
metadata:
  author: paultb
  version: "1.0"
  upstream-version: "1.0.0"
---

# Responsive Visual QA

## Preconditions
Read AGENTS.md and app run instructions. Confirm app URL, real available browser/Playwright tools and test data. Never claim a live inspection when browser access is absent.

## Evidence-led workflow
1. Pick representative user journeys and screens (navigation, forms, table/list, modal/drawer, error, empty, loading, disabled).
2. Capture baseline with same content, browser, fonts, viewport and device scale where possible. Suggested viewport widths 375, 768, 1280 and 1440 CSS px; adapt to project breakpoints.
3. Inspect horizontal scrolling, wrapping, clipping, alignment, whitespace, hit targets, focus visibility, zoom/text scaling, semantic labels, and prefers-reduced-motion. Compare genuine before/after screenshots.
4. Record findings with screen, viewport, element, severity, reproduction, screenshot path and owning component. Distinguish cosmetic issues from broken behavior.
5. Fix the smallest shared cause first; delegate token consistency to 02-design-system-engineering and component structure to 05-component-composition.
6. Re-run affected journeys and existing tests; capture final screenshot evidence. If deterministic screenshot diffing is configured, respect established baseline approval process rather than auto-accepting snapshots.

## Acceptance thresholds
No unintended horizontal overflow; controls remain reachable; semantic hierarchy and focus usable; essential information visible at project-supported sizes; UI states represented; no unexplained test regressions. Contrast should be checked against project accessibility standards rather than inferred from screenshots alone.

## Tools
Use 06-webapp-testing and installed Playwright or connected browser tools when available. Do not install dependencies without approval. Cite actual files/line numbers and screenshots.

## Output
Prioritized finding matrix and evidence references, changes, passed/failed/not-run checks, residual risks.
