# Isolated PostgreSQL draft validation

This suite applies `docs/data-platform/schema.proposed.sql` to a **new disposable
database**, then executes synthetic SQL cases. It is not a project migration,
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
version, input hashes, isolation configuration, fixture rollback, case names and
container cleanup. `output.txt` contains SQL results. A failure in engine/image
preflight occurs before a report/container exists. Abrupt host/process termination
can bypass cleanup: inspect the unique `tingo-schema-validation-*` label/name before
any manual removal; never remove an unrelated container.

## Coverage and evidence boundary

`schema-cases.sql` uses a transaction that rolls back all synthetic accounts,
requests and content. Helpers require expected SQLSTATE values for failures so an
unrelated SQL error cannot pass a negative case.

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

The engine parses/applies all 32 tables and associated FKs/checks/indexes. These
cases do not exhaust every field constraint. Planned workflow acceptance remains
in [revision design](../../docs/data-platform/revision-design.md): authorization,
CSRF/session revocation, frozen submissions, stale approval, concurrent writers,
atomic activation/audit failure, media revocation, HTML/API/owner parity and
decision retries require real application transactions and adapter tests. A series
of manually issued SQL updates is not evidence that those use cases exist.

Executed results and remaining gates: [validation record](../../docs/data-platform/validation.md).
