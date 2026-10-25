---
name: 02-ux-wireframes-prototypes
description: >
  Turn approved user flows into low-fidelity screen specifications, wireframes and testable
  prototype plans before frontend implementation.
  Trigger: When layout, content hierarchy, interaction states or navigation needs validation;
  complement existing frontend-design skill instead of replacing it.
license: Apache-2.0
metadata:
  author: paultb
  version: "1.0"
---

# Wireframes and prototype specification

## Boundary
This skill validates structure and behavior, not final visual polish. Use an existing `frontend-design` skill for production UI styling and component implementation after the UX plan is approved.

## Procedure
1. Read actor goals, task flows, accessibility constraints, design system if any and requirement IDs.
2. Identify the minimum screens/components needed for the primary user outcome. Define layout blocks (hierarchy, labels, primary CTA, secondary actions, navigation).
3. Create a wireframe inventory with one row per unique screen/state; do not duplicate near-identical screens.
4. Specify responsive behavior at relevant viewport classes and content overflow, including narrow/mobile devices.
5. Include loading, empty, success, validation error, offline/network error and authorization states when meaningful.
6. Define interactions in a prototype script: starting state, action, transition, feedback, destination and undo/recovery.
7. Suggest low-fidelity representation (ASCII annotations, Mermaid screen map, Figma/Penpot) or a clickable prototype. Do not pretend that text is a validated visual prototype; if no visual tool is accessible, write a prototype brief and say visuals must be created/reviewed separately.
8. Propose task-based usability checks with realistic scenarios and capture observations separately from assumptions.
9. Record decisions, open UI questions and a handoff contract for engineering (states, acceptance criteria, accessibility behaviors).

## Deliverable
Wireframe inventory, per-screen annotations, responsive and state matrix, link to prototype if one exists, and usability scenarios. Default docs: `docs/01-ux/prototype-links.md` and approved files/assets alongside it.

## Gate: ready for UI coding
Critical screens and states, navigation, CTAs and error recovery are defined; unresolved UX questions are called out and not disguised as approved requirements.
