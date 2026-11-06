# Leoncio Prado boundary review

## Confirmed scope — 2026-10-19

The owner authorized local extraction and review of the supplied provincial boundary,
deferred license investigation, and confirmed that discovery is restricted to Leoncio Prado.
The owner subsequently approved the four reference points and authorized implementation
using the supplied provincial contour and central Tingo Maria reference (-9.29532, -75.99574).
The implementation is local on feature/province-boundary; no deployment or external data upload.
In a subsequent revision, the owner requested a continuous rectangular map background,
allowing nearby neighboring territory instead of the visual polygon cutout. The mask,
outline and per-tile polygon filtering were removed. A further owner revision requests a hard
rectangular navigation frame and bounded zoom in every direction, without post-zoom snapping.
Catalog membership stays polygon-based; navigation uses the province's bounding rectangle.

## Local extraction

Source: the owner-supplied PROVINCIAS shapefile recorded in the [session handoff archive](../../../docs/archive/session-handoff-2026-10-18-to-27.md#boundary-source-inspected-read-only).
Exactly one DBF record matched PROVINCIA=LEONCIO PRADO and CODDEP=10:
OBJECTID=93, CODPROV=06, DEPARTAMEN=HUANUCO, CAPITAL=TINGO MARIA, FUENTE=INEI.

The extracted polygon has one closed ring with 5,967 vertices. The application geometry is
236,611 bytes (about 231 KiB), or 89,781 bytes with gzip when measured independently.
All source vertices and their precision are retained; no simplification was performed.
Coordinate ranges, closure, zero-length segments and non-adjacent edge intersections were
checked locally: no zero-length segments or self-intersections were found. The approved
center and all three original sample markers are inside the polygon. These geometric checks
do not establish legal accuracy or currency of the supplied referential boundary.

Only the extracted Polygon geometry is included at src/data/leoncio-prado-boundary.json.
The national shapefile, extraction/validation scripts and private evidence remain outside Git.
No dependency was installed and the original files were not modified.
SHA-256 of application geometry (including final newline):
`ce15177650e8e062164e90e120d4c7c83c5ec1b9007229e6458b539e1ab2e53a`.
The source shapefile SHA-256 and lineage are recorded in the [session handoff archive](../../../docs/archive/session-handoff-2026-10-18-to-27.md#boundary-source-inspected-read-only).

Actual boundary vertices, rounded to six decimal places; order is latitude, longitude:

| Extreme | Latitude | Longitude |
| --- | --- | --- |
| North | -8.305107 | -75.999951 |
| South | -9.617508 | -75.721252 |
| East | -9.419337 | -75.627717 |
| West | -9.171812 | -76.480429 |

These are four vertices of an irregular boundary, not corners of a rectangle and not
a complete polygon. Visual inspection in Google Maps provides a plausibility check,
not an authoritative validation of provincial limits.

## D-01 behavior and acceptance review

- Only the provincial geometry is shipped to the application, with original precision.
- Static and client-loaded catalogs filter exterior points, including in All places mode.
  Points on polygon edges or vertices are included. Invalid coordinates are rejected.
- The map loads visible background tiles, not an entire world map. A provincial polygon
  does not itself restrict navigation or tile requests.
- The province's exact bounding rectangle constrains the entire viewport in every direction.
  The padded navigation rectangle and post-movement return to the last polygon center were
  removed. Neighboring background territory inside the rectangular frame is allowed.
- Minimum zoom is calculated from projected rectangular extent and viewport dimensions so
  the visible viewport fits inside the frame. It recalculates in either direction on resize,
  followed by immediate non-animated containment. Initial city zoom is 14; maximum is 19.
- Wheel, double-click and pinch zoom use the view center. Solid drag bounds and disabled
  inertia prevent drag overshoot. During a pinch, a temporary center-specific minimum
  prevents intermediate frames from crossing the rectangle; release/cancel restores the
  viewport minimum. This avoids Leaflet's native post-pinch boundary correction.
- Standard Leaflet tiles fill the entire rectangular viewport, including neighboring context.
  No polygon mask, outline or per-tile geometry processing remains. Background requests are
  limited to the current viewport/zoom, with no world wrapping or offscreen tile buffer.
  Neighbors are background context, not added catalog listings. Camera centers can occupy
  neighboring territory inside the frame as long as the entire viewport stays in bounds.
- Removing mask rendering and tile intersections reduces browser work, but additional visible
  neighboring tiles can increase network transfer. Net performance is not yet benchmarked;
  QR-004/005 time/resource/capacity evaluation remains pending.
- The approved center and owner-adjusted 15 km default are used. A subsequent owner decision replaces the
  provisional 20 km ceiling with [whole-province maximum discovery](../../../docs/03-design/frontend/location/province-coverage-directions.md).
- License, publisher and currency remain unverified. Deferral is not evidence of reuse terms.

## Verification

- `npm.cmd run check`: passed.
- `npm.cmd test`: 22 tests passed, including all source vertices, edge inclusion, concavity,
  invalid points and catalog exclusion. The two obsolete tile-clipping tests were removed
  with their production intersection logic; viewport coverage is checked in the browser.
- `npm.cmd run build`: passed. Client JavaScript: 405.18 kB, 141.13 kB gzip as reported by Vite;
  these are build sizes, not a measured production-network performance result.
- `npm.cmd run test:dev-build`: passed (one integration test, including another build),
  preserving the running development server's exact Leaflet dependency URL.
- Provider-free Chromium smoke checks passed at 360 x 800 and 1440 x 900. Verified initial
  center/zoom, bounded navigation, list/card/language preservation,
  absence of polygon masking, visible neighboring tiles and full rectangular coverage
  sampled at 25 viewport positions, using local generated image responses. There were
  26 mobile and 70 desktop mock image requests, zero external requests and zero browser
  page errors. These are smoke-test request counts, not a production-network benchmark.
  Screenshots/results remain in ignored .cache/.
- Zoom regression checks cover all four frame corners, one settled movement per zoom step,
  wheel zoom, repeated zoom-out at minimum, disabled zoom-out control, intermediate drag
  positions in all four directions and viewport rotation/resizing. Chromium touch-input
  tests verify intermediate pinch frames at a corner, restored minimum after release, and
  usable pinch zoom-out in the interior. Pixel checks allow up to two pixels for combined
  Leaflet center-limit/pixel-origin rounding; this is not a legal boundary tolerance.

To repeat browser checks, use an installed Python Playwright/Chromium environment, start
`node scripts/astro.mjs dev --host 127.0.0.1 --port 4337`, then run
`python tests/province-browser.py --origin http://127.0.0.1:4337`.
The script uses `?tiles=off`, blocks external requests, and substitutes loopback-only
generated tile images. It must never exercise a live tile provider.
