# Documentation guide

Start here to find TinGO's specifications, engineering decisions, implementation
evidence and operating instructions. Folders group documents by responsibility;
they do not imply that a proposal has been approved or implemented.

## Joining the project

1. Read [current implementation status](05-delivery/implementation-status.md) for
   delivered behavior and remaining work.
2. Use the [repository guide](04-engineering/repository-structure.md) to locate code,
   understand allowed dependencies and run the relevant tests.
3. Read [requirements](02-requirements/requirements.md) and [UX flows](03-design/ux.md) before
   changing product behavior.
4. Consult the relevant area below and its dated evidence. The
   [session handoff](05-delivery/session-handoff.md) records continuation context;
   [project progress](archive/project-progress.md) retains earlier checkpoints.

## Core documents

Each standard project document type maps to the files that currently play that
role. When documents disagree, the first listed source wins unless a dated
section states otherwise. This map only points to existing documents; it does not
consolidate or supersede them.

| Type | Canonical source | Supporting sources and notes |
| --- | --- | --- |
| Product requirements (PRD) | [Requirements baseline](02-requirements/requirements.md) and [product context](../PRODUCT.md) | Owner answers in [data-platform requirements](02-requirements/owner-decisions.md) and [landing/dashboard/alerts](02-requirements/landing-dashboard-alerts.md); [application readiness](05-delivery/application-readiness.md) decides precedence and coverage. |
| Technical requirements (TRD) | [Connected stack](decisions/ADR-0013-connected-platform-stack.md), [frontend stack](decisions/ADR-0012-stack.md) and [Node ingress](decisions/ADR-0014-node-ingress.md) | [Data-platform architecture](03-design/data-platform/architecture.md), [quality targets and risks](04-engineering/quality-and-risks.md). The general [architecture](03-design/architecture/architecture.md) retains superseded historical wording. |
| App flow | [UX flows](03-design/ux.md) | Staff flows: [approval workflow](03-design/data-platform/approval-workflow.md), [data flow](03-design/data-platform/data-flow.md) and [access pages](03-design/identity/access-pages.md). |
| Design brief | [Design brief](01-product/design-brief.md) | Descriptive snapshot of implemented visual decisions with its inconsistencies and open owner decisions; [product context](../PRODUCT.md) and the [UX wireframe brief](03-design/ux.md) remain the sources for principles and structure. |
| Data schema | Versioned [migrations](../database/README.md) are the source of truth | [Relational model](03-design/data-platform/relational-model.md), [domain model](03-design/architecture/domain-model.md) and the generated [SQL review snapshot](data-platform/schema.proposed.sql). |
| Implementation plan | [Implementation status](05-delivery/implementation-status.md) | [Migration plan](05-delivery/migration-plan.md), per-capability `*-plan.md` files in their owning areas and the [session handoff](05-delivery/session-handoff.md). There is no single master plan. |

## Documentation areas

Current application closure: [requirement coverage, prioritized gaps and automated acceptance](05-delivery/application-readiness.md).

Connected operations continuation: [dataset-bound persistent storage](05-delivery/deployment/persistent-storage.md).

Backup transport preparation: [encrypted export and isolated recovery](05-delivery/deployment/encrypted-backups.md).

External backup transport: [Amazon S3 upload, retention and version-pinned recovery](05-delivery/deployment/off-host-backups.md).
Offline recovery: [coordinated database/media backups](05-delivery/deployment/coordinated-backups.md).
Operational checks and expiry: [backup retention](05-delivery/deployment/backup-retention.md).

