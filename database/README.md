# TinGO versioned database migrations

Offline operations: [coordinated database/media backup and verified recovery](../docs/05-delivery/deployment/coordinated-backups.md)
uses existing migration membership and adds no migration or runtime grants.

Architecture: [ADR-013](../docs/decisions/ADR-0013-connected-platform-stack.md).
Scope: PostgreSQL 18, versioned clean installation and upgrades between these
versions. Separate role bootstrap and restricted identity transaction grants are
available in the tooling. An offline first-administrator CLI is implemented but
has not been run against a real environment; no real catalog import or deployment
is performed. [Plan](../docs/05-delivery/migration-plan.md) and
[executed evidence](../docs/05-delivery/validation.md) record traceability.

## Sources and versions

Migration twenty-four adds proposal management: a current draft can be discarded (state `discarded`, kept for
audit and reserved identities, never deleted), a proposal carries an optional title, the reviewer can leave a short
note when deciding, and the catalog list and proposal detail report the author and decision context. The title and
note share the erasable `request_review_notes` row, so the reviewed `review_note` removal scope covers both. All
twenty-four prior checksums are preserved.

Migration twenty-three adds [literal snapshot-path removal](../features/FEAT-006-removal/records/literal-removal.md).
Bounded paths select source text without command-line values. Embedded copies
within one place or an explicitly reviewed group derive opaque snapshot coverage;
each affected place receives restore markers. All twenty-two prior files remain.

Migration twenty-two adds [reviewed source-menu removal](../features/FEAT-006-removal/records/menu-removal.md).
Section/dish/child-quote identities and localized menu names/features cover
structural reuse and copied text within one place. Existing opaque restore
coverage remains; all preceding twenty-one files/checksums are preserved.

Migration twenty-one adds [reviewed numeric price removal](../features/FEAT-006-removal/records/price-removal.md).
PEN/USD source revisions select numeric bounds by currency/charging unit, covering
copies across quote aliases, audience/order changes and moved range bounds within
the same place. Existing opaque restore coverage and prior checksums are preserved.

Migration twenty adds [reviewed contact-number removal](../features/FEAT-006-removal/records/contact-removal.md).
Phone/WhatsApp source-channel sets cover matching numbers in either channel of
the same place, regardless of contact identity or order. Existing opaque coverage
and recovery fences apply; previous checksums and runtime grants stay unchanged.

Migration nineteen adds [reviewed scalar replacement and category retirement](../features/FEAT-006-removal/records/scalar-category-removal.md).
Exact scalar copies in one place and references to a withdrawn category derive
opaque snapshot coverage for the existing offline erasure/replay flow. Clean
approved replacement publications survive. Previous checksums and runtime grants
remain unchanged.

Migration eighteen adds [reviewed shared-resource removal](../docs/05-delivery/runbooks/removal-execution-runbook.md):
offline plans for media, sources and businesses after grouped approved replacement
or withdrawal. Exact affected snapshots are redacted while clean publications
remain usable. Restore replay also composes with subsequent whole-place erasure.
All previous checksums and runtime grants are preserved.

Migration seventeen adds [management directories](../features/FEAT-013-management-directories/records/management-lists-search.md):
administrator account search and staff business/active-owner/assignment-proposal
search. Two passive security-definer functions receive narrow runtime EXECUTE
grants, with no new tables or raw private reads. Previous hashes remain unchanged.

Migration sixteen adds [reviewed removal execution, private cleanup leases and
offline restore replay](../docs/05-delivery/runbooks/removal-execution-runbook.md).
Maintenance is checked before each application database query. All erasure,
worker and replay functions remain offline-only; runtime gains only the boolean
availability check and its existing guarded restore proof. Earlier hashes remain
unchanged. No real database or filesystem cleanup is part of source verification.

Migration fourteen adds [administrator aggregate metrics](../features/FEAT-012-admin-dashboard/records/dashboard-http-ui.md).
Migration fifteen adds [removal manifest export, status and restore verification](../docs/05-delivery/runbooks/removal-manifest-runbook.md),
including two narrow runtime grants and private completion/coverage guards. Earlier
hashes are preserved. The offline manifest command requires an explicit restricted
migration connection and independently retained directory; it does not execute erasure.

