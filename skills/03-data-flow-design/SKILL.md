---
name: 03-data-flow-design
description: >
  Trace sensitive or complex information through inputs, processing, stores and external systems
  using data-flow diagrams and trust boundaries.
  Trigger: For data-intensive workflows, integrations, privacy/security reviews or unclear data
  ownership.
license: Apache-2.0
metadata:
  author: paultb
  version: "1.0"
---

# Data-flow design (DFD)

## Procedure
1. Identify an explicit scenario and approved requirements. Inventory external actors/systems, inputs, outputs, processes and stores.
2. Create a high-level context DFD, then decompose only complex processes into a level-1 view. Keep balancing: every external input/output of a decomposed process remains represented.
3. Label all flows with **data nouns**, not control commands. Record source, consumer, transformation, validation, error paths and retention if relevant.
4. Mark trust boundaries, authentication/authorization points and sensitivity classification (public/internal/personal/secret) based on actual product policy; flag unknown classifications.
5. Identify failure modes: missing data, duplicates, retries, ordering, eventual consistency and partial failure where relevant.
6. Trace each regulated or high-impact datum from collection to storage, sharing and deletion; avoid unneeded collection.
7. Validate each flow against requirements, domain rules and architecture. Coordinate `sec-security-audit` if material threats are identified; do not claim a complete threat assessment automatically.
8. Document the diagram in Mermaid flowchart syntax and include an accompanying flow table if DFD notation is not faithfully representable.

## Do not confuse
DFD = movement and transformations of information. UX flow = user actions/navigation. Sequence diagram = time/order of interactions. ERD = data structure and relationships.

## Deliverable
Context and/or level-1 DFD, flow inventory, trust boundaries, error/retry behavior and questions. Default docs: `docs/02-architecture/data-flow.mmd` plus notes.
