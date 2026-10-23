# Modular organization review — 2026-10-23

Follow-up: the owner's next continuation authorized B0-01/B0-02 remediation.
Both now pass locally; see [fixes and fresh evidence](baseline-remediation.md).
The report below preserves the earlier consolidated review and its pre-fix
findings, rather than presenting that historical 500 as current behavior.

The ten implementation increments now have a consolidated review checkpoint.
They separate concrete data from domain rules, browser HTTP transport from local
data, presentation concerns, filesystem access, server configuration and pg pool
ownership. No additional production-code move was justified by this review.
This is a local maintainability checkpoint, not release approval. At the pre-fix
review, development SSR failed on B0-01 and B0-02 was an obsolete verifier.

Scope: uncommitted work on `develop`, base `f1f329b`. Earlier stage-0 documentation
and all ten increments are preserved. No source, tests, configuration values,
dependencies, schema, instructions, commits, push or deployment changed during
this consolidated review. Documentation summaries were corrected where they
still described the public runtime/account services as pending.

## Resulting responsibilities

| Responsibility | Current owner |
| --- | --- |
| Pure place model, catalog/category validation, geography algorithm | `src/domain/`; catalog definitions are explicit inputs |
| Static place data and approved provincial instance | `src/data/static-catalog.ts`, `src/data/province-region.ts` |
| Browser catalog transport | `src/infrastructure/http/load-catalog.ts` |
| Screen orchestration and category icons | `src/ui/discovery.ts`, `src/ui/category-icons.ts` |
| Map mechanics | Existing map adapter, tile policy and bounded-pinch modules in `src/map/` |
| Approved derivative filesystem access | `src/infrastructure/media/approved-images.ts` |
| Pure server configuration validation | `src/config/server.ts` |
| Shared PostgreSQL query type and actual pool/identity gate | `src/infrastructure/postgres/database.ts`, `runtime-database.ts` |
| Server composition and HTTP handling | `src/server/runtime.ts`, existing middleware/routes and Astro pages |

## Executed review and verification

The local helper `node .cache/modularity-baseline/final-review-20261023/dependencies.mjs`
used the installed TypeScript parser to inspect 75 TS/MJS/Astro source modules.
It found 153 resolved relative runtime import edges, zero cycles, zero unresolved
relative imports and no nonliteral dynamic imports. Type-only imports were
excluded. Domain runtime imports stay within `src/domain/`. The discovery browser
entry reaches 42 files (including JSON/CSS leaves) without reaching server,
application, PostgreSQL/filesystem infrastructure, pg or Node built-ins.

The graph includes Astro frontmatter and inline scripts, not Astro's compiled
templates, framework-injected routes, external package internals or Vite alias
resolution. It is a scoped source-dependency check, not a universal proof of
architecture correctness or absence of bundle leaks.

Fresh review checks:

- `python tests/container-browser.py --origin http://127.0.0.1:4339` against the
  existing static build: ten no-JavaScript routes, discovery/selection/modal and
  catalog failure/retry passed, with zero external requests/page errors. Astro
  preview does not verify Nginx headers/CSP despite the script's console wording.
- Direct development HTTP probe at port 4338, without a concurrent build:
  transformed Leaflet adapter returned 200; `/?tiles=off` returned 500. The dev
  log confirms `require is not defined` at `node_modules/pg/lib/index.js:3:16`.
  Both temporary servers were stopped and ports 4338/4339 checked closed.
- Rechecked the stage-10 report against current files: all 39 recorded source
  hashes and 35 executed built files still match. This was a comparison, not a
  new database run. The last full disposable PostgreSQL/HTTP execution finished
  at `2026-10-23T16:29:54.161244+00:00`, passed all its cases and removed both
  containers; see [database validation](../data-platform/delivery/validation.md).
- `git diff --check` passed. Source/configuration scope review found no changes
  to `AGENTS.md`, package manifests/lockfile, Astro configuration, database files
  or build scripts. Searches found no live imports of removed source locations
  or `IdentityDatabase`; remaining old path mentions describe historical moves.

Stage-10 TypeScript, 81 unit tests, eight database artifact tests, migration
verification, connected build, two release tests and one isolated content test
are existing executed evidence for unchanged source, not newly rerun suites.
All 19 static files matched stage 9 byte for byte at that checkpoint. Review
evidence is local under `.cache/modularity-baseline/final-review-20261023/`;
the dependency summary, development probe and server log are retained there.

## Findings at the pre-fix review

| Severity / finding | Evidence and action |
| --- | --- |
| High, preexisting B0-01: development SSR is blocked | Fresh 500/pg error above; see `astro.config.mjs:13` and the baseline record. A scoped driver/SSR compatibility fix and development-browser acceptance remain needed. No fix was attempted during reorganization. |
| Medium, preexisting B0-02: legacy generated-HTML verifier assumes a photo for every place | `tests/public-places-output.py:62` conflicts with approved-media output; current release/media checks passed in stage 10. The legacy script was not rerun here. Align that verifier with the approved policy without changing publication eligibility. |
| Low, DOC-01: stale architecture summary | The architecture introduction still described four migrations and a pending pool/account runtime. Corrected it to the implemented eight-migration/public-server scope and clarified static versus connected delivery in the platform overview. |

No new production-code regression was identified within those checks. The two
baseline failures were open at that checkpoint; the follow-up above records their
local closure. Other release acceptance limits remain.

## Deliberately retained boundaries

The hybrid organization keeps useful technical folders. Application services
already express identity/catalog/ownership responsibilities; no empty capability
folders, universal repositories or compatibility barrels were added. Type-only
locale imports remain with i18n, and static visitor facts/types remain together
where their current consumers use them as one source.

Active category state still belongs to configuration, and the HTTP loader still
installs category definitions before validating places, as before. The pure
catalog parser no longer reads that state. Making publication of client state
atomic would change behavior and deserves its own change rather than being
hidden in a file reorganization. Public projection validation intentionally
imports the approved provincial instance as an explicit product policy.

Further moves should address a demonstrated ownership/dependency problem. The
review identified B0-01/B0-02 and development-browser acceptance as concrete next
gaps; the linked remediation now addresses them locally. Permanent agent/
architecture rules remain deferred; this review does
not authorize their installation, commit/push or deployment. Real-device,
screen-reader, production CSP, performance/capacity and production Node release
checks retain their earlier unverified status. No certification is claimed.
