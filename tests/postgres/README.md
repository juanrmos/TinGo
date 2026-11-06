# Isolated PostgreSQL draft validation

## Reviewed literal snapshot paths — 2026-10-25

The manifest has twenty-three migrations. Fourteen disposable recovery cases
include a root text path for one place and an array text path for an explicit
two-place group. Embedded/metacharacter copies, changed fields, case distinction,
incomplete approved groups, public-ID collisions and nontext/missing source
denials are checked. SQL and pure path validators agree on bounded canonical
paths. The group replay case injects an unknown old draft into its second place
before any later whole-place removal, proving per-place coverage. See the
[literal contract](../../features/FEAT-006-removal/records/literal-removal.md).
Earlier open-path statements and migration counts below are historical.

## Reviewed source-menu removal — 2026-10-25

The current manifest has twenty-two migrations. Twelve disposable recovery cases
include a bilingual restaurant menu with sections, featured dishes and sourced
numeric quotes. Separate approved unsafe heads reuse a section, move an old dish
to another item type, move an old child quote outside the menu, or copy an English
section name into Spanish dish features with new identities. Each scope is denied;
an empty replacement restaurant and empty source menu are also refused. The clean
replacement and an unrelated same-text menu survive. Actual before/after dumps,
standalone unknown-draft refusal and later whole-place replay use existing opaque
coverage. See the [menu contract](../../features/FEAT-006-removal/records/menu-removal.md).
Earlier migration counts and open-menu scope statements below are historical.

## Reviewed numeric price removal — 2026-10-25

The current manifest has twenty-one migrations. Eleven disposable removal/recovery
fixtures include independent PEN/USD source-revision amount sets. Exact, range and
zero values are covered by currency/charging unit, including changed quote/item
IDs, audience/order and minimum-to-maximum movement. Other currencies/units and
another place's same amount survive. Empty numeric source scope fails closed;
before/after dumps and standalone unknown-draft refusal exercise existing opaque
recovery coverage. See the [price contract](../../features/FEAT-006-removal/records/price-removal.md).
Earlier migration counts and open-price scope statements below are historical.

## Reviewed contact-number removal — 2026-10-25

The current manifest has twenty migrations. Nine disposable removal/recovery
fixtures include phone and WhatsApp source-channel sets. Selected numbers are
matched across renamed contact IDs, reordered entries and either channel of the
same place. A partially overlapping approved head is refused; unrelated numbers
and another place's contacts survive. Actual before/after dumps and independent
unknown-draft refusal exercise the existing opaque recovery coverage.
See the [contact contract](../../features/FEAT-006-removal/records/contact-removal.md).
Earlier migration counts and open contact-scope statements below are historical.

## Reviewed scalar/category removal — 2026-10-25

The current manifest has nineteen migrations. The removal suite adds category,
address and Spanish-name cases to the original whole-place/media/source/business
fixtures. Actual before/after-replacement dumps exercise opaque replay coverage,
retained publications, private absence, category fences and later whole-place
composition. See the [bounded selector contract](../../features/FEAT-006-removal/records/scalar-category-removal.md).
Earlier migration counts and open-scope statements below are historical.

## Reviewed shared-resource removal — 2026-10-25

The current manifest has eighteen migrations. The removal execution suite now
also runs independent shared `media`, `source` and `business` fixtures. Each checks
approved complete replacement groups and a mixed replacement/withdrawal group,
retained live publications/public IDs/view
totals, erased private history/notes, resource resurrection denial and later
whole-place erasure. Actual dumps from before and after replacement prove replay
withdraws obsolete heads, preserves available replacements and retains unrelated
publication/files. Alias, privilege, unexported intent and conflicting retry
checks fail closed. Containers, restored databases and private files are disposable.
See the [current removal runbook](../../docs/05-delivery/runbooks/removal-execution-runbook.md)
for scope and commands; generic scalar/category/literal-copy erasure remains open.

## Application closure and subtype rendering — 2026-10-25

