# Backup checks and reviewed expiry

Status: implemented locally on `feature/durable-storage-operations`, 2026-10-24.
No host task, service, timer or production expiry has been activated.
Extends [coordinated backups](coordinated-backups.md).

[Encrypted export and isolated recovery](encrypted-backups.md) now prepare
bundles for off-host transport. Local expiry still requires the operator to
review remote copies; it does not enforce remote retention or verify a provider.

[S3 transfer](off-host-backups.md) additionally requests and verifies per-version
GOVERNANCE retention. It does not activate automatic remote or local expiry.

## Scope and acceptance

The previous increment creates verified database/media recovery units. This
continuation adds a bounded retention policy, a read-only periodic health check
and explicit resumable expiry of reviewed UUID bundles. It preserves at least
the configured latest recovery points and manual holds. Independent removal
history and active media are never expiry targets.

Implementation order: pure age/hold selection; exact-inventory expiry plans;
journaled rename and bounded file deletion; integration with the backup lock;
read-only CLI and optional scheduler templates; Windows/Linux failure/retry tests.
No migration, dependency, service stop/start or automatic erasure schedule is added.

## Explicit configuration

Use the existing dataset, backup root, active media root and independent ledger
paths from the backup runbook. Add an existing absolute private
`TINGO_BACKUP_PLAN_DIR` outside those three stores and an absolute
`TINGO_BACKUP_POLICY_FILE`. All four directories must be separate after path
resolution; linked/public/build roots are refused. The policy, plans and
completion receipts are regular private files, never public assets.

The policy is canonical one-line JSON plus one final LF, with keys in this order:

```json
{"format":1,"datasetId":"YOUR_EXISTING_DATASET_UUID","keepLatest":2,"minAgeDays":30,"maxAgeHours":36,"holdIds":[]}
```

Replace the dataset placeholder before use. `keepLatest` is 2–1000,
`minAgeDays` is 1–3650, `maxAgeHours` is 1–8760 and `holdIds` contains at most
1000 unique sorted backup UUIDs. Unknown fields, duplicate/noncanonical JSON,
malformed IDs and invalid bounds fail closed. Holds do not expire automatically.
Store the reviewed policy outside the backup packages and protect write access.

Selection protects the newest `keepLatest` verified bundles, ordered by receipt
time with UUID tie-breaking, plus every manual hold. Remaining bundles qualify
only after `minAgeDays` complete 24-hour periods. Future receipt times are errors.
The health check requires at least `keepLatest` valid bundles and a newest backup
no older than `maxAgeHours`; it does not claim every retained point is recent.

## Read-only periodic check

```powershell
node tools/database/backup-maintenance.mjs check
```

The check hashes every published bundle and validates dataset/receipt/inventory,
then reports `healthy`, backup count, newest age in whole hours and expiry
candidate count. It neither creates a lock nor changes backup payloads. Success
returns exit 0; stale/insufficient inventory returns safe counts with exit 1;
corruption, incomplete/busy roots and unknown entries return a fixed private
error with exit 1. Treat failures as requiring operator inspection. No network
notification or alerting integration is configured by this command.

## Plan and expire

```powershell
node tools/database/backup-maintenance.mjs plan
node tools/database/backup-maintenance.mjs expire YOUR_PLAN_UUID YOUR_REVIEWED_PLAN_SHA256
```

`plan` verifies all published bundles and writes a private UUID plan in the plan
directory. Its output identifies the plan, SHA-256, candidate UUIDs and retained
count for review. It contains no media filenames, original payloads or secrets.
The plan binds exact receipt hashes/timestamps, policy and resolved backup-root
identity. Applying a copied/edited plan, changed policy, new/missing/changed
backup or unexpected root entry fails before a fresh expiry intent is created.

`expire` additionally requires `TINGO_BACKUP_OFFLINE=1`: the operator asserts
backup creators and other backup-store writers are stopped for this operation.
It requires the exact plan UUID and its reviewed SHA-256; these command arguments
authorize those concrete candidates. There is no default or automatic expiry.
A fresh plan must be at most 24 hours old, and recovery-point freshness must still
pass before first execution. Review off-host copies and applicable retention
requirements before authorizing real expiry; local selection does not enforce an
external provider's policy or guarantee an encrypted remote recovery point.

