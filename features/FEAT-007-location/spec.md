# FEAT-007: Location and provincial boundary — Spec

## Goal

Center discovery on the visitor through live location, restrict it to the Leoncio Prado province and provide directions from the current location.

## Status

Live location implemented locally on 2026-10-19; the one-shot geolocation records are superseded historical checkpoints.

## Requirements (link to docs/02-requirements)

- D-01 province boundary and reference point (requirements baseline)
- Source: [Requirements baseline](../../docs/02-requirements/requirements.md)
- Source: [Owner decisions and delegated policies](../../docs/02-requirements/owner-decisions.md)

## Acceptance criteria

Each record below carries its own scope, acceptance and executed evidence. This spec does not restate them.

## Out of scope

- One-shot behavior in the geolocation and automatic-entry records is superseded by live-location-review.

## Related design

- [Province coverage and directions](../../docs/03-design/frontend/location/province-coverage-directions.md)

## Records

Documents moved here from `docs/03-design/`. They keep their original wording, dates and checkpoint paths.

| Record | Role |
| --- | --- |
| [live-location-proposal.md](records/live-location-proposal.md) | Plan: accepted live-location proposal. |
| [live-location-review.md](records/live-location-review.md) | Evidence: live visitor location implementation and review. |
| [geolocation-plan.md](records/geolocation-plan.md) | Superseded plan: one-shot discovery geolocation. |
| [geolocation-review.md](records/geolocation-review.md) | Superseded review: one-shot geolocation implementation. |
| [automatic-entry-location.md](records/automatic-entry-location.md) | Superseded review: automatic discovery entry location. |
| [province-boundary-plan.md](records/province-boundary-plan.md) | Plan: provincial discovery implementation. |
| [boundary-review.md](records/boundary-review.md) | Review: Leoncio Prado boundary extraction (source provenance). |
