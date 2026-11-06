# Discovery performance review

Measured 2026-10-19T17:39:40.459525+00:00 on `test/discovery-performance`, production baseline `48a4ff1`.
Owner authorized this measurement after the automatic-entry location increment. No application behavior changed.

## Outcome

All three sizes passed the proposed QR-004 load and QR-005 interaction budgets in this lab.
No measured size establishes a capacity ceiling or warrants server-side filtering yet.
The larger catalog increases initial processing time; repeated dense markers overlap visually.
These timings do not establish usability, complete ISO/IEC 25010 quality, or production readiness.

| Records | Ready range (ms) | Load <=4,000 ms | Radius <=200 ms | Card <=200 ms |
| --- | --- | --- | --- | --- |
| 30 | 1547.6-1581.5 | 5/5 | 5/5 | 5/5 |
| 100 | 1651.4-1741.2 | 5/5 | 5/5 | 5/5 |
| 200 | 1865.8-1913.9 | 5/5 | 5/5 | 5/5 |

At least 4/5 samples must meet each proposed budget. Each size is evaluated independently.

## Environment and method

- OS: Windows-11-10.0.26300-SP0; CPU: AMD Ryzen 7 6800H with Radeon Graphics (16 logical CPUs).
- CPU model was also checked from the Windows registry after measurement; no hardware change during the run.
- Headless Chromium 147.0.7727.15, Playwright 1.59.0, Python 3.12.10; Node 24.15.0, Astro 5.16.6, Leaflet 1.9.4.
- 360 x 800 CSS px, device scale factor 1, mobile/touch; CDP 4x CPU slowdown.
- CDP: 1,600,000 bits/s down (200,000 bytes/s), 750,000 bits/s up (93,750 bytes/s), 150 ms latency.
- Ephemeral HTTP loopback server on this host; gzip level 6. No WAN/CDN/TLS/server-load measurement. Compression is a lab assumption, not an approved deployment.
- Five sequential fresh contexts per size; HTTP cache disabled, no-store responses, service workers blocked. Browser process, server and OS caches were warm.
- Same production JS/CSS for all sizes. Matching catalog and server-rendered list supplied in memory, never written to application source/dist.
- Fixed seed 20261019, nested 30/100/200 fixtures: 60% clustered near the reference and 40% sampled across the province polygon. No real content inference.
- Current record shape: ID, synthetic name, latitude, longitude. No photos, contacts, descriptions, categories, image downloads or media decoding.
- Known-denied mock permission isolates native permission/GPS delay. Zero location requests, external requests or page errors; basemap disabled and its readiness unmeasured.
- Lightweight response/DOM observation and CDP timeline tracing were active; instrumentation overhead is included.

## Samples

All times below are milliseconds. Ready is navigation start through filtered markers, enabled controls and result text, followed by a two-frame paint opportunity.
JSON measures native body read/decode/parse and can include remaining body wait; it is not isolated CPU parsing.
Post-JSON includes catalog validation, provincial/radius filtering, map/list rendering and frame wait; these phases are not individually isolated.
Radius/card feedback starts at scripted DOM event dispatch and ends after two animation frames; it excludes physical input and device/browser dispatch latency.

### 30 records

| Run | Ready | JSON | Post-JSON | Radius km | Radius handler / feedback | Card handler / feedback |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 1581.5 | 3.1 | 126.3 | 3 | 2.3 / 9.1 | 15.8 / 27.6 |
| 2 | 1568.6 | 3.2 | 127.3 | 5 | 3.3 / 10.4 | 16.9 / 26.9 |
| 3 | 1549.3 | 2.6 | 124.3 | 10 | 3.6 / 19.4 | 17.3 / 22.2 |
| 4 | 1581.2 | 2.8 | 133.0 | 15 | 2.0 / 11.3 | 14.8 / 28.3 |
| 5 | 1547.6 | 2.6 | 120.4 | 1 | 3.2 / 12.8 | 15.5 / 29.2 |

### 100 records

| Run | Ready | JSON | Post-JSON | Radius km | Radius handler / feedback | Card handler / feedback |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 1741.2 | 2.4 | 250.3 | 3 | 3.8 / 19.4 | 16.6 / 27.6 |
| 2 | 1678.0 | 2.0 | 255.3 | 5 | 4.9 / 16.2 | 17.8 / 28.5 |
| 3 | 1713.2 | 2.8 | 262.4 | 10 | 4.2 / 10.4 | 15.2 / 22.3 |
| 4 | 1651.4 | 2.2 | 243.2 | 15 | 3.6 / 16.4 | 17.1 / 29.0 |
| 5 | 1690.8 | 2.3 | 244.7 | 1 | 6.5 / 14.0 | 22.8 / 28.1 |

### 200 records

