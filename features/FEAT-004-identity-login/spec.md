# FEAT-004: Identity, login and database roles — Spec

## Goal

Provide account identity, sessions, password policy and database role isolation, exposed through opt-in HTTP identity and the login and own-password UI.

## Status

Implemented locally (2026-10-23); the modal login composition is superseded by the full-page access flow, while HTTP and password controls remain applicable.

## Requirements (link to docs/02-requirements)

- PLATFORM-FR-010 to PLATFORM-FR-016 and PLATFORM-FR-021
- PLATFORM-QR-010 and PLATFORM-QR-014 to PLATFORM-QR-016
- Source: [Owner decisions and delegated policies](../../docs/02-requirements/owner-decisions.md)
- Source: [Access and entry requirements](../../docs/02-requirements/access-entry-requirements.md)

## Acceptance criteria

Each record below carries its own scope, acceptance and executed evidence. This spec does not restate them.

## Out of scope

- Each slice states its own limits (for example, the identity transaction slice authorizes no HTTP route, real bootstrap or Node/SSR deployment).

## Related design

- [Access pages](../../docs/03-design/identity/access-pages.md)
- [API contract](../../docs/03-design/data-platform/api-contract.md)

## Records

Documents moved here from `docs/03-design/`. They keep their original wording, dates and checkpoint paths.

| Record | Role |
| --- | --- |
| [identity-implementation-plan.md](records/identity-implementation-plan.md) | Plan: identity transaction slice. |
| [database-role-plan.md](records/database-role-plan.md) | Plan: database role isolation. |
| [http-identity-plan.md](records/http-identity-plan.md) | Plan: HTTP identity slice. |
| [login-ui-plan.md](records/login-ui-plan.md) | Plan: login and password-change UI (superseded in part by access pages). |
| [http-identity.md](records/http-identity.md) | Evidence: opt-in HTTP identity runbook and executed evidence. |
| [login-ui.md](records/login-ui.md) | Evidence: login and own-password UI (superseded in part by access pages). |
