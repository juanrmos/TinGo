# Versioned migration implementation plan

Prepared 2026-10-22 under the owner's instruction to select a maintainable,
scalable stack and continue versioned migrations. Applies PLATFORM-FR-010–021
and PLATFORM-QR-010/014–016. Execution is limited to disposable synthetic databases.

Current evidence: Astro 5.18.2/TypeScript 5.9.3/Leaflet 1.9.4 static application;
Node 24 locally; owner-selected PostgreSQL; a 48-table review snapshot with 96
passing SQL cases and two storage races. The Nginx image cannot run server routes.
Homelab CPU/RAM/storage remain unverified. No real catalog import is authorized.

1. Record the stack decision and alternatives in ADR-013, extending ADR-012 only
   for the connected backend. Retain static delivery until a separate SSR slice.
2. Isolate pinned `pg` and `node-pg-migrate` dependencies in `tools/database` with
   their own lockfile; do not add unused runtime packages to the public build.
3. Split the tested schema into ordered SQL migrations for core catalog/identity,
   reports/metrics/cleanup and revision-redaction guards. Maintain a checksum
   manifest and a generated review snapshot; verify both before running migrations.
4. Use the maintained runner's history table, advisory lock and explicit shared
   transaction. Require an explicit connection and expected database name. No
   automatic migration at app startup and no generic destructive down command.
5. Exercise clean install, staged upgrade, repeated up, failed-batch rollback,
   lock contention, order/history validation and refused destructive rollback.
   Run the existing 96 SQL cases/two storage races against the migrated schema.
6. Record exact commands, package/image versions, hashes, outcomes, cleanup and
   scope limits. Preserve unrelated work; no commit, push or deployment is implied.

Pass gates: migration manifest/snapshot agreement; warning-free Python/Node
syntax; migration lifecycle checks plus the existing storage suite; no synthetic
rows after cleanup; only test-created containers removed. Test images are cached;
the Node test sidecar shares the networkless database container's loopback namespace
without publishing ports or mounting host directories. No new application server,
real migration, authentication flow, backup restore or capacity claim is included.

Recovery: failed pending migrations roll back together. Initial schema migration
downs explicitly refuse destructive reversal; a disposable database is removed
after testing. After real use, changes use reviewed forward repairs and the
separate removal-manifest restore policy. Host migration credentials, least-privilege
runtime grants, full transaction slices and operational backup drills remain next.

Execution checkpoint: steps 1–6 completed for the isolated migration/tooling scope.
Seven artifact tests, eight migration lifecycle cases, 96 SQL cases and two storage
races passed. The [validation record](validation.md) identifies exact inputs,
versions, correction and cleanup; real-environment work remains excluded.
