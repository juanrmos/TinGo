# Independent resource recovery — INC-25

Implemented locally, 2026-10-19. Starts from contacts commit `f4ebcb1` on
`develop`, after the owner's request to commit contacts and continue recovery.
The owner subsequently authorized commit and push on the same date. This review
ships with `feat(recovery): add independent resource retry and connectivity feedback`.
See [project progress](../../../docs/archive/project-progress.md) for prior commit references and the
ordered remaining work. This delivery does not close INC-30 or manual release gates.

## Scope and checkpoints

1. Add image failure feedback and explicit retry while retaining readable place
   text, contacts and directions. Handle already-failed initial images and abort
   listeners when the article is replaced.
2. Preserve map/loaded article when a detail request fails. Offer localized
   retry/cancel without forced navigation; suppress obsolete responses after
   retry, selection, locale, history or close changes.
3. Make catalog entry single-flight with bounded acquisition and explicit retry;
   expose offline/reconnection hints without treating connectivity as proof of
   server availability. Keep loaded content/context on connectivity changes.
4. Add bounded explicit basemap retry and per-visible-tile failure accounting so
   an old tile failure does not permanently poison later successful views.
5. Execute cold/warm catalog, image, detail, map and reconnection failure cases
   with local fixtures, plus existing card/contact/location regressions. No live
   provider traffic, new package, persistent cache or offline-download promise.

Primary modules: catalog loading/discovery composition, Leaflet adapter, detail
controller and image binding, bilingual dictionaries and recovery browser suite.
Acceptance: independent failures; usable loaded data; no false empty results;
retry without reload; preserved camera/selection/locale; latest response wins;
accessible feedback and controls at mobile/desktop sizes. Rollback is a focused
source/test revert; no migration, deployment or remote write is involved.

## Implemented behavior

- Catalog entry owns one acquisition at a time. Repeated retry actions and
  simultaneous online events do not duplicate acquisition or initialize another
  map. The list is built from the successfully returned catalog rather than
  retaining an older server-rendered list. Timeout/failure shows unavailable and
  retry, never an empty-nearby result. Successful retry retains the current locale
  and returns keyboard focus to the places summary when appropriate.
- Offline/online text is advisory. Offline events do not erase the map, loaded
  catalog, selection, article or contacts. An online event retries only a failed
  unusable initial catalog. It never automatically reloads a working session,
  retries a public tile provider or claims that all resources are healthy.
- An unsuccessful detail request keeps the map/camera/card and any loaded article.
  Retry/cancel appears in the inspected card or existing modal, without forcing
  document navigation. Returned identity/locale, title and required article controls
  are checked before replacing the content. Repeated same-target requests coalesce;
  selection, locale, history, cancellation and destruction invalidate older work.
  A dismissed failed history navigation restores the URL to the displayed context.
- Failed photos show explicit text and retry while the rest of the article stays
  readable. Retry uses the same source URL and normal HTTP caching. Stale article
  listeners/timers are disposed. Keyboard focus returns to the article heading if
  the successful retry would otherwise hide the focused button.
- Basemap errors track failed tile elements until load/unload instead of one
  permanent failure flag. Explicit retry redraws the current viewport only, keeps
  the same map/markers/camera and respects disabled tiles. No cache-busting,
  offline tiles, offscreen buffer or automatic retry loop is introduced.
- `RESOURCE_TIMEOUT_MS` is **15 seconds**, shared by catalog, details, photo and
  tile loading. It makes stalled resources retryable; it is not a latency SLA.
  Catalog/detail guards also reject stale completions from transports that ignore
  cancellation. A tile retry arms its own deadline because a still-loading Leaflet
  layer may not emit another loading event. Late native image callbacks are scoped
  to the current element/source; detached article callbacks cannot change a new view.

## Verification and evidence

The recovery browser suite covers cold catalog transport/HTTP/shape failures,
single-flight retries, a returned catalog of a different size, offline/online
signals, warm loaded content, photo failure/retry, detail transport/HTTP/fragment/
identity failures, locale preservation, cancellation, history failure/dismissal,
initial public content despite catalog failure, and stalled resources. Controlled
fetch promises deliberately ignore abort to verify that obsolete catalog/detail
results cannot replace newer context. Both mobile and desktop photo states are
covered; tile scenarios use a loopback-only SVG provider.

The focused recovery suite passed **23 scenarios**. Types, 57 unit tests,
dev/build-cache integration (including production build), isolated public-content
build, contacts, public-place, card, 18 live-location cases, province, Settings and
category regressions passed. Exact commands are in the latest session handoff. Browser
reports and inspected screenshots are ignored under `.cache/recovery-review/`.
The focused suite asserts zero external requests/page errors and one document per
scenario. Existing public/contact/card/location/province/category/Settings suites
provide regression evidence. Unit checks cover the existing domain contracts;
the new DOM/network interactions are tested at the browser layer.

The failure suite caught two layout defects: a floating detail warning blocked
Settings on mobile, and the selected card could cover basemap retry. Warnings now
stay inside the card/modal; card layout observes the bottom recovery controls and
reserves mobile height when basemap retry is visible. Keyboard/visible-state
checks were corrected to inspect disabled controls rather than fieldset semantics.
Pending-language tests stop interacting with background Settings once the requested
modal opens. The stalled mock-tile test releases the recovered transport too,
because browsers may coalesce image requests sharing a URL.

## Limits and next work

This retains loaded data in memory only. It does not implement cold offline
application startup, durable catalog caching, a service worker, downloaded maps,
background synchronization or publication freshness/version propagation. A fresh
working catalog is not re-fetched merely because a connection event fires.
Without JavaScript, public text and native image alt text remain readable; the
enhanced retry controls require script execution. Native network/provider behavior,
real-device connectivity, screen-reader review and tourist task validation remain
separate checks. Automated results do not certify WCAG/ISO compliance or guarantee
basemap availability. Full integrated acceptance (INC-30), content/media rights,
production provider/domain/hosting and later admin/persistence/PWA work remain open.

Technical references: [Leaflet GridLayer redraw/loading events](https://leafletjs.com/reference.html#gridlayer-redraw)
and [the advisory nature of navigator.onLine](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/onLine).
