---
name: 01-product-discovery
description: >
  Clarify a new software product idea, users, problem, value proposition, MVP boundaries and
  risky assumptions before requirements or implementation.
  Trigger: When starting a product or significantly changing its direction; not for routine
  coding.
license: Apache-2.0
metadata:
  author: paultb
  version: "1.0"
---

# Product discovery and MVP definition

## Goal
Convert an idea into a falsifiable product hypothesis and a small, valuable MVP. Discovery is about learning and decisions, not writing application code.

## Procedure
1. Read existing vision, scope, stakeholder notes, user feedback and applicable project guidance. Do not claim unverified market facts.
2. Identify user segments, their jobs-to-be-done, pain points, current alternatives and specific outcomes they seek. Distinguish user quotes/evidence from hypotheses.
3. Write the problem statement, user value proposition, business objective, success signals and hard constraints.
4. Map the top 1–3 end-to-end user journeys, including preconditions and the moment of value. Partner with `02-ux-flow-design` only when detailed flows are required.
5. Define a small MVP using an in/out/later scope table; use a vertical user outcome, not a pile of isolated technical features.
6. Map assumptions by impact and uncertainty. Recommend the least expensive validation (interview, clickable prototype, spike, pilot or instrumentation). Never invent validation results.
7. Identify stakeholder decisions needed now versus later. Ask focused questions to resolve high-risk unknowns.
8. Draft/update project vision and scope only when the user approves writing files; otherwise return a proposal.

## Decision gate
Proceed to detailed requirements when target user, central problem, primary outcome, MVP boundary and highest-risk assumption are explicit; remaining unknowns must be logged with owner and next validation.

## Deliverable
Concise brief; evidence/hypothesis register; in/out/later scope; MVP journey; success measures with unapproved targets clearly marked; risks and open decisions. Use `assets/product-brief.md` as a template, not as a rigid required document.

## Exclusions
Do not select the tech stack, invent market research, design production infrastructure or code the solution. Discovery does not substitute for validation with real people.
