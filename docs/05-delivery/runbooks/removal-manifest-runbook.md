# Removal metadata, independent manifest and restore gate

Continuation, 2026-10-24: [reviewed whole-place removal, physical cleanup and
offline restore replay](removal-execution-runbook.md) are now implemented with
migration sixteen. The prerequisite checkpoint below remains dated evidence;
use the linked continuation for current execution and restore commands.

Status: implemented locally, 2026-10-24. This prerequisite implements the
metadata/status and restore-verification part of PLATFORM-FR-021/QR-015 from the
[accepted removal design](../../02-requirements/reports-metrics-removal-design.md).
It does not yet enable administrator erasure, apply a removal plan, delete media
files, replay removals or certify an independently durable production store.

## Scope and implementation plan

The previous increment delivered administrator metrics. Removal execution needs
independent manifest storage, controlled serving denial, an outbox worker and a
restore gate before activation. This increment delivers a complete prerequisite:
closed metadata schema, independent filesystem persistence, explicit offline
export/acknowledgement, database completion guards, private status HTTP and a
configured runtime gate. No real information is removed by this implementation.

Acceptance requires typed metadata only, monotonic export, no acknowledgement
before persisted read-back, rejection of stale/foreign/corrupt manifests and
blocking data access when covered payloads reappear. Tests also cover retry after
an uncertain acknowledgement, current administrator authority and absent versus
unavailable status. Existing catalog/identity/media/report behavior must pass.

The application/service and PostgreSQL adapter own status reads. The domain
validates manifest metadata; `src/infrastructure/removal/manifest-files.ts` owns
filesystem persistence. PostgreSQL runtime composition checks restore coverage
before any application database query. The offline command is under
`tools/database/`, outside browser and production HTTP mutations.

## Administrator HTTP contract

`GET /api/v1/admin/removals/{uuid}/` accepts no query parameters and requires a
current unrestricted administrator session. Reads are passive and no-store; no
recent password reauthentication is needed. Role/session checks repeat in SQL.
Returns `{removal:{id,actorId,reasonCode,state,version,createdAt,completedAt,
manifestAcknowledgedAt,targetCount,cleanup:{pending,failed,complete}}}`.
Counts/versions are decimal strings. There are no deleted values, target payloads,
locators or URLs in the DTO. Missing session returns 401, denied role/restriction
403, unknown/malformed route 404, query 400, wrong method 405 and outage 503.
No browser status screen or erasure endpoint is introduced here.

## Independent manifest and offline commands

Migration fifteen `1792627200014_removal_manifest.sql` adds a random dataset UUID,
export receipts, SQL verification and completion/coverage guards. Prior fourteen
migrations keep their hashes. Runtime gains only metadata status and boolean
restore verification; raw tables, manifest enumeration, export acknowledgement
and proof helpers remain denied. Export requires the existing restricted migration
login and an explicitly named database; there is no new runtime write capability.

The manifest format is `{format:1,datasetId,operations:[{id,actorId,reasonCode,
createdAt,targets:[{resourceKind,resourceId,revisionId,fieldCode}]}]}`. Only controlled
codes, UUIDs and millisecond UTC timestamps are accepted. Names, URLs, hashes,
free text, filesystem locators, unknown properties and noncanonical/duplicate-key
JSON are rejected. The ledger must retain the tool's canonical encoding. Limits:
16 MiB encoded file, 10,000 operations and 100,000 total targets; whichever bound
is reached first applies. Operations/targets are unique and canonically ordered.

Configure an absolute `TINGO_REMOVAL_MANIFEST_DIR` on separately retained storage
outside the database backup/restore set and media serving roots. The directory
must be writable only by the export operator and readable by the application.
The runtime only reads `ledger.json`; it never creates or repairs missing history.
Independent durability, permissions and backup exclusion are deployment inputs,
not inferred from a path on the same development machine.

With `TINGO_MIGRATION_DATABASE_URL`, `TINGO_MIGRATION_DATABASE` and
`TINGO_REMOVAL_MANIFEST_DIR` explicitly set:

```powershell
node tools/database/removal-manifest.mjs init
node tools/database/removal-manifest.mjs export
node tools/database/removal-manifest.mjs verify
```

Initialize once **before any removal operation**. Initialization refuses existing
ledgers or databases with operations. Export refuses missing/corrupt prior ledgers,
foreign datasets or loss/change of previously exported coverage. It writes a
private temporary file, syncs it, atomically replaces the ledger, syncs the parent
directory on POSIX and validates read-back. Node does not expose directory fsync
on Windows; host power-loss/filesystem durability still needs acceptance there.
Only then does the tool acknowledge exactly matching current coverage in SQL.
Changed coverage causes a safe retry, preserving the independently written ledger.
Concurrent exporters use `.export-lock`; stale locks are never stolen automatically.
An operator must investigate a leftover lock and temporary file after a crash.
Commands print counts/safe status or a fixed error, without ledger/driver secrets.

