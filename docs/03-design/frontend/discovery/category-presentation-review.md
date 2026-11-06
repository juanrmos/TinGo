# Category presentation and discovery — 2026-10-19

The owner approved category icons, names, visible filters and synchronized map
selection, preserving existing modals. This supersedes the three-place default.

## Behavior and implementation

- Attractions use a nature SVG and green pin; hotels use a bed SVG and blue
  rounded marker. Icons, shape and text convey category independently of color.
  Selection adds an outline and raises the marker above other markers.
- Labels use measured text boxes and viewport checks to avoid label collisions.
  Selected labels take priority; focus also exposes a name. At distant zoom,
  nearby marker symbols can still overlap; zoom or the categorized list resolves
  selection. Marker clustering is outside this change.
- The independent filter bar offers All, Attractions and Hotels, with counts for
  the current radius. Filtering never moves the camera. Province-wide All places
  also resets category. Filtering away a selection clears its card and highlight.
- Catalog discovery is independent of radius. Selecting a catalog place in a
  different category resets the map category before revealing the place.
  Category minimum is now one published record; empty categories remain hidden.
- Shared rows show icon, localized name and category. Hotel summaries show a
  sourced nightly reference or Ask for a rate. Attraction summaries show reference
  hours; admission conditions remain in the modal, avoiding a misleading lowest
  resident-only price as a tourist's general rate.
- Names use textContent, never HTML interpolation. Spanish/English switching,
  keyboard selection, map-failure catalog access, direct links and sharing remain.

Category names and icon choices live in `config/categories.ts`. Shared SVG paths,
allowlisted path selection and icon DOM rendering live in `ui/category-icons.ts`.
Safe DOM row rendering and visitor-data summaries remain in
`ui/place-presentation.ts`, which imports the icon module. Icon-only consumers
no longer depend on visitor fixtures. No dependency or remote asset was introduced.

## Quality acceptance

These are project applications of [ISO/IEC 25010:2023](https://www.iso.org/standard/78176.html),
not a certification or a claim that ISO prescribes this layout. Actual tourist
task testing remains necessary for quality-in-use evaluation under
[ISO/IEC 25019:2023](https://www.iso.org/standard/78177.html).

| ID | Focus | Acceptance |
| --- | --- | --- |
| UX-CAT-01 | Interaction capability | Distinct icons, shapes and localized text replace ordinal pins. |
| UX-CAT-02 | Operability and inclusivity | Filter targets at least 44 CSS px high, keyboard activation, accessible names and pressed states; no color-only category information. |
| UX-CAT-03 | Functional suitability | Province-wide Hotels yields two matching markers/list entries; Attractions yields three; selection and card agree. |
| UX-CAT-04 | Performance efficiency | Local vectors; label layout after completed map events, language changes and selection rather than every animation frame. This is not a scale benchmark. |
| UX-CAT-05 | Maintainability | One category configuration and shared renderer serve map and lists. |
| UX-CAT-06 | State and recovery | Radius/category composition, zero results, cross-category catalog selection and map failure retain truthful usable controls. |

WCAG informs keyboard and color-independent communication; this review does not
establish whole-application WCAG conformity. Representative user task success,
recognition time and satisfaction remain unmeasured.

## Verification

`tests/category-presentation-browser.py` covers 360×800 and 1440×900: icons,
matching filters/map/lists, rates, selected states, modal preservation, language
after marker removal/re-addition, keyboard, target heights, overflow and label
collisions. Screenshots: ignored `.cache/category-presentation/`. Tiles are disabled,
location is mocked and requests restricted to loopback.

The initial filter placement inside the scrolling controls hid the mobile
location explanation. The geolocation regression caught it; filters now sit
independently over the map. The zoom test respects the existing minimum zoom
instead of clicking a disabled control. Existing all-catalog geolocation checks
now expect five actual records rather than the former three attractions.

Passed: type checking, 46 unit tests, production build, raw generated-page
inspection, isolated content build, dev/build cache integration, category
presentation at both sizes, four category-discovery scenarios, two province
viewports, all ten no-JavaScript public pages and modal/history/sharing checks,
and 21 mocked geolocation scenarios. The UI detector returned no findings.
One modal test overlapped the dev/build integration and observed a reset radius;
the isolated rerun passed. Do not run browser state-preservation checks while
another test starts a second development server against the same workspace.
