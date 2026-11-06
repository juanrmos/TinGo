# Isolated database validation — updated 2026-10-23

## Latest HTTP identity run — 2026-10-23

Implemented locally: opt-in direct-Node HTTP identity with login, passive session,
mandatory own-password change, reauthentication/logout, signed CSRF, secure cookies
and shared PostgreSQL throttling. Default public behavior remains unchanged.
See [runbook and evidence](../../features/FEAT-004-identity-login/records/http-identity.md). Login/role UI, protected management HTTP and
trusted proxy integration remain pending. Work is uncommitted on `develop`, base
`f1f329b`; no push, deployment, real migration or account provisioning occurred.

Final disposable run: `2026-10-23T17:05:15.278044+00:00`, PostgreSQL 18.6/Node
24.22.0. Passed 96 SQL cases, two races, eight lifecycle cases over nine migration
versions, 16 role, 12 identity, 12 account, 17 ownership, 18 content, seven public
DB/HTTP and 12 new HTTP identity/throttle cases. All 44 source hashes and 35 built
files match; fixtures rolled back, both HTTP servers stopped and both containers
removed. TypeScript, 93 Node tests, artifact/build/release/content/verifier checks
and static-preview browser smoke passed. All 19 static files retain prior hashes.
The first forwarded-IP integration test exposed adapter header trust; the fixed
implementation rejects forwarded-peer headers. Browser-native secure-cookie and
trusted-ingress acceptance remain pending. Evidence: `.cache/http-identity-20261023/`.

## Development SSR baseline remediation - 2026-10-23

The owner's continuation authorized the identified B0-01/B0-02 fixes. Astro now
externalizes pg for Node loading; the installed packages and runtime database
policy are unchanged. The full disposable PostgreSQL/HTTP command recorded below
was rerun using existing images and finished at
`2026-10-23T16:41:55.120537+00:00` on PostgreSQL 18.6.

Passed: 96 SQL, two races, eight migration lifecycle, 16 role, 12 identity,
12 account, 17 ownership, 18 content and seven public DB/HTTP cases. All 39
recorded source hashes (including the updated Astro config) and 35 executed
built files matched afterward; fixtures were rolled back and both containers
removed. Fresh/prior reports and the comparison summary are preserved under
`.cache/baseline-remediation-20261023/`.

Dev/build integration, TypeScript, 81 Node tests, eight artifact tests, migration
verification, builds, release/content checks, ten-page HTML verification, three
Python verifier regression cases and all nine development-browser suites also
passed. All 19 static files match pre-fix output. B0-01/B0-02 are locally closed;
real-device and production acceptance retain their documented limits. See
[remediation scope/evidence](../archive/quality/baseline-remediation.md). No real database/account,
dependency download, commit/push or deployment occurred.

## Modular organization stage 10 verification - 2026-10-23

The owner's continuation request moved the unchanged pg pool/identity/query/close
implementation into `src/infrastructure/postgres/runtime-database.ts`, leaving
server runtime to compose configuration/database/public store. Public integration
hashes now track the new adapter; the existing PostgreSQL directory archive entry
includes it. No SQL/schema, privilege, timeout or connection-limit change occurred.

The full disposable command shown in the stage-4 record below was rerun using
existing local images. It finished at `2026-10-23T16:29:54.161244+00:00` on
PostgreSQL 18.6. Passed: 96 SQL, two races, eight migration lifecycle, 16 role,
12 identity, 12 account, 17 ownership, 18 content and seven public DB/HTTP cases.
All 39 recorded source hashes and 35 built archive files matched afterward;
fixtures were rolled back and both test containers removed. Report/comparison
and the prior report are retained in `.cache/modularity-baseline/stage-10-20261023/`.