The thirteenth migration adds [owner price reports and staff triage](../features/FEAT-010-price-reports/records/price-reports-http-ui.md)
over the existing metadata tables, with four restricted runtime EXECUTE grants.
The first twelve SQL files remain unchanged; internal report helpers and raw
private tables remain inaccessible to the runtime.

The twelfth migration adds [assigned-business public-page lookup](../features/FEAT-001-ownership/records/owner-business-http-ui.md)
with one narrow runtime EXECUTE grant. The first eleven checksums are unchanged.
No new table or private-table read privilege is introduced.

The tenth migration adds [protected catalog workspace reads and source
registration](../features/FEAT-002-content-review/records/content-http-ui.md). The eleventh adds
[private image reservations and rights review](../features/FEAT-011-media-upload/records/media-upload-http-ui.md).
The preceding ten checksums remain unchanged. Upload adds five narrow management
EXECUTE grants; raw private-table and internal-helper access stay denied.

For the managed local application, `npm start` provisions an isolated Docker
database, applies these existing migrations and bootstraps one local administrator.
An empty managed local catalog also receives the five versioned reference places
once through an atomic legacy bootstrap; later edits and accounts are preserved.
This local-only import is separate from migrations and normal editorial validation.
See [local development](../docs/04-engineering/local-development.md). This does not
provision, migrate or deploy a production database.

| Version / file | Content | Requirements |
| --- | --- | --- |
| `1792627200000_platform_core.sql` | Identity, ownership, catalog envelopes/erasable payloads, base removal metadata and audit; locales/roles/catalog singleton seeds only | PLATFORM-FR-010–016/021 |
| `1792627200001_reports_metrics_cleanup.sql` | Price reports/reviews, removal targets, transient locators/outbox, aggregate route/day counters | PLATFORM-FR-018/020/021 |
| `1792627200002_revision_redaction_guards.sql` | Four triggers and two functions preventing marked revision-payload resurrection | PLATFORM-FR-021 |
| `1792627200003_identity_sessions.sql` | Controlled administrator bootstrap, credential/session primitives and atomic password-change/audit; isolated `tingo_identity` schema | PLATFORM-FR-010; selected session policy |
| `1792627200004_account_lifecycle.sql` | Administrator account projection, temporary provisioning/reset, versioned access changes and last-active-administrator protection | PLATFORM-FR-010/011; account lifecycle policy |
| `1792627200005_ownership_review.sql` | Private business preparation, versioned ownership drafts, frozen submission, atomic approval/rejection and decision retries; isolated `tingo_review` schema | PLATFORM-FR-011/012/013 |
| `1792627200006_content_review.sql` | Typed place/category snapshots, grouped content/ownership activation, publication validation, private logical-ID registry and fixed-search-path redaction triggers | PLATFORM-FR-011–016 |
| `1792627200007_public_projection.sql` | Shared STABLE public catalog/detail projection, private eligibility view and current approved-media locator | Public projection/withdrawal contract |
| `1792627200008_http_identity.sql` | Private shared authentication reservations/cooldowns and two narrow runtime function grants | HTTP identity throttle policy |
| `1792627200009_catalog_workspace.sql` | Passive staff catalog/live snapshot lookup and immutable source registration | Protected catalog editing |
| `1792627200010_media_uploads.sql` | Private media reservations, creator-only finalization, bounded lookup/quota and administrator rights review | Image validation and publication rights policy |
| `1792627200011_owner_businesses.sql` | Current approved owner assignments and eligible public-page lookup | Owner public-page access |
| `1792627200012_price_reports.sql` | Scoped owner price context/report/history and staff versioned triage | PLATFORM-FR-020 |
| `1792627200013_dashboard_metrics.sql` | Live administrator summaries and bounded allowlisted UTC page-view collection | PLATFORM-FR-018 |
| `1792627200014_removal_manifest.sql` | Dataset-bound independent manifest export/acknowledgement, completion guards, private status and configured restore proof | PLATFORM-FR-021 / QR-015 prerequisite |
| `1792627200015_removal_execution.sql` | Reviewed whole-place scope, immutable resource fences, atomic erasure/rebucketing, cleanup leases, persistent maintenance and restore replay/reconciliation receipts | PLATFORM-FR-021 / QR-015 operational slice |
| `1792627200016_management_directory.sql` | Passive administrator account search, staff business/active-owner candidates and author-scoped assignment proposal pages | Account/ownership HTTP/UI follow-up |
| `1792627200017_shared_resource_removal.sql` | Reviewed grouped resource replacement, derived historical/draft redaction, retained publication fences and composable whole-place replay | PLATFORM-FR-021 bounded shared-resource slice |
| `1792627200018_scalar_category_removal.sql` | Reviewed exact scalar replacement, grouped category retirement and removed-category reference fences | PLATFORM-FR-021 bounded scalar/category slice |
| `1792627200019_contact_number_removal.sql` | Reviewed source-channel number sets, contact aliases and cross-channel snapshot coverage | PLATFORM-FR-021 bounded contact slice |
| `1792627200020_price_amount_removal.sql` | Reviewed currency/unit numeric bounds, quote aliases and min/max position changes | PLATFORM-FR-021 bounded numeric-price slice |
| `1792627200021_menu_removal.sql` | Reviewed source-menu identities, dish/section text aliases and opaque recovery coverage | PLATFORM-FR-021 bounded menu slice |
| `1792627200022_literal_snapshot_removal.sql` | Bounded snapshot paths, literal string copies, explicit reviewed groups and per-place opaque recovery coverage | PLATFORM-FR-021 place-snapshot literal slice |
| `1792627200023_catalog_workspace_columns.sql` | Catalog workspace rows add place kind, category name and approval time | Protected catalog editing |
| `1792627200024_proposal_management.sql` | `discarded` draft state and function, optional proposal title and reviewer note in the erasable review text, author and decision context on the catalog list and proposal detail | Protected catalog editing |

