# Session handoff — updated 2026-10-19

The 2026-10-18 session stopped at the owner's request; work resumed on 2026-10-19.
Resume from this file and AGENTS.md.
The owner prefers Spanish conversation; project source, documentation and commits remain English.

## Completed and merged

- `develop` and the last fetched `origin/develop`: `1bf962a` (PR #20).
- Provincial discovery and bounded viewport: `1a523a3`, merged in PR #20 (`1bf962a`).
  The boundary branch was pushed at the owner's request, then develop was fetched/fast-forwarded
  and feature/discovery-geolocation was created from it at the owner's request.
- First discovery map slice: checkpoints A/B/C; merged in PR #14 (`c77e7e8`).
  Full-screen Astro/Leaflet map, three unchanged owner-supplied markers, accessible list,
  selection card, encoded Google Maps directions, focus return, radius filtering and error states.
- Spanish/English interface: `dc82140`, merged in PR #15 (`eb1fefb`).
  Language changes preserve map context, radius and selection; denied preference storage works.
- Development/build cache fix: `6e45143`, merged in PR #16 (`727e751`).
  Astro/Vite caches are separated by command under ignored `.cache/`.
  Regression test checks the same live Leaflet dependency URL before and after a build.
- End-of-2026-10-18 checks passed: `npm.cmd run check`, `npm.cmd test` (19 tests),
  `npm.cmd run test:dev-build` (1 integration test, including a build), and `npm.cmd run build`.
  The owner also confirmed the manual dev/build/reload check passed.
- Retained stack: Node.js 24.15.0; Astro 5.16.6; TypeScript 5.9.3; Leaflet 1.9.4.
- INC-11 stopped after Step 2. Its closure/preflight commits remain on `feature/map-prototype`;
  do not merge or push that branch. No INC-11 live inspection, provider comparison or radius analysis.

## Latest owner decisions

- Follow-up 2026-10-19: the owner authorized proceeding with local boundary preparation
  and deferred the license investigation. Reuse terms remain unverified, not approved by inference.
  Discovery/catalog scope is Leoncio Prado only; the reference center must represent central
  Tingo Maria. The owner then approved all review points and authorized implementation.
  See [boundary review](boundary-review.md) for the implementation, provenance and verification.
- The owner explicitly approved `latitude: -9.29532`, `longitude: -75.99574` as the fallback center.
  This supersedes its earlier analysis-only status; it is now used in application code.
  Original attribution: GeoNames, reviewed 2026-10-18.
- The owner approved proceeding with the supplied Leoncio Prado polygon after point review.
  Provincial catalog constraints are implemented locally on feature/province-boundary.
  Subsequent owner revision removes the mask/outline and tile intersection filtering:
  background tiles fill the rectangular viewport with neighboring context visible.
  Latest owner zoom/UX revision: bound the entire viewport to the province's rectangular
  extent, remove polygon-center snapping, enforce viewport-dependent minimum zoom,
  centered zoom and solid dragging, and prevent intermediate pinch overshoot. Neighboring
  camera centers inside the frame are allowed. Resize recalculates limits in both directions.
  No whole-world download, prefetch or offscreen buffer. Net performance remains to be measured;
  simpler browser processing can trade off against additional neighboring tile requests.
  The subsequent owner radius decision is recorded below.
- Latest owner scope: maximum discovery is the whole approved province for now, superseding
  the 20 km ceiling. The owner-adjusted default is 15 km; the geometry-derived finite control ceiling is
  currently 174 km and selects all provincial places without a radius circle. All places
  uses the same mode. Smaller radii restore nearby filtering; map bounds are unchanged.
- Get directions now requests current-device-location navigation in Google Maps, with
  dir_action=navigate and no explicit origin. Never use the TinGO camera/fallback as origin.
  Google Maps handles its own permission/starting-point fallback. See
  [coverage/directions update](province-coverage-directions.md).

## Boundary source inspected read-only

- Owner-supplied directory: `%USERPROFILE%\Downloads\PROVINCIALES_LIMITES`.
  Original files remain unchanged and outside Git. Following approval, only the extracted
  Leoncio Prado Polygon was incorporated into src/data/leoncio-prado-boundary.json.
- Shapefile set: `PROVINCIAS.shp/.shx/.dbf/.prj`, plus `.CPG/.sbn/.sbx/.shp.xml`.
- `.prj`: geographic WGS84; `.CPG`: UTF-8.
- Matching DBF record: `OBJECTID=93`, `CODDEP=10`, `DEPARTAMEN=HUANUCO`,
  `CODPROV=06`, `PROVINCIA=LEONCIO PRADO`, `CAPITAL=TINGO MARIA`, `FUENTE=INEI`.
  In this file CODPROV is the two-character provincial component; do not assume a four-digit field.
- XML lineage mentions `LÍMTES REFERENCIALES\PERU_PROVINCIAS_2022` and processing on 2024-03-14.
  These are provenance clues, not verified geometry currency or a legal boundary certification.
- SHA-256 of `PROVINCIAS.shp`:
  `1D4522E15FAD1A2BFA27AFAF98BAD157077531ED7A18C1CF406F3A754157C015`.
- No license or reuse notice was included in the supplied folder.
- Candidate resource page: <https://www.datosabiertos.gob.pe/dataset/resource/ac9bc756-e41f-4c08-b4a3-a168a8874e98>.
  Search-index metadata describes referential boundaries at 1:100,000 and a 2025-06-24 upload timestamp.
  Direct access returned HTTP 403; upload date is not a verified geometry update date.
- Earlier IGN service metadata mixed 2018/2011 dates; detailed metadata requests failed.
  A MIDAGRI alternative timed out. Do not silently retry failed commands or assume reuse permission.

## Resume next

1. Current local increment: one-shot geolocation on feature/discovery-geolocation, authorized
   by the owner's instruction to continue the pending implementation order. See
   [scope](geolocation-plan.md) and [review/evidence](geolocation-review.md).
   Owner confirmed the behavior, approved the 15 km default, and requested commit/push.
   License/terms investigation remains deferred.
2. Dataset currency and publisher/terms verification remain pending; lineage is documented.
3. Current checks: type checking, 35 unit tests, build/cache integration, provider-free viewport
   regression and 21 mocked geolocation/coverage/directions UI scenarios passed. Rectangular zoom/drag/pinch/rotation
   behavior is preserved; no real visitor location or live tiles were used for automated checks.
4. Geolocation implements FR-002/D-10 for this discovery page: one-shot location, device/permission
   rules, session-only denial memory, neutral outside-region fallback to Tingo Maria, no location
   persistence/server transmission, and protection against late results. Real-device/Safari,
   screen-reader and future public-place-page/shared-link integration remain unverified.
5. D-01's current maximum scope is approved as the whole province; source terms/currency
   and future usability refinements remain pending. D-03/final production tile source is open.
   Public OSMF tiles are local-development-only. No hosting or production launch is authorized.
6. Proper place names and marker coordinates stay unchanged. The Honolulu heading/name difference
   remains pending owner confirmation. No invented places, arrivals, photos, contacts or results.

Next checkpoint: commit and push the approved geolocation, provincial maximum scope,
15 km default and current-location directions. Then execute
the proposed QR-004/005 performance evidence with separate 30/100/200 test datasets,
and expand category/content discovery (FR-009 / INC-18) when owner-supplied categories
are available. Public place pages and stable share URLs (FR-017/018, INC-14/26/27/28)
require their delivery/URL contract and complete real content first. Earlier task-table
dependencies describe the broader production plan, not completion of every task by this slice.

## Working constraints

- Use small local Conventional Commits and stop at agreed checkpoints for owner review.
- No push, merge or tag without explicit owner authorization; retained merged branches need not be deleted.
- Before requesting command approval, show the full script. If a command fails, report the exact error
  and stop for owner direction; do not silently retry. Expected Ctrl+C server termination is accepted.
- Ask before additional downloads or dependencies. No new package was added for i18n or the cache fix.
- Automated browser tests use `?tiles=off`; never request live tiles or automate live-provider pan/zoom.
- Private evidence and the original national dataset stay out of Git; the owner-approved
  extracted provincial geometry is included in this local implementation.
- Existing README/planning documents contain historical pre-implementation statements;
  do not mistake those for the later owner-authorized implementation state recorded here.
