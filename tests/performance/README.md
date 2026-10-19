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