| Phase | Responsibility and entry points |
| --- | --- |
| `01-product/` | Product context for decisions: [vision](01-product/vision.md), [scope](01-product/scope.md), [glossary](01-product/glossary.md), [design brief](01-product/design-brief.md), [content collection](01-product/content.md) and [place content research](01-product/place-content-research.md). The product statement lives in [PRODUCT.md](../PRODUCT.md). |
| `02-requirements/` | What must be true: [requirements baseline](02-requirements/requirements.md), [access/entry requirements](02-requirements/access-entry-requirements.md), [owner decisions](02-requirements/owner-decisions.md), [requirements review](02-requirements/requirements-review.md), [landing/dashboard/alerts](02-requirements/landing-dashboard-alerts.md) and [reports/metrics/removal design](02-requirements/reports-metrics-removal-design.md). |
| `03-design/` | Lasting design: [UX flows](03-design/ux.md); `architecture/` ([architecture](03-design/architecture/architecture.md), [domain model](03-design/architecture/domain-model.md)); `data-platform/` ([connected platform index](03-design/data-platform/README.md) with architecture, data flow, relational model, API contract and approval workflow); [access pages](03-design/identity/access-pages.md); [connected public runtime](03-design/catalog/connected-server.md); and the frontend contracts [category presentation](03-design/frontend/discovery/category-presentation-review.md), [province coverage and directions](03-design/frontend/location/province-coverage-directions.md), [workspace translations](03-design/frontend/workspace/workspace-i18n.md), [workspace visual alignment](03-design/frontend/workspace/visual-reference-alignment.md) and [workspace shared components](03-design/frontend/workspace/shared-components.md). Plans and delivery evidence live in `features/`. |
| `04-engineering/` | How to work on it: [coding standards](04-engineering/coding-standards.md), [testing strategy](04-engineering/testing-strategy.md), [security](04-engineering/security.md), [local development](04-engineering/local-development.md), [repository structure](04-engineering/repository-structure.md), [quality targets and risks](04-engineering/quality-and-risks.md) and [performance evidence](04-engineering/performance-review.md). |
| `05-delivery/` | Status and operation: [implementation status](05-delivery/implementation-status.md), [session handoff](05-delivery/session-handoff.md), [definition of done](05-delivery/definition-of-done.md), [application readiness](05-delivery/application-readiness.md), [migration plan](05-delivery/migration-plan.md), [quality/rollout](05-delivery/quality-and-rollout.md), [validation](05-delivery/validation.md); `deployment/` ([Dokploy](05-delivery/deployment/dokploy.md), [ingress](05-delivery/deployment/trusted-ingress.md), [Node image](05-delivery/deployment/connected-container.md), [runtime secrets](05-delivery/deployment/runtime-secrets.md), [verification](05-delivery/deployment/verification.md), [security remediation](05-delivery/deployment/security-remediation.md)); and `runbooks/` ([removal manifest](05-delivery/runbooks/removal-manifest-runbook.md), [removal execution](05-delivery/runbooks/removal-execution-runbook.md)). |
| `decisions/` | Architecture decision records with stable IDs: [map/tile candidates](decisions/ADR-0001-0002-map.md), [frontend stack](decisions/ADR-0012-stack.md), [connected stack](decisions/ADR-0013-connected-platform-stack.md) and [checked Node ingress](decisions/ADR-0014-node-ingress.md). |
| [`features/`](../features/README.md) | One folder per capability (`FEAT-001` to `FEAT-014`): a `spec.md` plus `records/` with the dated plans, reviews and executed evidence moved out of `03-design/`. Start at the [feature index](../features/README.md). |
| `archive/` | Dated and superseded records kept as evidence, not current guidance: [handoff archive 2026-10-18 to 10-27](archive/session-handoff-2026-10-18-to-27.md), [status archive 2026-10-23 to 10-26](archive/implementation-status-2026-10-23-to-26.md), [project progress](archive/project-progress.md), `first-increment/` ([plan](archive/first-increment/first-increment-plan.md), [first-slice authorization](archive/first-increment/first-slice-authorization.md), [INC-11 authorization](archive/first-increment/inc-11-authorization.md), [prototype brief](archive/first-increment/inc-11-map-prototype-brief.md), [sample places](archive/first-increment/inc-11-sample-places.md)), `quality/` ([modular review](archive/quality/modular-organization-review.md), [baseline corrections](archive/quality/baseline-remediation.md), [skill usage report](archive/quality/skill-usage-report-2026-10-26.md)) and `deployment/` ([pre-delivery review](archive/deployment/pre-delivery-review.md), [commit review](archive/deployment/commit-review.md)). |
| `data-platform/` | Only the generated [SQL review snapshot](data-platform/schema.proposed.sql), kept at its stable path because database tooling reads it. |

## Reading status and evidence

Use `05-delivery/implementation-status.md` for the current delivery checkpoint.
Specifications, candidate decisions and plans may contain proposed or deferred
work; a folder name never changes that status. Moving a document does not grant
implementation, infrastructure or deployment approval.

Historical sections retain their dates, original commands, source paths and
reported results. Navigable Markdown links follow the current locations. Translate
old commands using the current repository guide rather than treating a historical
test count or source path as current evidence. ADR numbers are unchanged; file
names pad them to four digits (for example `ADR-013` is
`decisions/ADR-0013-connected-platform-stack.md`). `archive/` holds the
first-increment package and other dated reviews; dated history also remains within
the owning topic and the append-only handoff document.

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

The 2026-11-06 clarity follow-up moves 42 plan, review and evidence documents from
`03-design/` into `features/FEAT-NNN-*/records/` (03-design drops from 57 to 15 files),
archives the 2026-10-18 to 10-27 sections of the handoff and the 2026-10-23 to 10-26
sections of the implementation status (both moved verbatim), and adds the vision, scope,
glossary, coding standards, testing strategy, security and definition-of-done summaries.
Documents keep their wording; only links, paths and index text changed.

The 2026-11-06 reorganization adopts the numbered phase layout of the
`project-docs-structure` convention: 106 documents move into `01-product` to
`05-delivery`, `decisions/` and `archive/` with `git mv`, ADR file names gain four
digits, and relative links, README/test/tool references and the performance
report default output are updated. Only `data-platform/schema.proposed.sql` keeps its
path. No document content changed other than links, paths and index text; the
verification sections below describe the earlier layout and keep their original paths.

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
`docs/04-engineering/performance-review.md`, including the repaired method link. This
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
