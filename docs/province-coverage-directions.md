# Provincial maximum coverage and current-location directions

Owner decision, 2026-10-19: the maximum discovery scope is the entire approved provincial
delimitation for now; Get directions should start at the visitor's current location.
This extends the current local feature/discovery-geolocation increment and supersedes
the earlier arbitrary 20 km provisional ceiling.

## Discovery maximum

- Set the initial radius to the owner-approved 15 km and retain geodesic filtering around the current map center
  below the maximum. Only catalog entries inside the approved provincial polygon qualify.
- Derive the finite numeric control ceiling from the approved navigation rectangle:
  ceil(great-circle distance between its southwest and northeast corners), currently 174 km.
  This is a control bound sufficient for provincial coverage, not a road distance or a
  claim that the irregular province is a 174 km circle.
- At the exact maximum, show all provincial catalog entries independently of map center,
  hide the radius circle/crosshair, select All places and disable further widening.
  All places selects the same scope and numeric maximum. Lowering the radius returns
  to nearby filtering. Invalid and above-maximum values remain errors.
- Keep the existing doubling action, clamped to the derived maximum. The owner has
  approved full-province scope for now, not a permanent numeric radius or new performance SLA.
  Map rectangle, zoom constraints, no-prefetch policy and three source markers are unchanged.

## Directions origin

Use the documented Google Maps URL parameters api=1, unchanged destination coordinates,
and dir_action=navigate, with origin omitted. Google Maps resolves the current device
location as the navigation origin where available. Never substitute TinGO's map center,
Tingo Maria fallback, a place marker as origin, a literal guessed location string or a
previously acquired TinGO location. No extra TinGO geolocation request or retained position.

If device location/navigation is unavailable in that Maps product, Google Maps can show
a route preview or starting-point form. Localized card text explains the fallback.
The link remains a normal encoded external anchor, preserving browsing/focus and avoiding
asynchronous popup blockers. The visitor can be outside Leoncio Prado and still route to
the selected provincial destination. Destination markers remain unverified entrances.

Primary reference, reviewed 2026-10-19:
[Google Maps directions URL parameters](https://developers.google.com/maps/documentation/urls/get-started#directions).
Google Maps owns its location permissions/routing; the app does not promise permission
or turn-by-turn support on every browser/device.

## Verification

- Unit checks cover all provincial vertices from all four navigation-frame corners at the
  derived numeric bound, default/invalid/exact-maximum radii and unchanged destination URLs.
  Directions assertions require navigate mode and prohibit a fabricated origin.
- Provider-free UI checks cover maximum coverage after panning, lowering the radius, invalid
  input, All places, es/en preservation, all three rendered directions links, current-location
  explanation and zero additional TinGO location calls. No Google Maps route was loaded
  automatically; actual device handoff remains an owner manual check.
- Type checks, 35-unit-test suite, provider-free viewport regression and 21 geolocation/UI
  scenarios passed. Production build/cache regression results are recorded with the
  geolocation review. No claim of ISO performance compliance from these functional checks.

Next: owner review, then the agreed QR-004/005 performance measurement and category/content
work. Source terms remain deferred; no new package, API subscription or production deployment.
