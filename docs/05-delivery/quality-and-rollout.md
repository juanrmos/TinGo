# Quality criteria, migration and verification

Status: proposed evaluation plan plus executed isolated database checks, updated 2026-10-22.
The draft DDL applied in disposable PostgreSQL 18.6; 96 SQL cases and two storage races passed; see
[validation record](validation.md). No project migration, benchmark, certification
or conformance assessment was performed. Static frontend reports and database
constraint cases do not validate an unimplemented backend.

Confirmed continuation: administrator approval is required for operator changes;
bulk migration remains deferred. The schema now models independent pending/live
revisions; review the [transaction proposal](../03-design/data-platform/revision-design.md) and validate
rejection, frozen snapshots, decision retries and stale approvals before M1.
See [accepted workflow](../03-design/data-platform/approval-workflow.md). References to deciding publication
below now mean designing the review mechanics, not reconsidering this requirement.

## Selected initial acceptance targets after delegated quality decision

The owner delegated point 5 of the closure review. Select these configurable
initial targets for the expanded [landing/dashboard/reporting scope](../02-requirements/landing-dashboard-alerts.md).
They are acceptance targets, not achieved measurements, uptime promises or ISO
mandates. Revisit from measured target-host evidence before public operation;
do not silently weaken them just to report a pass.

| ID / attribute | Selected target and verification profile | Evidence required |
| --- | --- | --- |
| PLATFORM-QR-010 Functional suitability | All role-boundary, pending-vs-published, owner-report assignment/base, metadata-only removal and restoration cases pass; zero forbidden data exposure or partial activation | Backend contract/transaction/failure tests linked to PLATFORM-FR-010–021; no frontend hiding as permission proof |
| PLATFORM-QR-011 Interaction/accessibility | Target WCAG 2.2 AA for owned landing/dashboard/catalog/report forms; 44×44 CSS-pixel primary touch controls, 200% zoom, keyboard/focus and labelled errors; complete editing at 320/360 CSS px without horizontal page scrolling | Manual keyboard/screen-reader/zoom review plus automated checks on recorded Android Chrome, iOS Safari and desktop Chrome/Firefox versions; emulation alone does not prove iOS support |
| PLATFORM-QR-012 Mobile responsiveness | In the established 360×800, 1.6 Mbps down/750 kbps up, 150 ms latency, 4× CPU-slowdown profile, primary landing/task controls usable within 4 seconds in at least 4/5 cold runs for each synthetic 30/100/200-place dataset; local feedback within 200 ms in 4/5 interactions | Separate per-size traces and actual device/profile; report external tile readiness separately, avoid bulk media loading; these sizes are tests, not launch quotas |
| PLATFORM-QR-013 Backend efficiency | Target p95 <=1 second for catalog/detail/dashboard reads and draft/report writes in a 10-minute synthetic target-host run with 200 places, 20 concurrent public readers and 5 authenticated writers; zero unexpected 5xx, expected conflicts reported separately | Record hardware, pool/config, request mix, sample count and database plans; exclude image byte transfer/external providers and induced outage cases. This profile is an engineering acceptance workload, not an estimate of actual visitors |
| PLATFORM-QR-014 Reliability | Failed saves/uploads/report sends are recoverable and cannot claim success; bounded timeout by 15 seconds for ordinary interactive requests; metrics failure never blocks catalog or login; repeated report ID/approval never duplicates effects | Deadline/race/retry tests, interrupted mobile flows and explicit reconnect feedback; no offline-write or automatic cross-device sync guarantee |
| PLATFORM-QR-015 Recoverability | Encrypted daily database+media-manifest backup outside the host; recovery point <=24 hours, restore <=4 hours on a functioning compatible target; retain 7 rolling daily snapshots initially | One timed restore, integrity/publication/media/owner checks, current opaque removal-manifest replay before access, cleanup-expiry evidence and selected storage/operator. Existing backup payloads are bounded recovery copies, not an audit archive; document their expiry instead of promising instant remote erasure |
| PLATFORM-QR-016 Privacy/analyzability | No raw analytics visitor stream or persistent visitor identifier by default; labelled aggregate views; removed content absent from audit and history; dashboards never show invented history | Synthetic aggregate checks, secret/query/PII allowlist tests, authorization matrix and redaction/restore drill. Proxy logs require separate minimization configuration |

