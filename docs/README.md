# Documentation guide

Start here to find TinGO's specifications, engineering decisions, implementation
evidence and operating instructions. Folders group documents by responsibility;
they do not imply that a proposal has been approved or implemented.

## Joining the project

1. Read [current implementation status](project/implementation-status.md) for
   delivered behavior and remaining work.
2. Use the [repository guide](contributing/repository-structure.md) to locate code,
   understand allowed dependencies and run the relevant tests.
3. Read [requirements](product/requirements.md) and [UX flows](product/ux.md) before
   changing product behavior.
4. Consult the relevant area below and its dated evidence. The
   [session handoff](project/session-handoff.md) records continuation context;
   [project progress](project/project-progress.md) retains earlier checkpoints.

## Core documents

Each standard project document type maps to the files that currently play that
role. When documents disagree, the first listed source wins unless a dated
section states otherwise. This map only points to existing documents; it does not
consolidate or supersede them.

| Type | Canonical source | Supporting sources and notes |
| --- | --- | --- |
| Product requirements (PRD) | [Requirements baseline](product/requirements.md) and [product context](../PRODUCT.md) | Owner answers in [data-platform requirements](data-platform/requirements/owner-decisions.md) and [landing/dashboard/alerts](data-platform/requirements/landing-dashboard-alerts.md); [application readiness](quality/application-readiness.md) decides precedence and coverage. |
| Technical requirements (TRD) | [Connected stack](adr/ADR-013-connected-platform-stack.md), [frontend stack](adr/ADR-012-stack.md) and [Node ingress](adr/ADR-014-node-ingress.md) | [Data-platform architecture](data-platform/design/architecture.md), [quality targets and risks](quality/quality-and-risks.md). The general [architecture](architecture/architecture.md) retains superseded historical wording. |
| App flow | [UX flows](product/ux.md) | Staff flows: [approval workflow](data-platform/design/approval-workflow.md), [data flow](data-platform/design/data-flow.md) and [access pages](data-platform/identity/access-pages.md). |
| Design brief | [Design brief](product/design-brief.md) | Descriptive snapshot of implemented visual decisions with its inconsistencies and open owner decisions; [product context](../PRODUCT.md) and the [UX wireframe brief](product/ux.md) remain the sources for principles and structure. |
| Data schema | Versioned [migrations](../database/README.md) are the source of truth | [Relational model](data-platform/design/relational-model.md), [domain model](architecture/domain-model.md) and the generated [SQL review snapshot](data-platform/schema.proposed.sql). |
| Implementation plan | [Implementation status](project/implementation-status.md) | [Migration plan](data-platform/delivery/migration-plan.md), per-capability `*-plan.md` files in their owning areas and the [session handoff](project/session-handoff.md). There is no single master plan. |

## Documentation areas

Current application closure: [requirement coverage, prioritized gaps and automated acceptance](quality/application-readiness.md).

Connected operations continuation: [dataset-bound persistent storage](deployment/persistent-storage.md).

Backup transport preparation: [encrypted export and isolated recovery](deployment/encrypted-backups.md).

External backup transport: [Amazon S3 upload, retention and version-pinned recovery](deployment/off-host-backups.md).
Offline recovery: [coordinated database/media backups](deployment/coordinated-backups.md).
Operational checks and expiry: [backup retention](deployment/backup-retention.md).

