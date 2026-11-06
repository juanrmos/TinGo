# TinGO requirements baseline — draft 0.4

Current verification, 2026-10-25: use the [application readiness matrix](../05-delivery/application-readiness.md)
for requirement precedence, implemented behavior, executable tests and remaining
functional/manual gates. The owner-approved [separate public and account pages](../03-design/identity/access-pages.md)
supersede the older common blurred-map login below. Dated design-only statements
are historical context, not the current implementation verdict.

## Landing/dashboard/price-report scope — 2026-10-21

The [latest owner answers](landing-dashboard-alerts.md) add common
entry, administrator aggregate usage dashboard, mobile operator catalog/media
management, owner-submitted price-status alerts and metadata-only audit for removed
payloads. These supersede earlier analytics deferral, absolute read-only-owner
and full historical-payload retention statements. SQL/contract extensions and
implementation remain pending; the existing 51 SQL cases cover the earlier schema.

## Current access and publication decisions — 2026-10-21

The [confirmed owner decisions and delegated policies](owner-decisions.md)
supersede conflicting historical scope below: database bootstrap/admin account
provisioning, operator-proposed relationships with administrator approval, one
owner per business and several businesses per owner, required room/menu/admission
content, PEN/USD, and selected session/media/location controls. Business owners
cannot edit catalog content directly; the later extension adds scoped price-status
reports. Administrators have full application authority, self-approval
and versioned/audited draft editing; integrity and submitted-version checks remain.
This updates design, not running application behavior or real accounts.

2026-10-21 access scope addition: the owner requests an initial blurred map with
a right-side email/password login modal and a left-side `Descubre` action that
reveals the existing anonymous discovery experience. Administrator, operator and
business-owner roles now enter scope, superseding the earlier operator/provider
account deferral in the actor table, F-08 and Deferred section below. The owner
clarified that the administrator has absolute control; the operator can add,
delete and modify catalog content, including places, restaurants, categories
and prices. Business owners have consultation access. This supersedes the
earlier attribution of absolute control to the operator. The owner subsequently
specified that business owners see the public page TinGO displays for their
business, and selected PostgreSQL. Subsequent decisions define account provisioning
and role destinations in the linked current scope. Architecture, normalized schema and integration are
documented in the [data platform proposal](../03-design/data-platform/README.md).
Price management enters scope without deciding additional public price display. See
[confirmed scope, flows and open decisions](access-entry-requirements.md).
This entry qualifies FR-001 without making authentication a requirement for
public discovery. No implementation is delivered by this requirements revision.

2026-10-21 approval decision: operator changes require administrator approval
before publication. Keep the previous approved content public while changes are
pending. See [review/versioning implications](../03-design/data-platform/approval-workflow.md).
Bulk migration is deferred until the revised model and migration are ready.

2026-10-19 FR-009 revision: the owner approved category SVG markers, localized
names, visible All/Attractions/Hotels map filters and synchronized selection.
The configurable category minimum is now 1 published place, superseding default
3 below. Catalog discovery remains radius-independent; map category filters
compose with radius. See [current acceptance criteria](../03-design/frontend/discovery/category-presentation-review.md).

Status: original proposed specification for owner review, 2026-10-18, followed by scoped local implementation authorizations recorded in [session handoff](../archive/session-handoff-2026-10-18-to-27.md). Owner answers supersede the initial idea where they conflict. Unaccepted FR/AC and quality acceptance details remain proposed; the confirmed location policy and QR-012 cost ceiling are owner constraints. Confirmed inputs below are product facts.

2026-10-19 D-01 update: the owner approved the supplied Leoncio Prado polygon and Tingo Maria reference (-9.29532, -75.99574), with license investigation deferred. Catalog membership includes polygon boundaries; the entire viewport stays within the province's bounding rectangle, with neighboring background visible and no polygon mask or tile prefetch. The owner now sets maximum discovery to the whole province for the current increment, superseding the 20 km ceiling. A finite geometry-derived control maximum selects all provincial entries; smaller radii retain map-center distance filtering. See [boundary review](../../features/FEAT-007-location/records/boundary-review.md), [boundary plan](../../features/FEAT-007-location/records/province-boundary-plan.md) and [coverage/directions decision](../03-design/frontend/location/province-coverage-directions.md). Performance evidence and production source/hosting remain pending.

