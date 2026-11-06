# Application readiness and requirement verification

Updated: 2026-10-25. The owner prioritizes application behavior, unit tests and
integration verification before further AWS/deployment work. This is the current
closure map; historical progress notes and raw test totals are not proof that
every requirement is complete. No percentage of completion is asserted.

## Catalog frontend verification checkpoint - 2026-10-27

The [frontend task traceability](../../features/FEAT-002-content-review/records/content-http-ui.md#task-traceability)
records the current T00-T08 implementation and CAT-ACCEPT-01 through
CAT-ACCEPT-05 backlog. This scoped checkpoint does not close the existing
device/accessibility/performance or deployment requirements below.

TypeScript/build and the disposable PostgreSQL/Chromium workspace harness pass;
the unit/HTTP run has 235 passes, one skip and no failures. Administrator layout
was inspected at 360/768/1024/1440 CSS pixels, with targeted keyboard, 320px reflow,
24-row synthetic list, withdrawal/removal and UTC/Bogota preservation regressions.
No complete ISO A-H, native zoom, screen-reader, cross-engine, measured Web Vitals
or full application-runner pass is asserted for this increment.


## Catalog performance lab continuation - 2026-10-27

The [authenticated catalog lab](../../features/FEAT-002-content-review/records/content-http-ui.md#catalog-performance-continuation---2026-10-27)
now records five mobile-profile LCP/CLS and Event Timing samples. Measured startup
layout shifts were corrected: CLS 0.24318 to 0.06248 in all five samples. Final
workspace LCP is 1460-1476ms; maximum observed Event Timing is 40-48ms.
TypeScript/build, 235 unit/HTTP tests (one skip) and the complete disposable
PostgreSQL/Chromium harness pass. Field INP, target-host/device, full manual
accessibility and native zoom acceptance remain open. This does not close the
performance/device release gate or claim a full application-runner result.

## Requirement precedence and status vocabulary

Use [public requirements](../02-requirements/requirements.md),
[account requirements](../02-requirements/access-entry-requirements.md),
[owner decisions](../02-requirements/owner-decisions.md),
[report/dashboard/removal decisions](../02-requirements/landing-dashboard-alerts.md)
and [quality targets](quality-and-rollout.md).
The later [separate public/login/workspace adjustment](../03-design/identity/access-pages.md)
supersedes ACCESS-FR-001 and the shared landing in PLATFORM-FR-017. Category
minimum one and current live-location policies supersede the original defaults.
Administrator-only editing in FR-011 is superseded by reviewed operator editing.

- **Implemented / automated local:** executable behavior and linked local tests
  exist. Check the current execution report; this does not close manual/release gates.
- **Partial:** a defined subset exists, with a concrete missing functional or
  acceptance boundary. Do not call the full requirement complete.
- **Superseded:** replaced by an explicit later owner decision.
- **Deferred proposal:** not an accepted feature to silently add to the MVP.

## Prioritized implementation and verification

| Priority | Work | Current closure condition |
| --- | --- | --- |
| P0 | Exact previous/proposed content review, PLATFORM-FR-011 | Implemented in this increment. Every proposed member is compared with its matching base version; unavailable/stale comparison blocks approval and retains rejection. Tests must cover exact values, identity, mixed/redacted requests, safe text, failures and late-response privacy. |
| P0 | Required public subtype information, PLATFORM-FR-014–016 | Menu heading, featured-dish labels and known room capacity are rendered in both languages. Real PostgreSQL approval → public JSON → no-JavaScript HTML must preserve independently sourced PEN/USD quotes and escape content. |
| P0 | Repeatable application verification | `npm.cmd run test:application` runs the fixed unit/HTTP/media/build/public-browser/real database workflows sequentially. A passing report must name the executed inputs and all stages; a failed stage stops closure. |
| P1 | Shared/partial permanent removal, PLATFORM-FR-021 | Shared resources, category retirement and bounded scalar/contact/price/menu removal now include literal text paths over place snapshots, with explicit complete replacement groups and per-place restore coverage. Nontext/standalone-resource/unlinked-note literal scopes and external copies remain open; full acceptance stays partial. See the [literal contract](../../features/FEAT-006-removal/records/literal-removal.md) and linked typed contracts. |
| P1 | Device, accessibility and measured performance acceptance | Native GPS/permissions/battery, phone/WhatsApp handoff, actual PWA installation, iOS Safari/Firefox, screen-reader/keyboard/200% zoom and target-host workload results remain required. Chromium emulation/unit tests cannot replace them. |
| P1 | Publication data readiness | Obtain photo permission/replacements and current price/address/entrance/source evidence for real catalog data. Synthetic approval fixtures are not editorial approval of the reference catalog. |
| P2 | Operational recovery and deployment | Independent encrypted current removal ledger, real S3/profile/IAM acceptance, coordinated daily backup scheduling/alerts, restore timing, secrets/proxy/HTTPS and deployment-specific resource checks remain open. Existing S3 source is preserved without further provider work in this increment. |

No new domain questions, bulk migration, production deletion, dependency install,
AWS resource or deployment is implied by this application verification work.

## Functional requirement-to-test matrix

Paths below are executable evidence, not a claim that a historical run is current.
The acceptance runner records the current outcome and input hashes. Broader
database transaction/race suites have a separate command below.

| Requirement | Implementation/acceptance status | Primary executable evidence |
| --- | --- | --- |
| FR-001; ACCESS-FR-002/005; ACCESS-PAGE-001 | Implemented / automated local: anonymous public entry and retained public routes | [Public browser wrapper](../../tests/integration/build/discovery-browser.test.mjs), [public HTTP](../../tests/integration/http/public-server.test.mjs) |
| FR-002–004 | Implemented / automated local; real-device location acceptance open | [Location policy](../../tests/unit/discovery/location.test.mjs), [radius](../../tests/unit/discovery/radius-catalog.test.mjs), [province](../../tests/unit/discovery/region.test.mjs), [mocked GPS browser](../../tests/browser/geolocation-browser.py) |
| FR-005/006/016 | Implemented / automated local; assistive-technology acceptance open | [Card positioning](../../tests/unit/places/place-card-position.test.mjs), [cards browser](../../tests/browser/place-card-browser.py), [public article/modal](../../tests/browser/public-places-browser.py) |
| FR-007/008 | Implemented / automated local; actual external-app handoff open | [Directions](../../tests/unit/places/place-links.test.mjs), [contact validation](../../tests/unit/catalog/contacts.test.mjs), [contact browser](../../tests/browser/contacts-browser.py) |
| FR-009/010 | Implemented / automated local under revised category/language policy | [Category boundaries](../../tests/unit/catalog/categories.test.mjs), [dictionary/locale tests](../../tests/unit/i18n/language.test.mjs), [categories browser](../../tests/browser/categories-browser.py), [presentation browser](../../tests/browser/category-presentation-browser.py) |
| FR-011; ACCESS-FR-003/004; PLATFORM-FR-010 | Implemented / automated local: bootstrap, roles, account provisioning and guarded routes | [Identity](../../tests/unit/identity/identity.test.mjs), [HTTP auth](../../tests/integration/http/auth-http.test.mjs), [accounts](../../tests/integration/http/account-http.test.mjs), [real SQL identity](../../tools/database/validation/identity-cases.mjs), [real accounts](../../tools/database/validation/account-cases.mjs) |
| ACCESS-PAGE-002–005 | Implemented / automated local; physical device/accessibility acceptance open | [Access guard HTTP](../../tests/integration/http/access-pages.test.mjs), [actual workspace/browser harness](../../tests/postgres/content-workspace.test.mjs) |
| FR-012/013; ACCESS-FR-006/008/009 | Implemented / automated local: drafts, immutable submission, atomic approval and withdrawal; no automatic draft expiry | [Content service](../../tests/unit/catalog/content-review.test.mjs), [HTTP](../../tests/integration/http/content-http.test.mjs), [real SQL review](../../tools/database/validation/content-cases.mjs), [actual content/browser workflow](../../tests/browser/content-management-browser.py) |
| PLATFORM-FR-011 | Implemented / automated local, including explicit before/after review added here | [Comparison rules/client](../../tests/unit/catalog/content-comparison.test.mjs), [real old/new, stale/failure and close privacy browser cases](../../tests/browser/content-management-browser.py) |
| PLATFORM-FR-012/013 | Implemented / automated local: reviewed relationships and cardinality | [Ownership unit](../../tests/unit/catalog/ownership.test.mjs), [ownership HTTP](../../tests/integration/http/ownership-http.test.mjs), [real SQL cardinality/races](../../tools/database/validation/ownership-cases.mjs) |
| ACCESS-FR-007 | Implemented / automated local: assigned public pages only | [Owner HTTP](../../tests/integration/http/owner-business-http.test.mjs), [real owner workflow](../../tests/postgres/owner-business-cases.mjs), [owner browser](../../tests/browser/owner-businesses-browser.py) |
| PLATFORM-FR-014–016 | Implemented / automated local: publication requirements, image rights, menu/highlights/rooms, independent PEN/USD | [SQL publication validation](../../tools/database/validation/content-cases.mjs), [native image processing](../../tests/integration/media/upload-images.test.mjs), [real media/browser](../../tests/browser/media-management-browser.py), [public subtype SQL/HTTP/HTML](../../tests/postgres/public-subtypes-cases.mjs) |
| FR-014 | Implemented / automated local; native connectivity/provider acceptance open | [Recovery browser](../../tests/browser/recovery-browser.py), [HTTP outage contracts](../../tests/integration/http/public-server.test.mjs) |
| FR-015 | Partial acceptance: manifest/icons/local metadata pass; native installation and deployed HTTPS acceptance open | [Release output](../../tests/integration/build/release-build.test.mjs), [PWA browser](../../tests/browser/pwa-browser.py) |
| FR-017/018 | Implemented / automated local; real-domain canonical/crawl/hosting migration acceptance open | [Stable links](../../tests/unit/places/place-links.test.mjs), [raw-output contract](../../tests/integration/build/public-places-output.test.py), [public article/modal browser](../../tests/browser/public-places-browser.py), [real public SQL/HTTP](../../tools/database/validation/public-cases.mjs) |
| ACCESS-FR-001; PLATFORM-FR-017 original composition | Superseded by public `/`, `/login/`, `/workspace/`; do not implement the old blurred-map login again | [Current access-page decision](../03-design/identity/access-pages.md) |
| PLATFORM-FR-018 | Implemented / automated local: administrator-only summaries and defined aggregate metrics | [Dashboard HTTP](../../tests/integration/http/dashboard-http.test.mjs), [real database](../../tests/postgres/dashboard-cases.mjs), [browser](../../tests/browser/admin-dashboard-browser.py) |
| PLATFORM-FR-019 | Implemented / automated local: responsive content/media task flows; physical device/accessibility acceptance open | [Content browser](../../tests/browser/content-management-browser.py), [media browser](../../tests/browser/media-management-browser.py), [directory browser](../../tests/browser/management-directory-browser.py) |
| PLATFORM-FR-020 | Implemented / automated local: assigned-owner changed/unchanged reports, inbox and no direct publication | [Report HTTP](../../tests/integration/http/price-report-http.test.mjs), [real reports](../../tests/postgres/price-report-cases.mjs), [owner/staff browser](../../tests/browser/price-reports-browser.py) |
| WORKSPACE-I18N-001–003 | Implemented / automated local (fixture and unit); PostgreSQL-backed browser suites pass; other engines and assistive-technology acceptance not rerun | [Dictionary/preference unit](../../tests/unit/i18n/workspace-language.test.mjs), [language browser](../../tests/browser/workspace-language-browser.py), [guide](../03-design/frontend/workspace/workspace-i18n.md) |
| PLATFORM-FR-021 | Partial: whole-place, shared resources, categories and bounded scalar/contact/price/menu/literal place-snapshot erasure/restore are implemented; nontext/standalone-resource/unlinked-note literal scopes and external copies remain open | [Metadata unit](../../tests/unit/catalog/removal-manifest.test.mjs), [selector unit](../../tests/unit/catalog/removal-selectors.test.mjs), [cleanup unit](../../tests/unit/catalog/removal-cleanup.test.mjs), [actual before/after replacement dumps and composed replay](../../tests/postgres/removal-execution.test.mjs) |

Optional report notes, automatic currency conversion, bookings/payments, visitor
accounts, generic cancellation and full offline downloads remain deferred
proposals/exclusions. Do not count them as accepted missing requirements.

## Quality acceptance boundaries

| Quality requirement | Current evidence and remaining gate |
| --- | --- |
| PLATFORM-QR-010 functional suitability | Unit, HTTP, native media, real PostgreSQL and browser workflows; nontext and standalone-payload literal erasure remain beyond typed selectors and bounded literal place-snapshot paths. |
| PLATFORM-QR-011 accessibility | Automated mobile reflow/focus/form checks; full keyboard, screen-reader, zoom and native browser acceptance remains open. No WCAG certification. |
| PLATFORM-QR-012 mobile responsiveness | Mocked viewport regression exists; repeat 30/100/200-place throttled runs against the current connected application and record actual-device results. |
| PLATFORM-QR-013 backend efficiency | Required target-host 10-minute workload/p95 evidence is not supplied by fast unit tests. |
| PLATFORM-QR-014 reliability | Stale/duplicate/retry/outage and uncertain-write cases exist. Native interruption and target-host timing remain separate. |
| PLATFORM-QR-015 recoverability | Local real dump/encrypt/restore/removal replay exists; daily off-host recovery point, seven daily points, four-hour timed restore and current-ledger custody are not fully accepted. |
| PLATFORM-QR-016 privacy/analyzability | Allowlisted public projections, aggregate metrics, private authorization, whole-place/typed/literal-snapshot erase/restore tests; standalone payloads/unlinked notes, external copies and production log policy remain open. |

## Reproducible checks

```powershell
npm.cmd run test:unit
npm.cmd run test:integration:http
npm.cmd run build:server
npm.cmd run test:integration:database
npm.cmd run test:application
```

The combined application command includes type checking, unit/HTTP tests, migration
integrity/artifacts, native image processing, static release/content builds, ten
provider-free public browser suites, the connected build, real PostgreSQL role/
content/media/owner/report/dashboard browser workflows and actual erasure/restore.
It serializes build-producing and dependent checks; it stops on the first failure.
Docker, the existing pinned PostgreSQL image, installed Python Playwright/Chromium
and existing npm dependencies are prerequisites. No download or installation is
performed. All database mutations use disposable fixtures, never the local managed
database; public browser checks mock GPS and block provider traffic.

The ignored `.cache/application-acceptance/report.json` records stage commands,
exits, timestamps, logs and hashes of selected source/test/build inputs. Inputs
must match before/after a successful run. Stage logs are private; no report is
committed as a permanent claim about later revisions. `.run-lock` excludes another
application-acceptance runner; do not run another build against the same output
while acceptance is active. Investigate interrupted runs before removing a lock.

The broader SQL/permissions/concurrency migration suite remains a separate check
using existing reviewed images:

```powershell
python tests/postgres/validate.py --image postgres@sha256:83148c0bc09eac4d598b70a61e1404d0212b76c95c504bfd6c81a4c59ec91792 --migration-node-image tingo-build-review:security-remediation
```

An initial standalone workflow attempt overlapped a pending build and timed out
in navigation. Its stable-build rerun passed, including the new review checks.
The combined runner formalizes the required dependency order. Current execution
results are recorded after the combined run below; incomplete runs are not closure.

## Executed application acceptance — 2026-10-25

`npm.cmd run test:application` passed all 12 stages, finishing at
`2026-10-25T07:40:10.808Z`. The report checks 332 selected source/test/build input
hashes before and after the run. Summed stage execution time is 192,188 ms on this
workstation; this is suite duration, not a product response-time benchmark.

- Unit directory: 151 discovered, 150 passed, one POSIX-only permission case
  skipped on Windows; HTTP integration: all 81 passed. The combined default suite
  therefore contains 232 cases with 231 passes and the one explicit platform skip.
- All 17 migration hashes and eight database artifact cases pass. Both native
  decoder cases, both release cases and isolated public-content output pass.
- All ten provider-free public browser suites pass against the owned local server.
- The actual PostgreSQL/built-server/Chromium workspace passes: directory,
  dashboard, drafts, exact old/new review and approval denial, images, assigned
  owners and reports. The new public subtype checks pass after real approval,
  inspecting restaurant/menu/highlight/PEN/USD and hotel capacity in bilingual
  JSON/no-JavaScript HTML. Publication validation was not relaxed for fixtures.
- Actual database dump/encryption/recovery/current-ledger replay passes. Managed
  application data and real user credentials were not used.

The restricted combined attempt could not access Docker and stopped with a
failed report; the permitted full run above completed. The initial fixture checks
also rejected incomplete publication data until the synthetic description and
verification evidence were supplied. Only the complete passing run is acceptance
evidence. Physical devices, shared/partial permanent erasure and the other gates
listed above remain open.

The subsequent broad PostgreSQL validation also passes against the current
connected build and existing reviewed local images: 96 SQL cases, two concurrent
storage races, eight migration lifecycle, 16 role, 12 identity, 12 account,
17 ownership, 18 content, seven public database/HTTP and 24 private HTTP/throttle/
account cases. It finished at `2026-10-25T07:43:06.405503+00:00` with disposable
containers removed; evidence is `.cache/postgres-migrations/report.json`.
Relative documentation file links, source whitespace and all 332 recorded
application input hashes still pass.
