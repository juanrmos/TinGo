# Coordinated database and media backups

Status: implemented locally on `feature/durable-storage-operations`, 2026-10-24.
No production data, credentials, backup policy or scheduler was changed.

Continuation: [periodic integrity/freshness checks and reviewed expiry](backup-retention.md)
now provide policy-bound plans, resumable cleanup and optional check-only timer
templates. Backup creation refuses pending expiry state. Scheduling/expiry
statements below retain the earlier backup-creation checkpoint's scope.

Continuation: [encrypted export and isolated recovery](encrypted-backups.md)
prepare verified bundles for separately managed off-host transport. Actual remote
transfer/retention and independent current-ledger durability remain pending.

## Scope and implementation plan

Create one private, verifiable recovery unit from a PostgreSQL snapshot and the
stopped dataset-bound media tree. Preserve the independently retained current
removal ledger outside this recovery unit. Publication requires a valid custom
dump, complete retained media, unchanged removal history and full read-back.
No new migration or dependency is required.

Steps: validate explicit offline configuration and separate roots; verify removal/
maintenance availability; export a repeatable-read snapshot; dump PostgreSQL while
that transaction remains open; copy bounded media; verify current removal state;
write/validate a closed integrity receipt; atomically rename the attempt to its
UUID. Failed transactions roll back. Failed attempts remain private under
`.incomplete-UUID` and are never treated as published.

If rename succeeds but its acknowledgement or subsequent directory sync fails,
the command can fail with a complete UUID bundle already present. Inspect and
verify UUID directories before retrying; failure is not proof that no bundle
exists. No incomplete bundle is intentionally promoted and nothing is rolled
back by deleting an uncertain published backup.

Restore uses explicit operator steps below and existing removal replay gates.
No automatic target overwrite, pruning, expiry, stop/start or scheduler is added.

## Prerequisites

Stop application processes, upload/decoder workers and all offline writers,
including removal/export/cleanup tools, for the entire backup. Set
`TINGO_BACKUP_OFFLINE=1` only after verifying this condition. This is an operator
assertion, not service draining. A database snapshot alone cannot make changing
filesystem bytes consistent.

Use Node 24, the existing installed database tooling and a reviewed PostgreSQL 18
`pg_dump` executable. The app image does not contain backup tooling. Use the
existing restricted `tingo_migrator` login membership; the CLI refuses cluster
administrators and assumes that group. Runtime accounts cannot dump private
tables. Cluster roles, login credentials and deployment secrets are separately
protected operational inputs, not part of this database dump.

Provision three existing absolute private directories:

- `TINGO_BACKUP_ROOT`: destination for UUID directories and incomplete attempts;
  restrict readers and give the operator write access.
- `TINGO_MEDIA_ROOT`: stopped, dataset-bound media.
- `TINGO_REMOVAL_MANIFEST_DIR`: current canonical independent ledger.

The roots must not overlap after path resolution. Final directory links and
public/build roots or their ancestors are refused. Path separation does not prove
independent off-host durability. Use protected storage, Windows ACLs or POSIX
ownership, and a reviewed encrypted off-host copy. The package contains private
catalog/account data and is not encrypted or signed. SHA-256 detects damage, not
hostile receipt rewriting by someone with access to the entire package.

## Create and verify

Use the existing dataset UUID from the current independent ledger:

```text
TINGO_STORAGE_DATASET_ID=YOUR_EXISTING_DATASET_UUID
TINGO_BACKUP_OFFLINE=1
TINGO_BACKUP_ROOT=YOUR_ABSOLUTE_PRIVATE_BACKUP_DIRECTORY
TINGO_MEDIA_ROOT=YOUR_ABSOLUTE_BOUND_MEDIA_DIRECTORY
TINGO_REMOVAL_MANIFEST_DIR=YOUR_ABSOLUTE_CURRENT_LEDGER_DIRECTORY
TINGO_MIGRATION_DATABASE=YOUR_EXPLICIT_EXISTING_DATABASE
TINGO_MIGRATION_DATABASE_URL_FILE=YOUR_ABSOLUTE_PRIVATE_CONNECTION_FILE
TINGO_ORIGIN=https://YOUR_APPROVED_HOST
TINGO_PG_DUMP_PATH=YOUR_ABSOLUTE_POSTGRESQL_18_PG_DUMP_EXECUTABLE
```

Direct `TINGO_MIGRATION_DATABASE_URL` is also supported; both forms together fail.
The URL must contain the restricted login/password and exact expected database.
URL TLS overrides are refused. For a private CA, set `TINGO_DATABASE_CA_FILE` to
a protected absolute PEM file: Node and `pg_dump` both verify that trust. Inline
CA is refused so both clients use the same explicit file. Without a CA file,
ordinary loopback uses non-TLS development access and remote databases use
verified TLS/system roots. Provider/client trust still needs environment acceptance.

```powershell
node tools/database/backup.mjs create
node tools/database/backup.mjs verify YOUR_PUBLISHED_BACKUP_UUID
```