2026-10-19 FR-002 revision: after PR #21, the owner requested automatic location on discovery entry on all devices. This supersedes the original mobile-only D-10/A-07 policy. Unknown/missing/rejected permission queries allow one browser geolocation request; known denial suppresses it. Success centers nearby discovery with the existing 15 km default; outside positions retain the Tingo Maria fallback. Explicit Locate, privacy and late-result/selection protection remain. See [automatic entry scope and verification](../../features/FEAT-007-location/records/automatic-entry-location.md). Future public-page/shared-link integration and final production acceptance remain separate.

2026-10-19 FR-007 update: Get directions now requests Google Maps navigation from the current device location, using dir_action=navigate and no explicit origin. No discovery camera/fallback/stored visitor position is substituted. Google Maps can request a starting point or show a preview when location/navigation is unavailable; localized card help explains this. See [coverage/directions decision](../03-design/frontend/location/province-coverage-directions.md).

## Problem, actors, and outcome

2026-10-19 tourist-experience revision: the owner requests the place article in a
modal over the existing blurred map, photographs and practical description/arrival
information. Admission reference prices are explicitly included for these local
pages, superseding the earlier blanket price exclusion for this specific content.
No booking/non-fixed service feature is added. Technical coordinates move out of the
visitor article; source/credit information uses progressive disclosure. See
[scope, media restrictions and UX evidence](../../features/FEAT-009-places/records/place-modal-review.md).

2026-10-19 FR-017/018 local continuation: the owner authorized implementation from
develop and then Internet research for the three supplied places. Static localized
public pages, direct discovery entry, share/copy recovery and sourced es/en text
are implemented for local review. See [contract and evidence](../../features/FEAT-009-places/records/public-place-plan.md)
and [content research](../01-product/place-content-research.md). This supersedes earlier statements
that all page/link integration is future work. Final public domain, complete
media/arrival verification, production HTTP/redirect behavior and public launch
remain pending; formal ADR acceptance is not inferred from the local implementation.

Tourists on-site and remote planners preparing a trip lack a usable way to discover the tourism offer around Tingo Maria and locate relevant places. TinGO's primary outcome is that a visitor finds a place of interest. External directions and direct contact are supporting outcomes. Customer traffic for providers is a longer-term benefit, not a measured MVP promise.

| Actor | Goal | MVP access |
| --- | --- | --- |
| On-site tourist | Discover places inside the launch region on mobile, including with weak rural connectivity | Anonymous public browsing |
| Remote planner | Discover places before traveling, on desktop or mobile, usually outside the region with good connectivity | Anonymous public browsing; location not required |
| Owner/administrator | Manually collect, verify, translate, and publish listings | Authenticated administration |
| Provider | Be discoverable; later maintain owned listings | No login or editing in MVP |
| Operator/customer account | Future delegated work or account features | Deferred |

A local discovery slice now exists; preserve its language, selection, directions and accessible-list behavior. README.md indexes the discovery documents. AGENTS.md is not modified by this specification; the owner approved the language exception under A-10 on 2026-10-18; applying its wording to AGENTS.md remains an owner action.

## Confirmed facts

| ID | Confirmed input |
| --- | --- |
| F-01 | Tourists are the primary audience; finding places is the primary goal. |
| F-02 | Confirmed 2026-10-18: launch region is Leoncio Prado; about 30 places is a launch TARGET, not a cap or quality gate. Launching fewer complete, verified places (for example 20) is acceptable. Completeness and verification take priority over quantity (R-05); no artificial record cap. |
| F-03 | Browser-based, responsive, mobile-first PWA with first-class desktop use; no native application. Full-screen map with minimal floating UI and no traditional navbar/sidebar. |
| F-04 | Radius defaults to 15 km around a fresh visitor fix, independently of camera centre. The maximum selects the whole approved province. Without a usable in-province position, offer the whole catalog; see live-location-review.md. |
| F-05 | Without a usable location, retain the neutral Tingo Maria starting camera or existing browsing context and offer the province catalog. Never use the fallback camera as a visitor origin or move outside-province visitor coordinates into the province. |
| F-06 | Place card: name, background photo, Get directions, and available phone/WhatsApp icons. Business detail modal and its View action are later work. |
| F-07 | MVP directions are delegated to external Google Maps; in-app and offline routing are deferred. |
| F-08 | One administrator manually uploads launch content. Visitors have no accounts. Other roles and business self-service are deferred. |
| F-09 | Spanish and English are available from launch with user selection. Interface translations use JSON key-value dictionaries; more languages must be addable. |
| F-10 | Full offline viewing/downloads are now deferred. Later downloads cover selected content, including name, directions information, prices, photos, and update dates grouped in blocks. |
| F-11 | Visitor analytics and real-time admin metrics are future work. Monetization, commissions, and promotions remain future work. |
| F-12 | Minimal cost is a priority; a homelab is available and a VPS migration must remain feasible. The initial launch has a confirmed $0 incremental software/service subscription ceiling (2026-10-18); traffic, deadline, and infrastructure capacities remain unconfirmed. |
| F-13 | Confirmed by owner on 2026-10-18. Usage contexts: on-site tourists on mobile with weak rural connectivity inside the launch region; remote planners before traveling on desktop or mobile with good connectivity, almost always outside the region. The responsive product serves both; mobile-first does not make desktop secondary. |