| Run | Ready | JSON | Post-JSON | Radius km | Radius handler / feedback | Card handler / feedback |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 1913.9 | 16.9 | 438.9 | 3 | 6.9 / 15.4 | 16.5 / 21.0 |
| 2 | 1890.9 | 17.2 | 436.3 | 5 | 6.5 / 14.2 | 20.5 / 25.1 |
| 3 | 1902.0 | 16.2 | 442.6 | 10 | 7.6 / 16.5 | 25.1 / 31.4 |
| 4 | 1876.7 | 15.9 | 428.6 | 15 | 5.5 / 19.1 | 17.0 / 26.1 |
| 5 | 1865.8 | 17.6 | 417.9 | 1 | 10.0 / 17.1 | 15.2 / 18.3 |

## Payload and resources

Exact body bytes from browser Resource Timing; transfer bytes include Chromium-reported overhead estimates and are not wire-level accounting.

| Records | Catalog raw / gzip bytes | HTML raw / gzip bytes | Total body decoded / encoded bytes | Total transfer bytes | Initial / after-interaction JS heap MiB |
| --- | --- | --- | --- | --- | --- |
| 30 | 3,500 / 844 | 8,439 / 2,043 | 443,118 / 154,186 | 155,386 | 4.07-5.22 / 4.28-4.39 |
| 100 | 11,667 / 2,571 | 18,309 / 2,523 | 461,155 / 156,393 | 157,593 | 4.44-4.47 / 4.81-4.86 |
| 200 | 23,334 / 5,088 | 32,409 / 3,188 | 486,922 / 159,575 | 160,775 | 4.85-4.93 / 5.31-5.42 |

Shared assets (raw / gzip):
- `index.WfTSgnA0.css`: 19,776 / 7,725 bytes.
- `index.astro_astro_type_script_index_0_lang.BIHC4n6u.js`: 411,403 / 143,574 bytes.

JS heap observations are not GC-forced or process RSS. Increases within a run do not establish retained leaks.
Every run loaded exactly one catalog. Changing radius, selecting/closing a card and five pointer moves generated no catalog refetch. No image or tile preload was observed.

## Evidence and verification

- `npm.cmd run build`: passed (existing Vite unused-import warning in Astro internals).
- `node tests/performance/generate-fixtures.mjs`: generated separate test-only fixtures.
- `python tests/performance/measure.py`: all 15 cold loads and 15 samples of each interaction completed, with data/destination/network assertions.
- `npm.cmd run check` and `npm.cmd test`: passed; all 35 unit tests passed.
- Source and production artifact hashes were preserved; no synthetic record entered the publishable catalog.
- Local evidence: `.cache/performance/evidence/results.json`, per-run JSON, CDP timeline traces and PNGs. These ignored lab artifacts are not committed.
- Results SHA-256: `f7e6ee4abad3716110ef49589d04ef0de9dfb46a6c982d937b93a991acc4b569`.

| Fixture size | SHA-256 |
| --- | --- |
| 30 | `175c943d5049f94d8009ac1d416b971a134eb693dd3557f3964c933e2c2e0566` |
| 100 | `cd3a58599b381c76d671e83962762c7c969a9c7311dda8081bd501f857d3ce6b` |
| 200 | `9dd96dcede8b5b742f9d3fde7b5728efd6b2e9a86b4079c766413716df817e56` |

Production artifact SHA-256:
- `catalog.json`: `4a0376409d9604afe625a22816270cd674f048a257f83927596efb88dff36c4e`.
- `index.html`: `8b12aceb0d8584ae5e34d4d73926f0b762c78728fe5843d7a46da511d3b5b55d`.
- `_astro\index.astro_astro_type_script_index_0_lang.BIHC4n6u.js`: `64c1b1afe39261873310188ee7dfa992a3a7134be8a912d672f416898db62735`.
- `_astro\index.WfTSgnA0.css`: `36aba63e511ff746b432f3ca65a7fd391db82ac055eb93910f39724bafe5053c`.

## Limits and next decision

The initial harness attempt failed before sampling because its CSP blocked Playwright string evaluation; the lab-only script policy was adjusted while keeping external connections blocked. No failed attempt or slow valid sample was silently dropped.

No repeatable budget failure occurred at 30, 100 or 200 records. Keep local filtering for the current slice; no architecture reversal threshold can be derived from passing cases. Re-measure with real content/media, a chosen hosting/compression setup and real-device basemap behavior before a production decision.

Initial post-JSON cost grows with catalog size, and dense markers overlap. Track these separately as future content and marker-usability work; do not equate fast synthetic feedback with a usable dense map. JSON/validation/filter/map/render CPU phases remain partly aggregated.

Next planned increment is category/content discovery (FR-009 / INC-18), requiring owner-supplied categories and representative real content. Public place pages/share URLs need a delivery contract and complete content. Source terms/currency, production tiles/hosting, Safari/real devices and screen-reader review remain open.

Method: [performance lab](../../tests/performance/README.md). Targets: [quality requirements](quality-and-risks.md).
Protocol references: [CDP Network](https://chromedevtools.github.io/devtools-protocol/tot/Network/), [CDP Emulation](https://chromedevtools.github.io/devtools-protocol/tot/Emulation/).
