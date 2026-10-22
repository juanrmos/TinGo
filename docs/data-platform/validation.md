# Isolated database validation — 2026-10-21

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