The current [application readiness matrix](../../docs/05-delivery/application-readiness.md)
maps accepted requirements to executable coverage and explicit remaining gates.
`content-workspace.test.mjs` now verifies exact before/after administrator review,
missing/stale-base approval refusal, rejection availability and late private
response cleanup in the browser. Its `public-subtypes-cases.mjs` continuation
publishes complete synthetic hotel/restaurant data and verifies room capacity,
menu sections, featured dishes, independent PEN/USD quotes and bilingual escaped
no-JavaScript HTML against the actual built server and PostgreSQL.

Use `npm.cmd run test:application` for the sequential unit/HTTP/native/build/
public-browser/database/recovery verification. The connected build finishes
before either disposable PostgreSQL test starts. For focused database checks use
`npm.cmd run build:server` followed by `npm.cmd run test:integration:database`.
No managed development database or production data is used. Existing image,
Python/Playwright and dependency prerequisites below still apply.

## Coordinated backup and current-ledger restore — 2026-10-24

`node --test tests/postgres/removal-execution.test.mjs` now creates a coordinated
custom PostgreSQL dump and private media bundle from an exported snapshot using
a restricted migration-member login. It verifies the bundle, restores into a
fresh database/media tree and replays the current independent ledger after newer
erasure. Existing maintenance, cleanup failure/retry, retained-media and runtime
catalog assertions remain. Binary transfer is streamed for Windows/Linux parity;
all owned fixture state is removed. See the [backup runbook](../../docs/05-delivery/deployment/coordinated-backups.md).

## Reviewed removal, physical cleanup and actual backup replay — 2026-10-24

The manifest has seventeen migrations. Management directory PostgreSQL/browser
checks run in `node --test tests/postgres/content-workspace.test.mjs` after
`npm.cmd run build:server`; see the [directory contract](../../features/FEAT-013-management-directories/records/management-lists-search.md).
Run `node --test tests/postgres/removal-execution.test.mjs`
for a separate disposable database/media tree: approved withdrawal, shared-resource
denial, independent intent before erasure, lost worker receipt, malicious locator,
private-copy removal, view rebucketing, retained-file protection and real pre-erasure
pg_dump restore/replay. Failed reconciliation cannot release maintenance. The
test also exercises the restricted runtime after replay and cleans all owned
containers/files. See [operational boundaries and commands](../../docs/05-delivery/runbooks/removal-execution-runbook.md).

## Removal manifest and restore continuation — 2026-10-24

The manifest has fifteen migrations. `content-workspace.test.mjs` now also runs
`removal-manifest-cases.mjs`: private admin-only SQL/HTTP status, independent
filesystem export before acknowledgement, immutable coverage, completion/cleanup
guards, stale/foreign/unsupported targets and actual runtime-pool blocking and
recovery after synthetic erased data reappears. No real data/ledger is used;
temporary ledger directories are removed. See [scope, commands and remaining
removal gates](../../docs/05-delivery/runbooks/removal-manifest-runbook.md).

## Administrator overview and aggregate metrics — 2026-10-24

The manifest now contains fourteen migrations. `content-workspace.test.mjs` runs
`dashboard-cases.mjs` and `tests/browser/admin-dashboard-browser.py` before its
existing content/image/owner/report journeys. Synthetic fixtures check current
administrator SQL access, private grants, concurrent increments, precollection
history, retention, quota, eligibility and independent metric failure. Chromium
checks anonymous cookie/referrer-free collection, real admin-only overview,
UTC ranges, outage/recovery, password privacy and 320/360/1440px reflow.
Run the connected build first; see [contract and commands](../../features/FEAT-012-admin-dashboard/records/dashboard-http-ui.md).

## Owner reports and staff inbox continuation — 2026-10-24

The manifest now has thirteen migrations. Four restricted entry points expose
owner price inspection/create/history and staff list/review over the existing
report/review tables. The focused `content-workspace.test.mjs` harness also runs
`price-report-cases.mjs` and `tests/browser/price-reports-browser.py` using only
synthetic disposable accounts/data. Two actual PostgreSQL connections check
same-ID create and competing expected-version review races. The lifecycle checks
cover draft scope, real new publication/stale bases, assignment loss, hourly quota,
rights withdrawal, original-author history, replay and pending inbox pagination.
Browser journeys check lost-success retry, owner inspection, both statuses,
staff closure/linkage and 320/360/1440px layouts. Run the connected build first.
See [contract, scope and verification](../../features/FEAT-010-price-reports/records/price-reports-http-ui.md).

