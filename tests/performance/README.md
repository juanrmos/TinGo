# Discovery performance lab

Authorized QR-004/005 evidence, not publishable tourism content or a production SLA.
Run from the repository root with existing Node/Python Playwright dependencies:

```powershell
npm.cmd run build
node tests/performance/generate-fixtures.mjs
python tests/performance/measure.py
python tests/performance/report.py
```

The runner serves the existing dist build on an ephemeral loopback port. For each
size it substitutes only catalog.json and the matching server-rendered list in the
HTML response, in memory. Source, dist files and the real three-place catalog stay
unchanged. A Content-Security-Policy prevents external traffic, and tiles=off disables
the basemap. Known-denied mock permission isolates discovery from real permission
dialogs/GPS; geolocation calls fail the run. No external map or image requests.

Profile: 360 x 800, touch/mobile emulation, device scale factor 1, 1.6 Mbps down,
750 kbps up, 150 ms latency, Chromium CDP 4x CPU slowdown. HTTP uses gzip level 6;
hosting/compression are lab assumptions, not a selected production deployment.
Five fresh browser contexts per size, HTTP cache disabled and service workers blocked.
Browser process/OS/server caches remain warm; these are browser-cold lab loads.
No parallel benchmark runs. Fixed seed, nested datasets, 60% clustered near Tingo Maria
and 40% rejection-sampled inside the province rectangle/polygon. Distribution does not
represent real coverage. All current records contain only ID/name/coordinates, no media.

Milestones and evidence:

1. Generate and validate 30/100/200 separate fixtures with the real region rule.
2. Record five cold navigation-to-ready samples per size. Ready requires enabled
   controls, initial filtered markers and result text, followed by two animation frames.
   Record JSON body-read/decode/parse time separately (includes remaining network body
   wait, not pure CPU parse), plus JSON-complete-to-ready validation/filter/map/render
   time. Resource timing records navigation/assets/catalog bytes and network timing.
3. In each loaded context, sample one radius change and one selected-card response,
   each from DOM event dispatch through a two-frame paint opportunity. The five runs
   provide five independent samples per interaction and size. Record synchronous
   handler time separately; check visible records and selected ID/directions.
   Script-dispatched submit/click excludes physical input latency/Playwright transport.
4. Inspect catalog request counts before/after interactions and five map pointer moves,
   and network/cache/error invariants. Save per-run CDP timeline traces, resource timings,
   screenshots and JS heap observations under ignored .cache/performance/evidence.
   Heap is a non-GC-forced Chromium observation, not process RSS or leak proof.
5. Report each size independently against the proposed 4,000 ms load and 200 ms
   interaction budgets (at least 4/5 samples each). Do not discard slow samples or
   extrapolate capacity. Basemap readiness remains unmeasured. Build a report with
   environment, artifact hashes, per-run results, payload, limitations and next decision.

Traceability: cold loads -> QR-004; radius/card feedback and network/heap observations
-> QR-005. Rollback removes only tests/performance and its docs; no application change.
No new package, production optimization, commit/push, hosting or live-provider test.

References: [CDP network](https://chromedevtools.github.io/devtools-protocol/tot/Network/),
[CPU emulation](https://chromedevtools.github.io/devtools-protocol/tot/Emulation/).


## Authenticated catalog lab

The separate `catalog-workspace.py` runner measures the built authenticated
workspace using the disposable PostgreSQL harness. It does not reuse discovery
fixtures or accept production performance results from them. Build first, then
run from PowerShell (do not run another benchmark concurrently):

```powershell
npm.cmd run build:server
$env:TINGO_CATALOG_PERFORMANCE = '1'
try {
  node --test tests/postgres/content-workspace.test.mjs
} finally {
  Remove-Item Env:TINGO_CATALOG_PERFORMANCE
}
```

The flag is opt-in; normal workspace/application acceptance does not run this
benchmark. The harness creates synthetic accounts and an ephemeral server/DB,
runs the lab before mutations from its normal browser regressions, then executes
those regressions and cleans up. Never invoke the Python script against the
managed local server or any deployed database.

Five sequential fresh Chromium contexts use a 360x800 touch/mobile viewport,
1.6Mbps down / 750kbps up / 150ms latency and 4x CPU slowdown. HTTP cache is
disabled; service workers are blocked and external requests fail the run. Server,
OS and browser process caches remain warm. Authentication occurs outside timing;
each measured navigation restores an actual synthetic administrator session.
CDP emulation and a five-place catalog do not establish target-host, capacity or
physical-device acceptance. No dependency is installed.

The injected test-only observers record workspace navigation LCP, maximum CLS
session-window score excluding recent-input shifts, and maximum observed Event
Timing duration across the scripted trusted interactions (menu, open, search,
clear). The latter is a lab interaction observation, not field INP or a field
percentile. Null means no qualifying entries, never zero latency. LCP stops on
initial interaction and does not measure later catalog opening. Catalog-open and
search readiness separately include Playwright transport, API wait and two-frame
paint opportunities. The 250ms observation flush is outside those milestones.
Resource transfer bytes exclude the navigation document; no gzip assumption is
added to the actual built-server response.

Ignored evidence: `.cache/catalog-performance/report.json`, five screenshots,
source/build hashes and numeric layout-shift attribution. Old reports are marked
running before measuring, so a failed run cannot leave a current complete report.
Measurements contain no passwords, session cookies, text values or query strings.
The report records exact conditions and every sample without discarding outliers.
The implementation/final observations are tracked in the
[catalog acceptance document](../../features/FEAT-002-content-review/records/content-http-ui.md#catalog-performance-continuation---2026-10-27).
