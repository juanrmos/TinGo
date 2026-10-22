# TinGO versioned database migrations

Architecture: [ADR-013](../docs/adr/ADR-013-connected-platform-stack.md).
Scope: PostgreSQL 18, versioned clean installation and upgrades between these
versions. No real catalog import, first-admin account, runtime grants or deployment
is performed by these files. [Plan](../docs/data-platform/migration-plan.md) and
[executed evidence](../docs/data-platform/validation.md) record traceability.

## Sources and versions

| Version / file | Content | Requirements |
| --- | --- | --- |
| `1792627200000_platform_core.sql` | Identity, ownership, catalog envelopes/erasable payloads, base removal metadata and audit; locales/roles/catalog singleton seeds only | PLATFORM-FR-010–016/021 |
| `1792627200001_reports_metrics_cleanup.sql` | Price reports/reviews, removal targets, transient locators/outbox, aggregate route/day counters | PLATFORM-FR-018/020/021 |
| `1792627200002_revision_redaction_guards.sql` | Four triggers and two functions preventing marked revision-payload resurrection | PLATFORM-FR-021 |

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
node --test tools/database/verify.test.mjs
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
application, identify the target, provision a dedicated migration role and a
separate restricted runtime role, verify the release artifact/manifest, and have
an environment-specific backup/removal-manifest recovery procedure. An old
unversioned review database is not supported by silently marking baseline files
as applied; it needs its own reviewed reconciliation/import plan.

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

## Rollback and removal

All three baseline Down bodies raise `0A000` intentionally. There is no blanket
DROP/CASCADE or a down command in the project CLI. Before real use, correct failed
development fixtures by removing only the disposable database/container. After
real use, recover with a reviewed forward migration or separately validated
restore that replays the independent removal manifest before access. Restoring
erased content from an older snapshot is not an acceptable rollback.

The current migrations are not runtime grants, HTTP authorization or an erasure
service. Snapshot eligibility, current owner assignment, blocked approval, complete
copy coverage, serving denial, physical cleanup and backup restore require the
application/operations slices described in [the design](../docs/data-platform/reports-metrics-removal-design.md).