## Confirmed assumptions and defaults - owner approval 2026-10-18

| ID | Confirmed baseline | Reason |
| --- | --- | --- |
| A-01 | Retain the original all-places map and category/list discovery modal in MVP. | It provides discovery beyond a small radius and an alternative to interacting with markers. |
| A-02 | Launch categories are administrator-configured; no mandatory category mix or publication quota. Confirmed 2026-10-18: category-grid visibility depends on a configurable minimum of published places (FR-009); proposed default is 3, not a hardcoded value. This is not a minimum required to publish a valid place. | Actual initial catalog is not yet collected. |
| A-03 | Confirmed: on ordinary entry use a remembered explicit choice when available; otherwise the supported browser language (es/en, including regional variants), with Spanish fallback. Remember explicit choices when storage is available; use language names. Explicit-link locale precedence remains proposed under FR-017. | Initial language follows the browser unless the visitor has chosen otherwise; storage failure must not prevent switching. |
| A-04 | MVP needs a primary name, category, verified coordinates, primary image with usage permission, and a verified directions destination before publication (sample collection: [content.md](../01-product/content.md)). Contacts are optional. | A map listing must be findable and actionable. |
| A-05 | Do not display prices in MVP cards. Keep prices and explanatory directions blocks as future content; collecting these now is optional. | The latest card definition excludes prices. |
| A-06 | Core metadata/contact, pricing/access information, and media are distinct freshness blocks later; MVP records catalog revision and per-listing update/verification dates. | Interpretation of 'handling it in blocks'; no offline synchronization contract yet. |
| A-07 | Revised 2026-10-19: live visitor-based discovery under D-10. Explain before one owned browser watch; known denial suppresses automatic acquisition. Pause/visibility/exit stop tracking. Public place/shared map entries are opt-in. | Latest fix and denial state remain transient browser memory; no movement history, location persistence or upload to TinGO. Optional locale storage is separate. |
| A-08 | Confirmed: Tingo Maria is the ordinary starting view and fallback; mobile entry follows D-10. Outside-region planning is normal, with neutral localized messaging such as "Showing Tingo Maria". A shared place link selects its place under proposed FR-017. | Center/contour and current whole-province maximum approved 2026-10-19; linked reviews record implementation. Later step/usability refinements can revisit D-01. |
| A-09 | Include basic connection-loss feedback and preservation of already rendered information; do not promise reopening the catalog or map offline. | Full offline functionality was deferred, but network failures must not create dead ends. |
| A-10 | Confirmed exception approved by owner on 2026-10-18: product text and content are Spanish/English; engineering artifacts, comments, commits and ADRs stay in English. | AGENTS.md remains unchanged; proposed exception wording is supplied to the owner separately. |

## Scope

MVP baseline: public map discovery, radius controls, place cards, external directions/contact, bilingual UI and content handling, admin catalog management, PWA foundation, and recoverable network errors. About 30 places is a launch target, not a cap or quality gate; fewer complete, verified places (for example 20) may launch. Completeness and verification take priority; no artificial record cap (R-05). Both usage contexts are confirmed. Proposed MVP additions: desktop layout/contact behavior (FR-016), stable shareable place/locale links (FR-017), and indexable public place pages (FR-018, delivery details proposed under confirmed D-07); their detailed acceptance criteria await review.

