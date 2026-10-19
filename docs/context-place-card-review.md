# Contextual place card — 2026-10-19

The owner approved replacing the detached bottom-right selection card with a
small contextual card beside the selected map marker. This applies to attractions
and hotels; the existing full detail modal remains unchanged.

## Implementation

- One reusable card shows name, category, reference hours or nightly rate and
  View place, Directions, Share and Close. Detailed source notices and full
  visitor information stay in the place modal. Direction-origin help remains
  accessible without adding a paragraph to the mini card.
- The map adapter exposes a screen anchor without leaking its Leaflet instance.
  A separate placement controller measures the real card and controls, chooses
  above/below/left/right, clamps to viewport margins and tracks map movement.
  Selection does not move the map camera. A single animation-frame scheduler
  coalesces updates; ResizeObserver handles content, sharing and viewport changes.
- If the map is unavailable or the marker is offscreen, the card uses an
  in-viewport compact layout without a misleading pointer. On short narrow
  screens, compact placement is also available; the control panel contracts and
  filters remain accessible. The map itself remains interactive.
- The card stays outside Leaflet's marker DOM, preserving shared links, stable
  DOM identity and action listeners. Its inner content can scroll if sharing
  expands it or available height is limited. No new dependency was added.
- Selected marker text is replaced by the card name. Selection opens one card;
  another selection updates it. Keyboard selection focuses its heading. Escape
  and Close restore the original visible marker or a suitable list fallback.
  Closing the detail modal restores its View place link in the mini card.

## Quality acceptance

This is a project application of interaction capability, functional suitability,
performance efficiency and maintainability under ISO/IEC 25010:2023; it is not
an ISO certification or measured proof of improved tourist task performance.

| ID | Requirement | Check |
| --- | --- | --- |
| UX-CARD-01 | Keep selected place and actions visually related | Anchored card for normal viewports; compact fallback when needed. |
| UX-CARD-02 | Preserve context | No camera jump on marker selection; filters, radius and full modal preserved. |
| UX-CARD-03 | Support operation and recovery | Keyboard activation, focus return, Escape, close target and action heights of at least 44 CSS px. |
| UX-CARD-04 | Keep content usable | Five places at 360×800, 1440×900 and 320×568; names, localized summaries, actions and share expansion remain within viewport bounds. |
| UX-CARD-05 | Remain maintainable | One selection card, independent layout policy and renderer-owned screen anchor. |

## Verification

`tests/place-card-position.test.mjs` exercises placement near edges, control
avoidance and missing/offscreen anchors. `tests/place-card-browser.py` covers
all five records at three viewport sizes, pointer/keyboard selection, camera
preservation, summaries, language, pan, share expansion, detail modal return,
Escape, bounds and renderer failure. Tests use only loopback, disabled tiles
and mocked geolocation. Screenshots: ignored `.cache/place-card-review/`.

The first 320×568 pointer test targeted a marker underneath the existing control
panel; it now browses the point into the exposed map region before selecting it.
Visual review also found cards could cover controls on short screens, leading
to the explicit compact option and smaller selection-state controls there.
Share expansion is constrained by an inner scroll area on short screens, and
browser checks wait for the resize-driven layout before asserting final bounds.

Passed: type checking, 49 unit tests, production build, generated HTML inspection,
isolated escaping/private/draft content build, contextual-card browser scenarios,
existing public modal/history/sharing checks, category/filter regressions, two
province viewports and 21 mocked geolocation scenarios. UI detector: no findings.

Tourist task completion and satisfaction still need representative user testing.
Extremely crowded map views can require a compact or scrolling card; the layout
policy minimizes control overlap but is not a guarantee for every possible
viewport, browser zoom level and translated content length.
