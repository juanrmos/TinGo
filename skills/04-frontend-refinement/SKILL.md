---
name: 04-frontend-refinement
description: >
  Coordinate post-implementation frontend refinement when business logic and tests are mostly complete. Trigger: polish existing pages, make UI more professional, reorganize components, or improve responsive appearance without a functional redesign. Route selectively to existing UX, design, implementation, and verification skills.
metadata:
  author: paultb
  version: "1.0"
  upstream-version: "1.0.0"
---

# Frontend Refinement Orchestrator

## Contract
The target is a mature, functioning application. Optimize presentation, component composition and consistency. Preserve workflows, APIs, business rules and test coverage. Scope is per screen or representative vertical slice, not a redesign by default.

## Read and route
1. Read AGENTS.md, requirements/progress, UI framework, existing DESIGN/PRODUCT docs if present.
2. Use 02-impeccable and 02-frontend-design for visual diagnosis/direction, but do not automatically run all its commands.
3. Use 02-design-system-engineering only for token/variant inconsistency; 05-component-composition only for component structure issues; 02-ux-flow-design for broken journeys; 02-ux-usability-accessibility for usability and accessibility; 06-responsive-visual-qa for screen evidence; 06-webapp-testing for behavior.
4. For substantial work invoke 04-implementation-planning and 04-task-decomposition; for limited targeted patches do not produce excessive paperwork.

## Phases
### A. Baseline
Identify pages, critical tasks, constraints, existing UI conventions and regression risks. Capture screenshots when runtime is available. Give prioritized findings and an explicit out-of-scope list.
### B. Design direction
Propose visual hierarchy, representative screen, design tokens and component tree. Avoid generic dashboard card repetition. Ask for approval before material aesthetic redesign; perform authorized targeted fixes directly.
### C. Incremental delivery
Work on a screen/component slice: plan -> edit -> build/lint/tests -> browser visual check -> critique -> polish -> record evidence. Prefer shared root fixes over repetitive per-page CSS overrides.
### D. Release gate
Report actual test commands, screenshots/viewports, accessibility checks, unresolved defects and any changed business behavior (which is a blocker). Do not push/commit unless authorized under repository policy.

## Definition of done
UI consistent with chosen direction; critical user journeys preserved; component boundaries justified; supported viewports usable; keyboard/focus and error states maintained; checks recorded truthfully.

## Skills are guides, not executable capabilities
A local skills/ folder is not automatic registration in Codex; use AGENTS.md routing or register in .agents/skills. Browser tools require separate runtime setup.
