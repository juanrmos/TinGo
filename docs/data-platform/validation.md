# Isolated database validation — updated 2026-10-22

## Current result: versioned migration lifecycle

The [versioned migration plan](migration-plan.md) and
[ADR-013 stack decision](../adr/ADR-013-connected-platform-stack.md) are implemented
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
policies. See [current decisions](owner-decisions.md).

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

The [latest requirements extension](landing-dashboard-alerts.md) adds administrator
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
