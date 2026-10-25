---
name: 03-architecture-design
description: >
  Design or substantially evolve application architecture, module boundaries, interfaces and
  data flow from agreed requirements.
  Trigger: When structural tradeoffs matter; not for cosmetic changes or straightforward local
  fixes.
license: Apache-2.0
metadata:
  author: paultb
  version: "1.0"
---

# Architecture design

## Workflow
1. Read requirements, existing architecture, key entry points, data model, deployment constraints and tests. Mark unknowns.
2. Identify quality drivers: changeability, security, reliability, performance, scalability and operational cost, prioritized for this system.
3. Draw or describe a minimal system/context view and responsibilities of major components. Preserve established patterns unless change is justified.
4. Define module boundaries based on cohesive business capabilities and clear ownership. Map allowed dependency directions and public interfaces.
5. Design contracts and data lifecycles: validation, errors, authorization, persistence, transactions, idempotency where relevant.
6. Consider at least two realistic alternatives for decisions with meaningful tradeoffs. Describe complexity, cost, migration risks and future evolution.
7. Record material decisions as brief ADRs: context, decision, alternatives, consequences and reversal conditions.
8. Propose an incremental rollout/migration and tests that verify architectural boundaries.

## Design principles
Prefer the simplest architecture meeting known constraints; avoid speculative microservices, abstractions or scale targets. Apply SOLID, dependency inversion and patterns only when they reduce actual coupling or change cost. Document tradeoffs rather than claim an architecture is universally best.

## Output
Context; quality drivers; components and interfaces; dependency rules; data flow; decisions/tradeoffs; risks; verification strategy.
