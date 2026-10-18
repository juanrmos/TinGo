# First-increment implementation plan

Status: **Proposed**. Prepared: 2026-10-18. This is a plan, not authorization to create application code, install dependencies, run a prototype/benchmark, deploy or access the homelab. No feature branch below has been created. Estimates and deadlines are not invented.

## Scope and authoritative references

Anonymous read-only fixture discovery on mobile and desktop: FR-001 through FR-010, FR-014, FR-016, FR-017 and FR-018. The indexable public page remains readable without JavaScript/map execution (confirmed D-07). The approved language exception A-10 covers product UI/sample content in es/en; engineering artifacts remain English. The actual AGENTS.md file is untouched.

Excluded: FR-011 through FR-013 admin/auth/database work, FR-015 PWA installation, hosting/production publication, full offline downloads, analytics, payments and future accounts. A local prototype server needed to view or inspect pages is a later explicitly authorized development tool, not approval to deploy a public host. About 30 real places is a launch target, not a cap or quality gate; fewer complete verified places can launch; no artificial record cap.

Sources of truth: [requirements and ACs](requirements.md), [UX and tasks 1-5/7/8](ux.md), [domain invariants](domain-model.md), [quality/risk targets](quality-and-risks.md), [content template](content.md), [stack ADR](adr/ADR-012-stack.md), [map ADRs](adr/ADR-001-002-map.md) and [architecture candidate index](architecture.md#adr-candidates).

## Dependencies and approval boundaries

All ADRs remain **Proposed**. The owner must explicitly approve the relevant ADRs and separately authorize implementation before any executable task. Researching primary sources and reviewing documents do not authorize a technical spike.

| Gate | Required decision / evidence | Tasks blocked until resolved | Planned verification of gate |
| --- | --- | --- | --- |
| Stack | ADR-012, with owner operating-skill/resource input; no assumed framework expertise | INC-03 through INC-10 executable work | Written acceptance, alternative matrix and owner runbook walkthrough plan; no host access needed |
| Delivery | ADR-011 URL, locale canonical/redirect, public status/crawl and pre-render versus on-demand contract | INC-03 public page structure, INC-04 locale entry, INC-08 links/pages, and integrated done | Written URL/response contract reviewed against FR-017/018 and QR-015 |
| Map | D-03 and separately accepted ADR-001/002; compliant candidate, rural evidence and no paid dependency | INC-06 live provider integration, INC-09 provider comparisons and integrated done | Reviewed policy/cost/coverage worksheet; candidate evaluation can be a separately approved limited prototype before final D-03 selection |
| Geography | D-01 and ADR-005 implementation details; source, fallback center, Rmax, steps and pan limits remain open | Final INC-05 bounds/filter behavior and INC-06 map bounds; real geography claims in INC-09 | Owner-reviewed source/date/rights and real/synthetic radius-count tables; no guessed Rmax |
| Content | D-05 owner-supplied 3-5 real places, categories, translations and rights/verified arrivals | Real-content INC-02 through INC-09 acceptance; structural edge-case tests cannot replace supplied content | Field/permission review; arrival-point Google Maps tests from R-11; no invented places |
| i18n and local state | ADR-008 plus needed portions of ADR-004 (optional locale preference) and ADR-003 (HTTP-cache boundary only) | INC-04 final locale/persistence behavior and INC-07 freshness/recovery details | Explicit supported-locale/fallback/precedence and denied-storage specification; no service-worker/catalog persistence |
| Implementation authorization | Explicit written scope authorization after prerequisites; quality numeric targets still proposed for review | All executable tasks INC-02 through INC-10, including code-writing spikes and fixture generation | Scope-specific written authorization, proposed budgets/matrix reviewed; approving this document alone is insufficient |

ADR-006/007 production admin/persistence and ADR-009 hosting are later increments. The load/filter reversal evidence informs ADR-007 without implementing persistence now. D-06 stays deferred; D-08 stale-data marking and D-09 contact privacy remain open outside scope; D-10 location and D-11 exclusions retain their existing meanings.

## Ordered tasks, outputs and verification

All tasks are proposed. Branch names describe later GitFlow feature branches from then-current develop; use no release/hotfix branch for this increment. They are suggestions, not branches to create now.

| Task | Proposed branch and output | Depends on / requirement IDs | Planned verification / completion evidence |
| --- | --- | --- | --- |
| INC-01 Review gates and freeze approved contracts | feature/discovery-contracts: accepted decision references and scoped authorization checklist, not code in this documentation task | Owner ADR-012/001/002/005/008/011 reviews, needed ADR-003/004 portions; D-01/03/05 and D-04 prototype target review | Every gate above has written disposition; unresolved entries stay visibly blocked, not silently assumed |
| INC-02 Prepare read-only real fixture and isolated test inputs | feature/discovery-fixtures: validated owner sample; clearly separate test-only edge-case inputs and later 30/100/200 load datasets | INC-01 and D-05; FR-001/004/006/007/008/009/010/018; INV-01/02/04/13/14/15 | Complete public fields, rights kept private, arrival points verified, no mutation endpoint, unpublished/private data absent from generated public content; explicit test-data separation checks |
| INC-03 Establish public-page/discovery module boundaries | feature/public-place-foundation: readable local pages and anonymous discovery shell | INC-01/02; ADR-012/011; FR-001/018, QR-001 to QR-003 | No-JavaScript core name/category/available description/basic information; no login/install gate or admin data; module dependency review; setup instructions and map-script-failure reading |
| INC-04 Add localization and entry-location controller | feature/discovery-locale-location: JSON UI dictionaries, content fallback and one-shot browser location | INC-03; ADR-008/005/004, D-10 with confirmed discovery-only request timing; FR-002/010, FR-017 locale dependency | 767/768 CSS px coarse/fine pointer matrix; tablets/touch laptops explicit only; prompt/granted/denied/unknown/missing Permissions API; explanation-before-request; session-only denial; no location-related storage/server transmission; dictionary parity and denied locale storage |
| INC-05 Add nearby and category discovery rules | feature/discovery-filtering: map-center geodesic radius and published category-grid counts | INC-02/04; D-01/ADR-005; FR-003/004/009, INV-05/15 | Radius defaults to confirmed 1 km; finite/invalid/exact boundary cases; configured category threshold cases; sparse/zero recovery and unchanged All places; use independent adapter/test inputs, no provider dependence |
| INC-06 Integrate map adapter and selected-place UI | feature/discovery-map-panel: approved renderer/source, markers, mobile card and desktop floating panel | INC-03/05; accepted ADR-001/002, D-03 and D-01 bounds; FR-005/006/016, QR-001/006/014 | Endpoint replacement without catalog-rule edits; overlapping markers reachable through list/zoom mechanism; 1023/1024 boundary, 1440 x 900 focus order/return; image failure, long names and missing contacts; attribution always visible |
| INC-07 Add directions/contact and independent failure recovery | feature/discovery-contact-recovery: external actions, visible desktop phone text, retry states | INC-04/06; FR-007/008/014/016, INV-14, QR-008/009/014 | Correct encoded verified destination with no invented origin; invalid/absent/multiple ordered contacts including ties; copy/select without tel handler; WhatsApp unavailable, cold/warm catalog/tile/image loss and reconnect; latest-response race checks |
| INC-08 Complete stable links and indexable public pages | feature/discovery-public-links: locale canonical URLs, direct entry and share/copy | INC-03/04/06/07; accepted ADR-011/008; FR-017/018, QR-015 | Raw response and no-JavaScript reading, canonical/locale/crawl validation, unknown/unpublished recovery with no private metadata; entry/reload/history/slug redirects and simulated host change; clipboard/share denial/cancel fallback |
| INC-09 Run authorized rural and scalability evaluation | feature/discovery-verification: separate real sample report, provider policy review and 30/100/200 load results | INC-02 through INC-08; map MP-01 through MP-07; QR-004/005/011/012; D-01/03 evidence | Record every size independently and every real sample limitation; run provider-free synthetic load checks; ordinary human-only live provider inspection; radius-count source table and proposed reversal trigger, not an invented threshold |
| INC-10 Review integrated behavior and hand off evidence | feature/discovery-review: trace report, fixes within scope and next-iteration recommendations | INC-01 through INC-09; every scoped AC, QR-001 to QR-009 as applicable, QR-011/012/014/015 | Execute UX tasks 1-5/7/8; record browser/device availability, accessibility and cost limitations; owner reviews unresolved failures and budgets; no claim that later admin/backups/install work is complete |

## Critical race, boundary and recovery cases

| Case | Task / requirement | Planned verification and expected behavior |
| --- | --- | --- |
| Location resolves after manual pan or shared-place selection | INC-04/06/08, AC-002/004/017 | Delay response, move/select first, then resolve in/out of region; older location cannot replace newer explicit context; no automatic denial re-prompt |
| Old catalog/selection response arrives after newer request, retry or locale change | INC-05/07/08, AC-004/010/014/017 | Reorder controllable test responses; latest browsing selection/data/locale wins; failure is not zero nearby results; cancel/retry does not erase usable content |
| Repeated entry actions, resize/pointer changes and denied/unknown permission | INC-04, AC-002 | One request per approved entry/Locate action; zero requests on a public place page before entering interactive discovery; no automatic request after session denial; confirmed unknown-state fallback uses explicit button. Resize re-request suppression remains a proposed ADR-005 detail for owner review |
| Radius values and distance boundary | INC-05, AC-003/004 | Reject zero/negative/nonnumeric/nonfinite/above Rmax; accept exact configured Rmax. Independently known distance at <= radius is included; beyond excluded. Default 1 km and map-center anchor preserved |
| Category threshold and lifecycle | INC-02/05, AC-009, INV-15 | With configurable m (proposed default 3), below m hidden, exactly m shown, above m shown; test alternate configuration, published-only catalog-wide count, radius independence, all-hidden recovery and count changes. Grid hiding never unpublishes a place or changes All places/direct links |
| Sparse nearby versus data failure | INC-05/07, AC-004/009/014 | Few/zero with usable catalog gives neutral count and Widen radius/All places; at Rmax explain widening limit and retain All places; no catalog gives unavailable/retry instead |
| Responsive selection/contact | INC-06/07, AC-006/008/016 | Long names/image failure, ordered duplicate-type contacts, 1023/1024 widths, focus/hover equivalence, close focus return, copyable desktop phones and absent external handlers |
| Public link/content/locale | INC-04/08, AC-010/017/018 | Supported browser language/Spanish fallback, remembered choice if usable, proposed explicit-link precedence subject to ADR-008; both locale canonical URLs, no-JavaScript core, unknown/withdrawn test cases, share cancellation and host migration |

Unknown/unpublished scenarios and invalid/threshold/race inputs are isolated behavior tests, not fabricated real public listings and not an expansion of the synthetic load dataset's permitted uses.

Owner clarification confirmed 2026-10-18: public place pages reached from search/shared links make no location request. The explained mobile one-shot request runs only when entering interactive discovery, governed by D-10 pointer/viewport/permission rules. INC-04/08 must verify zero public-page geolocation calls and preserve the selected place when discovery opens and location later resolves. This clarifies entry scope; it does not accept an ADR or authorize implementation.

## Numeric threshold register and execution conditions

All quality thresholds here remain **proposed** acceptance targets; none was measured. Confirmed 1 km default, $0 subscription ceiling and D-10 device rule are product constraints, not benchmark results.

| Threshold / fixture | Verification entry | How to report |
| --- | --- | --- |
| QR-004: <=4 seconds in at least 4/5 cold TinGO-asset runs at each size | INC-09 and map MP-01 | 360 x 800, 1.6 Mbps down/750 kbps up, 150 ms latency, 4x CPU slowdown; separate catalog/controls/marker and basemap-ready timing |
| QR-005: <=200 ms in at least 4/5 loaded-catalog interactions per size | INC-09 and MP-02 | 30, 100, 200 independent tables; raw/transferred bytes, parse/filter/render and memory observations, no cross-size average pass |
| QR-006: WCAG 2.2 AA target, proposed 44 x 44 CSS px primary targets and 200% zoom | INC-06/10 and MP-04 | Automated plus manual keyboard/screen-reader/contrast/focus checks on TinGO-owned controls; document third-party limitations |
| QR-007: at least 4/5 participants find a place/directions within 60 seconds, plus desktop planner task | INC-10 and UX tasks 1-5/7/8 | Record completion/errors/time and separate remote-planner observations; small sample, no population claim |
| QR-011/014 fixture matrix | INC-06/09/10 and MP-04 | 320/360 mobile, 768 tablet, 1440 x 900 desktop; 1023/1024 boundary; proposed desktop 20 Mbps down/5 Mbps up, 40 ms latency. Record actual browser/OS versions and missing real devices |
| Category minimum m, proposed default 3, not hardcoded | INC-05 and category case above | Boundary evidence and alternate configuration; no catalog quantity or category-mix launch gate |
| Confirmed $0 subscription ceiling and proposed zero prohibited prefetch behavior | INC-09 and MP-05 | Provider/traffic worksheet and observed request/header/cache/attribution review; no paid service activation |

Use [MP-01 through MP-07](adr/ADR-001-002-map.md#rural-prototype-and-acceptance-evidence-plan) and the existing [synthetic evidence plan](quality-and-risks.md#proposed-synthetic-measurement-and-radius-count-evidence-plan) without creating new acceptance values for Rmax, geographic accuracy, payload ceilings or maximum catalog size.

## Load-fixture handling and reversal

Only document the datasets now. After explicit written implementation approval, generate 30/100/200 records in a separate test-only input path, conspicuously labeled synthetic, never publishable and excluded from normal public page/fixture generation. Use rights-cleared artificial images/assets and identifiers that cannot be mistaken for the D-05 catalog. Verify the boundary by inspecting the public fixture/page manifest: no synthetic records/assets or private permission evidence. A fixture-inclusion mistake blocks review.

Use synthetic loads only for QR-004/005 and the expressly permitted D-01 radius-count sensitivity analysis. Live coverage and user-facing functional journeys use owner real content; small isolated behavior-test inputs supply invalid/boundary/race conditions without masquerading as publishable content. Do not invent extra public places to reach a category minimum or launch target.

Keep synthetic workload shape and environment comparable; report cold/loaded samples at each size, total bytes and map/provider timing separately. Use provider-free map assets for repeatable load tests; live public providers receive ordinary policy-compliant human viewing with cache preserved. No scraping, broad automated panning, tile archives or prefetch.

Proposed reversal method: identify repeatable budget failure, isolate catalog versus renderer/provider causes, compare the smallest failing measured size/payload with the last passing case, and propose an owner-reviewed operating margin. Passing all sizes does not establish unlimited capacity. Reopen ADR-005/007 before choosing server filtering/spatial queries; do not invent a threshold or implement a database in response within this increment.

## Definition of done and handoff

Proposed done requires: every scoped AC-001 through AC-010, AC-014 and AC-016 through AC-018 has an executed result and reviewed failure/limitation disposition; INC-01 gates are satisfied; readable es/en pages, stable links and anonymous map/list/card journeys work for both F-13 contexts; location/privacy/race and configurable category threshold cases pass; real rural arrival/coverage evidence is documented; 30/100/200 results are reported individually; relevant quality proposals have measured/reviewed outcomes rather than implied acceptance.

Include module/provider replacement review, local setup/fixture instructions, actual browser/device/accessibility evidence and cost/policy review. QR-009 checks are limited to public-data isolation, destination/input handling and no secrets/location persistence; admin authentication/upload checks are later. QR-010 live publication propagation and QR-013 production backup/restore are later work. No installation, admin, database, production host or uptime promise is implied.

Handoff is an owner review of evidence, remaining D-01/03/05/ADR dispositions and next-iteration candidates (prices, guides, transport, rentals; D-11/R-18). No automatic production release, tag, deployment or merge follows done. Feature branches are proposed only; implementation remains unauthorized until explicit written owner approval.
