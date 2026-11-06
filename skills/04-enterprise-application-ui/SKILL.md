---
name: 04-enterprise-application-ui
description: >
  Audit, design, refactor, and validate existing enterprise web application interfaces (admin dashboards, back-office, CRUD tables, forms, workflows) without compromising business logic, architecture, accessibility, or brand identity. Trigger: improve the UX/UI of a functional application or workspace screen; not for marketing landing pages.
metadata:
  author: paultb
  version: "1.0"
  upstream-name: enterprise-application-ui
---

# Enterprise Application UI — Existing App First

## Mission
Improve the usability, visual coherence, accessibility, operational efficiency and responsive behavior of production-style enterprise interfaces. Treat the repository as the source of truth. This is an **incremental enhancement skill**, NOT a redesign mandate or a marketing landing-page skill.

## Non-negotiable boundaries
1. Inspect the repository, relevant routes/components, current styling, design tokens, test setup and project instructions BEFORE changing code. Never assume the framework or installed libraries.
2. Preserve all business rules, API contracts, persisted data shapes, permissions, routing behavior, authentication, analytics semantics, internationalization and application state. Never replace real data with mock data.
3. Do not install a new UI framework, styling stack, icon pack, font or chart library without an explicit justification and approval. Prefer existing primitives.
4. Preserve the brand's recognizable palette, logo, tone, and product terminology. Do not blindly imitate Carbon/Fluent or convert the application into a generic template.
5. Start with an audit and prioritized improvement plan. Unless the user explicitly authorizes broad changes, implement ONE bounded feature/screen at a time.
6. No destructive UI pattern without confirmation, accessible cancellation, permission checks and correct error handling. Authorization is enforced on the backend, not just by hidden UI buttons.
7. Meet WCAG 2.2 AA where applicable. Use semantic HTML, keyboard access and tested focus behavior. Do not add ARIA roles when native semantics suffice.
8. Avoid broad refactors, unrelated formatting, dependency upgrades and breaking architectural changes. Show affected files and tests.
9. Distinguish observed facts from inferred behavior. Do not claim testing or accessibility compliance without verification.
10. Always obey project-local guidelines and explicit user instructions when they do not conflict with safety/accessibility.

## Activation and classification
Apply to: admin dashboards, ERP/CRM interfaces, internal tools, CRUD management pages, reports, data-heavy UI, form-heavy UI, multi-step flows, permissions-based interfaces, content management, and SaaS back-office.
Do not force these rules onto: marketing landing pages, illustration-heavy campaigns, editorial sites or consumer onboarding unless they contain enterprise workflows.

## Mandatory workflow
### Phase 0 — Inventory, no edits
- Read root project documentation, project instructions, package manifest, routes, layouts, global styles and UI primitives.
- Identify framework, dependencies, responsive approach, i18n, validation, table implementation, charts, state/data fetching, tests and accessibility tooling.
- Map pages and workflows by user task and permission; identify shared components and potential regressions.
- Inspect representative screenshots/browser behavior when available, at desktop and narrow viewport. Never infer hidden interactions from a screenshot.
- Establish baseline: lint, typecheck, tests/build (commands must come from the repo); report pre-existing failures.

### Phase 1 — Enterprise UX audit
Use `references/audit-checklist.md` and score each area 0–3: 0 absent/broken, 1 weak, 2 adequate, 3 robust. Separate functional failures from visual polish. Record evidence and impact.
Output: a concise audit table with Screen, Finding, Evidence, Severity (P0–P3), Suggested fix, Risk, Effort, Verification. Never mislabel aesthetic preference as an accessibility failure.

### Phase 2 — Define UI rules
Use existing components/tokens first. If missing, propose a small, semantic token layer described in `references/design-system.md`.
- Typography hierarchy; 4/8-based spacing; layout container; component density; elevation/borders; semantic colors.
- Consistent app shell (sidebar/header/content), heading/description/primary action placement.
- Responsive behavior, overflow policy, focus/hover/disabled states.
- Clearly specified table/form/dialog/feedback patterns.
Show a before/after design rationale, not just CSS changes.

