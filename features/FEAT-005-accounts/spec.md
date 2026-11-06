# FEAT-005: Administrator account management — Spec

## Goal

Let administrators provision and manage operator and owner accounts through lifecycle services and an HTTP and UI workflow.

## Status

Implemented locally; records dated 2026-10-23.

## Requirements (link to docs/02-requirements)

- PLATFORM-FR-010 and PLATFORM-FR-011, with the identity policies in owner decisions
- Source: [Owner decisions and delegated policies](../../docs/02-requirements/owner-decisions.md)
- Source: [Access and entry requirements](../../docs/02-requirements/access-entry-requirements.md)

## Acceptance criteria

Each record below carries its own scope, acceptance and executed evidence. This spec does not restate them.

## Out of scope

- No real provisioning or deployment; the HTTP/UI increment adds no migrations or new dependencies.

## Related design

- [Access pages](../../docs/03-design/identity/access-pages.md)
- [API contract](../../docs/03-design/data-platform/api-contract.md)

## Records

Documents moved here from `docs/03-design/`. They keep their original wording, dates and checkpoint paths.

| Record | Role |
| --- | --- |
| [account-lifecycle-plan.md](records/account-lifecycle-plan.md) | Plan: administrator account lifecycle services and migration. |
| [account-http-ui-plan.md](records/account-http-ui-plan.md) | Plan: administrator account HTTP/UI increment. |
| [account-http-ui.md](records/account-http-ui.md) | Evidence: administrator account management. |
