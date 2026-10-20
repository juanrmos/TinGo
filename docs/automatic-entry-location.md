# Automatic discovery entry location

Historical checkpoint: one-shot behavior below is superseded by the implemented
[live-location increment](live-location-review.md). Its test results describe the
earlier code, not the current watch lifecycle or visitor-based filtering.

Owner-authorized revision, 2026-10-19, on feature/automatic-entry-location from
develop at 7f7c981 (PR #21). This supersedes the mobile-only entry policy in
the original geolocation plan/review and D-10/A-07/FR-002.

## Scope and acceptance

- On discovery entry, show the existing explanation and make one location request
  on phones, tablets and computers, independent of viewport size or pointer type.
  A known denied permission suppresses automatic acquisition. Unknown, missing or
  rejected Permissions API queries allow the geolocation request itself to ask
  for permission. The browser controls whether its native prompt is displayed.
- In-province success recenters the bounded map and refreshes nearby places using
  the existing 15 km default. Panning still moves the discovery radius; full-province
  mode remains available. Outside-province success uses the Tingo Maria fallback.
- Denial, timeout and unavailable location preserve usable browsing and explicit
  Locate. Resize, locale changes and repeated entry never repeat an automatic request.
  Selection/manual input supersedes late results and permission queries.
- Get directions keeps the selected destination and asks Google Maps to navigate
  from the device's current location. No camera/fallback point or old TinGO position
  is substituted. Google Maps resolves its own permission and origin fallback.
- One-shot acquisition, no location persistence or transmission to TinGO, and no
  continuous tracking remain unchanged. Future public place pages must not start
  discovery location. No package, real place record or production provider change.

## Implementation and verification plan

1. Remove the device gate and allow unknown permission queries to proceed.
2. Update controller permission/race regressions and browser device/permission cases.
   Exercise automatic success, nearby filtering and selected destination directions.
3. Run types, unit tests, provider-free geolocation and viewport suites, and the
   build/cache integration. Mock coordinates and block external requests in UI tests.

References reviewed: [browser geolocation](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/getCurrentPosition)
and [Google Maps directions](https://developers.google.com/maps/documentation/urls/get-started#directions).
Actual OS/browser prompting, GPS accuracy and Google Maps app handoff need manual
device verification; automated tests must not acquire real locations or load live tiles.

## Verification results

- npm.cmd run check passed; npm.cmd test passed all 35 unit tests.
- npm.cmd run test:dev-build passed, including a production build and the unchanged
  Leaflet development dependency URL regression.
- tests/geolocation-browser.py passed 21 mocked scenarios, including desktop entry,
  tablet/767/768/fine-pointer entry, missing/rejected permission queries, denial,
  outside fallback, late results, nearby filtering and selected-place directions.
  Zero external requests and zero page errors. The first added selection assertion
  timed out because the details list was collapsed; corrected the test to open it,
  then the complete suite passed.
- tests/province-browser.py passed at 360 x 800 and 1440 x 900, retaining bounded
  zoom/drag/pinch/rotation behavior. Its known-denied location stub keeps viewport
  checks independent of location acquisition. Zero external requests and page errors.
- git diff --check passed. No new dependency or real visitor location was used.

The owner manually confirmed the behavior and authorized commit/push on 2026-10-19.
Directions origin was explicitly clarified: Google Maps acquires the current device
location; TinGO's entry coordinates only center discovery and are not sent as origin.
The development server was started at http://127.0.0.1:4337/; automated browser runs
used ?tiles=off. Performance measurement remains the next increment.
