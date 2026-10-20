# Project progress and continuation — 2026-10-19

## Container preparation checkpoint — 2026-10-20

Final [commit review](deployment/commit-review.md): exact 24-file candidate, empty
Git index and fresh passing regressions. Owner approval of commit/push is pending;
advancing this review does not accept deployment exceptions or authorize deployment.

Authorized local [security remediation](deployment/security-remediation.md) completed.
Runtime: no scanner findings. Deduplicated critical/high IDs: 115 before, 37 after,
including explicit supplemental scanning of esbuild's Go runtime. All functional,
container/browser and native image-service checks pass. See the
[116-row finding matrix](deployment/security-findings.csv) for applicability and
open exceptions. GO for commit review; NO-GO for private deployment until owner
risk acceptance and private-ingress verification. No staging, commit, push,
branch switch or infrastructure change; exceptions proposed through 2026-10-27.

Current preparation branch: `chore/dokploy-preparation`, based on `d94a0c9`.
Owner authorized container files, release-media safeguards and local tests only.
See [runbook](deployment/dokploy.md) and [executed checks](deployment/verification.md).
No commit, push, homelab deployment, tunnel/DNS or shared-service change performed.
Next requires review and separate approval for source delivery/private deployment;
production basemap, real HTTPS/GPS and operational recovery remain pending.

## Previous delivery checkpoint

Delivery branch: `develop`. On 2026-10-19 the owner authorized committing resource
recovery and pushing the pending increments to `origin/develop`:
`https://github.com/paultarazona/TinGO.git`. The recovery commit containing this
checkpoint is `feat(recovery): add independent resource retry and connectivity feedback`;
its parent is contacts commit `f4ebcb1`. Git history records the exact delivery
hashes. Deployment, merge and production release remain separate work.

## Completed and reviewed

| Delivery | State / reference |
| --- | --- |
| Shared public place pages, tourist content, local photos, sharing and modal over blurred map | `e0c09aa`; [modal review](place-modal-review.md) |
| Shushupe Hotel and Grand Hotel Villa Rosa with hotel-specific rooms, amenities, reference rates and contact | `6113fc6`; [hotel evidence and release limits](hotel-content-review.md) |
| Category SVGs, labels, All/Attractions/Hotels filters and synchronized selection | `6113fc6`; [category review](category-presentation-review.md) |
| Contextual mini card beside the marker, all actions, keyboard/focus and compact fallback | `4b712d4`; [context card review](context-place-card-review.md) |
| Compact top-left controls, progressive Settings, inline feedback and accessible gear | `d34720e`; [panel review](map-panel-review.md) |
| Live visitor dot/accuracy, visitor-based nearby results, camera-follow separation, pause and lifecycle | `db1cfbd`; [implementation review](live-location-review.md) |
| Public phone/WhatsApp catalog contract, map/detail actions, selectable numbers and clipboard fallback | INC-24, `f4ebcb1`; [contacts review](contacts-review.md) |
| Catalog/photo/detail/basemap retry, advisory connectivity and preserved context | INC-25, recovery commit containing this checkpoint; [recovery review](recovery-review.md) |

The real local catalog contains five records: three attractions and two hotels.
The category minimum is one published place. Hotel prices are references, not
live quotes: Villa Rosa's recorded snapshot starts at S/120; Shushupe displays
Ask for a rate. Spanish/English rendering, stable direct URLs and provider-free
browser review are implemented. Admin/backend functionality is not implemented.

## Current behavior versus next work

**Current:** live browser location, actual dot/accuracy halo, nearby filtering
from the visitor, camera-follow separation, pause/resume and visibility/exit
cleanup. Selected places survive movement outside the results with clear
feedback and accurate counts. No location history, persistence or TinGO upload.
Public detail/shared map entries do not automatically request location. Without
a fresh in-province fix, the province catalog remains available. The prior
one-shot/map-centre implementation and crosshair have been replaced.
See the [implementation policies and evidence](live-location-review.md).

## Verification completed

Recovery increment: types and 57 unit tests passed. The new recovery browser
suite passed 23 cold/warm/deadline/race scenarios without document reloads.
Contact, public-place, card, location (18), province (two viewports), Settings
(three sizes) and catalog/category (four) regressions passed. Dev/build-cache
integration with production build and the isolated private-data/content build
passed. Browser traffic stayed local with disabled/mock tiles and no page errors.

Contact increment: types, 57 unit tests, dev/build integration with production
build, isolated content build, contact checks at five viewport sizes, contextual
cards, public pages and 18 mocked live-location cases passed. Browser checks made
zero external requests and reported no page errors. See contacts-review.md.

Current live-location increment: 52 unit tests, types, 18 simulated live-location
browser scenarios, two province viewport scenarios, three Settings sizes, four
catalog/category scenarios, category presentation and contextual cards, and ten
no-JavaScript public pages plus mobile/desktop modal/history/share checks passed.
All browser traffic was loopback-only with disabled/mock tiles and no page errors.
The final dev/build-cache integration (including production build) and isolated
public-content build also passed. See the current session handoff for commands.
The following bullets record the preceding increment's evidence.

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

## Pending work and continuation order

INC-24 public contacts and INC-25 independent resource recovery are implemented
with a cold/warm failure and stale-response browser matrix.
Actual phone/WhatsApp handoff, native connectivity/provider behavior and the
integrated acceptance report (INC-30) remain pending. Public pages and sharing
are implemented locally; production canonical/domain/crawl checks remain pending.

| Priority / scope | Pending result | Completion evidence |
| --- | --- | --- |
| Next: INC-30 integrated acceptance | Consolidate discovery, location, contacts, details, sharing and recovery against the accepted requirements | Integrated acceptance report with requirement-to-test links and explicit manual gaps |
| Device and accessibility validation | Verify native phone/WhatsApp handoff, Safari, screen reader, real GPS lifecycle and battery behavior | Recorded device/browser/task results; mocked browser checks alone do not close these items |
| Before public release | Resolve photo rights, arrival/address accuracy, fresh hotel information, domain/canonical URLs, tile provider and hosting | Source/permission records, configured production environment and verified public pages |
| Later MVP implementation | Admin/authentication, catalog and photo management, persistent drafts/publications/revisions (FR-011/012/013), installable PWA foundation (FR-015) | Scoped implementation plans, delivered functionality and acceptance checks |

Later MVP implementation includes admin authentication and catalog/photo
management, persistent draft/publication/revision data (FR-011/012/013), and the
installable PWA foundation (FR-015). Full offline downloads, routing inside TinGO,
analytics and visitor accounts remain deferred, rather than first-increment gaps.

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
5. Review the recovery evidence, then prepare INC-30 integrated acceptance and
   resolve remaining manual/content/provider checks before broader MVP work.
   Remaining native-device/Safari, battery and screen-reader checks require
   separate validation. The owner authorized committing recovery and pushing the
   pending increments on 2026-10-19. Check `git status -sb` and remote history for
   delivery state; older no-push/uncommitted handoff entries are historical.
