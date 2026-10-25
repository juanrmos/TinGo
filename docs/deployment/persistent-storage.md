# Dataset-bound connected storage

Status: implemented locally on `feature/durable-storage-operations`, 2026-10-24.
This increment adds startup checks and disposable Linux persistence evidence.
It does not provision or deploy production storage.

Continuation: [coordinated offline backups and verified recovery](coordinated-backups.md)
now package a PostgreSQL snapshot with stopped media while retaining current
independent history outside the bundle. Backup statements below describe the
earlier preflight checkpoint; production retention and scheduling remain open.

## Implementation plan and acceptance

The existing connected image permits a private media mount but does not require
its dataset binding before listening. The removal ledger already has independent
export, read-back and per-query database coverage checks. Reuse these contracts;
do not initialize a ledger, bind media or erase anything in application startup.

1. Add an explicit dataset opt-in and preflight before adapter import/listening.
2. Require separate private existing directories, a canonical matching ledger,
   the existing media marker and actual writable media under the runtime UID.
3. Package the preflight and its exact source dependencies in the connected image.
4. Test malformed/lost/foreign/overlapping stores, startup privacy and real Linux
   read-only mounts; replace the app container while retaining named volumes.

No database migration, dependency addition, public URL or browser behavior change
is needed. Disable the opt-in only to return to the earlier startup contract;
this does not repair wrong storage or authorize serving restored content.

## Configuration

Set all three nonsecret values in the normal connected runtime environment:

```text
TINGO_STORAGE_DATASET_ID=YOUR_EXISTING_DATASET_UUID
TINGO_MEDIA_ROOT=/var/lib/tingo/media
TINGO_REMOVAL_MANIFEST_DIR=/var/lib/tingo/removals
```

The UUID must be the existing database/ledger dataset identity, not a newly
generated deployment identity. Use the current ledger from the
[independent manifest workflow](../data-platform/catalog/removal-manifest-runbook.md).
The standard `scripts/start-server.mjs` entry checks these stores before
importing the built adapter or opening a listener. Leave the dataset opt-in
unset to retain existing local development and direct-runtime behavior.

When enabled, missing/malformed configuration, relative paths, missing directories,
final directory links, publicly served/build directories or their ancestors,
equal/overlapping resolved stores, malformed/foreign ledger and a missing/foreign
media marker fail closed. A unique temporary media directory/file verifies write,
file sync and read-back, then is removed without touching uploaded objects.
Errors reveal no path, ledger contents or credentials.

These checks neither prove that a path is a persistent mount nor establish
off-host durability, disk capacity or independence of underlying hardware.
Bind mounts and named volumes can both satisfy the contract; mount retention and
backup isolation remain operator responsibilities. Existing per-query database
checks still enforce current independent removal coverage and maintenance.
Do not bypass the standard entry with a generated adapter invocation.

## Provisioning and mounts

Keep the [connected container restrictions](connected-container.md) and add these
mounts to its reviewed command, using already provisioned private volumes:

```text
--mount type=volume,source=YOUR_EXISTING_MEDIA_VOLUME,target=/var/lib/tingo/media
--mount type=volume,source=YOUR_EXISTING_LEDGER_VOLUME,target=/var/lib/tingo/removals,readonly
```

Mount the ledger directory, not just `ledger.json`: offline export replaces the
file atomically. The app only reads the ledger; the separately authorized offline
operator needs write access to its own mount. Provision UID 1000 media access and
read access to the ledger and marker. No privileged initializer is added to the
production image. Never use volume-removal commands as routine app replacement.

Initialize the independent ledger and bind the media using the existing
[offline removal runbook](../data-platform/catalog/removal-execution-runbook.md),
with writers stopped and the explicit dataset/database configuration. Startup
does not adopt an empty or unknown volume, manufacture an empty ledger, migrate
the database or silently mark historical removals complete.

Retain the current independent ledger outside the database/media backup set.
Restoring old DB/media requires stopped writers, current-ledger replay, physical
reconciliation and verification before reopening serving. A successful startup
probe alone is not restore acceptance. Follow the existing replay runbook.

## Verification and remaining acceptance

`tests/integration/http/runtime-storage.test.mjs` covers opt-in compatibility,
configuration failure, matching stores, repeated probes without media/ledger
changes, wrong identity, missing/corrupt state, overlap and the real startup
entry's private refusal before adapter import/listening.

`tests/container/connected-server.test.mjs` provisions two owned disposable named
volumes, initializes only synthetic binding/ledger metadata, starts the restricted
app with a read-only ledger and confirms read-only-media and linked-directory
refusal. The fixture writes synthetic private bytes, removes the app container,
creates a replacement with the same mounts and verifies startup and retained
bytes. It retains the existing PostgreSQL TLS, native decoder, Chromium auth and
outage/recovery checks. The test deletes its own volumes and containers afterward.

Run `npm.cmd run check`, `npm.cmd test` and
`node --test tests/container/connected-server.test.mjs`. Host ingress/build checks
also cover the modified startup entry. Local reports stay ignored under
`.cache/connected-container-review/`.

Executed locally on 2026-10-24:

- `npm.cmd run check` and `npm.cmd test`: TypeScript passes; 186 tests pass.
- `node --test tests/container/connected-server.test.mjs`: eight results pass,
  including replacement database readiness through the checked transport.
- `npm.cmd run test:ingress`: four build/TLS/Chromium results pass.
- `npm.cmd run build:server`: passes and restores the default standalone host
  artifact after the ingress test's middleware build.
- `git diff --check` passes; all three runbook links resolve. Post-suite Docker
  inventories contain no test-labeled containers or volumes.

Final local image: `tingo-connected-test:1792900423235`, ID
`sha256:8936ced26cd25bbd5e0c0776cc1f16eb99ecf5bb5e50ab4175effabc833a61fa`.
The image/cache and ignored reports remain; owned volumes, containers, temporary
certificates and synthetic secrets are removed. No source commit/push, image
publication, managed migration, real account/data change or deployment occurred.

Production volume placement/permissions, independent off-host ledger durability,
coordinated database/media backups, retention/expiry and restore drills remain
environment-specific work. Scheduled cleanup must preserve the offline-writer
assertion and maintenance gates; this increment installs no background destructive
worker, backup pruning job or scheduler. Native-device/PWA and deployed ingress
acceptance remain open.