Create prints only backup/dataset UUIDs, media count and database byte count.
Verify needs backup root, dataset UUID and backup UUID; it does not connect to
PostgreSQL, replay removals or certify that an old backup may be served. Failures
print a fixed private error, without driver diagnostics, credentials or paths.

`pg_dump` receives a snapshot, custom format, restricted role, no owner/privilege
restoration and bounded table-lock wait. Connection/password inputs travel in the
child environment, not arguments; inherited `PG*` overrides and TinGO secrets are
removed. The child must finish within 15 minutes. Normal OS process protection
still applies. A root `.backup-lock` excludes cooperating creators on that root.
Investigate crashed processes before removing an empty stale lock; never steal
it automatically. Existing backups, source media and independent history remain.

## Package reference

Each UUID directory contains exactly:

```text
database.dump
media/                    # private marker and bounded image files
receipt.json
```

The canonical receipt records format/version, backup/dataset UUIDs, completion
timestamp, database size/hash, sorted media paths/sizes/hashes and historical
ledger SHA-256. It contains no database URL, login secret or ledger copy. The
ledger fingerprint is provenance, never a replacement for current history.
Media filenames and bytes remain protected backup contents.

The scanner refuses symbolic/hard links, traversal, unsupported files, missing
database-retained images and changing files/inventory. Limits: 10,000 scanned
entries, eight directory levels, 128 MiB per media file, 64 GiB total media,
64 GiB dump and 16 MiB receipt. Copy/hash memory is bounded to 1 MiB per file.
Extra private image derivatives/orphans are included and reconciled during replay;
unknown nonimage files fail the backup. Files and POSIX directories are synced
before publication. Windows directory fsync is unavailable through Node; power-loss
durability, capacity and quotas require host acceptance. A full disk fails the attempt.

## Restore a verified backup

1. Keep serving and writers stopped. Retain the **current** independent ledger;
   never replace it with history from the backup date. Verify the bundle.
2. Provision a fresh isolated database with the existing cluster roles, schema
   ownership and restricted login policy. Use reviewed connection environment
   inputs and a compatible PostgreSQL 18 `pg_restore`.
3. Restore with `--exit-on-error --no-owner --no-privileges --role=tingo_migrator
   --dbname=YOUR_FRESH_DATABASE`. Apply the existing migration verification/grant
   workflow. Do not use `--clean` or target the running source database.
4. Copy `media/` to a fresh private destination without overwriting active media.
   Preserve the marker and assign runtime UID access. Point offline configuration
   at the restored database/media and the current ledger.
5. Run [restore replay and reconciliation](../data-platform/catalog/removal-execution-runbook.md#restore-replay),
   then manifest verification. Replay must complete maintenance, independent
   coverage, cleanup and reconciliation gates. Do not manually clear failed gates.
6. Start with the existing dataset identity and restored mount; check readiness,
   authorized access and eligible images through reviewed ingress before traffic.

Preserve the stopped source until the reviewed recovery decision. Image rollback
cannot reverse removal. Recovery-point/time targets, encrypted off-host retention,
expiry, provider snapshots and scheduled operation remain environment-specific.

## Verification

| Acceptance | Local evidence |
| --- | --- |
| Complete publication and ledger exclusion | `tests/unit/backup/coordinated-backup.test.mjs`, including real CLI verify |
| Dump failure, missing bytes, competing creator, changed history | Rollback/no-publication assertions |
| Corrupt dump/media, foreign dataset, edited receipts, links/overlap | Verification and filesystem negative cases |
| Maintenance/coverage denial, private subprocess errors | No payload export and fixed diagnostic assertions |
| Actual snapshot/dump with restricted migration membership | `tests/postgres/removal-execution.test.mjs` |
| DB/media recovery without resurrecting removed data | Actual `pg_restore`, fresh media, current-ledger replay, surviving catalog |

The fixture streams binary bytes using owned disposable databases/media,
synthetic accounts and the existing pinned PostgreSQL image. No host package is
downloaded. CLI arguments/environment are tested on the host; real dump/restore
uses Linux tools in the test container. Provider TLS, Windows native `pg_dump`,
off-host encrypted recovery and scheduling are not proven by that fixture.

Executed locally on 2026-10-24: TypeScript and all 194 default tests pass;
the real coordinated-dump/restore/removal test passes; all 17 migration checksums
and eight database artifact tests pass; the default connected build passes.
Whitespace and runbook references were checked. The disposable PostgreSQL
container, bundle copies, media and synthetic account state are removed by the
successful fixture. Existing application/container/ingress evidence from the
storage increment remains dated evidence; those suites were not rerun for this
offline-only tooling change. No commit, push, real backup or deployment occurred.

References: PostgreSQL [dump/snapshot/role options](https://www.postgresql.org/docs/18/app-pgdump.html),
[verified TLS](https://www.postgresql.org/docs/18/libpq-ssl.html), and
[logical backup boundaries](https://www.postgresql.org/docs/18/backup-dump.html).