`migrations/` is the source of truth. `migration-manifest.json` records SHA-256
over UTF-8 text normalized to LF. The generated
[review snapshot](../docs/data-platform/schema.proposed.sql) must equal the ordered
Up bodies plus its transaction wrapper. `tools/database/verify.mjs` checks this
without a database. Never apply the snapshot over a migrated database.

After a version is shared/applied, do not rename, reorder or edit its SQL or
rewrite its recorded hash. Add a new timestamped SQL migration and manifest entry;
update the review snapshot from ordered Up bodies and rerun verification/tests.
An unapplied draft correction must still be documented and revalidated. Version
numbers are ordering identifiers, not application release tags.

The maintained runner records version names/times in `tingo_meta.pgmigrations`.
It does not store content hashes in that history table. Repository manifest,
release commit and validation evidence provide source-content traceability; this
is not protection against a malicious release that rewrites both SQL and manifest.
Do not manually repair history to disguise a changed migration. The wrapper rejects
a database history that is not an exact prefix of the release manifest.

## Local tooling and artifact checks

Use Node 24 and install the isolated tool package from its lockfile. Initial
package downloads require the usual environment authorization.

```powershell
npm.cmd ci --prefix tools/database --ignore-scripts
node tools/database/verify.mjs
node --test tools/database/validation/verify.test.mjs
```

The tool package pins `pg:8.23.1` and `node-pg-migrate:9.0.0`. It has no install
scripts and does not change the public application's dependency graph. Database
tools, credentials and migration sources are excluded from the current static
container's allowlisted build context.

## Disposable verification

The official PostgreSQL image and a local Node 24 image must already exist. No
image is pulled by the suite. The example Node image is the existing reviewed
builder, resolved by exact image ID in the report; it is not a production server.

```powershell
python tests/postgres/validate.py --image postgres@sha256:83148c0bc09eac4d598b70a61e1404d0212b76c95c504bfd6c81a4c59ec91792 --migration-node-image tingo-build-review:security-remediation
```

Creates a new networkless PostgreSQL container and a Node sidecar sharing only
its loopback namespace, with read-only roots, tmpfs workspaces, no published ports,
host binds or preexisting volumes. A source/dependency archive is streamed through
stdin into Node tmpfs. Two fresh scratch databases exercise staged installation
and snapshot equivalence as needed; no existing server/database is configurable.
All test-created resources are removed in cleanup. Evidence lives under ignored
`.cache/postgres-migrations/`. See the [suite coverage](../tests/postgres/README.md).

## Applying to a separately authorized environment

No real database was configured or migrated in this increment. Before a real
application, identify the target, provision the separate roles below,
verify the release artifact/manifest, and have
an environment-specific backup/removal-manifest recovery procedure. An old
unversioned review database is not supported by silently marking baseline files
as applied; it needs its own reviewed reconciliation/import plan.

### One-time role bootstrap

