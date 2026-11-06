# Provincial discovery implementation

Owner authorization: 2026-10-19, after visual approval of the four extracted extrema
and the proposed Tingo Maria center. License investigation is explicitly deferred.
Subsequent owner revision: show a continuous rectangular background with neighboring
territory visible, removing the polygon mask and per-tile polygon filtering.
Latest owner revision: constrain the entire viewport and zoom to the province's rectangular
extent in all directions, replacing the post-movement polygon snap that caused jumps.
Subsequent scope supersedes the original 20 km ceiling with the owner's
[whole-province maximum](../../../docs/03-design/frontend/location/province-coverage-directions.md).

## Scope and approach

1. Validate the extracted single ring for closure, coordinate ranges, zero-length edges,
   self-intersections and inclusion of the three unchanged sample markers and approved center.
   Retain the full precision boundary without simplification or new dependencies.
2. Use the provincial polygon for boundary-inclusive catalog filtering and its bounding
   rectangle for viewport constraints. Filter the static catalog and the
   client-loaded catalog so All places and failure recovery remain provincial.
3. Initialize at latitude -9.29532, longitude -75.99574. Use zoom 14 for the initial
   city view; derive the minimum zoom from the projected rectangle and viewport so the
   entire viewport fits within the frame, recalculating after resize. Keep the existing
   provider maximum, disable world wrapping and inertia, and enforce solid rectangular
   bounds without a later polygon-center reset. Center wheel/double-click/pinch zoom and
   limit centered pinch zoom-out to available room during the gesture. The polygon defines
   catalog membership; neighboring camera centers within the rectangle are allowed.
4. Use standard Leaflet tiles to fill the rectangular viewport, allowing neighboring
   background context. Remove polygon masking, outline rendering and per-tile intersection
   processing. Retain no world wrapping, no offscreen tile buffer, no prefetch, bulk download
   or live-provider automation. This trades less browser processing for some extra visible
   neighboring tiles; net performance improvement is not assumed without measurements.
5. Verify polygon boundaries and exterior points inside the bounding box, catalog filtering,
   initial center, full viewport containment, all frame corners, intermediate drag/pinch
   frames, minimum zoom, screen rotation, background coverage and visible neighbors.
   Run type checks, unit tests, build and provider-free browser smoke checks on mobile
   and desktop. Record actual results and remaining limitations.

## Constraints

No geolocation request, new dependency, production tile provider, final Rmax, publication,
push or merge in this change. The radius defaults to the owner-adjusted 15 km; the later maximum-scope
decision is linked above. Tile controls remain local-development-only. Existing language, selection,
directions and accessible-list behavior must remain usable. Revert this isolated change
to restore the earlier unrestricted local map; no database migration is involved.
