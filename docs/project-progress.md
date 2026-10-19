# Project progress and continuation — 2026-10-19

Branch: `feature/discovery-public-links`. Upstream repository:
`https://github.com/paultarazona/TinGO.git`. This is local-development work; no
deployment, merge or production release is part of this session's authorization.

## Completed and reviewed

| Delivery | State / reference |
| --- | --- |
| Shared public place pages, tourist content, local photos, sharing and modal over blurred map | `e0c09aa`; [modal review](place-modal-review.md) |
| Shushupe Hotel and Grand Hotel Villa Rosa with hotel-specific rooms, amenities, reference rates and contact | `6113fc6`; [hotel evidence and release limits](hotel-content-review.md) |
| Category SVGs, labels, All/Attractions/Hotels filters and synchronized selection | `6113fc6`; [category review](category-presentation-review.md) |
| Contextual mini card beside the marker, all actions, keyboard/focus and compact fallback | `4b712d4`; [context card review](context-place-card-review.md) |
| Compact top-left controls, progressive Settings, inline feedback and accessible gear | `d34720e`; [panel review](map-panel-review.md) |

The real local catalog contains five records: three attractions and two hotels.
The category minimum is one published place. Hotel prices are references, not
live quotes: Villa Rosa's recorded snapshot starts at S/120; Shushupe displays
Ask for a rate. Spanish/English rendering, stable direct URLs and provider-free
browser review are implemented. Admin/backend functionality is not implemented.

## Current behavior versus next work

**Current:** one-shot browser location, no persistent location storage, nearby
filtering from the map centre, and a map-centre cross. Shared detail pages do not
automatically request location.

**Next approved direction, not implemented:** live visitor position, blue dot and
accuracy halo, nearby filtering from the visitor, camera-follow separation,
pause/resume and lifecycle handling. Read the
[complete live-location proposal](live-location-proposal.md) before editing.
The owner explicitly stopped implementation to continue in a fresh session.

## Verification completed

- Latest checkpoint: `npm.cmd run check`, `npm.cmd test` (49 passing unit tests)
  and `npm.cmd run build` passed after the final gear refinement.
- Panel at three viewport sizes, five-place mini-card scenarios, public
  modal/history/share/no-JavaScript checks, four category scenarios, category
  filters and two province viewport scenarios passed.
- 23 mocked geolocation cases passed, including paint-before-retry and cancelling
  a request before acquisition. Browser traffic was loopback-only with tiles off.
- Isolated public-content build (escaping, drafts/private-data exclusion), raw
  output review and dev/build cache integration passed during the panel change.
- Screenshots and HTML research snapshots are ignored under `.cache/`; they are
  workstation evidence, not files expected to arrive via Git.

## Pending beyond live location

- Obtain photo publication permission or replace the two hotel and two Civitatis
  waterfall images before public release. The cave image has recorded CC BY-SA
  provenance. Public website availability alone does not establish image rights.
- Verify arrival entrances and conflicting Villa Rosa address details; refresh
  room inventory, prices and source dates before using them as current content.
- Choose a public domain/subdomain when needed. Local review remains approved;
  `PUBLIC_SITE_URL` intentionally has no invented production value.
- Production tile provider, terms/costs, hosting, media/real-device performance
  and production capacity remain unverified and outside this local increment.
- Grow the real catalog; approximately 30 places is a target, not existing data.
  Administration, persistence, authentication and release workflows remain future
  scope; do not describe them as delivered.
- Validate tasks with representative tourists. Automated checks and ISO-informed
  criteria do not establish certification, WCAG conformity or measured UX gains.

## Resume

1. Read `AGENTS.md`, `docs/session-handoff.md` and the live-location proposal.
2. Check branch/status/log, then confirm the expected five-place catalog.
3. Start the local server only if port 4337 is not already serving the app:
   `npm.cmd run dev -- --host 127.0.0.1 --port 4337`.
4. Review with `http://127.0.0.1:4337/?tiles=off`; browser tests must keep external
   tile calls blocked. Never use a real user's GPS in automated fixtures.
5. Implement live location as a focused increment, replacing the superseded
   one-shot/map-centre behavior and its tests rather than retaining dead code.