The [role-isolation plan](../features/FEAT-004-identity-login/records/database-role-plan.md) defines the
closed initial runtime profile. Supply `TINGO_BOOTSTRAP_DATABASE_URL` as a protected
administrative process secret and `TINGO_BOOTSTRAP_DATABASE` as the exact expected
name of a **new dedicated empty database**. Then:

```powershell
node tools/database/roles.mjs bootstrap
```

Bootstrap is transactional and rejects a wrong database, existing user objects or
either existing cluster-wide role name. It never adopts/reassigns a populated or
previously migrated database. Fixed names support one installation per cluster;
another installation requires a separate cluster or a reviewed naming extension,
not silent reuse of existing groups. No login, password or application account is
created. Database CONNECT/TEMP/CREATE defaults are revoked from PUBLIC; do not
run this against a shared application or maintenance database.

| Group | Initial privileges |
| --- | --- |
| `tingo_migrator` | NOLOGIN, no superuser/CREATEDB/CREATEROLE/replication/BYPASSRLS; CONNECT/CREATE on the target database; owns public schema and all objects created by the migration CLI |
| `tingo_runtime` | Same restricted group attributes; CONNECT, schema USAGE, SELECT on `locales`/`roles`, EXECUTE on eleven identity/account, six ownership, four content and two public read entry points; no raw private reads or table writes |

An authorized environment-specific credential step must create distinct,
nonprivileged migration and runtime logins. Give each only its corresponding group
membership, with INHERIT enabled so database CONNECT works. The migration login
also needs membership SET enabled. Never give a runtime login migration membership,
object ownership, cluster administration, extra direct grants or membership in
other privileged groups. Keep bootstrap credentials out of application secrets.
Passwords, TLS/authentication configuration and login lifecycle are not implemented
by this bootstrap. The password-free test logins run only inside the fresh,
networkless trust-authenticated disposable container.

The migration CLI refuses privileged session users and explicitly SET ROLEs to
`tingo_migrator` before object creation. Group-specific default privileges deny
PUBLIC function EXECUTE before the first migration; tables/sequences have no
runtime grants by default. The CLI's `up` grants the two reference-table reads and
the tested identity/account/ownership/content function allowlists after successful migration. Those
idempotent grants run after the migration
transaction commits; a failure there can be retried with `up` and does not undo
applied history. `status` does not grant privileges.

Runtime cannot query raw private tables or modify catalog/audit data directly.
Identity, ownership and content entry points support the server use cases described below. Add future
transaction grants with their authorization,
frozen-snapshot and atomic-audit tests; do not grant blanket table DML.

Supply `TINGO_MIGRATION_DATABASE_URL` through a protected process secret and set
`TINGO_MIGRATION_DATABASE` to the exact expected database name. Do not put a real
URL in source, command arguments, a public build variable or shell history.
Then, from the project root:

```powershell
node tools/database/migrate.mjs status
node tools/database/migrate.mjs up
```

The CLI verifies sources before connecting, checks the database name before
changing it and applies all pending files. It does not run automatically at app
startup. `up` uses an advisory lock (fail on contention), strict ordering and one
shared transaction. Session timeouts are 5 seconds for locks and 30 seconds per
statement; large future backfills need a separately reviewed strategy. `status`
only reads existing metadata and does not create history tables.

If another migrator owns the lock, wait for that release operation to finish and
retry; do not disable locking. A failed SQL batch rolls back its pending DDL and
history entries. The runner may create an empty metadata schema/table before its
DDL batch; that alone does not indicate an applied migration. Never use fake,
no-lock, no-order, no-transaction or history-editing options to force a release.

### Offline first-administrator bootstrap

After an environment is separately authorized, migrated and given its dedicated
migration login, supply the same protected migration URL/expected database and
run this command in a private interactive terminal:

```powershell
node tools/database/bootstrap-administrator.mjs
```

It refuses command arguments or redirected input/output, prompts for email,
generates a 24-byte random temporary password, hashes with native Node Argon2id
and commits the account plus actorless `account.bootstrap` audit atomically.
It shows the temporary password once after commit for private manual delivery;
do not record/share terminal output. Never put a password in command arguments.
The password expires after 24 hours and its session is restricted until own
password change. Existing administrator/bootstrap history refuses rebootstrap,
including disabled administrators. No overwrite/recovery mode is provided.
This operation is distinct from role bootstrap and from schema migration; it is
not a public endpoint and was executed only through synthetic test use cases.

