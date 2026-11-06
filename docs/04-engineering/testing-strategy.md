# Testing strategy

How the project verifies behavior. Commands, folder ownership and placement rules live in the [repository guide](repository-structure.md#tests-and-engineering-tools); this page states the strategy and links to the evidence.

## Suites

| Suite | Purpose |
| --- | --- |
| `tests/unit/` | Isolated rules and services, grouped by capability. |
| `tests/integration/` | HTTP handlers, build output and native media boundaries. |
| `tests/browser/` | Playwright scenarios; the access fixture runs login and password UI against the real auth handler with synthetic identity storage. |
| `tests/postgres/` | Disposable SQL, migration and concurrency validation. |
| `tests/container/` | Local Docker image and runtime checks. |
| `tests/performance/` | Synthetic measurement fixtures and reports. |

## Rules

- `npm.cmd test` discovers unit and HTTP tests only. Build, media, browser, database, container and performance suites use explicit commands so a normal run does not start Docker or change build output.
- Run build-producing suites sequentially. `npm.cmd run check` runs the TypeScript check; `npm.cmd run test:application` is the sequential local application acceptance chain.
- Browser tests use mocked geolocation and `?tiles=off`; never request live tiles or automate live-provider pan and zoom.
- Database validation runs in disposable databases (`tests/postgres/`), and the public browser suites never use the managed local database ([repository guide](repository-structure.md#tests-and-engineering-tools)).
- Performance is measured separately on synthetic 30, 100 and 200 record datasets; these sizes are not launch quotas or caps (BR-04 in the [requirements](../02-requirements/requirements.md#business-rules)).

## Reading results honestly

- A local pass does not establish production readiness. Real-device, Safari, screen-reader and native-zoom acceptance, and target-host performance are separate gates ([PRODUCT.md](../../PRODUCT.md#capabilities-and-constraints)).
- Accessibility review is evidence-based; no certification is claimed.
- Status vocabulary (implemented, partial, superseded, deferred proposal) and the requirement-to-test matrix are in [application readiness](../05-delivery/application-readiness.md#requirement-precedence-and-status-vocabulary).
- The latest dated results and unrun suites are in the [live handoff](../05-delivery/session-handoff.md) (for example, 244 unit and HTTP tests passing on 2026-10-29).
- Quality targets and risks: [quality and risks](quality-and-risks.md); executed database validation: [validation](../05-delivery/validation.md); performance evidence: [performance review](performance-review.md).