The shared `.backup-lock` excludes a cooperating creator/planner/expirer. Before
deleting anything, expiry durably writes `.expiry.json` identifying its plan and
hash, then renames each eligible UUID to `.expired-UUID` inside the same root.
Only verified known files are unlinked; parent directories use nonrecursive
`rmdir`. Unknown files, links or changed surviving bytes stop cleanup. No caller
path is passed to recursive deletion. This is logical file removal, not verified
secure overwrite of physical storage, snapshots or remote copies.

## Interruption and recovery

Keep the journal, plan and backup root together while recovering an interruption:

- Rerun `expire` with the same UUID/hash and unchanged policy. An already started
  intent may resume after 24 hours. Missing known retired files are accepted;
  current surviving bytes and all protected published bundles are reverified.
- An empty retired directory after lost cleanup acknowledgement is removed safely.
  Receipts are deleted last; a nonempty directory without its receipt is refused.
- A private completion receipt makes retries idempotent. It is synced before the
  active intent is removed. Retrying completed expiry never deletes newer backups.
- A pending journal or retired directory blocks new backup creation; scheduled
  checks also fail. Do not clear the marker/lock or discard plans to bypass repair.
- A crashed `.backup-lock`, malformed record, conflicting intent, unknown bytes,
  changed protected backup or policy requires explicit operator investigation.
  No stale lock is stolen and no foreign file is removed automatically.

Filesystem publication acknowledgements and Windows directory-fsync limits still
apply. Preserve operation metadata separately from DB/media backup restoration;
restoring stale backup-root metadata can invalidate operation identity and needs
an operator review, not blind replay.

## Optional Linux scheduling templates

The source templates are [the service](../../../infra/systemd/tingo-backup-check.service),
[timer](../../../infra/systemd/tingo-backup-check.timer) and
[nonsecret environment example](../../../infra/systemd/backup-check.env.example).
They invoke only `check`: daily calendar scheduling with a randomized delay and
missed-run handling. The service uses a dedicated `tingo-backup` user, Node 24,
`/opt/tingo` as the reviewed source/tool installation and a read-only filesystem
restriction. Give that user read/traverse access to configured private paths;
the example assumes `/srv/tingo` stores and `/etc/tingo` configuration.

Before installation, review actual paths/account/ACLs, run `check` as that user,
validate the unit files with the destination's `systemd-analyze verify`, and
connect failed service status to the approved host monitoring. No `systemctl`,
Task Scheduler or cron changes were made by this implementation. Native unit
execution, host scheduling and alert delivery remain destination acceptance.
Backup creation/removal still needs explicit stopped writers; do not schedule it
by setting an offline flag without actually coordinating those writers.

## Verification

`tests/unit/backup/retention.test.mjs` covers policy bounds, minimum age, holds,
freshness, read-only checking, real CLI exits, exact-plan authorization, changed
root/policy/bytes, idempotence, interruption recovery, unknown files/links and
protection of active media/current independent ledger. The earlier backup tests
continue to cover incomplete publication and integrity failures.

`tests/container/backup-maintenance.test.mjs` runs both suites in an existing
reviewed Linux connected image with a read-only selected source fixture,
non-root UID, no network and private disposable tmpfs. Set
`TINGO_BACKUP_TEST_IMAGE` to that existing image; the test never pulls/builds it.
Its ignored report is `.cache/backup-maintenance-linux-report.json`.

Executed locally on 2026-10-24: TypeScript/203 default tests pass; the isolated
Linux wrapper passes all 17 backup/retention cases; actual PostgreSQL snapshot/
restore/removal regression passes; 17 migration hashes and eight artifact tests
pass; the default connected build passes. Whitespace/reference checks pass.
The Linux fixture uses existing image `tingo-connected-test:1792900423235` with
read-only selected sources, UID 1000 and no network. Its owned container and
temporary sources are removed; only ignored reports/image cache remain.
Native systemd unit validation/execution was not available on this Windows host.

Remaining work: encrypted off-host storage/retention, deployment-specific policy,
installed scheduler/alert acceptance and actual recovery drills. No production
backup or source commit/push is included.

References: systemd [timer semantics](https://www.freedesktop.org/software/systemd/man/256/systemd.timer.html)
and [execution filesystem restrictions](https://www.freedesktop.org/software/systemd/man/259/systemd.exec.html).
