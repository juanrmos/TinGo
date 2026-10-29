---
name: 05-component-composition
description: >
  Refactor existing frontend component composition and layouts while preserving behavior. Trigger: oversized templates, repeated markup, inconsistent inputs/outputs, misplaced state, or difficult-to-maintain visual components. Do not change backend contracts, domain logic, or state semantics.
metadata:
  author: paultb
  version: "1.0"
  upstream-version: "1.0.0"
---

# Component Composition

## Preconditions
Read repository guidance and current architecture. Inspect the real UI stack and component patterns. Record invariants: routes, APIs, state ownership, public properties, events, form validation, loading/error/empty states, test IDs, keyboard navigation.

## Workflow
1. Map page shell -> layout -> feature container -> reusable presentational parts; identify duplication and ownership using real file paths.
2. Propose a minimal component split. Keep state and side effects where they currently belong unless the task explicitly authorizes moving them. Prefer composition over over-configurable components.
3. Define clear component contracts: purpose, inputs/props, outputs/events, slots/content projection, loading/error/empty/disabled states, a11y semantics.
4. Refactor one vertical UI slice at a time. Retain existing data flow, accessibility names, validation, routing, tests and change-detection semantics. Avoid extracting trivial single-use markup merely for abstraction.
5. Review desktop/mobile alignment and visual consistency. Run available lint/build/unit/integration tests; identify what could not be run.

## Framework-specific guardrails
Angular: respect standalone/NgModule setup actually in use, signal vs observable patterns, change detection, reactive forms, track identities, and content projection.
React/Next: respect server/client boundaries, hooks rules, stable keys and hydration.
Vue: respect reactivity, emits/props and scoped slot contracts.
Do not assume any one stack until inspected.

## Output
Before/after component tree; contract table; edit list; risk assessment; verification results.

## Routing
Use 05-modular-development for module boundaries; 02-design-system-engineering for styles; 06-webapp-testing for behavioral browser tests; 06-responsive-visual-qa for visual acceptance.
