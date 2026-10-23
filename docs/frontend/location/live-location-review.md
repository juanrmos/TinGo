# Live visitor location — implementation and review

Implemented locally on 2026-10-19 after the owner requested continuation of the
[accepted proposal](live-location-proposal.md). Work started on clean `develop`
at `1cfb478` (PR #25). The owner subsequently requested the local commit that
includes this checkpoint; no push or deployment.

## Delivery and implementation plan

1. Replace the one-shot transport with one owned browser watch, cleanup and
   deterministic lifecycle tests. Separate tracking, freshness and camera intent.
2. Render a blue visitor dot/accuracy halo and filter around the accepted visitor
   fix. Retain explicit province-wide browsing and selected-place inspection.
3. Add pause/resume, current/last-known feedback and bilingual privacy text. Verify
   keyboard, small-screen layouts, links, modal/history and map constraints.

All three steps are implemented. The crosshair and camera-driven radius hooks
were removed. Moving the map never supplies a visitor origin. Radius still
defaults to 15 km; the geometry-derived maximum and All places select the whole
province. A chosen distance can be edited without a position, but filtering only
activates with a fresh in-province fix. Categories remain available without GPS.

An inspected place and its marker remain available when movement puts it outside
the results, with a visible explanation. Counts exclude this retained inspection.
Fixes do not focus controls or replace the modal/document. Closing an
out-of-results inspection returns focus to the places summary
instead of attempting to focus its hidden list row. Selecting a place,
opening Explore/details, panning or changing filters pauses camera following.
Explicit Locate me restores following, even with a card open; it retains that
inspection. Normal position updates never override intervening browsing intent.

## State, uncertainty and lifecycle policies

- `watchPosition` owns one subscription and returns its `clearWatch` cleanup.
  `maximumAge: 0`, `timeout: 10000`, `enableHighAccuracy: false`; no polling or
  additional location package. A temporary timeout/unavailability retains the
  subscription so a later valid fix can recover. Denial clears it.
- A fix requires valid geographic coordinates, finite nonnegative accuracy and
  a finite timestamp newer than the previous accepted timestamp. Fixes at least
  **30 seconds old**, or more than **5 seconds in the future**, are ignored.
  The future tolerance accommodates a small clock discrepancy, not extrapolation.
- A single timer marks the accepted fix stale after **30 seconds from its
  timestamp**. Paused, suspended, stale and temporarily unavailable positions
  are grey and labelled last known. No fresh origin means province-wide results.
  Denial removes the visitor marker entirely.
- The dot and filter use the actual accepted coordinates; accuracy is never
  reduced, interpolated or replaced with an invented radius. The accuracy halo
  uses the browser's actual meters, including broad uncertainty. The accessible
  label rounds uncertainty upward to whole meters. Distances are approximate
  straight-line distances, with an explicit accuracy caveat.
- A **5 m camera deadband** suppresses tiny recentering changes relative to the
  last camera-follow fix. It does not smooth/fabricate visitor coordinates or
  hide reported uncertainty. All camera changes are nonanimated, including for
  reduced-motion users. Boundary constraints remain in force.
- Outside-province coordinates remain actual coordinates. Their dot can be
  outside the bounded viewport; feedback explains coverage and shows the whole
  catalog. No substitute in-province visitor position is invented.
- Pause clears the watch/timer and suppresses old callbacks. Hidden documents
  suspend tracking; visible documents resume only an enabled session. A manual
  pause or denial is never undone by returning to the tab. Initially hidden
  discovery defers entry. `pagehide`/`pageshow` also handle back/forward caching;
  destruction clears the watch and rejects late results.
- Direct public pages and map links containing `place` never start automatic
  acquisition. Explicit Locate me opts in. The compact explanation paints before
  acquisition; the complete explanation and Pause/Resume remain in Settings.
- Only the latest fix is retained in transient browser state. No location
  persistence, movement history, analytics payload or TinGO server upload was
  introduced. Existing map-provider viewport disclosure is stated separately.

Thresholds are implementation policies covered by deterministic tests, not
claims about GPS accuracy or guaranteed browser update frequency. A stationary
browser may report no new fixes; last-known feedback is intentional in that case.
Technical references: [watch/clear lifecycle](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/watchPosition)
and [reported accuracy](https://developer.mozilla.org/en-US/docs/Web/API/GeolocationCoordinates/accuracy).

## Acceptance evidence

| Risk / accepted behavior | Evidence |
| --- | --- |
| One subscription; movement, camera deadband, pan/follow separation | Controller tests; simulated movement at 320x568, 360x800 and 1440x900 |
| Honest nearby origin, actual accuracy, no invented fallback dot | Radius/list/marker assertions; outside-province and unavailable cases |
| Selected result leaves radius; modal and focus survive | Retained marker, excluded counts, visible explanation, unchanged focus/camera/document assertions |
| Denial, temporary errors, invalid/old/duplicate fixes, stale recovery | Fake-clock unit tests and mocked browser scenarios |
| Pause, hidden/visible, page exit, destruction, late callbacks | Watch/clear counters, generation guards and lifecycle tests |
| Explicit link opt-in and unchanged sharing/history | Public-place and live-location browser suites |
| Privacy and bounded work | No coordinate storage/upload; loopback-only traffic assertions; one watch, timer, dot, halo and radius layer |
| Interaction capability and accessibility | Keyboard pan/Locate/Settings, Escape/focus retention, es/en labels, reduced motion and three viewport sizes |

Verification commands and results are recorded in the current session handoff.
Browser evidence is ignored under `.cache/live-location-review/`; all automation
uses mocked locations and disabled/mock tiles. Existing content, category,
context-card and province regression suites accompany the live-location checks.

The browser tests exposed an unbound browser timer (`TypeError: Illegal invocation`);
wrapping the default clock functions fixed it. New dictionary strings initially
lost accents through a shell pipeline; UTF-8 patches restored them and exact
browser-label checks passed. The stale test initially installed its mock clock
after timer creation; installing before the fix made expiration deterministic.

## Limits and review

Visual review covers dot/halo, last-known state, Settings and retained inspection
at the three specified sizes. Blue versus grey is reinforced by accessible
labels and status text. Unchanged result/status text is not rewritten on fixes,
avoiding repetitive live-region announcements. Automated interaction checks do
not establish WCAG conformity or screen-reader quality.

Real-device/Safari tracking, outdoor signal jitter, battery cost and assistive
technology remain unverified. ISO/IEC 25010:2023 informs functional suitability,
interaction capability, reliability, privacy, bounded rendering and module
separation; this is not certification or a production performance measurement.
Media rights, source licensing, production tiles and hosting remain deferred.
Rollback is a focused revert of this source/test/document increment; no data migration
or dependency change is involved.
