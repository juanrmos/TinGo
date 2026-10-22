# Isolated PostgreSQL draft validation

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
local Node 24 image). This uses the pinned Node tool package and three versioned
SQL files instead of applying the snapshot directly, then runs the same 96 SQL
cases/two races. Eight additional lifecycle cases verify clean/staged install,
snapshot equivalence, repeat safety, batch rollback, refused destructive Down,
advisory-lock contention and unknown history. See [the runbook](../../database/README.md).
The Node sidecar shares only the networkless PostgreSQL namespace; source files
and installed dependencies are streamed into tmpfs, with no host bind or external
network. Both containers and their own test databases are removed. Migration
evidence goes to `.cache/postgres-migrations/`; the storage-only report is preserved.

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

The engine parses/applies all 48 tables, 27 explicitly declared indexes (excluding
PK/UNIQUE implicit indexes), four triggers and associated FKs/checks. These
cases do not exhaust every field constraint. Planned workflow acceptance remains
in [revision design](../../docs/data-platform/revision-design.md): authorization,
CSRF/session revocation, frozen submissions, stale approval, concurrent publication writers,
atomic activation/audit failure, media revocation, HTML/API/owner parity and
decision retries require real application transactions and adapter tests. A series
of manually issued SQL updates is not evidence that those use cases exist.
The two tested storage races do not cover the full approval/assignment/removal
protocol, real HTTP retries, restricted runtime roles or all-copy erasure/restore.

Executed results and remaining gates: [validation record](../../docs/data-platform/validation.md).