### Phase 3 — Implementation
- Pick one high-value flow per iteration and document acceptance criteria before edits.
- Reuse components where repetition is real; avoid premature abstractions.
- Prefer straightforward native semantics and stable interactions; ensure no accidental form submissions, event propagation or duplicate requests.
- Keep UX copy and translations consistent with existing locale setup.
- Restrict modifications to approved files/behavior; preserve API and data contracts.

### Phase 4 — Verification and report
- Run available typecheck/lint/build/unit/e2e tests relevant to changes.
- Manually inspect keyboard flow, focus return from modal, loading/empty/error states, mobile overflow, zoom, validation, responsive tables and critical CRUD paths.
- Report tested vs not tested, changed files, before/after, risks, and recommended next screen.
- Do not mark a change complete when critical workflow regressions remain.

## Pattern decision guide
See `references/patterns.md` for mandatory behavior and checklists.
- **Tables:** clear headings, appropriately sized columns, sorting/filtering/search when needed, visible active filters, pagination/total results, row actions, bulk selection when justified, loading/empty/error states, and mobile overflow/access alternative. Use `<table>` for ordinary tabular data; use ARIA grid only for genuinely spreadsheet-like keyboard interaction.
- **Forms:** visible labels, required vs optional, field-level validation, server error mapping, safe submission, unsaved-change warning when appropriate, accessible help/errors and sensible layout widths.
- **Dialog vs page:** confirmation for short actions; page or multi-step wizard for long/high-complexity forms. Manage focus, Escape, scroll, and restoration of focus.
- **Dashboards:** prioritize operational decisions and next actions, disclose metric scope/timezone/freshness, avoid decorative charts, align related time ranges and represent missing data accurately.
- **Status/feedback:** distinguish no-data, no-results, permission-denied, loading, failure, and success. Show recoverable actions where possible.
- **Navigation:** highlight active section, meaningful labels, predictable hierarchy and permission-aware display.
- **Responsive:** never hide critical controls; use horizontal scrolling where appropriate with discoverability, or task-appropriate compact alternatives.

## TinGO project-specific guidance (verify against repo)
Reference screenshot shows a TinGO workspace with left navigation (Inicio, Lugares, Multimedia, Asignaciones, Cuentas, Reportes), KPI cards, a visits chart, requests, published places and history. Do NOT infer underlying framework, API implementation or interaction behavior from that screenshot.
- Preserve TinGO green/orange visual identity and existing product language.
- Favor high-impact refinements: chart legend/date readability; data freshness and timezone clarity; dashboard information hierarchy; responsive KPI layout; explicit status meanings; table and form consistency across modules.
- Do not redesign public offline map screens with admin-density defaults; differentiate public map UX from admin workspace UX.
- Treat timestamps, visits, counts and published/draft/review states as domain data. Never fabricate or silently reinterpret metrics.

## Response contract (every execution)
1. **Current reality:** inspected files/screens and existing patterns.
2. **Problems ranked:** evidence, severity, user impact, and confidence.
3. **Proposed changes:** exact scope, rationale, expected UX gain and regression risks.
4. **Implementation:** only after user authorization when broad/sensitive; list changed files and patterns.
5. **Verification:** actual commands and results; manual and automated coverage; remaining issues.
6. **Next recommended iteration:** one small, well-defined module.

## Source precedence
1. Repository code and project requirements.
2. Accessibility standards and tested interaction patterns.
3. Existing design system/brand.
4. Carbon/Fluent patterns as references, adapted to the project.
5. Aesthetic preferences, only where they improve clarity without harming usability.

## References
- `references/design-system.md` — semantic tokens, visual hierarchy, density, app shell.
- `references/patterns.md` — CRUD tables, forms, dialogs, dashboards, statuses, responsive.
- `references/audit-checklist.md` — scoring and acceptance checklist.
- `references/sources.md` — authoritative links.

## Commands a user can give this agent
- "Audita el workspace de TinGO con enterprise-application-ui; no modifiques archivos todavía."
- "Aplica enterprise-application-ui solo al dashboard y conserva toda la lógica."
- "Revisa la pantalla Lugares: tablas, filtros, acciones y estados. Primero dame hallazgos y plan."
- "Verifica accesibilidad, teclado y responsive de los formularios sin cambiar la API."
