---
name: 03-domain-modeling
description: >
  Model business concepts, ubiquitous language, invariants, states and bounded contexts from
  requirements and user flows before designing persistence or module boundaries.
  Trigger: For business rules, complex workflows or competing entity definitions.
license: Apache-2.0
metadata:
  author: paultb
  version: "1.0"
---

# Domain model and business invariants

## Procedure
1. Read approved requirements, business rules, actors and user flows. Extract terminology used by actual stakeholders and code.
2. Create a glossary: concept, definition, aliases to avoid, ownership and examples. Identify contradictions in language.
3. List domain entities, value objects, aggregate roots (if useful), commands, events and domain services **only where justified**; do not force Domain-Driven Design patterns into a CRUD application.
4. Record invariants and lifecycle transitions, including authorization, concurrency, uniqueness and consistency boundaries when relevant.
5. Identify bounded contexts/capability boundaries and relationships; define which concept owns each rule, not which database table stores it.
6. Walk through core scenarios and failure cases; expose missing decisions, invalid transitions and cross-context coupling.
7. Produce a conceptual domain model and state diagram where helpful. Keep it implementation-language-independent.
8. Hand off to `03-data-model-design` for physical storage choices and `03-architecture-design` for module boundaries. Review model changes as requirements evolve.

## Guardrails
A conceptual domain entity is not automatically a database table or ORM model. Avoid speculative abstraction. Do not invent rules or business state transitions; label assumptions.

## Deliverable
Ubiquitous-language glossary; entity/relationship concepts; invariant table; state machine; context boundaries; open questions. Default path: `docs/02-architecture/domain-model.md` if approved by repository.

## Gate
Each critical requirement maps to its domain concepts and invariants, with unresolved stakeholder decisions visible.
