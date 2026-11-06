# Category discovery implementation

Update 2026-10-19: the owner subsequently approved category icons, visible map
filters and a minimum of one published place. The three-place rule below is a
historical checkpoint; see [current category presentation](../../../docs/03-design/frontend/discovery/category-presentation-review.md).

Implemented 2026-10-19 on `feature/category-content-discovery` for FR-009 / INC-18.
Implementation commit: `2b51bc7`. The owner confirmed the local map, places and
category discovery work, then requested a documentation commit, branch push and
local branch cleanup. The remote feature branch is retained for review/integration;
no merge, PR creation, deployment or remote deletion is part of this checkpoint.

## Scope and editorial input

The owner supplied `natural-attractions`, labeled Atractivos naturales / Natural
attractions, and assigned all three current places to it. Supplied English names
are used in the discovery dialog, nearby list, card, marker labels and directions
labels. Marker IDs and coordinates are unchanged. Editorial confirmation is also
recorded in the implementation commit; no sample-places document update is needed.

The sample remains a local marker-only fixture, with no production publication or
verified entrance claim. Legacy records without status remain eligible local
samples; explicit drafts are excluded from static output and client discovery.
Production administration/publication validation remains outside this slice.

## Behavior and implementation

- Configured minimum: 3 in `src/config/categories.ts`; counts use the whole eligible
  catalog before nearby filtering. Hidden categories never remove All places access.
- Discover opens a native modal dialog with categories and All places. Native Escape,
  focus containment and focus return preserve keyboard interaction.
- Browsing/closing preserves nearby radius, map position and card. Choosing a place
  closes the dialog, centers its marker and opens the existing card. Opening discovery
  interrupts a pending location result so it cannot move the browsing context.
- A selected category that becomes unavailable recovers to All places. Empty category
  grids offer All places. Map initialization failure still permits catalog browsing.
- Locale switching preserves category and selected-place identity.

## Verification

Passed: type checking; 38 unit tests; production build; provider-free category browser
checks at 360/1440 px, sparse/all-hidden and map-failure scenarios; existing viewport
regressions at 360/1440 px; 21 mocked geolocation scenarios; `git diff --check`.
Browser checks reported no page errors or external requests. Screenshots were
visually inspected and remain in ignored `.cache/category-review`.

Public pages/share URLs, complete real content/media/arrival verification, dataset
terms/currency, production hosting/tiles and dense-marker usability remain pending.
The historical synthetic performance run does not measure this rendering change.
