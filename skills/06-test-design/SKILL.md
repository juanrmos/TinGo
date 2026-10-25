---
name: 06-test-design
description: >
  Derive a risk-based automated testing strategy and concrete test cases from acceptance
  criteria and existing behavior.
  Trigger: When introducing features, correcting bugs, or addressing missing test coverage.
license: Apache-2.0
metadata:
  author: paultb
  version: "1.0"
---

# Test design

1. Gather requirements, acceptance criteria, critical workflows, current tests and available test tools.
2. Identify observable behavior and risks: success, invalid input, boundaries, permissions, error handling, concurrency and integration contracts when relevant.
3. Choose the cheapest appropriate test layer per risk: unit for logic, integration for collaboration, contract for API guarantees, e2e for critical journeys.
4. Design deterministic cases with explicit setup, action, assertion and teardown; avoid coupling tests to implementation details without reason.
5. Use realistic fixtures with no real credentials or production personal data. Control clock, randomness and network interactions where necessary.
6. Include regression tests for reproduced defects and negative/security cases where appropriate.
7. Prioritize meaningful behavior coverage and mutation/failure detection over raw percentage targets.
8. Execute test commands if implementation is requested; report actual pass/fail, skipped tests and coverage gaps. Do not invent results.

## Deliverable
Requirements-to-tests matrix, recommended test types, prioritized scenarios, exact commands when known and unverified assumptions.
