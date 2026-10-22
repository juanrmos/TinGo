# Owner-supplied k6 artifacts

These files predate the database migration work. The existing `baseline.json`
and `carga.json` are retained as supplied aggregate summaries, not as newly
executed or independently reproduced evidence. Their timestamps, target revision,
hardware, network profile and exact script versions were not supplied. Spanish
check labels remain unchanged in historical results to preserve their provenance.
Do not use them to claim the current script, QR budgets or backend capacity passed.

The script offers baseline/load/stress scenarios. Its thresholds are legacy
script settings, not newly accepted system requirements. An explicit `BASE_URL`
is required; the previous workstation IP has been removed. Optional `HOST` sets
the virtual-host header. Use only a target for which load testing is authorized.

Example for an explicitly authorized local server, with k6 already installed:

```powershell
k6 run -e BASE_URL=http://127.0.0.1:4337 -e TEST=baseline performance-tests/scripts/tingo-k6.js
```

The third request uses `/es/places/sample-01/`, a preexisting illustrative route;
replace it with a real published test-fixture route before claiming a representative
place-page measurement. This script does not drive a browser or request map tiles.
No live performance run, package installation or traffic was performed while
preparing these artifacts for commit. Only JavaScript syntax and JSON parsing
were checked. Future runs must record target/source SHA, date, script hash,
environment and independent results for each scenario.