| Area | Responsibility and entry points |
| --- | --- |
| `project/` | Current [status](project/implementation-status.md), [progress](project/project-progress.md) and [handoff](project/session-handoff.md). |
| `contributing/` | [Local connected startup](contributing/local-development.md), [repository structure](contributing/repository-structure.md), placement rules and contributor verification commands. |
| `product/` | [Requirements](product/requirements.md), [UX](product/ux.md), [design brief](product/design-brief.md), [content collection](product/content.md) and [access/entry requirements](product/access-entry-requirements.md). |
| `architecture/` | Application [architecture and candidate index](architecture/architecture.md) and [domain model](architecture/domain-model.md). |
| `adr/` | Stable decision IDs: [map/tile candidates](adr/ADR-001-002-map.md), [frontend stack](adr/ADR-012-stack.md), [connected stack](adr/ADR-013-connected-platform-stack.md) and [checked Node ingress](adr/ADR-014-node-ingress.md). |
| `frontend/discovery/` | [Category discovery](frontend/discovery/category-discovery-plan.md), [category presentation](frontend/discovery/category-presentation-review.md), [map controls](frontend/discovery/map-panel-review.md) and [PWA foundation](frontend/discovery/pwa-foundation.md). |
| `frontend/location/` | [Live location](frontend/location/live-location-review.md), [entry policy](frontend/location/automatic-entry-location.md), [provincial boundaries](frontend/location/boundary-review.md), [coverage/directions](frontend/location/province-coverage-directions.md) and their earlier plans/reviews. |
| `frontend/places/` | [Public URLs/content](frontend/places/public-place-plan.md), [cards](frontend/places/context-place-card-review.md), [modal details](frontend/places/place-modal-review.md), [contacts](frontend/places/contacts-review.md), [hotel review](frontend/places/hotel-content-review.md) and [content research](frontend/places/place-content-research.md). |
| `frontend/workspace/` | [Workspace translations](frontend/workspace/workspace-i18n.md): dictionaries, language binding, adding keys and untranslated data. [Redesign progress](frontend/workspace/workspace-redesign-progress.md): Inicio and Lugares status, verification and next steps. |
| `frontend/recovery/` | Independent catalog, photo, map and detail [recovery behavior](frontend/recovery/recovery-review.md). |
| `data-platform/` | [Connected platform index](data-platform/README.md), organized into requirements, design, identity, catalog and delivery. |
| `quality/` | [Quality targets and risks](quality/quality-and-risks.md), [performance evidence](quality/performance-review.md), [modular review](quality/modular-organization-review.md), [baseline corrections](quality/baseline-remediation.md) and [skill usage report](quality/skill-usage-report-2026-10-26.md). |
| `deployment/` | [Dokploy runbook](deployment/dokploy.md), [checked Node ingress](deployment/trusted-ingress.md), [connected Node image](deployment/connected-container.md), [runtime files/database TLS](deployment/runtime-secrets.md), [verification](deployment/verification.md), [staging basemap](deployment/staging-basemap.md), [security remediation](deployment/security-remediation.md) and delivery reviews. |
| `history/first-increment/` | Earlier [implementation proposal](history/first-increment/first-increment-plan.md), [first-slice authorization](history/first-increment/first-slice-authorization.md), [INC-11 authorization](history/first-increment/inc-11-authorization.md), [prototype brief](history/first-increment/inc-11-map-prototype-brief.md) and [sample](history/first-increment/inc-11-sample-places.md). |

## Reading status and evidence

Use `project/implementation-status.md` for the current delivery checkpoint.
Specifications, candidate decisions and plans may contain proposed or deferred
work; a folder name never changes that status. Moving a document does not grant
implementation, infrastructure or deployment approval.

Historical sections retain their dates, original commands, source paths and
reported results. Navigable Markdown links follow the new locations. Translate
old commands using the current repository guide rather than treating a historical
test count or source path as current evidence. Accepted ADR IDs remain stable.
`history/` groups the first-increment package; dated history also remains within
the owning topic and the append-only progress/handoff documents.

## Adding or moving documentation

- Put a document in its owning area. Use a capability subfolder when several
  documents share one responsibility; avoid a flat catch-all or empty future folders.
- Make its purpose clear: a how-to gives steps, reference defines facts/contracts,
  explanation records rationale, and a tutorial teaches a complete learning task.
  Follow existing naming and state whether a proposal is accepted or implemented.
- Link to the owning document instead of duplicating requirements, contracts or
  evidence. Update this index or the data-platform index when adding an entry point.
- When moving a document, repair links both within it and in its callers. Include
  repository/test/tool READMEs and document generators in the review. Verify target
  files and fragments; preserve historical result text and code blocks.
- Keep the generated [SQL review snapshot](data-platform/schema.proposed.sql) at
  its stable tooling path. Versioned migrations remain the source of truth;
  [database verification](../database/README.md) governs snapshot updates.

The 2026-10-23 documentation follow-up relocates 59 Markdown files and adds this
index. It changes organization and navigation; it introduces no product behavior.

## Verification of this reorganization — 2026-10-23

The local review resolved all 599 relative Markdown links and section fragments
across repository documents, with zero missing targets or anchors. Every document
under `docs/` is reachable from this index. All 59 moves have one destination and
no forwarding copy; dated command/code blocks are preserved. Outside the six
existing navigation/status summaries, 98 documents differ only in link locations.

The performance generator was executed against the existing measured evidence
with an ignored temporary output. Its result exactly matches
`docs/quality/performance-review.md`, including the repaired method link. This
reproduces a report; it does not rerun performance measurements.

`npm.cmd run db:verify` validates all nine migration checksums and the unchanged
SQL snapshot; `npm.cmd run test:database-tools` passes all eight artifact tests.
`git diff --check` passes. Audit results are local in
`.cache/docs-layout/verification.json`. Application/browser/database integration
suites were not rerun: this change touches Markdown and the report generator's
output/link paths, with no application, migration or database-tool changes.

The owner approved commit and normal push of this documentation follow-up to
`origin/feature/modular-refactor-http-identity`. The containing commit delivers
the reorganization. Existing product implementation priorities and deployment
acceptance limits are unchanged; source delivery does not merge or deploy it.
