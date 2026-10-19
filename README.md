# TinGO

TinGO is a planned mobile-first tourism discovery web application for visitors to the province of Leoncio Prado, Huanuco, Peru.

The MVP centers on finding approximately 30 curated places through a full-screen map, viewing a minimal place card, and opening external Google Maps directions or provider contact channels. Visitors do not need accounts. One administrator manages the initial catalog.

## Project status

A local Astro/Leaflet discovery map is implemented with the three owner-supplied places, radius controls, accessible list and selection card, Google Maps directions, and Spanish/English switching. It uses the approved Tingo Maria center and Leoncio Prado catalog/navigation constraints. Background tiles fill the rectangular viewport with neighboring territory visible, without polygon masking or prefetch. The current local increment adds one-shot geolocation with permission/device rules, explicit Locate, privacy boundaries and protection against late results. See the [geolocation review](docs/geolocation-review.md), [boundary review](docs/boundary-review.md) and [session handoff](docs/session-handoff.md) for current scope and pending decisions.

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
owner-supplied Natural attractions category, a configurable minimum of three places,
and confirmed Spanish/English names. The owner validated the local behavior.
See the [category implementation and verification](docs/category-discovery-plan.md)
and [latest handoff](docs/session-handoff.md) for delivery state and remaining work.
Public pages/share URLs still require their contract and complete real content.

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