[W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/) supplies accessibility criteria;
44-pixel controls are a TinGO target, not a claimed AA minimum.
[PostgreSQL backup guidance](https://www.postgresql.org/docs/current/backup.html)
informs backup/restore planning, not the selected 24-hour/4-hour targets.
Hardware allocation, off-host destination and operator access remain environment
inputs for implementation; targets are not validated by earlier static/SQL tests.

## Standards basis and limits (reference)

ISO/IEC 25010:2023 supplies a product quality model; ISO/IEC 25012:2008 supplies a
data quality model. ISO identifies the latter as confirmed in 2025. The official
public abstracts and available previews were consulted, not a purchased full-text
audit. These references guide the project criteria below; they do not prescribe
PostgreSQL, table structure, normal forms, specific targets or certification.
[ISO product quality reference](https://www.iso.org/standard/78176.html),
[ISO data quality reference](https://www.iso.org/standard/35736.html),
[ISO 25012 scope preview](https://www.iso.org/obp/ui/?_escaped_fragment_=iso:std:iso-iec:25012:ed-1:v1:en).

The following controls and tests are TinGO engineering proposals, not verbatim
standard requirements. Normalization and integrity follow the domain model and
relational design independently of the quality characteristic names. Numerical
availability, latency, freshness, retention and recovery targets remain for owner
review and operational measurement; do not silently promote historical proposed
budgets to accepted backend SLAs.

## Product quality evaluation map

| ID / quality focus | TinGO design control | Planned evidence |
| --- | --- | --- |
| PLATFORM-Q01 Functional suitability | Role matrix, assigned public page lookup and existing discovery contract | Admin/operator/owner/visitor journey and permission matrix |
| PLATFORM-Q02 Performance efficiency | Bounded pool, batched public projection and indexes | Query count/plans, payload/latency and concurrent edit measurements; retain separate 30/100/200 synthetic results |
| PLATFORM-Q03 Compatibility | Stable IDs/URLs and legacy catalog route | Existing parser/HTML/link contract regressions and both locales |
| PLATFORM-Q04 Interaction capability | Accessible login, discovery alternative and honest empty/error states | Keyboard/focus, narrow viewport, password manager and recovery review |
| PLATFORM-Q05 Reliability | Atomic writes, version checks and restore plan | Failure-injected transactions, stale-edit conflict and backup restoration |
| PLATFORM-Q06 Security | Server policies, scoped joins, secret isolation and revocable sessions | IDOR/role/CSRF/session-expiry checks and public-field leakage assertions |
| PLATFORM-Q07 Maintainability | Capability modules and pure domain validation | Import-boundary checks and unit/contract tests independent of framework/SQL |
| PLATFORM-Q08 Flexibility | Portable schema/storage adapter and no process-local session authority | Clean environment restore; two runtime instances sharing session/ownership state when needed |
| PLATFORM-Q09 Safety | Explicit verified arrival, reference-price caveats and withdrawal recovery | Wrong/missing destination and obsolete information scenarios; no implied guarantee of safe travel or live tariffs |

## Data quality evaluation map

| ID / quality focus | TinGO control | Planned measure or fixture |
| --- | --- | --- |
| DATA-Q01 Accuracy | Provenance review and separate marker/arrival coordinates | Known wrong-coordinate and unsupported-price fixtures rejected/held for review |
| DATA-Q02 Completeness | Publication gate; draft may remain incomplete | Missing required publication fields and missing translations/fallback cases |
| DATA-Q03 Consistency | FK/unique/checks and shared public projection | Orphan, duplicate translation, mismatched subtype and HTML/API parity checks |
| DATA-Q04 Credibility | Source citations and private photo-rights evidence | Source/evidence presence review; citation alone does not prove a claim |
| DATA-Q05 Currentness | Review/verification/validity dates distinct from edit time | Old reference fixtures preserve dates and do not acquire fresh verification on save |
| DATA-Q06 Accessibility | Localized public text and owner page links | Direct readable HTML and accessible error/empty states |
| DATA-Q07 Compliance | Approved content/privacy rules mapped to validation | Check the agreed rules explicitly; legal obligations require separate confirmation |
| DATA-Q08 Confidentiality | Public allowlists and private owner/session stores | Public JSON/HTML/assets contain no private account/rights data |
| DATA-Q09 Efficiency | Indexed owner lookup and batched children | Explain plans and query-count report with representative data |
| DATA-Q10 Precision | Decimal currency values and explicit coordinate scale | Money round-trip, zero/unknown/range tests; six coordinate decimals are storage resolution, not verified accuracy |
| DATA-Q11 Traceability | Actor/resource/version audit and editorial sources | Mutation/audit transaction parity and import origin reconciliation |
| DATA-Q12 Understandability | Stable glossary, units, audience and translated labels | Price interpretation and dictionary review against current examples |
| DATA-Q13 Availability | Readiness, failure feedback and PostgreSQL operations | DB/network outage drills; no unmeasured uptime claim |
| DATA-Q14 Portability | Versioned SQL, export/import and media manifest | Restore to a clean compatible PostgreSQL environment with stable URLs |
| DATA-Q15 Recoverability | Database plus media backup and tested recovery | Restore reconciles counts, FKs, revisions, ownership and media references |

Track observed values and failed records for each applicable check, then set
accepted targets with the owner. A correct schema cannot prove source truth,
photo rights, freshness, operational availability or successful recovery alone.

## Incremental implementation and migration

| Milestone | Work and dependencies | Reviewable completion / verification |
| --- | --- | --- |
| M0 Design review | Provisioning/review/content/session rules defined; ADR-013 selects Node/Astro adapter, PostgreSQL 18, pg and node-pg-migrate; host resources and hasher implementation remain | Selected stack, verified peer ranges and scoped tool install recorded; no deployment inference |
| M1 Database foundation | Versioned migration/storage subset validated in disposable databases; least-privilege migration vs runtime roles and application transactions remain | Passed lifecycle/storage tests; still require runtime role cannot change schema or update/delete audit records and verify real application transaction paths |
| M2 Import and public query slice | Dry-run all source files; explicit canonical mapping and stable IDs; reconcile missing arrivals/rights; parameterized read adapter and public projection | Exact field/count comparison, old `/catalog.json` consumer and new contract; no automatic publication of incomplete records |
| M3 Connected public pages | Node adapter/runtime, dynamic detail routes, runtime categories and DB-backed detail/media/pricing; preserve browser map modules | Same revision/content for map and public HTML; existing es/en URLs, no-JS article, recovery, category and geolocation regressions |
| M4 Identity and owner slice | Chosen admin provisioning, maintained password hasher, sessions, owner assignments and own-page endpoint; entry/login UI | Valid/invalid/expired/disabled sessions, role and cross-owner negative checks; owner opens exact anonymous page; no-page empty state |
| M5 Operator/admin editing | CRUD categories/places/prices, optimistic writes, transactions, revision/audit and approved publication/deletion policy | Concurrent edit, invalid child association, reference deletion, publication/media failures and rollback checks |
| M6 Operational readiness | Updated runtime/proxy/secrets, database persistence, media protection and backup/restore | Clean restore with database/media parity, failure drill, query/load report and remaining limitations reviewed before any deployment |

Bulk migration in M2 is explicitly deferred and is not authorized by the request
to continue revision design. An isolated synthetic public-query slice can validate
M2/M3 before any real catalog import. Administrator approval/history must exist
before activating imported content; the import audit exception grants no approval.

M2/M3 form the first database vertical slice: PostgreSQL -> public projection ->
current catalog consumer + public article. M4 follows the confirmed account and reviewed-assignment policies in
[owner decisions](../02-requirements/owner-decisions.md). These are implementation checkpoints, not claims of delivery.

### Import procedure

1. Inventory and hash the existing source files and media manifest; preserve all
   current IDs, proper names, coordinates, contact IDs, order, source dates and
   language fallback. No synthetic data in the real catalog import.
2. Build a deterministic, explicit import manifest for newly assigned UUIDs. The
   same import input reuses IDs, preventing duplicate photos/sources/items on retry.
   Conflicting target data aborts; do not overwrite later edits with blind upserts.
3. Dry-run checks classify valid drafts, eligible publication and unresolved
   claims. Do not infer businesses/owners from phone numbers, names or hotel
   websites. Business assignments require administrator input.
4. Apply to an isolated database in a transaction. Seed reference data separately
   from content; record `catalog.import` audit metadata without a fictitious user.
   Preserve incomplete records as drafts; review differences before cutover.
5. Compare normalized projections with current fixtures in both locales: every
   scalar, child order/count, source, admission narrative, room and rate. Public
   photo exclusions and unverified arrival facts must survive the mapping.
6. Verify all known URLs, unknown/withdrawn 404 recovery and query/fragment entry
   behavior. Decide whether direct public links bypass the new entry overlay;
   recommendation: preserve direct article access and location opt-in.
7. Freeze writes during final cutover or reconcile a recorded delta; activate one
   authoritative source for both JSON and HTML. Stop editing source fixtures as
   production content after acceptance. Keep the old bundle as historical recovery
   evidence, not a second writable truth.

### Recovery and migration safety

Before applying real migrations, review the concrete script and backup/restore
evidence. Prefer additive expand/backfill/validate/contract changes; destructive
steps require separate review. Reversing an empty test schema is different from
downgrading a database containing new owner accounts or operator edits.

The draft DDL does not implement row-level security, database grants, triggers
or stored write procedures. Initial authorization and revision/audit atomicity
depend on reviewed application use cases. A database credential with direct DML
rights can bypass that protocol; restrict its use to the application. If database-
enforced write auditing is required, design triggers/procedures and grants before
claiming bypass prevention. Runtime cannot own the schema or be a superuser.

Before cutover, restoring the old static release is straightforward. After new
writes, returning to an old fixture discards accepted edits and may republish
withdrawn content: stop writes, preserve the current database/media, reconcile
an export, and select a reviewed recovery route. A runtime rollback must remain
compatible with the database schema; do not automatically run destructive down
migrations. Restore the database and media to a consistent manifest/revision,
rotate restored sessions if necessary, and recheck owner scopes/publication.
RPO/RTO, backup location/frequency, retention and maintenance ownership remain open.

## Verification plan and present evidence

- Database integration: PK/FK/unique/null/check violations, contact ID scope,
  supported money states and locale rows; primary media replacement; category/
  business restrictions and draft-child cleanup.
- Application integration: two-writer version conflict; mid-transaction failure
  leaves no partial content/audit/revision; current role/ownership revocation;
  disabled account and last-administrator protection; referenced media withdrawal.
- Contract/browser: legacy JSON array, runtime categories, both locales, same
  public owner page, empty owner lookup, unauthenticated public access and private
  denial, session/cookie/CSRF behavior and no private field/asset leakage.
- Existing relevant checks after implementation: `npm.cmd run check`, `npm.cmd test`,
  `npm.cmd run build`, `npm.cmd run test:public-content`, release/container checks
  after runtime changes, and provider-free browser suites with mocked location
  and `?tiles=off`. Add meaningful PostgreSQL integration tests once runtime exists.
- Measure query plans, payloads, latency distributions, connection use and backup
  restore on representative environments. Existing static 30/100/200 evidence
  does not validate PostgreSQL/server concurrency or deployed capacity.

Initial design verification covered artifact consistency, links and whitespace.
The subsequent [database validation](validation.md) applied the draft and checked
51 storage/constraint cases in isolated PostgreSQL, including its known DML bypass
boundary. Versioned migrations are now implemented and validated as recorded
below; application transactions remain. No frontend tests are presented as
evidence for backend behavior.

The earlier base-schema check counted 26 tables; that count is historical.
Revision-design verification now checks table/column/reference/key/type structure,
index columns and local Markdown file links. See the latest handoff for executed
results. These are static checks, not a PostgreSQL parser, executed migration,
constraint/concurrency test or Mermaid rendering test. No local PostgreSQL
executable was found at that checkpoint. Subsequently Docker Desktop was started
and the official PostgreSQL test image was downloaded with command approval;
isolated validation and cleanup are recorded separately. No runtime package or
project database was installed.

Executed 2026-10-21: 29 tables, 42 FK column/type/target-key checks, 19 index
column checks and 25 local Markdown file links passed; superseded immediate
live-write API routes were absent. The local static checker initially failed to
recognize index formatting (adjacent parentheses and a multiline WHERE); its
matcher was corrected and the full check then passed. `git diff --check` passed.
The checker/reporting scripts are ignored workstation helpers under `.cache/`,
not an installed SQL validation tool. Backend behavior remains untested.

## Outstanding decisions

Implementation of the confirmed bootstrap/provisioning/reset and session policies;
submission cancellation, future cleanup and operational privacy/backup retention;
direct-link/mobile entry UX; real photo/arrival evidence and current source prices;
hasher implementation, SSR integration, homelab resources, backup targets and
deployment topology. Owner cardinality, PEN/USD, required type content, administrator
draft edits and latest-change review are defined in [owner decisions](../02-requirements/owner-decisions.md). Existing $0 subscription ceiling and no visitor location
upload remain constraints, not evidence of free operational capacity.

## Confirmed review policies and database verification

Administrators may author, submit and approve their own changes, with each actor
field recorded; operators still require administrator approval. All validation,
base-version and audit rules apply to self-approval. Drafts are retained without
automatic deletion. There is no draft TTL or hard-delete endpoint; future cleanup
needs a separate policy. Backup/session/personal-data retention is not decided by
the draft retention choice.

Run `python tests/postgres/validate.py --image` with the pinned digest in the
[suite runbook](../../tests/postgres/README.md). These tests verify DDL/storage
constraints, illustrative head reads and attribution; case 32 explicitly proves
the lack of database-enforced freeze. Authorization, approval/assignment concurrency, atomic approval
and public frontend parity remain application integration tests for a later slice.

## Historical scope validation — 2026-10-21

The extended draft passed 51 real PostgreSQL cases: current-owner uniqueness,
multi-business owner assignment, draft/active separation, explicit PEN/USD,
snapshot-scoped menu/dish keys, session timestamp/temporary credential shape and
controlled bootstrap audit, in addition to earlier review constraints. Static
checks found 32 tables, 51 compatible FK/target keys and 20 indexes. The earlier
29-table/32-case evidence above is historical. No bootstrap, password hashing,
idle expiry, authorization or approval service exists merely because these
storage cases pass; current-public application behavior is unchanged.

## Current storage validation — 2026-10-22

The 48-table draft passed 96 SQL cases plus two actual independent-connection
storage races. It adds report/review/aggregate/removal stores, opaque internal IDs,
erasable typed payloads and four triggers guarding revision redaction/resurrection.
All fixtures were rolled back or explicitly removed; the container was removed.
See [hashes, corrections and evidence limits](validation.md). This does not close
all PLATFORM-QR-010–016 targets or implement backend authorization, live publication,
media serving denial, all-copy erasure, manifest durability or restoration.

## Versioned migration execution — 2026-10-22

[ADR-013](../decisions/ADR-0013-connected-platform-stack.md) selects the stack and
[the runbook](../../database/README.md) defines versioned SQL/manifest ownership,
explicit target verification, transaction/order/advisory-lock policy and
forward-only recovery. Passed eight migration lifecycle checks, seven artifact
tests, 96 SQL cases and two storage races; source hashes and the transport
correction are in [validation](validation.md). Type checking and all 58 existing
application unit tests passed. Runtime grants, authorization and operational
restore remain gates; this is not full M1 or release readiness.
