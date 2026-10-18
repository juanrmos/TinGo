# TinGO

TinGO is a planned mobile-first tourism discovery web application for visitors to the province of Leoncio Prado, Huanuco, Peru.

The MVP centers on finding approximately 30 curated places through a full-screen map, viewing a minimal place card, and opening external Google Maps directions or provider contact channels. Visitors do not need accounts. One administrator manages the initial catalog.

## Project status

Requirements and design review only. No application implementation has been authorized or started. All proposed requirements, UX details, quality targets, and architectural choices below await review. Product facts explicitly confirmed by the owner are distinguished from proposals.

INC-11 has a [signed narrowed prototype grant](docs/inc-11-authorization.md), separate from production application implementation. It permits planning for C-01/C-02 and tasks A, B, C (marker-only), D (photo-independent), E and G; execution and `feature/map-prototype` creation still require the owner's written plan approval. Arrival/photo-dependent checks remain blocked; C-03/C-04 remain blocked pending written eligibility confirmation; C-05 and INC-11-F are excluded. Production implementation remains unauthorized.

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