Confirmed catalog exclusions (D-11, 2026-10-18): prices and services without a fixed verified public location are outside MVP. A guide, agency, transport or rental business with a fixed verified location may be listed as a normal place. An approximately 30-place catalog without prices or non-fixed services solves only part of the original cost, distances, arrival and guides problem; external directions do not supply a TinGO cost/distance guarantee. First next-iteration candidates remain prices, guides, transport and rentals (R-18). D-11 is the exclusion decision; D-09 retains its existing contact-privacy meaning.

Deferred: guaranteed offline catalog/map viewing; user-selected downloads; background synchronization; offline routes; business pages and View button; customer/provider/operator accounts; ownership claims and approval workflow; bookings/payments/commissions; promotions; analytics and real-time dashboards; text search, reviews, favorites, and itinerary planning unless added by explicit scope revision.

PWA does not mean guaranteed offline maps. The initial promise of an experience that never slows or becomes inaccurate is superseded by the reduced offline scope and replaced with measurable performance proposals and honest freshness/error feedback.

## Proposed content coverage guidance

Prioritize roughly 12-15 attractions, 10-12 lodging/food places combined, and adventure/other places for the remainder. This is proposed editorial guidance, not required categories, quotas, a launch quality gate or a requirement to reach 30. Avoid exposing categories with only 1 or 2 places in the grid through FR-009's configurable minimum (proposed default 3); complete verified places remain in All places. D-05 still requires owner-provided categories/content; no artificial record cap.

## Functional requirements and acceptance traceability

Each AC identifier below is also the planned verification reference. All FR/AC obligations remain proposed for review; confirmed inputs are identified separately above. All checks are planned, not executed. Proposed defaults reference the assumptions above.

