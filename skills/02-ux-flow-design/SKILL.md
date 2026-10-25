---
name: 02-ux-flow-design
description: >
  Design information architecture, end-to-end user journeys, task flows and UI states from
  accepted requirements.
  Trigger: When defining navigation, multistep interactions, permissions, edge cases or handoffs
  before UI prototyping.
license: Apache-2.0
metadata:
  author: paultb
  version: "1.0"
---

# UX journey and flow design

## Inputs
Approved user goals, actors, functional requirements and current behavior. If these are missing, surface questions and involve requirements engineering rather than assuming flows.

## Procedure
1. Define the key user role, trigger, desired outcome and constraints for each flow.
2. Sketch the information architecture: screens, pages, routes, content hierarchy and navigation relationships appropriate to product scale.
3. Model the happy path first; then model empty, loading, error, denied-permission, validation, expired-session, retry and cancellation states where applicable.
4. Include accessibility and device context: keyboard focus, readable labels, mobile layout, feedback and recovery.
5. Associate each decision point and system response with the approved requirement ID and business rule. Mark gaps and contradictions.
6. Produce editable Mermaid flowchart(s), or a textual diagram plan if code files cannot be written. Prefer one diagram per task flow rather than one giant graph.
7. Review paths for avoidable steps, dead ends, loops, back navigation and cognitive load; compare alternatives only where the tradeoff matters.
8. Hand off each validated flow to `02-ux-wireframes-prototypes` for layout or to `03-domain-modeling` for rules/state transitions. Don't create final visuals here.

## Deliverable
Short list of user journeys, navigation map, key decision flows, UI state matrix, Mermaid source, requirement mapping, open UX decisions. Default docs paths, when repository agrees: `docs/01-ux/user-journeys.md` and `docs/01-ux/flows.mmd`.

## Gate: ready for wireframes
Entry and exit conditions, paths, errors and recovery are defined; no important transition depends on an invented business rule.
