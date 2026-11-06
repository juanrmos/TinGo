# One-shot discovery geolocation

Historical checkpoint: one-shot behavior below is superseded by the implemented
[live-location increment](live-location-review.md). Its test results describe the
earlier code, not the current watch lifecycle or visitor-based filtering.

Entry policy superseded by the owner's [automatic entry revision](automatic-entry-location.md):
request once on all devices, including when the Permissions API state is unknown.
The original policy below records the earlier increment.

Authorized by the owner on 2026-10-19 by resuming the agreed implementation order on
feature/discovery-geolocation, based on develop at 1bf962a. Scope: FR-002 / INC-16
for the current interactive discovery slice; this is not completion of the broader production plan.
Subsequent owner-approved scope adds [whole-province maximum discovery and current-location
directions](../../../docs/03-design/frontend/location/province-coverage-directions.md), replacing the provisional 20 km ceiling.

## Behavior and acceptance

- The Locate button is available when the map and browser geolocation are usable.
  An explanation is visible before a request. Only coarse primary pointer and width below
  768 CSS pixels qualify for a single entry attempt; prompt/granted permission is required.
  Unknown, missing, rejected or denied permission queries never trigger entry geolocation.
  Resize, locale changes and retries do not introduce a new automatic entry attempt.
- Denial is remembered only in controller memory. Explicit retry remains possible; across
  full page visits the browser permission state governs entry. No sessionStorage or location
  localStorage, cookies, URLs, logs, analytics, database or TinGO API transmission.
- Use one getCurrentPosition request at a time: maximumAge 0, timeout 10 seconds,
  enableHighAccuracy false. The acquisition timeout excludes time waiting for permission;
  the map/list stay usable while permission is pending. No watchPosition or continuous tracking.
- Province membership uses the approved polygon, including its boundary. Success inside
  the province moves the view while respecting rectangular viewport bounds and current zoom.
  Outside success returns to the approved Tingo Maria reference with neutral feedback.
  Denied, unavailable, invalid or timed-out results preserve browsing and permit explicit retry.
- Manual map interaction, radius edits, All places or a new selection supersede a pending
  request or permission query. Late results cannot move the view or overwrite the selected
  place. A selected card must be closed before an explicit Locate can recenter the map;
  this avoids requesting coordinates that would be discarded. Selection protection is also
  the integration hook for future shared links; those links/pages are not implemented here.
- Show localized pending/success/outside/denial/timeout/unavailable/interrupted feedback,
  retain keyboard focus, keep the map/list usable, and translate active state on language changes.
  Public place pages must not import/start discovery geolocation when implemented later.
- Basemap requests reveal the viewed area to its provider; do not imply that location-based
  map browsing has zero provider disclosure. The current provider remains development-only.

## Implementation and verification

1. Separate one-shot state/race rules from browser permission/geolocation transport.
   Test the device/permission matrix, errors, session denial, single-flight handling,
   manual interaction/selection races, duplicate callbacks and destruction using stubs.
2. Bind localized UI and explicit user actions to the controller. Add a bounded camera
   setCenter operation; retain catalog/radius, boundary and selection behavior.
3. Run npm.cmd run check, npm.cmd test, npm.cmd run build and relevant integration checks.
   Run provider-free Chromium UI checks with mocked permission/location outcomes, including
   pending interaction, denied storage, no location data in requests/storage, and es/en state.
   Retain the rectangular viewport/drag/pinch regression checks. No real visitor location,
   live tiles, new dependencies or production launch. The owner subsequently authorized
   commit/push after manual review; merge remains outside this increment.

QR-004/005 scaling evidence, category content and stable public-place URLs remain later
increments. Remove the location binding/controller to roll back this isolated slice;
there is no persistence migration.