Coverage is append-only. Adding targets invalidates export acknowledgement.
Operation identity metadata cannot change. Completion requires current exported
coverage, at least one target, covered values absent, every cleanup task complete
and no remaining private task locator. Completed operations and their coverage/
tasks cannot be rewritten. These guards validate recorded coverage; they do not
derive or certify that a future reviewed plan covers every copy of removed content.

## Restore gate and recovery

When `TINGO_REMOVAL_MANIFEST_DIR` is configured, the runtime checks the independent
ledger after verifying its restricted database identity, before application SQL.
Missing, oversized, corrupt, foreign, stale or unacknowledged coverage fails closed.
Matching metadata with resurrected covered payloads also fails. Health checks,
public catalog/media, authentication and management cannot use the guarded pool
until verification succeeds. A later request can retry after an offline repair.
The successful check is cached for this process; stop all application/worker
processes before restoring a database, then restart them after verification.
No gate is enabled when the setting is absent; this preserves existing local
development. Production erasure must remain disabled until the gate is configured.

The initial SQL proof supports place/category revision `all_content` payloads and
redaction markers, their `public_id` mappings, whole media/source payloads, business
payload/name and request review notes. Media proof also requires the upload row
absent, including its old content hash. Unsupported partial fields deny proof.
Each target is checked; equivalent strings in an unrecorded unrelated resource
cannot be inferred. Complete reviewed coverage and shared-use resolution belong
to the next removal execution increment.

`verify` never replays erasure or fixes a database. If a backup predates newer
independent coverage or resurrects a payload, keep serving/workers stopped and
apply a reviewed replay/repair using the independent ledger. Never reinitialize,
truncate or overwrite that ledger from the restored database. This increment
does not supply the replay command, physical cleanup worker or backup expiry job.
Installed migrations are forward-only. A corrective release must preserve the
independent ledger; a rollback must not restore removed payloads.

## Verification and limits

Focused tests cover metadata rejection/limits, private file persistence, crashed
locks, monotonic coverage, lost acknowledgement retry, role-safe HTTP projection
and failing restore proofs. The real disposable PostgreSQL fixture checks SQL
permissions, actual export and read-back, completion/cleanup guards, target
expansion and unsupported partial fields. It recreates a synthetic erased payload
and confirms the real runtime pool blocks a query, then recovers after offline
repair. No real accounts/files or managed local database are changed.

Executed evidence: TypeScript and 161 default tests; eight database artifact
checks; migration verification; connected build; and the complete disposable
PostgreSQL/Chromium workspace workflow, including real built-server administrator
status and operator denial. The full isolated PostgreSQL suite passes 96 SQL/two
storage races, eight migration lifecycle, 16 role, 12 identity, 12 account,
17 ownership, 18 content, seven public and 24 private HTTP cases. The previous
dashboard/content/image/owner/report browser journeys pass. Test-owned servers,
containers and temporary ledger directories are cleaned up. Existing power-loss,
backup storage, ingress and device acceptance limits remain.

| Acceptance | Executable evidence |
| --- | --- |
| Administrator-only metadata and no locator/value leakage | `tests/integration/http/removal-http.test.mjs`; real status SQL/HTTP in the disposable workspace |
| Closed, bounded, canonical and monotonic independent ledger | `tests/unit/catalog/removal-manifest.test.mjs`; actual file export in `tests/postgres/removal-manifest-cases.mjs` |
| No acknowledgement before persistence; safe uncertain retry | Unit export-order/lost-acknowledgement cases and real SQL acknowledgement/coverage expansion checks |
| Restore denies stale/foreign coverage and resurrected values | Unit negative proofs; actual guarded pool denial/recovery and missing-target simulation in the PostgreSQL case |
| Completion requires current coverage, absence proof and cleanup | SQL completion attempts before/after payload/locator deletion; completed target/task immutability checks |
| Existing discovery and account/catalog workflows remain usable | Default tests, connected/static release builds and the full disposable PostgreSQL/Chromium workspace suite |

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run db:verify
npm.cmd run test:database-tools
npm.cmd run build:server
node --test tests/postgres/content-workspace.test.mjs
npm.cmd run test:release
python tests/postgres/validate.py --image postgres@sha256:83148c0bc09eac4d598b70a61e1404d0212b76c95c504bfd6c81a4c59ec91792 --migration-node-image tingo-build-review:security-remediation
```
