# One-shot geolocation implementation review

Historical checkpoint: one-shot behavior below is superseded by the implemented
[live-location increment](live-location-review.md). Its test results describe the
earlier code, not the current watch lifecycle or visitor-based filtering.

Historical evidence for PR #21. Entry policy is superseded by the owner's
[automatic entry revision](automatic-entry-location.md), which records new verification.

Date: 2026-10-19. Branch: feature/discovery-geolocation, from develop at 1bf962a.
Authorization: owner resumed the agreed implementation order after preparing this branch.
Scope and acceptance: [geolocation plan](geolocation-plan.md), FR-002 / INC-16 for local discovery.
The owner subsequently approved whole-province maximum discovery and current-device-origin
directions; see [coverage/directions update](../../../docs/03-design/frontend/location/province-coverage-directions.md).

## Delivered behavior

- Locate is keyboard accessible, with an explanation before requests and localized es/en
  feedback. During a request, aria-busy/aria-disabled communicate pending state while the
  focusable button retains keyboard focus; the controller blocks repeated activation.
- Entry requests happen once for primary-pointer coarse AND viewport width below 768 px,
  only with prompt/granted permission. Unknown, absent, rejected or denied permission
  queries do not automatically request coordinates. Resize/language changes do not retry.
- Explicit Locate works on all eligible browsers, even after denial, without querying
  permission first. Unsupported geolocation or insecure contexts disable Locate and retain
  catalog/map discovery. Session denial exists only in memory; full visits use browser state.
- One getCurrentPosition call is active at a time. Options: maximumAge 0, acquisition
  timeout 10,000 ms, enableHighAccuracy false. No watchPosition or automatic tracking.
- In-province results use the approved polygon, and set the bounded camera at its existing
  zoom. Near frame edges the camera can be clamped to preserve the entire viewport.
  Outside results show the approved Tingo Maria reference with neutral feedback.
  Denial, acquisition timeout and unavailable/invalid results preserve usable browsing.
- Manual map input, radius editing, All places or selection invalidate pending location
  and permission results. API requests cannot be canceled; stale callbacks are discarded,
  and concurrent requests remain blocked until the original request completes.
- A selected card is preserved: close it before explicitly requesting a recenter. Future
  shared-link selection can use the same hook; no public place URL/page work is claimed.
- Subsequent manual browsing clears completed location feedback so it cannot misleadingly
  continue saying the map shows the visitor's area after they move elsewhere.

## Privacy and network boundary

Only latitude/longitude are read transiently from the one-shot browser callback and passed
to the camera. No visitor-position object, denial flag or location result is stored in
localStorage/sessionStorage, a cookie, URL, logs or TinGO API. Optional locale preference
storage remains separate. No new endpoint, dependency, database or server operation.

Camera rendering necessarily retains its current viewport in Leaflet memory; it is not
location history. The tile provider sees requested map areas when basemap tiles are enabled.
The UI explanation discloses that viewed-area exposure; it does not promise zero third-party
disclosure. All automated verification uses mocked geolocation and tiles=off.

Browser API references: [W3C getCurrentPosition](https://www.w3.org/TR/geolocation/#getcurrentposition-method),
[MDN acquisition options](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/getCurrentPosition),
and [MDN Permissions.query](https://developer.mozilla.org/en-US/docs/Web/API/Permissions/query).
The browser's permission dialog can outlast the acquisition timeout; browsing remains available.

## Executed checks

- Type checking: npm.cmd run check passed.
- Unit suite: npm.cmd test, 35 tests passed. Location cases cover the device/permission
  matrix, explanation ordering, session denial/explicit retry, single-flight and duplicate
  callbacks, invalid/outside/success/error results, delayed permission/explanation races,
  selected-place preservation, destruction and one-shot browser transport options.
- Build: npm.cmd run build passed; cache regression npm.cmd run test:dev-build also passed
  with its own build and an unchanged live Leaflet dependency URL.
- Provider-free viewport regression: tests/province-browser.py passed at 360 x 800 and
  1440 x 900, including rectangular frame corners, zoom/drag, touch-pinch and rotation.
  Its location APIs are stubbed and asserted unused for unknown-permission entry.
- Provider-free geolocation UI suite: tests/geolocation-browser.py passed 21 scenarios:
  desktop explicit, mobile prompt/granted, 767/768 widths, tablet/fine pointer,
  denied/unknown/missing/rejected permission queries, timeout/unavailable outcomes,
  pending map/radius/selection interactions, delayed permission, denied storage and
  unsupported/insecure environments. Includes keyboard focus and duplicate-activation checks.
  The added scenario verifies maximum provincial coverage, radius changes/validation,
  language preservation and all three rendered current-location navigation links.
  Zero external requests, zero page errors, zero watches, no location-related outgoing
  data or storage writes observed; only optional es/en locale preference writes are allowed.
  Mobile/desktop screenshots were inspected; evidence remains under ignored .cache/.

Repeat against a running development server:

```powershell
node scripts/astro.mjs dev --host 127.0.0.1 --port 4337
python tests/geolocation-browser.py --origin http://127.0.0.1:4337
python tests/province-browser.py --origin http://127.0.0.1:4337
```

Browser scripts require the already-installed Python Playwright/Chromium environment.
These are deterministic simulated-browser results, not real-device/Safari, real GPS
accuracy, screen-reader certification or QR-004/005 performance evidence. Public-place-page
zero-request behavior must be integrated/tested when those pages are implemented.

## Next checkpoint

Owner confirmed the behavior, approved the 15 km default and whole-province maximum,
and requested commit/push. Follow with performance/category/content/URL work in separate
increments. Merge, production provider and deployment remain outside this request.
