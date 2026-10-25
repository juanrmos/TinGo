---
name: 02-ux-usability-accessibility
description: >
  Review user flows or existing interfaces for usability, accessible interaction, content
  clarity and error recovery.
  Trigger: Before approving UI designs, during acceptance review or for usability regressions;
  report evidence and WCAG concerns without claiming certification.
license: Apache-2.0
metadata:
  author: paultb
  version: "1.0"
---

# Usability and accessibility review

## Review approach
1. Establish user roles, critical tasks, supported devices and accessibility expectations. Read flows and prototypes or inspect available UI implementation.
2. Walk through each critical task: orientation, discoverability, efficiency, consistency, feedback, error prevention, cancellation and recovery.
3. Review accessibility where evidence permits: keyboard operation, focus order/visibility, semantic names, form errors, input labels, contrast evidence, zoom/reflow, alternative text and status announcements.
4. Refer to the agreed accessibility target (commonly WCAG 2.2 AA when appropriate) but do not infer compliance from a static screenshot or automated scanner alone.
5. Separate observed defects from risks that need manual testing. Report specific screen, state, reproduction steps, severity and user impact.
6. Recommend minimum changes and tests, including checks with representative users if feasible.
7. Do not edit UI or change business workflows unless explicitly requested.

## Handoff
Each finding should include a traceable ID (`UX-ISSUE-001`), requirement or flow reference, evidence, impact and acceptance test.

## Deliverable
Usability/accessibility review with actionable priorities, unresolved questions and validation plan. Use `assets/review-checklist.md` as a checklist, not an automatic pass/fail certificate.