## Assigned-business lookup continuation — 2026-10-24

The manifest now has twelve migrations, adding one restricted owner-business
lookup grant. The first eleven SQL files are unchanged. The focused
`content-workspace.test.mjs` harness now also runs `owner-business-cases.mjs` and
`tests/browser/owner-businesses-browser.py` with 22 synthetic assignments,
current-only authorization, pagination, public-page eligibility, reassignment,
revoked/disabled access and desktop/mobile empty/retry/password states.
See [contract and scope](../../features/FEAT-001-ownership/records/owner-business-http-ui.md).
Run `npm.cmd run build:server` before `node --test tests/postgres/content-workspace.test.mjs`.
Its previous content/media journeys also run. The browser scenario is disposable-only.

## Catalog workspace and image upload continuation — 2026-10-23

The manifest now has eleven migrations. Workspace reads/source registration add
three runtime entry points; private upload/rights review adds five. Previous
migration SQL is unchanged; lifecycle/role assertions expect eleven versions and
injected failure probes use subsequent timestamps. The focused workflow is:

```powershell
npm.cmd run build:server
node --test tests/postgres/content-workspace.test.mjs
```

It uses a cached pinned PostgreSQL image, its own disposable container/random
loopback web port, synthetic accounts, restricted runtime/built server, and
Python Playwright/Chromium. Only its own resources are stopped/removed. Never run
`tests/browser/content-management-browser.py` against real development/deployed
data. See [scope and evidence](../../features/FEAT-002-content-review/records/content-http-ui.md).
The same harness now runs `tests/browser/media-management-browser.py` with a
synthetic EXIF-bearing photo, verifies processing/rights/publication/withdrawal
and checks cross-operator isolation, private runtime grants and quota/recovery.
That browser scenario is also disposable-only. See
[image scope and evidence](../../features/FEAT-011-media-upload/records/media-upload-http-ui.md).

## Latest HTTP identity coverage — 2026-10-23

The ownership HTTP/UI continuation expands private HTTP coverage to 24 cases.
Six new cases exercise the actual built server and PostgreSQL for operator
authorship, no activation before approval, frozen membership, administrator
activation/rejection, business/proposal version conflicts and owner-role/private
boundary denials. The browser transport also parses real database-backed draft
and approved DTOs. HTTP source/transport/test input hashes are recorded, and the
sidecar archive includes browser-safe HTTP modules for that contract check.
See [ownership HTTP/UI evidence](../../features/FEAT-001-ownership/records/ownership-http-ui.md).
The account/identity counts below describe earlier checkpoints.

The account HTTP/UI continuation expands the built-server suite from 12 to 18
cases. Six new cases verify administrator role/recent-auth requirements,
provisioning/lookup, duplicate email conflict, temporary-password use, reset and
session revocation, optimistic access changes and private HTTP boundaries. The
production runtime composes the existing account service/store; no migration or
grants changed. See [account HTTP/UI evidence](../../features/FEAT-005-accounts/records/account-http-ui.md).
The earlier 12-case checkpoint below is historical.

The suite now applies nine migrations and adds 12 actual built-server HTTP
identity/throttle cases after the seven default-disabled public cases. Two
runtime connections verify concurrent admission and private-schema access denial;
HTTP checks cover cookies, CSRF, password rotation, passive session, reauth/logout,
forwarded-header rejection and revoked-grant fail-closed behavior. Both spawned
servers are stopped. There are 48 public tables plus two private `tingo_http`
tables; the eight migration lifecycle cases remain eight, independent of versions.
Cookie checks use a manual Node jar, not browser-native cookie enforcement.
See [runbook and evidence](../../features/FEAT-004-identity-login/records/http-identity.md). Older scope
limits below describe their named historical suites, not this added coverage.

This suite applies `docs/data-platform/schema.proposed.sql` to a **new disposable
database**, then executes 96 synthetic SQL cases and two storage races using
independent connections. It is not a project migration,
catalog import, server authorization test or deployed backend. It adds no Python
or Node dependencies and is separate from the static frontend's `npm test` suite.

## Run