SQL bootstrap and future administrator creation/demotion must share advisory
transaction lock `(846207,1)` before taking account locks. Session transitions
lock account before session; own password change atomically revokes all old
sessions, changes the hash/flags/version, creates a replacement and audits its
actor. The server stores only SHA-256 token digests, never raw session tokens.
The current verifier supports the selected PHC Argon2id floor exactly; a future
parameter increase needs a deliberate rehash/compatibility change. Node's async
Argon2 requires Node >=24.7 within the selected Node 24 line; checked locally on
24.15.0 and in the cached Node 24.22.0 sidecar, without a new package.

See [identity plan and trust boundaries](../features/FEAT-004-identity-login/records/identity-implementation-plan.md).
The runtime database login is trusted server authority; password verification
occurs in the application before credential-version-checked SQL operations.
Do not expose credential functions or driver rows to browsers. The opt-in
[HTTP identity backend](../features/FEAT-004-identity-login/records/http-identity.md) implements secure
cookies, Origin/CSRF and shared bounded throttling for direct Node connections.
Login/password-change UI, trusted ingress and administration HTTP/UI integration
remain pending. The static Nginx deployment cannot execute these use cases;
do not provision real users through this local checkpoint.

## Administrator account lifecycle

[Account service and plan](../features/FEAT-005-accounts/records/account-lifecycle-plan.md) add
account lookup, creation, administrator reset and expected-version role/status
changes. All four runtime entry points resolve an active unrestricted administrator
and enforce recent reauthentication inside the locked transaction. Account responses
exclude hashes. Initial/reset secrets are generated server-side and returned only
after success for private delivery; they must never be logged or automatically
retried after an ambiguous connection failure. There is no public registration.

Creation, reset and access changes atomically append attributed `account.change`
events with committed resource versions. Reset and role/status changes revoke all
target sessions, including self-changes. Re-enabling an account cannot revive an old
session. A no-op preserves version, sessions and audit; an old expected version
still fails. Runtime cannot call the internal administrator/projection helpers.

The shared bootstrap/admin advisory lock precedes sorted actor/target account
locks and session locks. Disabling/demoting the last active administrator fails,
including competing decisions. Disabling an owner retains associations for
recovery; a role change with incompatible active ownership or draft/submitted
proposals returns `assignment_conflict`. Resolve ownership through reviewed
release/transfer and reject obsolete submitted proposals before retrying; edit
draft membership explicitly. No frozen request is rewritten. Ownership mutations
lock/recheck the proposed owner before activating an assignment.
HTTP/UI delivery remains unimplemented.

## Reviewed ownership service

[Plan and acceptance matrix](../features/FEAT-001-ownership/records/ownership-workflow-plan.md).
`src/application/catalog/ownership-service.ts` exposes `createBusiness`,
`createRequest`, `request`, `save`, `submit` and `decide` through a narrow store.
The PostgreSQL adapter calls exactly six `tingo_review` functions with bound
parameters. Helpers `actor`, `lock_request`, `projection` and `validate_ownership`
are private. No private table read/write grant is added.

`save` replaces a draft's complete member set (maximum 100), using explicit
business versions serialized as decimal strings. A null owner proposes release.
Operators access their own requests; administrators can edit any draft, retaining
original author and actual actor audit. Each save increments once. Empty drafts
can be retained but cannot be submitted. Submission freezes membership and stores
the new request version as `submittedVersion`. A decision requires that exact
reviewed version, not the post-decision version.

Business creation and ownership save/submission require recent reauthentication;
approval/rejection additionally require administrator role. The SQL validates
current sessions and roles within each transaction. Approval increments every
affected business and the catalog once; rejection changes neither. Exact decision
retries return the original result/catalog revision even after unrelated approvals.
Changing the requested outcome or rejection reason conflicts. Blocked/removed
business content cannot be approved; it can be rejected. Rejection reasons are
controlled codes, never arbitrary retained content.

Lock order is advisory `(846207,1)`, sorted affected accounts, actor session,
catalog singleton for approval, request, sorted businesses. Account administration
shares that advisory lock. This deliberately serializes the initial slice and
prevents a role change from racing a new/pending assignment. No automatic
transaction retry occurs; callers can reread stale/conflicting requests and
explicitly reconcile. Only decision retries are idempotent.

