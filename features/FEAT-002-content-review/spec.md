# FEAT-002: Catalog content review — Spec

## Goal

Store reviewed catalog content as grouped revisions and provide the protected browser editing and administrator review path over that storage.

## Status

Implemented; records dated 2026-10-23.

## Requirements (link to docs/02-requirements)

- PLATFORM-FR-011 and PLATFORM-FR-012 (accepted revision workflow)
- Source: [Owner decisions and delegated policies](../../docs/02-requirements/owner-decisions.md)

## Acceptance criteria

Each record below carries its own scope, acceptance and executed evidence. This spec does not restate them.

## Out of scope

- Image upload/processing, owner lookup and production rollout were separate work (see content-review-plan).

## Related design

- [Approval workflow](../../docs/03-design/data-platform/approval-workflow.md)
- [Revision storage and review transactions](../../docs/03-design/data-platform/revision-design.md)
- [API contract](../../docs/03-design/data-platform/api-contract.md)

## Records

Documents moved here from `docs/03-design/`. They keep their original wording, dates and checkpoint paths.

| Record | Role |
| --- | --- |
| [content-review-plan.md](records/content-review-plan.md) | Plan: catalog content review storage slice. |
| [content-http-ui.md](records/content-http-ui.md) | Evidence: catalog content HTTP and workspace. |
