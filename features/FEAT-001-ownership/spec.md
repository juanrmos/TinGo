# FEAT-001: Business ownership assignment — Spec

## Goal

Let operators and administrators propose, submit and decide business-to-owner relationships through reviewed transactions, and let owners find their approved businesses and linked public pages.

## Status

Implemented locally; records dated 2026-10-22 to 2026-10-24.

## Requirements (link to docs/02-requirements)

- PLATFORM-FR-011, PLATFORM-FR-012 and PLATFORM-FR-013 (ownership transactions and accepted revision workflow)
- ACCESS-FR-007 (owners find current approved assignments and visit linked public pages)
- Source: [Owner decisions and delegated policies](../../docs/02-requirements/owner-decisions.md)
- Source: [Access and entry requirements](../../docs/02-requirements/access-entry-requirements.md)

## Acceptance criteria

Each record below carries its own scope, acceptance and executed evidence. This spec does not restate them.

## Out of scope

- Catalog content editing and full role dashboards stay separate (ownership-http-ui).

## Related design

- [Approval workflow](../../docs/03-design/data-platform/approval-workflow.md)
- [Revision storage and review transactions](../../docs/03-design/data-platform/revision-design.md)
- [API contract](../../docs/03-design/data-platform/api-contract.md)

## Records

Documents moved here from `docs/03-design/`. They keep their original wording, dates and checkpoint paths.

| Record | Role |
| --- | --- |
| [ownership-workflow-plan.md](records/ownership-workflow-plan.md) | Plan: reviewed ownership transaction slice (2026-10-22). |
| [ownership-http-ui-plan.md](records/ownership-http-ui-plan.md) | Plan: operator/admin proposal, submission and decision workflow. |
| [ownership-http-ui.md](records/ownership-http-ui.md) | Evidence: ownership proposals and review HTTP/UI (2026-10-23). |
| [owner-business-http-ui.md](records/owner-business-http-ui.md) | Evidence: assigned businesses and public pages (2026-10-24). |