Start the local Docker engine. A compatible official PostgreSQL image must already
be present; any initial download needs the owner's approval. The runner never
pulls an image. The verified test image is PostgreSQL 18.6 Alpine, pinned below;
this choice does not select the production database version or operating system.
See [official image documentation](https://hub.docker.com/_/postgres) and
[PostgreSQL supported releases](https://www.postgresql.org/support/versioning/).

From the repository root:

```powershell
python tests/postgres/validate.py --image postgres@sha256:83148c0bc09eac4d598b70a61e1404d0212b76c95c504bfd6c81a4c59ec91792
```

Optional `--context` defaults to `desktop-linux`. Only local Docker named pipes
or Unix sockets are accepted. There is no DSN or existing-container option.
Missing image/engine or any failed assertion exits nonzero rather than skipping.

For the canonical versioned migration path, add
`--migration-node-image tingo-build-review:security-remediation` (or an existing
local Node 24 image). This uses the pinned Node tool package and nine versioned
SQL files instead of applying the snapshot directly, then runs the same 96 SQL
cases/two races. Eight additional lifecycle cases verify clean/staged install,
snapshot equivalence, repeat safety, batch rollback, refused destructive Down,
advisory-lock contention and unknown history. See [the runbook](../../database/README.md).
The Node sidecar shares only the networkless PostgreSQL namespace; source files
and installed dependencies are streamed into tmpfs, with no host bind or external
network. Both containers and their own test databases are removed. Migration
evidence goes to `.cache/postgres-migrations/`; the storage-only report is preserved.
The archive includes `src/data/province-region.ts` alongside the pure
`src/domain/discovery/region.ts` and unchanged boundary JSON. Content-case input hashes
include all three so geographic equivalence evidence follows this separation.
The archive also includes `src/infrastructure/media/`; the public-input hash
record names `approved-images.ts` at that location rather than its former
`src/server/media.ts` path.
The archive and public-input hashes also include `src/config/server.ts`, which
contains the pure configuration validator used by runtime composition.
The PostgreSQL directory archive includes the shared `database.ts` query type;
the identity-input hash record tracks that file alongside its adapter consumers.
The public-input hash record also tracks `runtime-database.ts`, which owns pool
construction and the runtime identity gate; it is included by the same directory
archive entry.

The versioned path now also requires installed root application dependencies and
a fresh `npm.cmd run build:server`. Its archive streams the built connected output
and local JavaScript runtime dependencies into the sidecar; native build/dev
packages are excluded. No package/image download happens in this runner. The
Node sidecar has 512 MiB memory and a 256 MiB work tmpfs; PostgreSQL retains its
original memory/connection limits. An unused bootstrap-test connection is closed
before starting the one-connection public pool.

The versioned path also runs **16 role-isolation cases** in a separate scratch
database. It creates actual non-superuser migration/runtime logins, applies the
same baseline as the migration group and tests the CLI. The one-time bootstrap
rejects wrong/nonempty targets and reused role names. Runtime reads the two
reference tables only; all 48 tables have no runtime write privileges. Actual DDL,
private reads, audit tampering, populated submitted-category/request writes,
migration-history edits, role escalation and future table/sequence/function access
are refused with SQLSTATE 42501. The unchanged frozen fixture/audit/history are
checked afterward. This is a closed permissions baseline, not an implemented
content draft/approval service. The ownership transaction slice is covered below.
Owner/migration credentials can still alter
data; the old direct-DML limitation cases intentionally continue as owner.

The scratch role database, fixtures and exact test-created login/group roles are
removed in `finally`. The report records their cleanup and SHA-256 hashes of the
four role/CLI/suite source files. No shared/real roles or credentials are adopted.

The same scratch database also runs **12 identity transaction cases** through
`src/application/identity` and the PostgreSQL adapter with actual runtime/migration
logins. I01 denies runtime bootstrap/internal helpers; I02 injects bootstrap-audit
failure and observes rollback; I03 observes two advisory-lock waiters before
releasing two independent bootstrap transactions and gets one administrator.
I04–I05 cover generic credential failures, case-insensitive email, restricted
temporary login and temporary expiry. I06–I07 cover password-change audit rollback,
invalid new-password rejection, token rotation/revocation and audit attribution.
I08–I09 cover passive/active activity, idle/absolute expiry and recent password
reauthentication without extending absolute expiry. I10 resolves current role/
status and rejects stale credential versions. I11 covers relogin/logout; I12
allows only one concurrent password-change transition across two connections.

Eleven identity/account, six ownership, four content and two public-read functions receive runtime EXECUTE after migration;
raw identity/catalog/audit reads/writes remain denied. The runtime credential is
trusted server authority; SQL does not independently verify plaintext passwords.
Hashes remain internal to the server verifier. These are service/SQL tests, not
HTTP/cookie/CSRF/throttle or real account-provisioning evidence. The synthetic
identity fixtures are removed with their scratch database and test-only roles.
Input hashes for all identity/account sources are included in the report. Eight
standalone identity/account tests are also part of `npm test` (66 tests in total).

The same runtime adapters execute **12 administrator account cases**: A01 denies
private helpers and invalid sessions; A02 checks temporary provisioning, unique
email identity and restricted/other-role denials; A03 enforces recent reauthentication;
A04 injects audit faults for create/reset/access with full rollback; A05 checks
reset expiry, all-session revocation and stale replay; A06 checks disable/re-enable,
role revocation and no-op semantics; A07 protects the last active administrator;
A08 rejects incompatible draft/submitted/current ownership while preserving owner
disable recovery; A09 permits exactly one competing reset; A10 observes two admin
lock waiters and permits only one demotion/disable; A11 verifies self-change audit;
A12 rejects revoked/idle/disabled actors and rechecks a waiting actor's current role.
All fixtures are synthetic. These tests reuse the existing second runtime connection
to stay within the disposable server's connection budget.

The runner resolves the local image ID, creates its own uniquely named container,
disables its network, publishes no ports and attaches no host directory or named
volume. PostgreSQL runs as its image user with a read-only root and temporary
data under `/tmp`; trust authentication is confined to this networkless synthetic
instance. TCP is loopback-only inside the container and is used for readiness so
the entrypoint's temporary initialization server cannot be mistaken for final
readiness. The runner removes its exact created container and its own anonymous
image-declared volumes in `finally`, including after SQL failure. It does not stop
Docker Desktop or modify any preexisting container/image/database.

On success, `.cache/postgres-validation/report.json` records image digest, server
version, SQL/concurrency input hashes, isolation configuration, fixture rollback, case names and
container cleanup. `output.txt` contains SQL results. A failure in engine/image
preflight occurs before a report/container exists. Abrupt host/process termination
can bypass cleanup: inspect the unique `tingo-schema-validation-*` label/name before
any manual removal; never remove an unrelated container.

## Coverage and evidence boundary

`schema-cases.sql` uses a transaction that rolls back all synthetic accounts,
requests and content. Helpers require expected SQLSTATE values for failures so an
unrelated SQL error cannot pass a negative case.
`concurrency_cases.py` commits fresh UUID-scoped fixtures so separate sessions can
observe them, then deletes exactly those fixtures in `finally`. The runner checks
every public table except the three reference/singleton seed tables is empty after
both phases. All rows are synthetic. No broad cleanup touches existing data.

| Cases | Requirement / observable result | Layer |
| --- | --- | --- |
| 01–07 | Reference data, email identity, role/session bounds and submission/decision metadata | Actual PostgreSQL constraints |
| 08–14 | Withdrawal base, coordinates, own-identity heads, request membership and locale uniqueness | Actual PostgreSQL constraints |
| 15–20 | Contacts, primary photo/rights fields and cross-snapshot pricing/media references | Actual PostgreSQL constraints |
| 21–27 | Price states/dates, revision singleton and one attributed decision per request | Actual PostgreSQL constraints |
| 28–30 | Illustrative live-head SQL reads preserve approved values during draft/submission/rejection | Storage/query demonstration; not a backend projection or approval service |
| 31 | Administrator can be author/submitter/reviewer with separate stored attribution | Storage supports confirmed policy; permission enforcement remains unimplemented |
| 32 | Direct DML can still edit rejected snapshot children | Explicit limitation test; application/grants must enforce freeze later |
| 33–37 | One current owner per business, many businesses per owner, pending/current assignment separation and revision scope | Actual PostgreSQL constraints and storage demonstration; operator/admin permission checks remain application work |
| 38–45 | Explicit PEN/USD, unsupported currency rejection, menu sections/dishes/featured flags and attraction admission shape | Actual PostgreSQL constraints; subtype publication completeness remains application work |
| 46–48 | Session activity/reauthentication bounds and temporary-password restriction shape | Actual PostgreSQL constraints; idle expiry, revocation and password hashing are not implemented |
| 49–50 | Ordinary writes need an audit actor; first-admin bootstrap has an explicit actorless exception | Storage supports controlled bootstrap; it does not authorize a public bootstrap endpoint |
| 51 | Removing a restaurant draft member cascades through menu dishes/prices and retains its reserved place ID | Actual relational cleanup; submitted-member removal must still be denied by application policy |
| 52–54 | Public text-ID mapping uniqueness and same-identity payload ownership | Actual PostgreSQL constraints and lookup demonstration |
| 55–64 | Report base ownership, intent/version shape, duplicate IDs, followup membership and unique review versions | Storage constraints; no owner authorization or HTTP idempotency implementation |
| 65–71 | Additive route/day buckets, count bounds, route shapes and uniqueness, restricted deletion before rebucketing | Storage constraints/query demonstration; UTC source/retention and collector validation remain application work |
| 72–81 | Controlled removal metadata, operation/marker pairing, atomic rollback, full populated lodging-child erasure, blocked/rejected metadata and anti-resurrection guards | Constraints, trigger behavior and illustrative erasure transaction; not a complete service |
| 82–86 | Shared-media preservation, category erasure guard, public-ID erasure and count transfer without retained place association | Storage/query demonstrations; complete shared-usage/withdrawal validation remains application work |
| 87–93 | Cleanup receipts/uniqueness, erasable locators, independent business/media/source payload deletion and metadata-only audit shape | Storage constraints; no worker, physical deletion or independently durable manifest implemented |
| 94 | Raw DML can store a nonowner-role actor as report author | Explicit limitation; role/assignment/session enforcement requires backend transactions and restricted grants |
| 95–96 | Restaurant payload erasure preserves envelopes/report receipts and removes menu children | Actual cascading cleanup |
| C01 | Two independent concurrent upserts preserve both aggregate increments | Real PostgreSQL storage race; no collector throughput claim |
| C02 | Eraser holds the revision lock; a waiting payload insert sees committed redaction and fails with SQLSTATE 23514 | Real PostgreSQL trigger/lock race; pg_stat_activity synchronization observes both the eraser after marking and the blocked writer before commit |

The engine parses/applies all 48 public tables and the private logical-ID registry,
27 explicitly declared public indexes (excluding
PK/UNIQUE implicit indexes), four triggers and associated FKs/checks. These
cases do not exhaust every field constraint. Planned workflow acceptance remains
in [revision design](../../docs/03-design/data-platform/revision-design.md): authorization,
CSRF/session revocation, frozen submissions, stale approval, concurrent publication writers,
atomic activation/audit failure, media revocation, HTML/API/owner parity and
decision retries require real application transactions and adapter tests. A series
of manually issued SQL updates is not evidence that those use cases exist.
The two tested storage races do not cover the full approval/assignment/removal
protocol, real HTTP retries or all-copy erasure/restore. The separate role cases
cover the restricted runtime profile; ownership grants have the service tests below.

## Ownership transaction cases

The versioned path runs 17 cases from `tools/database/validation/ownership-cases.mjs` through
the typed service and actual runtime PostgreSQL adapter, before the retained
account lifecycle suite. W01 denies internal helpers/owner/missing sessions;
W02 tests private business preparation, nonempty submission and author scoping;
W03 observes two concurrent draft-save waiters and checks administrator edit
attribution; W04 freezes submitted members and denies operator decisions/wrong
versions. W05 activates several businesses for one owner with one catalog change
and idempotent decisions; W06 rejects with an immutable reason/outcome; W07
self-approves a transfer and aborts a stale multi-business approval completely.
W08 rechecks active owner eligibility and releases ownership to permit a role
change; W09 observes competing approve/reject waiters and one outcome/audit.
W10 injects save/submission/approval audit failures and checks full rollback;
W11 denies blocked/removed content while allowing rejection; W12 rejects mixed
content requests; W13 rechecks fresh authority after an observed wait; W14 repeats
SQL payload bounds and denies restricted sessions. W15 observes approval racing
account disable and verifies session revocation; W16 races two proposals against
one business base and preserves the original catalog revision on historical retry;
W17 injects rejection/business-creation audit failures. The observed barriers use
two actual independent runtime connections, never timing-only success assumptions.

These ownership cases prove the ownership subset. The content cases below add
publication validation. HTTP/CSRF controls, HTML/API/owner-page parity, media
processing and operational erasure/restore remain separate acceptance gates. See
[the scoped plan](../../features/FEAT-001-ownership/records/ownership-workflow-plan.md).

## Typed content transaction cases

The versioned path runs 21 additional cases in `tools/database/validation/content-cases.mjs`
through actual runtime service/adapter calls. P01 denies helpers/private registry,
owners and missing sessions; P02 saves incomplete private drafts with retained
ownership and denies cross-author access/submission; P03 round-trips normalized
hotel/restaurant/menu/media/contact/feature snapshots and exact money. P04 freezes
and activates combined content/ownership, denying operator/ownership-only approval;
P05 preserves public heads on pending/rejected edits; P06 observes competing draft
saves; P07 checks unaffected category references and grouped reassignment. P08
withdraws/re-publishes the same public identity and rejects stale ABA bases; P09
rechecks changed image rights; P10 refuses erased source evidence; P11 rejects
cross-place logical IDs even after draft-member removal. P12 covers required
prices/images/summary/location/arrival/sources/subtype units, excessive decimal
precision, cross-snapshot links, implicit JSON-to-text coercion and injected
revision keys. P13 injects audit failure in save/submission/combined approval;
P14 observes competing decisions/bases and checks historical retry revision.
P15 rejects removed/blocked proposals while preserving rejection; P16 protects
stable public IDs; P17 compares SQL/browser eligibility on interior/exterior and
exact boundary vertices; P18 requires paid admission and preserves PEN/USD values.
P19 discards a current draft only for its author or an administrator, once, refusing sent
proposals and the state check, with summaries ignoring discarded drafts; P20 bounds the
proposal title and reviewer note, stores them with the erasable review text and shows them
only to the author and administrators; P21 checks the catalog list titles, author and
decision context, null names, discarded-last order and operator isolation.

M03 additionally upgrades a pre-service draft containing a room item and checks
that its logical lineage is seeded. Clean/staged/snapshot equivalence covers the
private registry as well as all public tables and functions. A separate artifact
test compares every embedded boundary coordinate with the approved GeoJSON.
The public head checks are database queries; they do not claim HTTP/HTML/UI
acceptance or real media/arrival verification. Fixtures are synthetic and private.

## Connected public server cases

`tools/database/validation/public-cases.mjs` adds seven disposable tests after the retained
content cases. S01 uses the real separate runtime role to exclude pending data,
strip private fields and deny the internal eligibility view. S02 starts the built
Astro Node server in the same networkless namespace, uses its real bounded pg pool
and verifies the legacy array/new catalog contracts and validators. S03 fetches
Spanish/English raw HTML and JSON, checks text escaping, field fallback, canonical
URLs and 404 handling. It does not execute a browser or JavaScript. S04 changes
rights after an initial read and verifies fresh catalog/media/HTML eligibility
before ETag handling. S05 approves withdrawal and checks detail/article/direct
media denial. S06 denies authentication writes, management routes, fixture media,+visitor-location query input and the remote image-transform path. S07 revokes the
catalog function grant to inject backend failure and gets generic 503/no-store,
with no stale validator or static fixture fallback. The exact spawned Node process
is stopped before role/scratch database/container cleanup.

Fixtures include synthetic stored image signatures only; they do not certify image
decoding, actual dimensions, EXIF removal, upload processing or real publication
rights/arrival evidence. Those and browser/device/operational gates remain pending.

Executed results and remaining gates: [validation record](../../docs/05-delivery/validation.md).
