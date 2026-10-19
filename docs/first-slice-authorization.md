# First discovery map slice authorization
Status: **Granted**
Owner: Paul Tarazona
Date: 2026-10-18
Authority: owner's explicit written change of direction; this supersedes earlier implementation restrictions only for this slice.
Scope: INC-12 to INC-30 only as needed for FR-001/003/004/005/006/007/014 (basic) and FR-016 (desktop floating card).
Stack: Astro + TypeScript per accepted ADR-012; Leaflet 1.9.4 behind a small replaceable adapter and tile-source configuration (QR-001).
Public OSMF raster tile servers are permitted for local development only; settle a production tile source before launch.
Fixture: only the three places and unchanged owner-verified marker coordinates from prototypes/inc-11/input-manifest.json on feature/map-prototype.
Do not invent places, arrival points, photos, contacts, coordinates, or results.
UI: full-screen map; floating selected-place card with name, Get directions, and close returning focus.
Directions: properly encoded Google Maps URL to marker coordinates, no invented origin; marker destination is not a verified entrance.
Radius: 1 km default; one provisional maximum configuration constant marked "not decided, D-01", proposed with reasoning in the plan.
Provide a list reachable without dragging, All places, and neutral distinct no-radius-results versus tile/catalog/network error states.
Support 360 x 800 mobile and 1440 x 900 desktop, keyboard operation, and visible attribution; desktop card is a floating panel.
Allowed dependencies: astro, typescript, leaflet 1.9.4 and only their strict requirements, exact versions at least 14 days old, committed lockfile.
npm install is authorized for that dependency set; ask before adding anything else.
Tiles: visible attribution, normal HTTP caching, no prefetch, bulk requests, cache bypass, automated pan/zoom, scraping, or exports.
Owner opens the map manually; all automated tests are provider-free. No agent live tile requests.
Excluded: es/en switching, categories modal, indexable pages/share links, admin, database, hosting/deployment, homelab, PWA, analytics, photos, contacts.
No final provider, Rmax, fallback center, or boundary is selected; D-01 and D-03 remain open.
Git: feature/discovery-map-slice from up-to-date develop; small local Conventional Commits, no push/merge/tag until owner instruction.
Checkpoint A: runnable full-screen Astro/Leaflet map, three markers, attribution, source config and adapter; commit then wait for next.
Checkpoint B: card, encoded directions, list, keyboard/focus; commit then wait for next.
Checkpoint C: radius/default/provisional maximum, All places, sparse/error states, desktop panel and provider-free distance/boundary/URL/selection tests; commit then wait for next.
