"""Render the measured QR-004/005 evidence as a reviewable Markdown report."""
import argparse
import hashlib
import json
from pathlib import Path

from measure import CACHE, ROOT, cpu_model


def span(values, digits=1):
    return f'{min(values):.{digits}f}-{max(values):.{digits}f}'


def heap(run, field):
    return next(metric['value'] for metric in run[field] if metric['name'] == 'JSHeapUsedSize') / 1024 ** 2


def render(source):
    report = json.loads(source.read_text(encoding='utf-8'))
    passed = all(dataset[field] >= 4 for dataset in report['datasets']
                 for field in ['load_passes', 'radius_passes', 'selection_passes'])
    lines = [
        '# Discovery performance review', '',
        f"Measured {report['started_utc']} on `test/discovery-performance`, production baseline `{report['commit'][:7]}`.",
        'Owner authorized this measurement after the automatic-entry location increment. No application behavior changed.', '',
        '## Outcome', '',
        ('All three sizes passed the proposed QR-004 load and QR-005 interaction budgets in this lab.' if passed else
         'At least one size failed a proposed QR-004/005 budget. Review the independent samples below.'),
        ('No measured size establishes a capacity ceiling or warrants server-side filtering yet.' if passed else
         'Investigate repeatable failures and compare the last passing size before proposing an architecture change.'),
        'The larger catalog increases initial processing time; repeated dense markers overlap visually.',
        'These timings do not establish usability, complete ISO/IEC 25010 quality, or production readiness.', '',
        '| Records | Ready range (ms) | Load <=4,000 ms | Radius <=200 ms | Card <=200 ms |',
        '| --- | --- | --- | --- | --- |'
    ]
    for dataset in report['datasets']:
        runs = dataset['runs']
        assert len(runs) == 5
        lines.append(f"| {dataset['size']} | {span([run['ready_ms'] for run in runs])} | {dataset['load_passes']}/5 | {dataset['radius_passes']}/5 | {dataset['selection_passes']}/5 |")
    lines += ['', 'At least 4/5 samples must meet each proposed budget. Each size is evaluated independently.', '',
              '## Environment and method', '',
              f"- OS: {report['os']}; CPU: {report.get('processor') or cpu_model()} ({report['logical_cpus']} logical CPUs).",
              '- CPU model was also checked from the Windows registry after measurement; no hardware change during the run.',
              f"- Headless Chromium {report['chromium']}, Playwright {report['playwright']}, Python {report['python']}; Node 24.15.0, Astro 5.16.6, Leaflet 1.9.4.",
              '- 360 x 800 CSS px, device scale factor 1, mobile/touch; CDP 4x CPU slowdown.',
              '- CDP: 1,600,000 bits/s down (200,000 bytes/s), 750,000 bits/s up (93,750 bytes/s), 150 ms latency.',
              '- Ephemeral HTTP loopback server on this host; gzip level 6. No WAN/CDN/TLS/server-load measurement. Compression is a lab assumption, not an approved deployment.',
              '- Five sequential fresh contexts per size; HTTP cache disabled, no-store responses, service workers blocked. Browser process, server and OS caches were warm.',
              '- Same production JS/CSS for all sizes. Matching catalog and server-rendered list supplied in memory, never written to application source/dist.',
              '- Fixed seed 20261019, nested 30/100/200 fixtures: 60% clustered near the reference and 40% sampled across the province polygon. No real content inference.',
              '- Current record shape: ID, synthetic name, latitude, longitude. No photos, contacts, descriptions, categories, image downloads or media decoding.',
              '- Known-denied mock permission isolates native permission/GPS delay. Zero location requests, external requests or page errors; basemap disabled and its readiness unmeasured.',
              '- Lightweight response/DOM observation and CDP timeline tracing were active; instrumentation overhead is included.', '',
              '## Samples', '',
              'All times below are milliseconds. Ready is navigation start through filtered markers, enabled controls and result text, followed by a two-frame paint opportunity.',
              'JSON measures native body read/decode/parse and can include remaining body wait; it is not isolated CPU parsing.',
              'Post-JSON includes catalog validation, provincial/radius filtering, map/list rendering and frame wait; these phases are not individually isolated.',
              'Radius/card feedback starts at scripted DOM event dispatch and ends after two animation frames; it excludes physical input and device/browser dispatch latency.', '']
    for dataset in report['datasets']:
        lines += [f"### {dataset['size']} records", '',
                  '| Run | Ready | JSON | Post-JSON | Radius km | Radius handler / feedback | Card handler / feedback |',
                  '| --- | --- | --- | --- | --- | --- | --- |']
        for run in dataset['runs']:
            lines.append(f"| {run['run']} | {run['ready_ms']:.1f} | {run['json_body_decode_parse_ms']:.1f} | {run['post_json_to_ready_ms']:.1f} | {run['radius_km']} | {run['radius']['handlerMs']:.1f} / {run['radius']['feedbackMs']:.1f} | {run['selection']['handlerMs']:.1f} / {run['selection']['feedbackMs']:.1f} |")
        lines += ['']
    lines += ['## Payload and resources', '',
              'Exact body bytes from browser Resource Timing; transfer bytes include Chromium-reported overhead estimates and are not wire-level accounting.', '',
              '| Records | Catalog raw / gzip bytes | HTML raw / gzip bytes | Total body decoded / encoded bytes | Total transfer bytes | Initial / after-interaction JS heap MiB |',
              '| --- | --- | --- | --- | --- | --- |']
    for dataset in report['datasets']:
        runs = dataset['runs']
        resources = runs[0]['resources']
        page = next(entry for entry in resources if entry['type'] == 'navigation')
        # Same bytes must have been observed on every cold run, with no missing resources.
        byte_rows = [[(entry['path'], entry['encodedBodyBytes'], entry['decodedBodyBytes']) for entry in run['resources']] for run in runs]
        assert all(sorted(row) == sorted(byte_rows[0]) for row in byte_rows)
        lines.append(f"| {dataset['size']} | {dataset['catalog_raw_bytes']:,} / {dataset['catalog_gzip_bytes']:,} | {dataset['html_raw_bytes']:,} / {page['encodedBodyBytes']:,} | {sum(e['decodedBodyBytes'] for e in resources):,} / {sum(e['encodedBodyBytes'] for e in resources):,} | {sum(e['transferBytes'] for e in resources):,} | {span([heap(run, 'heap_initial') for run in runs], 2)} / {span([heap(run, 'heap_after') for run in runs], 2)} |")
    resources = report['datasets'][0]['runs'][0]['resources']
    lines += ['', 'Shared assets (raw / gzip):']
    for entry in resources:
        if entry['path'].endswith(('.js', '.css')):
            lines.append(f"- `{Path(entry['path']).name}`: {entry['decodedBodyBytes']:,} / {entry['encodedBodyBytes']:,} bytes.")
    lines += ['', 'JS heap observations are not GC-forced or process RSS. Increases within a run do not establish retained leaks.',
              'Every run loaded exactly one catalog. Changing radius, selecting/closing a card and five pointer moves generated no catalog refetch. No image or tile preload was observed.', '',
              '## Evidence and verification', '',
              '- `npm.cmd run build`: passed (existing Vite unused-import warning in Astro internals).',
              '- `node tests/performance/generate-fixtures.mjs`: generated separate test-only fixtures.',
              '- `python tests/performance/measure.py`: all 15 cold loads and 15 samples of each interaction completed, with data/destination/network assertions.',
              '- `npm.cmd run check` and `npm.cmd test`: passed; all 35 unit tests passed.',
              '- Source and production artifact hashes were preserved; no synthetic record entered the publishable catalog.',
              '- Local evidence: `.cache/performance/evidence/results.json`, per-run JSON, CDP timeline traces and PNGs. These ignored lab artifacts are not committed.',
              f"- Results SHA-256: `{hashlib.sha256(source.read_bytes()).hexdigest()}`.", '',
              '| Fixture size | SHA-256 |', '| --- | --- |']
    for dataset in report['datasets']:
        lines.append(f"| {dataset['size']} | `{dataset['fixture_sha256']}` |")
    lines += ['', 'Production artifact SHA-256:']
    for name, value in report['artifacts_sha256'].items():
        lines.append(f'- `{name}`: `{value}`.')
    lines += ['', '## Limits and next decision', '',
              'The initial harness attempt failed before sampling because its CSP blocked Playwright string evaluation; the lab-only script policy was adjusted while keeping external connections blocked. No failed attempt or slow valid sample was silently dropped.', '',
              ('No repeatable budget failure occurred at 30, 100 or 200 records. Keep local filtering for the current slice; no architecture reversal threshold can be derived from passing cases.' if passed else
               'One or more proposed budgets failed. Isolate network, initialization and interaction costs before deriving a review trigger; do not silently raise the targets.') +
              ' Re-measure with real content/media, a chosen hosting/compression setup and real-device basemap behavior before a production decision.', '',
              'Initial post-JSON cost grows with catalog size, and dense markers overlap. Track these separately as future content and marker-usability work; do not equate fast synthetic feedback with a usable dense map. JSON/validation/filter/map/render CPU phases remain partly aggregated.', '',
              'Next planned increment is category/content discovery (FR-009 / INC-18), requiring owner-supplied categories and representative real content. Public place pages/share URLs need a delivery contract and complete content. Source terms/currency, production tiles/hosting, Safari/real devices and screen-reader review remain open.', '',
              'Method: [performance lab](../../tests/performance/README.md). Targets: [quality requirements](quality-and-risks.md).',
              'Protocol references: [CDP Network](https://chromedevtools.github.io/devtools-protocol/tot/Network/), [CDP Emulation](https://chromedevtools.github.io/devtools-protocol/tot/Emulation/).', '']
    return '\n'.join(lines)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=CACHE / 'evidence' / 'results.json')
    parser.add_argument('--output', type=Path, default=ROOT / 'docs' / '04-engineering' / 'performance-review.md')
    args = parser.parse_args()
    args.output.write_text(render(args.source), encoding='utf-8')
    print('Wrote ' + str(args.output))