TypeScript, 81 unit tests, eight artifact tests, migration verification, builds
and static release/content checks passed. All 19 static files match stage 9
exactly. No real account/database, deployment, commit/push or new browser/device
acceptance is included. B0-01/B0-02 remain unresolved. See
[stage-10 limits](../04-engineering/quality-and-risks.md#modular-organization-stage-10-2026-10-23).

## Modular organization stage 9 verification - 2026-10-23

The owner's continuation request extracted the unchanged shared query interface
as `PostgresDatabase` in `src/infrastructure/postgres/database.ts`, replacing
identity-owned type imports in all five adapters. The existing archive directory
entry includes it; the identity-input hash record now tracks it explicitly.

The full disposable command shown in the stage-4 record below was rerun using
existing local images. It finished at `2026-10-23T16:25:50.544043+00:00` on
PostgreSQL 18.6. Passed: 96 SQL, two races, eight migration lifecycle, 16 role,
12 identity, 12 account, 17 ownership, 18 content and seven public DB/HTTP cases.
All 38 recorded source hashes and 35 built archive files matched afterward;
fixtures were rolled back and both containers removed. Report/comparison and
the preserved prior report are under `.cache/modularity-baseline/stage-9-20261023/`.

TypeScript, 81 unit tests, eight artifact tests, migration verification, builds
and static release/content checks also passed. All five adapters emit unchanged
JS; all 19 static files match stage 8 exactly. Whole connected-build byte equality
is not claimed; see [stage-9 limits](../04-engineering/quality-and-risks.md#modular-organization-stage-9-2026-10-23).
B0-01/B0-02 remain unresolved. No real account/database, deployment, commit/push
or new browser/device acceptance is included.

## Modular organization stage 8 verification - 2026-10-23

After the owner's continuation request, pure configuration validation moved to
`src/config/server.ts`, with unchanged rules/body. Runtime/test imports and
integration archive/input hashes were updated; SQL/schema are unchanged.

Reran the full disposable command shown in the stage-4 record below using existing
local images. It finished at `2026-10-23T16:21:56.406051+00:00` on PostgreSQL 18.6.
Passed: 96 SQL, two races, eight migration lifecycle, 16 role, 12 identity,
12 account, 17 ownership, 18 content and seven public database/HTTP cases.
All 37 recorded source hashes and 35 built archive files matched the checkout;
fixtures were rolled back and both containers removed. The fresh report and
comparison are copied under `.cache/modularity-baseline/stage-8-20261023/`, with
the prior report preserved separately.

TypeScript, 81 unit tests, eight artifact tests, migration verification, connected
build and static release/content checks passed. All 19 static files match stage 7
byte for byte. No browser/device acceptance, real account/database, deployment
or commit/push is included. B0-01/B0-02 remain unresolved. See
[stage-8 scope and limits](../04-engineering/quality-and-risks.md#modular-organization-stage-8-2026-10-23).

## Modular organization stage 7 verification - 2026-10-23

The owner requested continued modular implementation. The byte-identical approved
image reader moved to `src/infrastructure/media/approved-images.ts`; the media
route/test imports, explicit integration archive and public-input hashes now use
that location. No SQL/schema, image policy or HTTP behavior changed.

Reran the full disposable command shown in the stage-4 record below, using
existing local images. The run finished at `2026-10-23T16:17:57.133223+00:00` on
PostgreSQL 18.6. Passed: 96 SQL cases, two races, eight migration lifecycle,
16 role, 12 identity, 12 account, 17 ownership, 18 content and seven public
database/HTTP cases. Fixtures were rolled back and both containers removed.
Afterward, all 36 recorded source hashes and 35 built archive files matched the
current checkout. Evidence is in `.cache/postgres-migrations/report.json` and
copied under `.cache/modularity-baseline/stage-7-20261023/`, alongside the
comparison summary and preserved prior report.

TypeScript, 81 unit tests, eight artifact tests, migration verification, connected
build and static release/content checks also passed. All 19 static files match
stage 6 byte for byte. No browser/device acceptance, real database/account,
deployment, commit or push is included. B0-01/B0-02 remain unresolved. See
[stage-7 scope and limits](../04-engineering/quality-and-risks.md#modular-organization-stage-7-2026-10-23).

## Modular organization stage 4 verification - 2026-10-23

The owner requested continued modular implementation on `develop`, base
`f1f329b`. The geographic algorithm now lives independently of the province
instance. Integration tooling includes `src/data/province-region.ts` in the
source archive and recorded content-input hashes. No SQL/schema change occurred.

Executed against existing local images, without downloads:

```powershell
python tests/postgres/validate.py --image postgres@sha256:83148c0bc09eac4d598b70a61e1404d0212b76c95c504bfd6c81a4c59ec91792 --migration-node-image tingo-build-review:security-remediation
```

The run finished at `2026-10-23T16:06:48.374461+00:00` on PostgreSQL 18.6.
Passed: 96 SQL cases, two storage races, eight migration lifecycle cases,
16 role cases, 12 identity cases, 12 account cases, 17 ownership cases,
18 content cases (including SQL/JavaScript geographic equivalence), and seven
connected public database/HTTP cases. The report confirms fixture rollback and
removal of both containers. All 36 recorded source hashes and 35 built archive
files were compared to the current checkout and matched after the run.

Evidence is local in `.cache/postgres-migrations/report.json` and copied into
`.cache/modularity-baseline/stage-4-20261023/` with the input/build comparison
summary and prior report. TypeScript, 81 unit tests, eight artifact tests,
migration verification, static release/content checks and the connected build
also passed; all 19 static files match stage 3 byte for byte.
See [scope and limits](../04-engineering/quality-and-risks.md#modular-organization-stage-4-2026-10-23).
No real database, account, deployment, commit/push or browser/device acceptance
is included. B0-01/B0-02 remain unresolved.

## Delivery verification - 2026-10-22

The owner requested commits and push of the current content/public-server work
on `feature/catalog-content-review`. Implementation commit: `009104f`
(`feat(catalog): add content review and connected public server`).
Earlier uncommitted/no-push statements below
record prior validation checkpoints, not the current delivery authorization.

Reran successfully during delivery:

- `npm test`: 78 tests passed.
- `npm run check`: TypeScript passed.
- `npm run db:verify`: eight migration checksums/order and review snapshot passed.
- `npm run test:database-tools`: eight artifact tests passed.
- `npm run test:release`: two static release checks passed, including two builds.
- `npm run test:public-content`: one isolated static content build test passed.
- `git diff --check`: passed.

Reused the successful disposable PostgreSQL/HTTP run finished at
`2026-10-22T21:45:13.483012+00:00`; did not rerun it during delivery. Before reuse,
compared all 35 recorded source hashes, 911 non-Markdown archived files (including
SQL, services, tooling and built runtime) and all 35 built-file hashes with the
current files. They matched. Markdown was updated after the integration run and
is excluded from byte-for-byte archive equivalence. The report still confirms
successful cases and removal of both disposable containers.

Sensitive filename and credential-pattern checks found no matches in the delivery
files; this is a scoped check, not a security certification. The helper and raw
reports remain ignored under `.cache/`. No production account, real database
migration, deployment, browser/device acceptance or capacity result is implied.

## Current result: connected public Node runtime - 2026-10-22

Continued on `feature/catalog-content-review`, preserving its uncommitted content
review slice. Last commit remains ownership `35bdf37`; no new commit/push/branch
switch was requested. Installed pinned app `@astrojs/node` 9.5.5, `pg` 8.23.1 and
dev `@types/pg` 8.23.1 after explicit dependency download approval, without scripts.

Delivered opt-in isolated server build, bounded runtime pg pool with explicit
target/privilege/TLS checks, eighth migration/public projection, anonymous catalog
and detail JSON, shared localized SSR articles, authorized local derivatives,
content-derived revalidation, generic 404/503 and dynamic approved categories.
Connected browser bundles/public output exclude static visitor prices and fixture
photographs; approved arrival is used for directions. Default static build and
existing Nginx deployment remain available. No authentication or management HTTP
operation is exposed. The existing backend identity/review services remain trusted
server primitives awaiting their complete HTTP controls.

Final PostgreSQL 18.6 / Node 24.22.0 disposable run finished
`2026-10-22T21:45:13.483012+00:00`: **7 public DB/HTTP cases**, 18 content cases,
17 ownership cases, 12 account cases, 12 identity cases, 16 role cases, eight
migration lifecycle cases, 96 SQL cases and two storage races passed. The real
built Node process ran only in the networkless test namespace and was stopped;
both containers, scratch databases, fixtures and test roles were removed. All
reported source hashes and **35 built files** were matched to the executed archive.
Also passed **78 unit tests**, **8 artifact tests**, TypeScript, artifact verification,
static/server builds and **2 static release checks**. No browser/device acceptance
or capacity result is claimed. [Runbook](../03-design/catalog/connected-server.md),
[plan](../../features/FEAT-003-public-server/records/public-server-plan.md) and [suite guide](../../tests/postgres/README.md).

Next: secure HTTP identity (session cookies, origin/CSRF validation, shared atomic
throttle/body/time limits), then login/role UI and protected account/review/report
routes. Media registration/processing, erasure worker/manifests/restore, production
Node image/ingress/secrets/resources and real-device/performance checks remain.
Do not provision real users or migrate/import a real catalog at this checkpoint.
All new content/server work remains local/uncommitted; no image download, real
account/database migration/import, public ingress or deployment occurred.

Preliminary connected-server runs failed and cleaned up. The first readiness
failure was diagnosed by preflighting the built runtime inside the synthetic test
process, revealing PostgreSQL SQLSTATE 53300. The bootstrap concurrency connection
is now closed when no longer needed, preserving the original connection budget.
Subsequent fixtures corrected an overbroad raw-script assertion (quoted meta
attributes are distinct from executable body elements) and used canonical trailing
slashes for write-method rejection. Public handlers do not log driver details;
startup diagnostics run only inside the disposable test harness. The final complete
run passed. Root dependency copies are local, filtered of native/dev packages,
and streamed to a 256 MiB work tmpfs in the 512 MiB Node sidecar; no live port or
host bind is added. `.cache/postgres-migrations/delivery-checks.json` records the
post-run comparison with the actual executed build archive.

## Current result: typed content and grouped review ? 2026-10-22

Owner requested committing the ownership slice and continuing on another branch.
Created `35bdf37` (`feat(catalog): add reviewed ownership transactions`) on
`feature/ownership-review-workflow`, then created dependent branch
`feature/catalog-content-review` at that commit. No push or merge was requested.
Earlier no-commit/next-content statements below are historical.

Implemented locally: typed content service/port and PostgreSQL adapter, seventh
forward-only migration, private logical-ID registry and four narrow runtime
functions. Draft saves normalize complete category/place snapshots and preserve
ownership members. Submission freezes a validated complete set; administrator
approval atomically activates exact reviewed category/place heads and ownership
with one catalog increment and audit. Rejection and decision retries preserve
public state/history. Stable public IDs, category dependencies, subtype PEN/USD
prices, required media/source evidence, verified provincial marker/arrival,
stale/ABA bases, removal blocks and cross-place logical IDs are enforced.
The six prior migration hashes remain unchanged. Trigger search-path fixes are
contained in the new migration; private ring coordinates exactly match the
existing GeoJSON. Pre-service item lineage is seeded during upgrades.

Final disposable PostgreSQL 18.6 / Node 24.22.0 run finished
`2026-10-22T20:42:58.086749+00:00`: **18 content cases**, 17 ownership cases,
12 account lifecycle cases, 12 identity cases, 16 role cases, eight migration
lifecycle cases, 96 SQL cases and two storage races passed. Both containers,
scratch databases, test roles and fixtures were removed. Final source hashes
match the report; six baseline hashes were independently checked. Also passed
**72 unit tests**, **8 artifact tests**, TypeScript, artifact verification, Node
syntax, warning-as-error Python compilation and the final static build (12 pages).
[Plan](../../features/FEAT-002-content-review/records/content-review-plan.md), [runbook](../../database/README.md),
[suite guide](../../tests/postgres/README.md) and test guide record limits.

Next: scoped Astro Node/pg integration and shared approved public projections,
with cookie/origin/CSRF/throttle/body limits before exposing authentication; then
role/mobile screens, media/source registration, reports/metrics and operational
erasure/restore. Content services reference pre-registered assets/sources only.
Ownership editing in mixed drafts still uses the explicit reconciliation sequence
in the runbook. No HTTP/browser/real content verification is claimed. The current
static deployment cannot execute these backend services.

Content changes remain local/uncommitted on the new branch. No dependency/image
download, real bootstrap/account/migration/import or deployment occurred.

Two preliminary business-suite runs failed and cleaned up. The first exposed
legacy payload triggers resolving tables through caller search paths; the seventh
migration now qualifies their table references and pins search paths. The second
used deliberately incomplete test snapshots whose orphaned child translations
violated FKs during save; fixtures now remove the associated children so they
exercise missing publication facts at submission. Separate malformed-association
cases still assert save rejection. Subsequent full runs passed, including the
final type-coercion, lineage-upgrade and private-schema-equivalence checks.

Executed the disposable command in the runbook with existing local PostgreSQL
image `postgres@sha256:83148c0bc09eac4d598b70a61e1404d0212b76c95c504bfd6c81a4c59ec91792`
and Node image `tingo-build-review:security-remediation`. Raw report and source
hashes stay ignored under `.cache/postgres-migrations/report.json`.

## Current result: reviewed ownership transactions ? 2026-10-22

Implemented locally on `feature/ownership-review-workflow`, from clean `develop`
at merged PR #33 (`efcabda`). Earlier next-ownership statements below are historical.
Typed service/port, PostgreSQL adapter and sixth forward-only migration now support
private business preparation, ownership request creation/read, expected-version
full-set draft saves, frozen submission, administrator approval/rejection and exact
decision retries. Transfers/releases resolve account ownership conflicts without
rewriting frozen proposals. Operators access their own requests; administrators
can edit drafts with separate author/actual-actor attribution. Approval rechecks
active owner roles and every business base, then atomically changes assignments,
business versions, catalog revision and audit. Mixed place/category requests fail
closed until their whole-graph validator is implemented. Six explicit runtime
entry points; four helpers and raw private tables remain denied.

Final disposable run finished `2026-10-22T20:19:12.450407+00:00` on PostgreSQL
18.6 / Node 24.22.0: **17 ownership cases**, 12 account cases, 12 identity cases,
16 role cases, eight migration lifecycle cases, 96 SQL cases and two storage races
passed. Both containers, scratch databases, fixture data and test roles were
removed. Report source hashes and all five prior migration hashes were verified.
Also passed 69 unit tests, seven artifact tests, TypeScript, artifact verification
and the final static build (12 pages). Node syntax, warning-as-error Python
compilation and `git diff --check` passed. No browser/HTTP acceptance run.
See [plan](../../features/FEAT-001-ownership/records/ownership-workflow-plan.md),
[runbook](../../database/README.md) and [suite guide](../../tests/postgres/README.md).

Next: typed place/category draft snapshots and grouped content+ownership review,
including final-graph subtype/pricing, media-rights, geographic/arrival, source,
removal and dependency checks. Replace the ownership-only mixed-member guard
only with that complete validator. Then integrate Node/pg HTTP/SSR and security
controls, public approved projections, role/mobile screens, reports/metrics and
operational erasure/restore. Current static deployment cannot run these services.

No real account/database migration/import, dependency/image download, commit,
push or deployment occurred. Changes remain local/uncommitted on the feature
branch. The user requested continued implementation; commits/push are not inferred.

## Current result: administrator account lifecycle

Implemented [the account lifecycle plan](../../features/FEAT-005-accounts/records/account-lifecycle-plan.md) locally on
`feature/admin-account-lifecycle`, from `develop` at merged PR #32 (`0a364a5`).
The fifth migration adds four allowlisted account entry points and two private
helpers. All four previous migration files/hashes are preserved. Runtime has eleven
identity/account entry points, no raw private reads/writes or catalog mutation grants.
Role changes with incompatible current/pending ownership fail explicitly without
editing frozen history; disabling an owner retains recovery associations.

Final disposable run finished **2026-10-22T16:21:38.626192+00:00** on PostgreSQL
18.6 / Node 24.22.0: **12 account lifecycle cases, 12 identity cases, 16 role cases,
8 migration lifecycle cases, 96 SQL cases and 2 storage races passed**. The runner
confirms both containers, scratch databases, test roles and fixtures were removed.
Exact cases are documented in [the test guide](../../tests/postgres/README.md).
Also passed TypeScript, **66 unit tests**, **7 artifact tests**, Node syntax,
warning-as-error Python compilation, artifact verification and static build (12
pages). No HTTP/browser acceptance result is claimed for this server-only slice.
Delivery review matched every reported identity/role source hash, verified four
unchanged published migrations and 149 local documentation links, checked public
output for identity internals, and passed `git diff --check`.

Executed the existing commands below with the same cached images, plus
`node --check tools/database/account-cases.mjs`. The final report and source hashes
remain ignored in `.cache/postgres-migrations/report.json`; normalized snapshot
SHA-256 is `20b46bace763018dd46139c8299fe44ff70b9ddb5905c35f6dbc533bc300274f`.

Two preliminary test runs failed and cleaned up: the first exhausted the disposable
connection budget (`53300`); the new suite now reuses the existing second runtime
connection. The second reached the old role-suite history assertion (`5 !== 4`)
after account cases; it now expects five versions. The complete final run passed.
No dependency/image downloads, real bootstrap/accounts, real migration, commit,
push or deployment were performed. HTTP security/SSR, ownership transfer/review
transactions and operational gates remain pending.

## Current result: first identity transaction slice

Delivery preparation: the owner subsequently authorized commits per implementation
and branch push. Role-only commit `c491039` was independently validated from an
isolated export before committing: 16 permission cases, eight migration lifecycle
cases, 96 SQL cases and two storage races passed against the three baseline
migrations, with scratch resources removed. Export/evidence stay ignored under
`.cache/role-commit-check/`; the working implementation was not replaced. The
identity and documentation commits follow this role checkpoint. Earlier no-commit/
no-push statements describe the validation operation, not this later authorization.

Implemented [the identity plan](../../features/FEAT-004-identity-login/records/identity-implementation-plan.md) locally on
`feature/database-role-isolation`: pure password policy, typed identity use cases,
PostgreSQL adapter, native asynchronous Node Argon2id and an offline private-TTY
administrator bootstrap CLI. The fourth migration adds restricted identity
entry points; the first three files/hashes remain unchanged. The migration CLI
grants seven explicit identity functions to runtime, never offline bootstrap or
internal helpers, and still grants no raw private-table read or table writes.

Final PostgreSQL run finished **2026-10-22T15:56:34.203708+00:00** on PostgreSQL
18.6 / Node 24.22.0 with the existing cached images. Passed **12 identity
transaction cases, 16 role cases, 8 migration lifecycle cases, 96 SQL cases and
2 storage races**. Separately, **63 application unit tests** (five new identity/
cryptography/capability cases), **7 artifact tests**, TypeScript, Node syntax,
warning-as-error Python compilation and the static production build passed.
Build produced 12 pages; no HTTP backend or browser acceptance run is implied.

| Identity cases | Observed behavior |
| --- | --- |
| I01–I03 | Runtime cannot execute bootstrap/internal context; injected bootstrap-audit fault leaves no account; two independently observed advisory-lock waiters yield exactly one administrator and one actorless bootstrap audit |
| I04–I05 | Generic failed login, case-insensitive address, random temporary password/Argon2id, restricted first-login session, eight-hour absolute expiry and 24-hour temporary-credential enforcement |
| I06–I07 | Failed password-change audit rolls back all transitions; invalid new password preserves current session; successful change clears restriction, increments version, revokes all old tokens and commits attributed audit |
| I08–I09 | Passive reads do not renew activity; interaction preserves absolute expiry; idle/absolute deadlines deny; correct-password reauthentication refreshes assurance without extending expiry |
| I10–I12 | Current role/status and stale credential versions enforced; repeated bootstrap refused even for disabled admin; relogin/logout revoke tokens; two connections can commit only one competing password change |
| Unit regression | Known-account verification starts no unused dummy-hash operation; unknown-account dummy hash is awaited and reset on derivation failure |

Executed commands include:

```powershell
node --test tests/identity.test.mjs
node --check tools/database/identity-cases.mjs
node --check tools/database/bootstrap-administrator.mjs
node tools/database/verify.mjs
node --test tools/database/verify.test.mjs
python -W error -m py_compile tests/postgres/validate.py tests/postgres/migration_cases.py
npm.cmd run check
npm.cmd test
npm.cmd run build
python tests/postgres/validate.py --image postgres@sha256:83148c0bc09eac4d598b70a61e1404d0212b76c95c504bfd6c81a4c59ec91792 --migration-node-image tingo-build-review:security-remediation
```

| Artifact | SHA-256 |
| --- | --- |
| New migration, normalized LF | `555ee6d38c97243384de1a7cabb4fa2fb20ba865ed9dce1ab95a376787f3d885` |
| Generated review snapshot, normalized LF | `62fb54e61e6f7a06246dbd0a2d3fef5b2c686cec948d6f420fa257ca9e2550ed` |

The ignored `.cache/postgres-migrations/report.json` records exact source hashes,
case names, images and cleanup. The first PostgreSQL attempt failed at snapshot
equivalence because older functions retained CRLF in migration source while the
regenerated snapshot used LF. The comparison now normalizes LF/CRLF consistently
with manifest verification, checking all remaining definitions including the new
identity schema functions. Its failed report is preserved as
`identity-line-ending-failure.json`; subsequent runs passed, including after the
final verifier correction. A prior artifact-generation shell invocation failed
with `SyntaxError: Unexpected identifier 'node'` before execution; a local ignored
script generated the new manifest entry/snapshot correctly. Neither failure
changed a real database or an existing migration.

All exact test-created role/identity fixtures, roles, scratch databases and both
containers were removed; main SQL fixture tables were empty. No dependency/image
downloads, published ports, host binds, external network, real account/migration,
commit, push or deployment occurred. Static delivery/app dependencies are retained.

Boundary: this is tested server use-case/storage code, not exposed authentication.
The runtime database credential is trusted server authority; native Argon2id
password proof occurs in the service, not through plaintext verification in SQL.
Cookie/origin/CSRF/throttle/request limits, account/IP privacy handling, real CLI
terminal interaction and host cost/concurrency measurements remain gates. The
CLI's shared bootstrap use case is covered synthetically; no real interactive
administrator was created. Account creation/reset/role management and last-active-
administrator safeguards remain next, then frozen draft/submission/approval,
Node/pg SSR integration and the remaining operational erasure/restore work.

## Previous result: migration/runtime role isolation

Implemented the [role plan](../../features/FEAT-004-identity-login/records/database-role-plan.md) on
`feature/database-role-isolation`, created from `develop` at `0b71b48` after a
fresh fetch showed zero divergence. Existing local handoff/progress edits were
preserved. Baseline SQL migrations, their manifest and generated snapshot were
not modified. Role setup is separate explicit-target administrative tooling;
the migration CLI now requires a nonprivileged login and the migration group.

The disposable run finished **2026-10-22T15:28:32.813216+00:00** on PostgreSQL
18.6 / Node 24.22.0 using the same cached PostgreSQL and Node images recorded below.
Passed **16 role cases, 8 migration lifecycle cases, 96 SQL cases and 2 storage
races**. Separately, **7 artifact tests, TypeScript and 58 application unit tests**
passed. Node syntax and warning-as-error Python compilation passed.

| Permission cases | Observed result |
| --- | --- |
| R01–R05 | Wrong/nonempty targets and reused group names refused; groups are NOLOGIN and unprivileged; superuser migration session refused |
| R06–R08 | Distinct login migrates all 48 tables/history under migration-group ownership; runtime reads only lookup seeds and cannot create/alter/drop objects; unrelated login cannot connect |
| R09–R11 | Audit forgery/update/delete/truncate and frozen submitted-request/category-payload/translation edits refused; no runtime table/column writes on all 48 tables |
| R12–R14 | History access, escalation, trigger bypass and grants refused; new tables/sequences/routines remain denied, including default function EXECUTE |
| R15–R16 | Actual CLI status/repeated up works for restricted migrator and rejects runtime/superuser; frozen fixture, audit and history unchanged |

Executed commands:

```powershell
node --check tools/database/roles.mjs
node --check tools/database/role-cases.mjs
node tools/database/verify.mjs
node --test tools/database/verify.test.mjs
python -W error -m py_compile tests/postgres/validate.py tests/postgres/migration_cases.py
python tests/postgres/validate.py --image postgres@sha256:83148c0bc09eac4d598b70a61e1404d0212b76c95c504bfd6c81a4c59ec91792 --migration-node-image tingo-build-review:security-remediation
npm.cmd run check
npm.cmd test
```

The first restricted runner attempt could not read Docker config/context files
(`Access is denied`) before creating any container. The authorized outside-sandbox
run passed. No image or dependency download occurred. Current ignored evidence:
`.cache/postgres-migrations/report.json`, including role input hashes and cleanup
flags. SQL schema/case normalized content remains unchanged; historical raw-file
hashes below can differ with checkout line endings. The current report records
the exact bytes used for this run.

| Role source (raw bytes in this run) | SHA-256 |
| --- | --- |
| `tools/database/roles.mjs` | `dfedc3367fd4962709870baebea88ee3b11ed388fc7d821b721937c58b106f19` |
| `tools/database/role-cases.mjs` | `4f7d0a938eafa152b33cb01e87c81f12da5d26894e2f7947aac2c1df21d56e44` |
| `tools/database/migrate.mjs` | `f27ac84a03876761f522b340209f66e05f9f3b4b1f378c2c4f3f3f765cc153a4` |
| `tools/database/disposable-cases.mjs` | `6c0c116d63ba411d04df55078370b932637ab7f02cd513d36edfc46aa63d6e5b` |

Role scratch database/fixtures and all exact test-created login/group roles were
removed. Main fixture tables were empty; migration scratch databases and both
containers/own anonymous volumes were removed. No bind mounts, published ports,
external network, real database, application account or deployment was used.

Boundary: runtime is deliberately closed except for reference reads. Tests prove
it cannot mutate frozen data; they do not prove an authorized editing/approval
service exists. Next: narrowly granted transactional entry points, controlled
administrator provisioning/session rules and draft/submission/approval with
atomic audit/current-role checks/safe retries. No app-runtime dependency,
SSR integration, browser/build result, commit or push is implied.

## Previous result: versioned migration lifecycle

The [versioned migration plan](migration-plan.md) and
[ADR-013 stack decision](../decisions/ADR-0013-connected-platform-stack.md) are implemented
for isolated database tooling. Three SQL migrations produced the same public
schema as the generated review snapshot. On PostgreSQL 18.6 / Node 24.22.0,
**8 migration lifecycle cases, 96 SQL cases and 2 concurrent storage cases passed**.
The final container run finished `2026-10-22T14:25:21.854396+00:00`.
Separately, all **7 artifact-verification tests** passed under local Node 24.15.0.
`npm.cmd run check` and all **58 existing application unit tests** also passed;
Python compilation with warnings treated as errors and `git diff --check` passed.
Verified 225 local Markdown links across 21 documents; current input hashes match
the successful migration report, and installed tool versions match the lockfile.
No browser/build/deployment results are implied by those checks.

Commands executed:

```powershell
node tools/database/verify.mjs
node --test tools/database/verify.test.mjs
python tests/postgres/validate.py --image postgres@sha256:83148c0bc09eac4d598b70a61e1404d0212b76c95c504bfd6c81a4c59ec91792 --migration-node-image tingo-build-review:security-remediation
```

| Cases | Observed behavior |
| --- | --- |
| M01/M02 | Clean install records three ordered versions; repeated up makes no changes or duplicate seeds |
| M03 | Install version 1, create an identity, then apply 2/3: identity survives and schema equals clean install |
| M04 | Review-snapshot schema equals migrated schema: columns/defaults, constraints, implicit/explicit indexes, functions and triggers |
| M05 | Two synthetic pending migrations: the later one fails; both pending DDL and history entries roll back |
| M06 | Forward-only Down raises 0A000; schema/history unchanged |
| M07 | Held advisory lock refuses another migrator; retry succeeds after release |
| M08 | Unknown database history is refused before migration execution |
| Artifact tests | Valid release, LF/CRLF checksum stability, changed SQL, unlisted SQL, wrong manifest order, changed snapshot and transaction-escape rejection |

Sources: `database/migrations` plus its manifest; tool package pins pg 8.23.1 and
node-pg-migrate 9.0.0 with its own lockfile. The generated snapshot replaces the
standalone draft as a review artifact, not as an upgrade script. No runtime
application package was added and the SSR adapter is not installed yet.

| Current input | SHA-256 |
| --- | --- |
| Generated `schema.proposed.sql` | `19a48c490d20993d298fa9b00a3b225f8edfaee4b20fad313ffc494e4eb1dcd2` |
| `schema-cases.sql` | `fdf6269872be7c730643941fcc0d3d753b9d9b1f6798760793d16067cda897a3` |
| `concurrency_cases.py` | `7188c06d09d766732cd7c0342ef5b23ce418b37dd65abee01fdbed7ff5243dde` |
| `database/migration-manifest.json` | `166ba2c7874f23529b60deedc69a3cd75a18b30fdbcf519a3474339923f2855f` |
| `tools/database/package-lock.json` | `ee0e335a2afea6d513951c6dca2ea2c28181ac9c76d937eb665563aaca1b88b5` |

The manifest stores each migration's normalized hash. The Node image resolved to
`sha256:f83d2f7e65a66cb91f1aff1bfe1d882f767749ca8faa25cde67f9f30ae781bf4`,
the previously cached reviewed builder, not a new production runtime. The Python
runner stores report/output under `.cache/postgres-migrations/`, preserving the
earlier storage-only report. Sidecar root and PostgreSQL root stayed read-only;
the sidecar shared the networkless database namespace. No external network,
published ports, binds, named volumes or existing databases were attached.

The first attempt failed before migrations because Docker cp cannot write through
this read-only rootfs. Both containers were removed; transport was changed to a
binary stdin stream extracted into tmpfs. The successful run used that transport.
All public fixture tables were empty afterward; two fresh scratch databases were
dropped, concurrency fixtures removed, and both exact test-created containers and
their own anonymous image volumes removed. The runner's history remains only
inside the removed disposable database. The earlier unprivileged npm metadata
requests hit EACCES; an authorized query/install succeeded. No image was pulled.

Boundary: these are the first migrations of an empty platform, plus a synthetic
v1-to-v3 upgrade. They do not adopt an arbitrary old review database, import real
tourism data, establish capacity, provision accounts or deliver HTTP authorization,
least-privilege runtime grants, full approval/erasure/restore or an SSR server.
No real migration, commit, push or deployment occurred. Next: implement the first
synthetic backend transaction slice and runtime-role grants using the selected
stack, then validate the controlled SSR integration.

## Previous storage-only checkpoint: reports, metrics and erasable content

This section records the preceding standalone snapshot hash; the generated
migration snapshot and current evidence above supersede it.

The revised review DDL applied to a new PostgreSQL 18.6 container and passed
**96 SQL cases plus two independent-connection storage races**, finishing at
`2026-10-22T14:06:26.713460+00:00`. The runnable sources and coverage matrix are in
the [suite runbook](../../tests/postgres/README.md). The draft now has 48 declared
tables, 27 explicitly declared indexes and four revision-redaction triggers.

Changes: internal place/category UUIDs with erasable public text-ID mappings;
revision envelopes separated from typed cascading payloads; separately erasable
business names, media/source facts and review notes; controlled audit/rejection
codes; owner reports/staff review constraints; route/day aggregate counts;
removal targets, cleanup outbox and transient private locators.

C01 confirmed two simultaneous upserts preserve both increments. C02 observed an
eraser holding its envelope lock after marking removal, then started a competing
payload insert and verified its lock-wait state in `pg_stat_activity`; after erasure
committed, the waiting writer failed with 23514 and
left no resurrected payload. These are storage races, not backend use-case tests.

Isolation: the same pinned image below, network `none`, no published ports or
binds, read-only root and fresh temporary database. SQL fixtures rolled back;
committed concurrency fixtures were explicitly removed by their fresh UUIDs.
Every nonseed public table was empty afterward. The exact created container and
its own anonymous image volumes were removed. Docker Desktop was started because
the engine was initially stopped; no image download was needed.

| Current input | SHA-256 |
| --- | --- |
| `schema.proposed.sql` | `a40fc917923b9d1690d9777d5f32f680b21df371c9d0a75ccb5601325987500e` |
| `schema-cases.sql` | `fdf6269872be7c730643941fcc0d3d753b9d9b1f6798760793d16067cda897a3` |
| `concurrency_cases.py` | `7188c06d09d766732cd7c0342ef5b23ce418b37dd65abee01fdbed7ff5243dde` |

The runner hashes decoded SQL text (universal-newline normalization) and raw
concurrency source bytes. `.cache/postgres-validation/report.json` records the
latest run. Python compilation with warnings treated as errors also passed.
The first SQL execution stopped at case 71: the expected code was corrected from
23503 to the actual 23001 for PostgreSQL RESTRICT; the restriction itself worked.
The runner removed that failed container too. Later review strengthened case 53
to isolate public-ID uniqueness and case 75 to isolate marker/operation pairing;
the final full run above includes both corrections.

Limits: this is a clean-install draft, not an upgrade/versioned migration.
Cases 32/94 explicitly demonstrate missing editorial-freeze/owner-role policy in
raw DML. The service must enforce live-head completeness, blocked approvals,
current assignments, all-copy erasure, shared usage, aggregate collection policy,
idempotent HTTP retries and cleanup/manifest completion. Independent manifest
storage, serving denial, real media deletion and restore are not implemented.
Public application behavior, real accounts and project databases are unchanged.

Next: select runtime/driver/migration tooling, restrict runtime grants and implement
one synthetic transactional slice. Keep public frontend behavior stable and bulk
catalog migration deferred. No commit, push or deployment occurs in this increment.

## Historical 51-case checkpoint — 2026-10-21

The remaining sections describe the previous schema snapshot, not the current
tested inputs or scope. Their subsequent-scope limitations are superseded by the
current storage result above, while backend/operational gaps remain.

The owner authorized continuing database validation and confirmed two policies:
administrators may approve their own changes with separate author/decision
attribution; drafts remain stored without automatic deletion. Subsequent decisions
also define database bootstrap/admin provisioning,
operator-proposed assignments, one owner per business/many businesses per owner,
menus, required subtype content, PEN/USD and delegated session/photo/location
policies. See [current decisions](../02-requirements/owner-decisions.md).

## Executed result

`tests/postgres/validate.py` applied the expanded 32-table draft DDL to a fresh PostgreSQL 18.6 test
database and passed all **51 SQL cases**. The [suite and coverage matrix](../../tests/postgres/README.md)
describe actual constraint checks versus illustrative query and limitation cases.
No real tourism records, credentials or project database were used. This does not
make the SQL draft a versioned migration or deliver backend functionality.

Test image: `postgres:18.6-alpine3.24`, resolved/pinned to
`sha256:83148c0bc09eac4d598b70a61e1404d0212b76c95c504bfd6c81a4c59ec91792`.
The version/tag was checked against [official image documentation](https://hub.docker.com/_/postgres)
and [PostgreSQL version policy](https://www.postgresql.org/support/versioning/).
It is a test environment choice; production major/version/topology remains open.

Initial Docker access was denied by sandbox filesystem restrictions. The elevated
inventory then reported an unavailable local engine. Docker Desktop was started;
inventory showed no PostgreSQL image, so the named official image was downloaded
after command approval. The runner itself never downloads images. All test SQL
then ran without network or published ports. Docker Desktop remains running and
the image remains cached; the created test container/database was removed.

The ignored machine report at `.cache/postgres-validation/report.json` records
server/image identity, input hashes, case names, fixture rollback, isolation and
cleanup. The reproducible command and source cases are retained in Git-visible
files; raw workstation output is not required for another developer to run them.

Final run finished at `2026-10-22T03:51:34.508026+00:00` (2026-10-21 in America/Bogota).
The report confirms network mode `none`, no published ports/binds, read-only root,
fixture rollback and successful container cleanup. SHA-256 of validated inputs:

| Input | SHA-256 |
| --- | --- |
| `schema.proposed.sql` | `319f9ab1b61f5173c9fefecf32b3c27c9b87386af42c59334f2100d7f4e521be` |
| `schema-cases.sql` | `db071d5dc47accec0f32b6a1761c3bc90d9c891fb26d6c169329b10535e90981` |

The final case also verifies that removing a restaurant draft member cascades
through its menu, dishes and quotes while keeping the reserved public identity.
Menu section ownership uses cascading child cleanup to support that operation;
the application must still deny all submitted-member deletion.

## Subsequent scope not covered by these results

The [latest requirements extension](../02-requirements/landing-dashboard-alerts.md) adds administrator
usage metrics, mobile management, owner price alerts and metadata-only removal.
The tested SQL has no metrics/report stores and retains revision payloads. These
51 cases therefore do not close the new requirements or authorize migrations.
This documentation turn does not rerun or alter the validated SQL inputs.

## Verified limits and next increment

The DDL accepts administrator self-approval attribution and constrains snapshot
references, but it does not authorize the reviewer or freeze submitted content.
Case 32 deliberately confirms that direct SQL can bypass editorial immutability.
Backend policy/transactions and restricted runtime database access are required.
No session/login, review API, public projection adapter, UI, concurrent approval
or rollback-on-application-failure implementation has been tested or delivered.

Next: select the migration/driver/runtime approach and implement the confirmed
administrator-controlled provisioning flow;
turn the reviewed draft into isolated versioned migrations, then implement one
transactional vertical slice using synthetic data. Retain the old static public
application while validating that slice. Real catalog migration remains deferred;
there is no source delivery, homelab change or deployment in this increment.
