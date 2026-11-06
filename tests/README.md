# Test suites

See the [repository guide](../docs/04-engineering/repository-structure.md#tests-and-engineering-tools)
for ownership, commands and placement rules.

- `unit/`: isolated rules and services, grouped by capability.
- `integration/`: HTTP handlers, process/build output and native media boundaries.
- `browser/`: Playwright scenarios plus their local shared controls.
  The [access fixture](browser/fixtures/access-site/README.md) runs login/password
  UI against the real auth HTTP handler with synthetic identity storage.
- `container/`: local Docker image/runtime checks.
- `postgres/`: disposable SQL, migration and concurrency validation.
- `performance/`: synthetic measurement fixtures and reports.

`npm.cmd test` discovers unit and HTTP tests. Other suites use explicit commands
to keep database, browser and build prerequisites separate. Run build-producing
suites sequentially; see the guide before starting a server or container.