| ID | Requirement | Acceptance criteria | Planned verification |
| --- | --- | --- | --- |
| FR-001 | Allow anonymous visitors to open the discovery map without login or installation. | AC-001: Given a new browser session, opening TinGO shows the public discovery experience without an account gate; no provider/admin controls appear. | Browser journey on mobile and desktop; anonymous request checks. |
| FR-002 | Track live browser location during active discovery, with explicit pause and permission-free catalog fallback. | AC-002: Explain before watchPosition on ordinary discovery entry; known denial suppresses the automatic watch, unknown/missing/rejected permission queries otherwise allow it. Public detail/shared map links require explicit Locate. One watch only; finite coordinates/accuracy/timestamp and increasing fixes; stale after 30 seconds. Show actual dot/accuracy and honest last-known/outside/error feedback. Manual browsing pauses following, not fixes. Locate restores following. Pause, hidden/visible, exit and destruction own cleanup and reject late callbacks. No location persistence/history/upload. | Deterministic controller/transport tests; mocked live-location, direct-link and modal browser checks, storage/network assertions; see live-location-review.md. Real-device/Safari and battery behavior remain unverified. |
| FR-003 | Initialize radius to 15 km and constrain selections to a finite positive maximum covering the approved province. | AC-003: Default is 15 km; maximum is at least 1 km and selects all provincial catalog entries, including after panning. Smaller valid radii restore nearby filtering. Zero, negative, nonnumeric, nonfinite and above-maximum values are rejected; the exact maximum is accepted. No unbounded query. | Province-vertex/frame-corner coverage, radius boundary checks and UI mode/validation/language checks; see province-coverage-directions.md. |
| FR-004 | Anchor nearby filtering to the fresh in-province visitor fix over published launch-region listings. | AC-004: Camera movement never changes the nearby origin. Places at approximate geodesic distance <= radius are included; categories compose with radius. Without a usable position or in maximum/All places mode, show the province catalog/categories. Preserve inspected places/markers as fixes change, clearly mark those outside results and exclude them from counts. Retain modal/focus and avoid repeated unchanged announcements. Drafts stay excluded; sparse/empty results differ from catalog failures and expose widening/All places recovery. | Deterministic distance/boundary tests and mocked browser movement, count, camera, category and selection transitions; see live-location-review.md. |
| FR-005 | Represent discoverable places with distinguishable selectable markers; overlapping results must remain reachable. | AC-005: Selecting a marker opens its card; overlapping fixtures can each be reached through clustering, zoom, or the equivalent list. No marker displays an invented price or travel time. | Dense-marker fixture and keyboard/assistive-technology review. |
| FR-006 | Show a minimal selected-place card with name, photo, Get directions, and valid available contacts. | AC-006: Card matches selected record; a failed image has a readable fallback; missing contacts are omitted; no View button or empty business modal appears. Closing returns to the same map context. | Card states and contact permutations. |
| FR-007 | Open Google Maps navigation from the current device location to the selected verified destination. | AC-007: Properly encode the selected destination, including coordinates when no Google place identifier exists; request dir_action=navigate with origin omitted so Google Maps resolves the current device location. Do not substitute map center or fallback as origin. If location/navigation is unavailable, allow Google's origin form/preview and explain that fallback. Preserve browsing context; TinGO does not calculate routes. | URL and rendered-card assertions; owner manual real-device destination/origin handoff checks remain distinct. |
| FR-008 | Offer phone and WhatsApp actions only for validated configured public contacts, with stable channel IDs and explicit order (INV-14). | AC-008: Each action has a localized accessible name. Phone offers a tel link; desktop also has visible selectable/copyable number text independent of a phone handler. WhatsApp uses an explicitly configured destination without a prefilled message. Missing channels produce no action. Multiple contacts sort by ascending order then stable ID. Missing/denied clipboard offers a manual-copy fallback; old clipboard callbacks cannot steal focus after context changes. No message is sent automatically. | Public-reader contract implemented locally; unit/static-build/browser evidence in contacts-review.md. Actual mobile/desktop phone/WhatsApp handoff remains manual verification. |
| FR-009 | Provide all-places and category/list discovery without the nearby radius restriction (A-01). Confirmed category-grid rule: show a category only when its published-place count meets a configurable minimum; proposed default 3, not hardcoded. | AC-009: Discover opens All places or the category grid. Counts include published places only across the launch catalog, independently of current radius. Below-minimum categories are hidden; exactly-minimum categories are shown. All places still includes every published place regardless of category-grid visibility. Selecting a shown category lists its published places; selecting a place centers its card. If no categories qualify, or a selected category becomes unavailable, offer All places without implying catalog failure. Exiting restores context. | Planned threshold boundary checks at minimum minus one, minimum and minimum plus one, unpublished exclusion, alternate configured minimum, radius independence, all-hidden/changed-count recovery, and unchanged All places/card/link access (INV-15, QR-007, R-19). |
| FR-010 | Provide user-selectable Spanish and English using keyed JSON interface dictionaries, with proposed initial selection under A-03 and shared-link locale under FR-017. | AC-010: Without a shared-link locale, a stored explicit choice wins; otherwise supported browser language is used, with Spanish fallback. Changing language updates controls, messages, and category content without losing the selected place or map position. Stable proper names remain unchanged unless explicitly translated. Missing descriptive translations fall back to Spanish with an indication; missing interface keys fail the release check. Storage denial does not prevent switching. | Dictionary parity; es/en and regional/unsupported browser-language fixtures; stored-choice, shared-link, and denied-storage journeys. |
| FR-011 | Restrict all catalog mutations, uploads, and draft access to the authenticated administrator. | AC-011: Anonymous/direct requests cannot mutate data or retrieve drafts. Expired sessions require login without falsely reporting a successful save. Logout revokes access. Hiding controls alone is insufficient. | Authorization integration checks, direct requests, session expiry. |
| FR-012 | Let the admin create/edit drafts and publish/unpublish listings with field validation and photo management. | AC-012: Invalid coordinates, missing required fields, invalid contact/destination values, unapproved file formats, or absent recorded photo-rights evidence block publication with field errors. A valid draft can be previewed and published. Save failures preserve entered values. Unpublishing removes it from subsequent public catalog responses. Proposed category rule: deletion/deactivation is rejected while published places use it (INV-12); no destructive listing hard-delete is required for MVP. | Admin workflow; validation, photo-rights evidence, malformed uploads, persistence failures; category rejection and retry after reassignment/unpublication. |
| FR-013 | Record listing identity, publication state, last change, last verification, and public catalog revision. | AC-013: Editing updates change time; explicit verification updates verification time separately; publishing/unpublishing increments public revision. A date never implies that all fields were recently verified. Public responses expose no admin secrets. | Persistence/publication checks and response inspection. |
| FR-014 | Handle connection, catalog, tile, image and detail-request failures independently. | AC-014: Loaded records/cards/articles survive connection loss. Without usable catalog data, show unavailable and retry, not empty nearby results. Catalog retry can initialize the returned data without restarting the document; repeated attempts coalesce. Photos and visible basemap tiles have explicit retry. Detail failures preserve camera/selection/loaded article and allow retry/cancel; obsolete responses never replace newer intent. Stalled resources become retryable after the configured deadline. Online/offline signals are advisory and never promise offline availability or healthy resources. | Local failure/reconnect and stale-response browser evidence in recovery-review.md; native connectivity/provider and assistive-technology checks remain separate. |
| FR-015 | Establish an installable PWA foundation on supported browsers without requiring installation. | AC-015: Served over HTTPS, with valid manifest, icons, and defined application scope. Where installation is supported it opens the same public experience. Unsupported installation is not an error. Any service-worker cache obeys provider policies and has an update/version strategy. No offline download UI appears. | Manifest/install review on agreed devices; cache policy review. |
| FR-016 | Proposed desktop experience: at viewport widths >=1024 CSS pixels, show the selected-place card as a floating panel with no persistent sidebar/navbar; support full mouse and keyboard operation. Show phone numbers as visible, selectable/copyable text; a tel link is optional and is not the only contact path. WhatsApp opens its validated destination. | AC-016: At 1024 and 1440-pixel widths the panel exists only when a place is selected and does not replace map discovery. Selection, panel controls, Discover, radius, locale, close, and contact/link actions work by mouse and keyboard with visible focus and equivalent hover/focus feedback. Phone text can be selected/copied without a phone handler; missing contacts remain absent. Closing returns focus to the selection source. Narrower layouts remain usable. | Boundary fixtures at 1023/1024 px, 1440 x 900 desktop fixture, keyboard-only and mouse journeys, copy/paste assertion, missing-contact fixture and WhatsApp handoff review; QR-014, R-17. |
| FR-017 | Proposed shareable place link: provide a stable public URL per place and supported locale that opens discovery with that published place selected, independent of visitor location. Preserve link identity across hosting changes. | AC-017: Copy/share yields the selected place and active locale. Opening directly, reloading, or using browser history works without a prior session and without requiring location; any mobile entry request follows D-10 and never replaces the selected place; proposed precedence is explicit link locale over stored/browser language. The place is centered/selected even outside the initial 15 km view. Existing links still resolve after a simulated hosting migration using a retained public domain or explicit redirect strategy. Unknown/unpublished IDs reveal no draft/private data and offer discovery recovery; exact public HTTP/crawl treatment remains ADR-011 under confirmed D-07. Failed clipboard/native share offers a selectable URL and cancellation does not lose context. | Direct-entry/reload/history and language-precedence journeys; different-browser/outside-region sharing; unknown/unpublished fixtures; clipboard/share failure and cancellation; host-migration link-contract check; QR-014, R-16. |
| FR-018 | Proposed: each published place has an indexable public page with name, category, localized short description when available, and structured basic information readable without running the map. Provide canonical URLs per locale; unpublished places are never exposed. | AC-018: A no-JavaScript fetch delivers the published place name, category, available description and structured basic fields (verified location/arrival information and available public contacts); supported locale URLs declare the correct canonical locale URL. Map failure does not hide core content. Unknown/unpublished requests expose no draft/private content in body, metadata or structured output and offer recovery. Search-engine structure/validity checks find no unintended crawl blocks or canonical conflicts. No ranking guarantee. | Planned raw-response/no-JavaScript inspection in both locales; map-disabled page review; canonical/locale and crawl/structure validation; published/unknown/withdrawn fixtures; FR-017 migration-link checks (QR-015, R-16, ADR-011). |

