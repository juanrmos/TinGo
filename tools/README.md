# Engineering tools

Database tooling lives in `database/`, with its own pinned dependencies. Operational
entry points stay at that package root: `verify.mjs`, `migrate.mjs`, `roles.mjs`
and `bootstrap-administrator.mjs`. Consult the [database runbook](../database/README.md)
before operational use.

`database/validation/` contains artifact tests and synthetic disposable-database
cases. The sidecar runner in `tests/postgres/` invokes the case chain; do not run
it against a real database. Both `npm.cmd run test:database-tools` and
`npm.cmd test --prefix tools/database` run the artifact tests without a database.

Application lifecycle scripts belong in `scripts/`. Add another tooling capability
under `tools/` only when it has an actual owner and purpose; see the
[repository guide](../docs/04-engineering/repository-structure.md).
