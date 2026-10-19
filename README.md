# TinGO

TinGO is a planned mobile-first tourism discovery web application for visitors to the province of Leoncio Prado, Huanuco, Peru.

The MVP centers on finding approximately 30 curated places through a full-screen map, viewing a minimal place card, and opening external Google Maps directions or provider contact channels. Visitors do not need accounts. One administrator manages the initial catalog.

## Project status

A local Astro/Leaflet discovery map is implemented with five real catalog records (three attractions and two hotels), radius/category controls, accessible lists and contextual cards, Google Maps directions, and Spanish/English switching. It uses the approved Tingo Maria centre and Leoncio Prado catalog/navigation constraints. Background tiles fill the rectangular viewport with neighboring territory visible, without polygon masking or prefetch. Current location acquisition is one-shot and nearby filtering uses map centre. See the [project progress](docs/project-progress.md), [boundary review](docs/boundary-review.md) and [session handoff](docs/session-handoff.md) for current scope and pending decisions.

The owner approved a switch to live visitor-based discovery, then requested
documentation and a session handoff before implementation. This is pending, not
current functionality: see the [live-location proposal](docs/live-location-proposal.md).

Maximum discovery now covers the whole province while preserving the 15 km initial radius. Get directions asks Google Maps to navigate from the current device location when available; see the [coverage and directions update](docs/province-coverage-directions.md).

The latest owner revision requests location automatically on discovery entry on all
devices, retaining fallback browsing and explicit Locate. See the
[automatic entry update](docs/automatic-entry-location.md) for scope and verification.

Provider-free performance evidence is available for separate 30/100/200-record
synthetic datasets: five mobile-profile cold runs and interaction samples per size
passed the proposed budgets. See the [performance review](docs/performance-review.md)
and [reproduction method](tests/performance/README.md). Basemap/media/real-device
performance and production capacity remain unverified.

Public OSMF tiles are local-development-only. Production hosting, launch and a production tile provider remain outside the current authorization. Earlier specification and INC-11 planning documents retain historical proposal states; later authorizations and the handoff record govern the implemented local slice.

Category discovery now provides a catalog-wide dialog with All places and the
Attractions and Hotels categories, a configurable minimum of one published place,
and confirmed Spanish/English names. The owner validated the local behavior.
See the [category implementation and verification](docs/category-discovery-plan.md)
and [latest handoff](docs/session-handoff.md) for delivery state and remaining work.
Selecting a marker opens a contextual mini card with summary and actions beside
the place, with a compact fallback for constrained screens or unavailable maps.
See [context card review](docs/context-place-card-review.md).
Map controls prioritize Explore and Locate me; language and distance are available
through Settings. See [panel review](docs/map-panel-review.md).
Place details now open in one modal over the blurred discovery map, with local
photographs, description, reference admission/hours and directions. Camera, radius
and selection survive closing. Stable `/{es|en}/places/{id}/` URLs also open the
same prerendered article directly; content remains readable without JavaScript.
Sources and credits are available through progressive disclosure. See the
[modal review and media restrictions](docs/place-modal-review.md) and the
[URL contract](docs/public-place-plan.md).
The owner's requested Internet research now supplies sourced Spanish/English
descriptions and visit references with consultation dates; see the
[research record](docs/place-content-research.md) for conflicting details, contact
references and photo provenance. Verified arrivals, publication rights for the waterfall photos,
place-specific contacts and a final public domain remain pending.

To review locally, run `npm.cmd run dev -- --host 127.0.0.1 --port 4337` and open
`http://127.0.0.1:4337/es/places/sample-01/`. Public pages make no location request.
`PUBLIC_SITE_URL` is the future absolute site origin used to build canonical and
language-alternate URLs. Leave it unset for local review; no domain is invented.
Static hosting must serve unknown routes with `404.html` and HTTP 404; new builds
must replace retired output rather than retaining withdrawn place HTML.

## Specification

- [Requirements, scope, acceptance criteria, and traceability](docs/requirements.md)
- [UX flows and wireframe brief](docs/ux.md)
- [Conceptual domain model](docs/domain-model.md)
- [Architecture and ADR candidates](docs/architecture.md)
- [Quality priorities, risks, and approval gate](docs/quality-and-risks.md)

Read [AGENTS.md](AGENTS.md) before project work. Engineering communication and source artifacts use English; the product requires Spanish and English content. The owner-confirmed language exception is recorded under A-10 in the requirements; applying its wording to AGENTS.md remains a separate owner-authorized change.

## Working method

Clarify facts and scope -> review testable requirements -> review UX and architecture -> obtain explicit implementation approval -> implement a small increment -> verify against acceptance criteria -> review the next increment.

Specification approval alone does not authorize application implementation. No deployment, paid service, or infrastructure exposure is authorized by this specification.
