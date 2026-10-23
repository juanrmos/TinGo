# Tourist-focused map panel — 2026-10-19

The owner requested a quieter top-left panel for tourists. The change prioritizes
exploring and locating oneself, while retaining language, distance, category
discovery, keyboard access and all existing place actions.

## Interaction design

- The default panel shows TinGO / Tingo María, Explore and Locate me, concise
  contextual feedback, nearby count and the collapsed place list. Introductory
  prose and repeated catalog/sample terminology were removed from this surface.
- A native Settings disclosure holds language, map distance, its explanation,
  widening, province-wide discovery and Done. It starts closed and remains usable
  with keyboard/native disclosure semantics. Settings does not create a modal.
- The owner's final refinement replaces the visible Settings text with an
  authored gear SVG. Its localized accessible name and tooltip are retained,
  along with the 44 px target and keyboard behavior.
- Valid Apply, widening and All places return to the compact panel; invalid
  distance keeps Settings open with the error and focus on the input. Language
  changes update immediately; Done returns focus to the Settings summary.
- Escape from Settings closes only Settings, preserving an existing place card.
  Selecting a place or opening catalog discovery also closes Settings. Collapsing
  resets panel scroll, preventing the main actions from remaining scrolled away.
- Location feedback now appears beside Locate me, rather than in a bottom banner
  that could cover category filters. Messages are shorter while retaining usable
  recovery instructions.
- The one-shot/privacy explanation remains visible before automatic acquisition
  and is shown and painted before explicit retries. Once a result is available,
  it leaves the default panel and remains accessible inside Settings. Manual
  requests wait two animation frames for the explanation; a revision guard cancels
  an unstarted request when later browsing supersedes it. The location controller,
  permission policy, one-shot acquisition and late-result rules are unchanged.
- Settings expands within the viewport and scrolls when necessary. The category
  bar, contextual place cards, direct links and full place modal are preserved.

Implementation: shared shell and styles, a small `ui/map-options.ts` disclosure
binding, and localized copy. No framework or UI dependency was introduced.

## Quality acceptance

This uses [ISO/IEC 25010:2023](https://www.iso.org/standard/78176.html) as a quality
model, not as a prescribed layout or a certification. Clear labels also follow
the intent of [WCAG headings and labels](https://www.w3.org/WAI/WCAG22/Understanding/headings-and-labels.html).

| ID | Quality focus | Acceptance |
| --- | --- | --- |
| UX-PANEL-01 | Interaction capability | Explore and Locate me are visible; language and distance are available through a labeled Settings control. |
| UX-PANEL-02 | Operability and error recovery | Native keyboard disclosure, 44 px primary targets, invalid-input focus, Escape and Done return focus appropriately. |
| UX-PANEL-03 | Functional suitability | Radius/category composition, language, location, catalog, mini card and modal keep their behavior. |
| UX-PANEL-04 | Maintainability | Existing controllers and IDs retained; disclosure behavior isolated from radius and location rules. |
| UX-PANEL-05 | Context and clarity | Location response appears near its action; concise counts do not imply travel distance or real-time catalog completeness. |

This review does not establish whole-app WCAG conformity or measured tourist
task improvement. Representative usability testing remains future evidence.

## Verification and findings

`tests/map-panel-browser.py` checks defaults and Settings at 320×568, 360×800 and
1440×900: visibility, dimensions, category-bar hit targets, keyboard expansion,
distance validation/apply, language, focus restoration and retained place selection.
Snapshots are under ignored `.cache/map-panel-review/`.

Existing browser scenarios now open Settings before operating secondary controls;
`tests/browser_controls.py` shares that real UI interaction. Manual-location checks
wait for the explanation to paint rather than assuming a synchronous API call.
The geolocation scenarios still check explanation visibility at acquisition,
duplicate suppression, denied/missing permissions, privacy and late-result behavior.

Visual review identified bottom location notices covering category filters. Moving
feedback into the panel resolved that obstruction. Applying distance initially
left the expanded panel over the map; valid application now returns to exploration.

Passed: type checking, 49 unit tests, production build and generated HTML review,
isolated content build, panel checks at three sizes, five-place contextual-card
scenarios, existing public modal/history/sharing checks, four catalog-discovery
scenarios, category map/list checks, two province viewports and 23 mocked location
scenarios. The additional location cases verify a painted explanation before
manual retry, repeated activation suppression and cancellation before acquisition.
All browser scenarios block external requests. The UI detector reported no findings.
