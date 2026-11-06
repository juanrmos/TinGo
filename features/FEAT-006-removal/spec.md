# FEAT-006: Reviewed content removal — Spec

## Goal

Support reviewed, bounded removal of catalog content (scalar replacement, category retirement, prices, source menus, snapshot-path literals and contact numbers) with offline execution and restore replay.

## Status

Implementation slices recorded 2026-10-25; operational execution is documented in the runbooks.

## Requirements (link to docs/02-requirements)

- PLATFORM-FR-021
- Source: [Reports, metrics and removal design](../../docs/02-requirements/reports-metrics-removal-design.md)
- Source: [Owner decisions and delegated policies](../../docs/02-requirements/owner-decisions.md)

## Acceptance criteria

Each record below carries its own scope, acceptance and executed evidence. This spec does not restate them.

## Out of scope

- Removal scopes outside each slice fail closed; see each record.

## Runbooks

- [Removal manifest runbook](../../docs/05-delivery/runbooks/removal-manifest-runbook.md)
- [Removal execution runbook](../../docs/05-delivery/runbooks/removal-execution-runbook.md)

## Records

Documents moved here from `docs/03-design/`. They keep their original wording, dates and checkpoint paths.

| Record | Role |
| --- | --- |
| [scalar-category-removal.md](records/scalar-category-removal.md) | Scalar replacement and category retirement; shared opaque coverage. |
| [price-removal.md](records/price-removal.md) | Numeric price removal slice. |
| [menu-removal.md](records/menu-removal.md) | Source-menu removal slice. |
| [literal-removal.md](records/literal-removal.md) | Snapshot-path literal removal slice. |
| [contact-removal.md](records/contact-removal.md) | Contact-number removal slice. |
