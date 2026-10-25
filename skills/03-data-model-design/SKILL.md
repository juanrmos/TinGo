---
name: 03-data-model-design
description: >
  Design and review logical relational or document data models from approved domain rules,
  including identifiers, integrity constraints, lifecycle and migration safety.
  Trigger: When storing or evolving persistent data; do not invoke for UI-only changes.
license: Apache-2.0
metadata:
  author: paultb
  version: "1.0"
---

# Persistent data model design

## Procedure
1. Gather domain concepts, invariants, queries/workloads, transaction boundaries, PII sensitivity, retention rules and platform constraints.
2. Clarify the database paradigm and existing naming/migration conventions; do not unilaterally select a database for the product.
3. Define tables/collections, keys, data types, optionality, uniqueness, relationships and constraints. Show cardinality and ownership.
4. Model status/state, audit fields, time semantics and deletion policy only if justified. Avoid soft deletion, event sourcing or generic repositories by default.
5. Walk through important write transactions, concurrency races, cascading updates/deletes, integrity and authorization impacts.
6. Consider common reads, indexes and query cost only with known or clearly labeled workload assumptions; don't invent load numbers.
7. Specify version-safe migrations, rollback/data recovery implications, backfills and backward compatibility for existing systems.
8. Produce Mermaid ERD or compatible editable source plus data dictionary. Ask for review before executing migrations.
9. Define validation checks: migrations up/down where safe, uniqueness/foreign-key cases, sample queries and query-plan investigation when measurable.

## Guardrails
Respect privacy and secrets. Never inspect production records, drop data or run schema modifications without authorization. Do not treat conceptual UML entities as automatic tables.

## Deliverable
ERD, data dictionary, integrity constraints, ownership, critical queries, migration strategy, test scenarios and unresolved risks. Use `assets/data-model-template.md`.
