# Live location and tourist-centred discovery

Status: implemented locally after the owner's continuation request on 2026-10-19.
See [implementation and verification](live-location-review.md). The following
records the accepted proposal and the earlier stop; it is no longer pending.
Recorded 2026-10-19. The owner first approved implementation, then explicitly
asked to stop, document the proposal and push the current work for continuation.
Only existing files were inspected after approval; no live-location production
code was written. The current implementation still uses one-shot acquisition.

## Accepted experience

1. Discovery is centred on the visitor's actual browser-provided position.
   Remove the map-centre cross and stop using camera centre as the nearby origin.
2. Show a blue dot with white border and localized Your location label. Use a
   subtle accuracy circle based on reported accuracy, never a fabricated radius.
   Position and nearby results update as the device reports movement.
3. Rename Map distance to Distance from you. Continue to describe it as an
   approximate straight-line distance, not route length or travel time.
4. Smooth out small signal variations without implying greater accuracy or
   inventing movement. Browser update frequency and precision vary.
5. Initially centre on a valid position. Manual map browsing pauses camera
   following, not location updates or the location-based nearby origin. Locate me
   recentres and enables following again.
6. Keep an inspected place/card open during position updates. Do not unexpectedly
   move its camera, steal focus or remove its detail modal. If a selected place
   moves outside the nearby result set, retain the inspection with a clear state;
   counts must still describe the actual filtered results.
7. Without permission or a usable position, offer the whole catalog/categories.
   Do not invent a visitor marker or label fallback-centre results as nearby.
   Outside-province users can explore the supported catalog; do not move their
   reported position into the province or imply they are nearby.
8. If location stops updating, distinguish the last known position from a fresh
   fix. Do not continue presenting it as live indefinitely.
9. Track only while the visitor is using the map, with a Pause location option in
   Settings. Suspend when the document is hidden; stop on exit/destruction.
   A user pause must not be silently undone by returning to the tab.
10. Update the privacy explanation: this supersedes one-time acquisition.
    Keep coordinates in transient browser state; no TinGO movement history,
    persistence, analytics payload or server upload is introduced. Map-provider
    viewport disclosure still needs accurate wording.

Public detail links currently make no automatic location request. Preserve that
entry behavior; explicit Locate me can opt into location when browsing from a
shared link. The existing blurred-map modal and place content are unchanged.

## Engineering plan for continuation

- Replace the transport's getCurrentPosition with one owned watchPosition and
  clearWatch lifecycle. Retain coordinate validation and add finite accuracy,
  timestamp and out-of-order-fix validation. Secure context and permission are
  required; local loopback development remains the review environment.
- Separate tracking state, last valid position/freshness and camera-follow state.
  Manual pan, category browsing and place inspection must not discard the visitor
  origin. Pause, visibility suspension, denial and destruction must suppress late
  callbacks and avoid duplicate watchers or requests.
- Revise radius filtering to use the accepted visitor origin rather than
  adapter.getCenter(). Remove the crosshair and camera-driven radius updates.
  Preserve category composition and explicit whole-catalog browsing. Include a
  new valid fix in counts without repeatedly rebuilding the map or announcing
  unchanged results. Camera browsing must leave the filtered origin unchanged.
- Add renderer methods for the user dot, accuracy halo, localized accessible
  label, and radius circle around the visitor. Keep user position distinct from
  hotel/attraction markers and from selected-place styling.
- Review province navigation constraints: existing viewport bounds may keep an
  outside-province position offscreen. Show the outside-coverage state honestly;
  do not substitute an in-province coordinate as the visitor's location.
- Update both dictionaries, Settings pause/resume controls, status feedback and
  all one-shot/map-centre documentation and tests. Keep gear accessibility.

Primary files: `src/location/browser-location.ts`,
`src/location/location-controller.ts`, `src/ui/location-discovery.ts`,
`src/ui/radius-discovery.ts`, `src/map/discovery.ts`,
`src/map/map-adapter.ts`, `src/map/leaflet-adapter.ts`,
`src/components/DiscoveryShell.astro`, `src/styles/discovery.css`, both i18n JSONs
and the location/browser regression suites.

Choose and document explicit freshness, jitter and accuracy handling thresholds
from test evidence; no numeric thresholds have been approved or implemented yet.
Avoid high-accuracy polling by default without evaluating battery implications.

## Acceptance and quality checks

Use ISO/IEC 25010:2023 as a quality framework, not a certification claim:
interaction capability (recognizable position/follow state), functional suitability
(results genuinely relative to the visitor), reliability (error/stale recovery),
performance efficiency (bounded tracking/render work), security/privacy and
maintainability (separate tracking, filtering and rendering).

- Simulated consecutive fixes move the dot and nearby origin, with no duplicate
  watcher; accuracy is drawn from the actual fix.
- Moving only the camera never changes nearby origin or distances.
- Panning pauses following; Locate me restores it without a second watch.
- Inspecting a place survives location updates and filter-boundary transitions.
- Permission denial, unsupported API, invalid fixes, stale updates, outside
  coverage and temporary errors never produce a false current-location indicator.
- Explicit pause, hidden/visible transitions and destruction clear/restart only
  the appropriate owned watch; late callbacks have no effect.
- No coordinate storage/network telemetry; map-provider requests retain their
  existing separately documented scope.
- Keyboard, touch, contrast, reduced-motion preferences, Spanish/English and
  320×568 / 360×800 / 1440×900 layouts preserve usable controls and cards.
- Automated browser checks must continue to use mocked geolocation, loopback
  requests and disabled/mock tiles. Real-device accuracy/battery testing remains
  necessary; simulation is not proof of outdoor tracking quality.

Technical references: [watchPosition](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/watchPosition)
and [reported accuracy](https://developer.mozilla.org/en-US/docs/Web/API/GeolocationCoordinates/accuracy).
