# Development SSR and approved-media verifier fixes — 2026-10-23

The owner requested continuation after the consolidated review named B0-01 and
B0-02 as the next concrete work. Both failures are now resolved in the executed
local checks. The ten modular implementation increments remain preserved; no
commit, push, dependency download, real database/account or deployment occurred.

## B0-01: let Node load pg

The pre-fix development probe returned 500 and logged `require is not defined`
at `node_modules/pg/lib/index.js:3:16`. The installed pg package exports an ESM
wrapper that imports its CommonJS implementation. Astro configuration explicitly
forced pg through Vite SSR transformation with `noExternal: ['pg']`.

Changed that option to `external: ['pg']`, letting Node load the installed driver
and its dependencies. Vite documents externalization for both development and
build in its [SSR options](https://vite.dev/config/ssr-options). The existing
dev/build cache regression now passes: the exact pre-build Leaflet URL remains
valid and the development root renders after a build. Its failure assertion now
includes the owned server log for diagnosis. No adapter, SQL, runtime identity,
TLS, timeout or pool-limit behavior changed.

The connected Node build requires the pinned production dependencies, including
pg and its transitive dependencies, to be installed. The disposable integration
runner provides them and verified the built server. This is not a new production
Node deployment or evidence that copying only connected output is sufficient.

## B0-02: verify the approved output policy

The generated-HTML verifier no longer requires a photograph on every place.
Images must have nonempty alt text, an existing local file and a path in
`src/config/public-media.json`; image-free articles must have the unavailable
state. Existing release checks still require the approved cave photograph and
unavailable output for the four other current places. No photo approval changed.

The public-place browser suite contained the same obsolete assumption. It now
requires the approved cave image and explicit image-free/unavailable states for
the other places, retaining its content, navigation, focus, history and sharing
checks. `tests/public-places-output.test.py` adds three Python standard-library
checks: the built release passes, an unapproved image is rejected even when its
file exists, and a missing-photo article without its unavailable state fails.
Invalid copies live only in temporary ignored directories. Node release tests
retain their existing prerequisites; the Python verifier tests run separately.

## Executed verification

| Command/check | Observed result |
| --- | --- |
| `npm.cmd run test:dev-build` | One integration test passed, including build and post-build development root |
| `npm.cmd run check` / `npm.cmd test` | Passed; 81 Node tests, zero failures/skips |
| `npm.cmd run db:verify` / `npm.cmd run test:database-tools` | Eight migrations/snapshot and eight artifact tests passed |
| `npm.cmd run build:server` | Passed; existing dynamic-route `getStaticPaths()` warning retained |
| `npm.cmd run test:release` / `npm.cmd run test:public-content` | Two release tests with static rebuilds and one isolated content build passed |
| `python tests/public-places-output.py --site https://tingo.example` | All ten generated localized pages passed |
| `python tests/public-places-output.test.py --site https://tingo.example` | All three verifier regression cases passed |
| Nine development-browser suites | Panel, cards, categories, category presentation, contacts, public pages, geolocation, province and recovery passed; mocked/disabled tiles, zero external requests/page errors |
| Independent development HTTP probe | Root, catalog JSON and public place returned 200 |
| Static output SHA-256 comparison | All 19 files match the pre-fix output exactly |
| Full disposable PostgreSQL/HTTP suite | 96 SQL, two races, eight migration, 16 role, 12 identity, 12 account, 17 ownership, 18 content and seven public DB/HTTP cases passed |
| Input/executed-build comparison | All 39 source hashes and 35 built files matched; fixtures rolled back and both containers removed |
| Python warning-as-error compilation / `git diff --check` | Passed |

The development-browser results include 18 simulated live-location scenarios and
23 recovery scenarios without document reloads. The full database run finished
at `2026-10-23T16:41:55.120537+00:00`. The owned development server was stopped
and port 4338 checked closed; Docker Desktop remains running.

Local evidence is under `.cache/baseline-remediation-20261023/`: configuration/
static snapshots, npm logs and `checks.json`, nine browser logs with
`browser-checks.json`, development probe, static comparison, integration report
and comparison summary, and the prior report. The dev/build test, verifier CLI
and three Python cases ran directly outside the npm evidence helper. The content
fixture is `.cache/public-place-review/content-fixture-HeHJIq`. Earlier 500/error
evidence is preserved under the modular baseline/final-review directories.

The previously failing development and photo gates pass for this local checkout.
This does not close real-device/Safari, screen-reader, native app handoff,
production CSP/container, performance/capacity or production Node deployment
acceptance. No certification or public release approval is claimed.
