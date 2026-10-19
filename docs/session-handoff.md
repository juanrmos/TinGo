# Session handoff — updated 2026-10-19

The 2026-10-18 session stopped at the owner's request; work resumed on 2026-10-19.
Resume from this file and AGENTS.md.
The owner prefers Spanish conversation; project source, documentation and commits remain English.

## Completed and merged

- `develop` and the last fetched `origin/develop`: `727e751` (PR #16).
- First discovery map slice: checkpoints A/B/C; merged in PR #14 (`c77e7e8`).
  Full-screen Astro/Leaflet map, three unchanged owner-supplied markers, accessible list,
  selection card, encoded Google Maps directions, focus return, radius filtering and error states.
- Spanish/English interface: `dc82140`, merged in PR #15 (`eb1fefb`).
  Language changes preserve map context, radius and selection; denied preference storage works.
- Development/build cache fix: `6e45143`, merged in PR #16 (`727e751`).
  Astro/Vite caches are separated by command under ignored `.cache/`.
  Regression test checks the same live Leaflet dependency URL before and after a build.
- Last executed checks passed: `npm.cmd run check`, `npm.cmd test` (19 tests),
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
  Final Rmax remains undecided.
- Radius remains 1 km by default, with a single provisional 20 km maximum: not decided, D-01.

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

1. Owner manual review of the provincial implementation and bounded zoom is complete;
   the owner approved the result and requested a local commit on 2026-10-19.
   License/terms investigation remains deferred. No push or merge is authorized.
2. Dataset currency and publisher/terms verification remain pending; lineage is documented.
3. Current local checks: type checking, 22 unit tests, build and provider-free browser checks
   passed on mobile and desktop. Boundary closure, non-adjacent self-intersections, zero-length
   edges and center/sample inclusion were checked. Browser checks confirm continuous rectangular
   background coverage, visible neighbors and rectangular viewport containment, including
   zoom at all four corners, intermediate drag/pinch frames and rotation. No simplification.
4. Agree the geolocation implementation scope and unresolved outside-region behavior before coding.
   FR-002/D-10 requires one-shot location, device/permission rules, session-only denial memory,
   no visitor-coordinate persistence or transmission to TinGO, and protection against late results.
5. D-01 is only partly resolved; D-03/final production tile source remains open.
   Public OSMF tiles are local-development-only. No hosting or production launch is authorized.
6. Proper place names and marker coordinates stay unchanged. The Honolulu heading/name difference
   remains pending owner confirmation. No invented places, arrivals, photos, contacts or results.

Recommended next scoped increment: FR-002 / INC-16 geolocation, based on the implemented
locale and geography foundation. Confirm its exact implementation scope before starting;
this handoff does not authorize it. Then resolve final Rmax/control steps (D-01), execute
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