## Business rules

- BR-01: Only published records enter public discovery. One admin is the authority for MVP content.
- BR-02: Every map place has verified coordinates from the start. Coordinates support marker placement and radius calculations even when Google Maps handles routing.
- BR-03: Navigation destination can differ from the attraction coordinate, for example a trail entrance; admin verification must identify the intended arrival point. Google routing does not guarantee access to a rural attraction.
- BR-04: The radius limits nearby results; all-places discovery is a separate explicitly bounded catalog operation. Loading once and filtering locally is a candidate, to be measured separately at 30, 100 and 200 synthetic records under QR-004/005; these test sizes are neither launch quotas nor caps. Radius alone does not protect tile services or every server endpoint.
- BR-05: No future ownership, account, promotion, or approval state is inferred from current provider contact data.
- BR-06: Missing or old information is never represented as a verified current price, route, or availability claim.
- BR-07: Categories and translations use stable identifiers; display names are not identity keys.

## Decision register and review gates

| ID | Decision | Timing |
| --- | --- | --- |
| D-01 | Current local decisions resolved 2026-10-19: approved polygon, Tingo Maria center, rectangular viewport limits and whole-province maximum for now. The numeric control ceiling is derived from frame geometry, not guessed from sample density. Default is 15 km; existing doubling stays clamped to the maximum. Source terms/currency remain unverified and license investigation is deferred. Future count/usability/performance evidence can inform later changes; synthetic counts are not real coverage evidence (R-15/R-19). | Current coverage behavior authorized; see boundary-review.md and province-coverage-directions.md. |
| D-02 | Confirmed 2026-10-18: A-01–A-10 approved with the recorded adjustments. Detailed FR/AC proposals still require review. | No further assumption approval needed; AGENTS.md owner edit is separate. |
| D-03 | Select map/tile source and validate policies, accessibility, costs, and rural coverage. | Before provider integration. |
| D-04 | Partly confirmed 2026-10-18: $0 incremental software/service subscription ceiling for initial launch (QR-012). Quality budgets, browser matrix and first increment remain proposed; hosting readiness remains unverified. | Relevant prototype targets and increment scope reviewed before explicit implementation approval; hosting readiness only before a hosting increment. |
| D-05 | Identify the actual launch categories, representative sample listings, verified coordinates, image rights, and Spanish/English editorial ownership. | During content preparation; before publication. |
| D-06 | Clarify future freshness blocks, offline download area/zoom limits, expiry rules, and pricing semantics. | Before the offline/content expansion iteration. |
| D-07 | Confirmed 2026-10-18: public site MUST be indexable; public place content must be readable without executing the map. Delivery method remains ADR-011 (pre-rendered, server-rendered or hybrid); ADR-012 stack selection was accepted on 2026-10-18. | Delivery/URL/crawl behavior remains pending ADR-011 approval; ADR-012 is already Accepted; FR-018, QR-015. |
| D-08 | How old may verified data become before it is marked stale, at which listing/block granularity, and should that prevent publication or merely show a warning? BR-06 is not an approved expiry threshold. | Before implementing staleness marking; disposition recorded at first-increment review. |
| D-09 | How should an admin withdraw a contact for privacy without hard-deleting the listing: retain a nonpublic audit reference, redact stored values, and/or purge cached copies? Define retention and propagation expectations; no retention policy is assumed. | Before implementing contact withdrawal; disposition recorded at first-increment review. |
| D-10 | Revised 2026-10-19: live visitor-based location during active discovery. Explain before requesting, suppress known denial, retain explicit Locate and public-link opt-in. A-07/FR-002/FR-004 define fallback, camera separation, freshness and privacy. | Supersedes one-shot/map-centre behavior; see live-location-proposal.md and live-location-review.md. |
| D-11 | Confirmed 2026-10-18: prices and services without fixed verified public locations are excluded from MVP; fixed-location providers may be normal places. | Revisit first in the next iteration; R-18. |

Decision-ID continuity: the owner initially called the location and exclusion decisions D-08/D-09, then explicitly requested preserving existing IDs. They are recorded as D-10/D-11; D-08/D-09 retain their original open lifecycle questions.

First-increment review must explicitly disposition D-01 through D-11 and A-10. D-06 remains deferred unless offline/content expansion is pulled into scope; D-05 needs representative fixture content first, not the entire launch catalog. D-08/D-09 remain open unless that increment implements the affected behavior. Resolve only the portion of D-04 needed for the approved increment; production hosting remains separate. ADR-012 stack selection was explicitly accepted by the owner on 2026-10-18, not by implication from this draft.

See the proposed first increment in [architecture.md](../03-design/architecture/architecture.md#first-increment-proposal). ADR-012 stack selection was accepted on 2026-10-18. D-01, D-03 and representative D-05 content remain prerequisites; D-06 stays deferred and D-08/D-09 remain open for later lifecycle work. No additional answers are required merely to review this draft. Unresolved decisions must not silently become product facts. See [quality and risks](../04-engineering/quality-and-risks.md) for QR acceptance targets and the explicit approval gate.