These ownership-only functions still return `unsupported_request` for requests
containing place/category members. Use the content entry points below for grouped
submission/decision. The current static deployment cannot execute these services.

## Typed content and grouped review

[Plan and acceptance matrix](../features/FEAT-002-content-review/records/content-review-plan.md).
`createContentService` and its PostgreSQL adapter expose four protected operations:
`request`, `save`, `submit`, `decide`. Create requests with the existing request
service. Content saves replace the complete category/place set (maximum 100),
preserve ownership members, and increment the expected request version once.
Propose ownership before attaching content; the ownership-only save refuses mixed
requests. Revising those ownership members currently requires explicitly saving
an empty content set, editing ownership, and saving the reconciled content again
against each returned version. No submitted request can take this path.

Member envelopes carry `entityId`, reserved `publicId`, decimal-string
`baseHeadVersion`, `action` and typed `snapshot`. The service creates revision IDs.
Upsert snapshots use typed root/child records; fixed internal table allowlists
reject unknown fields, transport type coercions and foreign revision keys.
Money is a decimal string with at most two fractional digits, never silently
rounded. Constraints validate child associations, PEN/USD and price shapes.
`tingo_review.logical_ids` reserves menu/item/quote/feature UUID lineage, including
pre-service snapshots seeded on upgrade. Legacy cross-place collisions refuse
migration and need explicit reconciliation. Draft-member removal retains reserved
entity/public IDs and logical lineage. No hard-delete/automatic expiry is added.

Withdrawals accept a null input snapshot and copy the currently published snapshot
in SQL, retaining the exact reviewed content and URL reservation. Submission
freezes the member set. Approval validates every base and the final category graph,
including unchanged public references, then activates all category/place heads and
ownership in the same transaction and increments the catalog exactly once.
Rejection preserves heads/catalog. Decisions require recent administrator
reauthentication; exact retries return the original catalog revision/outcome.

Publication checks Spanish names/summaries, typed subtype items/quotes, verified
marker and arrival inside the exact existing provincial ring, source/check dates,
approved primary image/alt/rights/dimensions, all referenced media/source payloads,
and business address/access. Restaurants require structured named menu sections,
named/described priced dishes and a highlighted dish. Hotels require named rooms
with sourced night/room-night quotes. Paid attractions require sourced person/visit
admission quotes; free admission is explicit. Missing English uses the existing
Spanish fallback contract; this slice does not implement HTTP rendering.

Media/source records must already be registered through trusted tooling; upload,
asset/source registration and coordinated rights-revocation services remain later
work. Approval locks/rechecks those payloads. Erased/blocked revision payloads,
missing public mappings and identities targeted by removal operations cannot
publish through this slice; rejection remains available. This conservative removal
gate must be reconciled with the complete erasure service before real use.

The seventh migration fixes two existing trigger bodies to qualify public tables
and pin search paths when called inside protected transactions; published SQL
hashes stay unchanged. Its private immutable provincial ring is copied exactly
from the existing GeoJSON and checked by an artifact test. No geographic source
or frontend boundary is replaced. All new helpers and the registry remain denied
to runtime. No public catalog/HTML projection, management HTTP route, real import
or runtime deployment is delivered by these server-only transactions.

## Rollback and removal

The [connected public runtime](../docs/03-design/catalog/connected-server.md) now calls
the eighth migration's two public read functions; public catalog/detail/HTML/media
are tested together in isolation. The ninth migration supports separately enabled
[HTTP identity](../features/FEAT-004-identity-login/records/http-identity.md). Management HTTP remains
pending; these checks do not authorize a real database migration/deployment.

All nine Down bodies raise `0A000` intentionally. There is no blanket
DROP/CASCADE or a down command in the project CLI. Before real use, correct failed
development fixtures by removing only the disposable database/container. After
real use, recover with a reviewed forward migration or separately validated
restore that replays the independent removal manifest before access. Restoring
erased content from an older snapshot is not an acceptable rollback.

The current SQL migrations do not contain environment role bootstrap or runtime
grants; the separate tools above supply the restricted profile. They are
not HTTP authorization or an erasure service. Snapshot eligibility, current owner assignment, blocked approval, complete
copy coverage, serving denial, physical cleanup and backup restore require the
application/operations slices described in [the design](../docs/02-requirements/reports-metrics-removal-design.md).
