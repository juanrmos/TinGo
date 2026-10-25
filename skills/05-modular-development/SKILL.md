---
name: 05-modular-development
description: >
  Define or improve module boundaries, dependency directions and cohesive components during
  feature development.
  Trigger: When multiple modules interact or coupling makes changes risky; not for trivial local
  changes.
license: Apache-2.0
metadata:
  author: paultb
  version: "1.0"
---

# Modular development

1. Map the business capability, existing modules, ownership, imports and callers that will change.
2. Identify a cohesive responsibility for each module, and distinguish public contracts from internal implementation.
3. Require explicit dependency directions; keep domain logic independent of transport/framework code when justified by complexity.
4. Avoid cyclic dependencies, cross-module data access that bypasses contracts and shared "utils" dumping grounds.
5. Use dependency injection, interfaces and adapters only at meaningful seams (external systems, tests, alternate implementations).
6. Consider validation, authorization, error contracts, transactions and module-local tests at boundaries.
7. Prefer incremental moves over sweeping rewrites; preserve compatibility or provide a deliberate migration.
8. Verify module boundaries using tests, dependency rules/static checks when available, and diff review.

## Deliverable
Document module responsibilities, allowed dependencies, interface changes, migration notes and verification outcomes. Do not equate number of modules or classes with good modularity.
