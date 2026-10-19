"""Sequential, provider-free QR-004/005 measurements of the existing production build."""
import argparse
import gzip
import hashlib
import html
import json
import math
import mimetypes
import os
import platform
import re
import subprocess
import threading
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from importlib.metadata import version
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
DIST = ROOT / 'dist'
CACHE = ROOT / '.cache' / 'performance'
PROFILE = {'width': 360, 'height': 800, 'download_bps': 1_600_000,
           'upload_bps': 750_000, 'latency_ms': 150, 'cpu_slowdown': 4}


def cpu_model():
    if platform.system() == 'Windows':
        import winreg
        try:
            with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r'HARDWARE\DESCRIPTION\System\CentralProcessor\0') as key:
                return winreg.QueryValueEx(key, 'ProcessorNameString')[0].strip()
        except OSError:
            pass
    return platform.processor() or 'Unavailable'


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def distance(point):
    lat, lon = math.radians(point['latitude'] + 9.29532), math.radians(point['longitude'] + 75.99574)
    h = math.sin(lat / 2) ** 2 + math.cos(math.radians(-9.29532)) * math.cos(math.radians(point['latitude'])) * math.sin(lon / 2) ** 2
    return 6371.0088 * 2 * math.asin(math.sqrt(min(1, h)))


class LabHandler(BaseHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def do_GET(self):
        path = unquote(urlparse(self.path).path)
        if path == '/catalog.json':
            body, content_type = self.server.catalog, 'application/json'
        elif path == '/':
            body, content_type = self.server.page, 'text/html'
        else:
            target = (DIST / path.lstrip('/')).resolve()
            if not target.is_relative_to(DIST.resolve()) or not target.is_file():
                self.send_error(404)
                return
            body = target.read_bytes()
            content_type = 'text/javascript' if target.suffix == '.js' else mimetypes.guess_type(target)[0] or 'application/octet-stream'
        compressed = gzip.compress(body, compresslevel=6, mtime=0)
        self.send_response(200)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Encoding', 'gzip')
        self.send_header('Content-Length', str(len(compressed)))
        self.send_header('Cache-Control', 'no-store')
        # unsafe-eval permits Playwright's wait predicate only in this local lab response.
        self.send_header('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'")
        self.end_headers()
        self.wfile.write(compressed)


INTERACT = """async ({kind, value}) => {
  const start = performance.now();
  performance.mark('lab.' + kind + '-start');
  if (kind === 'radius') {
    document.querySelector('#radius-km').value = String(value);
    document.querySelector('#radius-form').dispatchEvent(new Event('submit', {bubbles:true,cancelable:true}));
  } else {
    document.querySelector('.places-list').open = true;
    document.querySelector('#place-list li:not([hidden]) button').click();
  }
  const handlerMs = performance.now() - start;
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  performance.mark('lab.' + kind + '-paint-opportunity');
  return {handlerMs, feedbackMs:performance.now()-start,
    visibleIds:[...document.querySelectorAll('#place-list li:not([hidden]) button')].map(b=>b.dataset.placeId),
    selectedId:document.querySelector('#place-card').dataset.placeId || null,
    directions:document.querySelector('#get-directions').getAttribute('href')};
}"""


def run_sample(browser, server, size, index, records, output):
    context = browser.new_context(viewport={'width': 360, 'height': 800}, device_scale_factor=1,
                                  is_mobile=True, has_touch=True, locale='en-US', service_workers='block')
    context.add_init_script(path=str(Path(__file__).with_name('observe.js')))
    page = context.new_page()
    errors, requests, trace_events = [], [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda message: errors.append(message.text) if message.type == 'error' else None)
    page.on('request', lambda request: requests.append(request.url))
    cdp = context.new_cdp_session(page)
    cdp.send('Network.enable')
    cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
    cdp.send('Network.setBypassServiceWorker', {'bypass': True})
    cdp.send('Network.emulateNetworkConditions', {'offline': False, 'latency': 150,
             'downloadThroughput': 1_600_000 / 8, 'uploadThroughput': 750_000 / 8})
    cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
    cdp.send('Performance.enable')
    cdp.on('Tracing.dataCollected', lambda event: trace_events.extend(event['value']))
    completed = []
    cdp.on('Tracing.tracingComplete', lambda _event: completed.append(True))
    cdp.send('Tracing.start', {'categories': 'devtools.timeline,blink.user_timing,v8.execute',
                             'transferMode': 'ReportEvents'})
    try:
        origin = f'http://127.0.0.1:{server.server_port}'
        page.goto(origin + '/?tiles=off', wait_until='load', timeout=60000)
        page.wait_for_function('typeof window.__performanceLab?.readyMs === "number"', timeout=60000)
        page.wait_for_load_state('networkidle')
        assert page.locator('#discovery-map').get_attribute('data-marker-count') == str(size)
        assert page.locator('#place-list button').count() == size
        initial = page.evaluate('structuredClone(__performanceLab)')
        assert initial['locationCalls'] == 0 and initial['json'][0]['records'] == size
        assert len(initial['json']) == 1
        heap_initial = cdp.send('Performance.getMetrics')['metrics']
        before = sum(urlparse(url).path == '/catalog.json' for url in requests)
        radius = [3, 5, 10, 15, 1][index - 1]
        filtering = page.evaluate(INTERACT, {'kind': 'radius', 'value': radius})
        expected = [record['id'] for record in records if distance(record) <= radius]
        assert filtering['visibleIds'] == expected and expected
        selection = page.evaluate(INTERACT, {'kind': 'selection', 'value': None})
        assert selection['selectedId'] == expected[0]
        selected = next(record for record in records if record['id'] == expected[0])
        parameters = parse_qs(urlparse(selection['directions']).query)
        assert parameters == {'api': ['1'], 'dir_action': ['navigate'],
                              'destination': [f"{selected['latitude']},{selected['longitude']}"]}
        page.locator('#close-place').click()
        for x in [220, 235, 250, 265, 280]:
            page.mouse.move(x, 650)
        after = sum(urlparse(url).path == '/catalog.json' for url in requests)
        assert before == after == 1
        assert all(urlparse(url).netloc == urlparse(origin).netloc for url in requests), requests
        assert not errors, errors
        assert not any('/tiles/' in url or urlparse(url).path.endswith(('.png', '.jpg', '.webp')) for url in requests)
        resources = page.evaluate("""() => [...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')].map(e=>({
          path:new URL(e.name).pathname, type:e.entryType, startMs:e.startTime, responseStartMs:e.responseStart,
          responseEndMs:e.responseEnd, durationMs:e.duration, transferBytes:e.transferSize,
          encodedBodyBytes:e.encodedBodySize, decodedBodyBytes:e.decodedBodySize}))""")
        heap_after = cdp.send('Performance.getMetrics')['metrics']
        page.screenshot(path=str(output / f'{size}-{index}.png'))
        cdp.send('Tracing.end')
        deadline = time.monotonic() + 10
        while not completed and time.monotonic() < deadline:
            page.wait_for_timeout(20)
        assert completed, 'CDP trace did not complete'
        (output / f'{size}-{index}.trace.json').write_text(json.dumps({'traceEvents': trace_events}), encoding='utf-8')
        parsed = initial['json'][0]
        result = {'size': size, 'run': index, 'ready_ms': initial['readyMs'],
                  'json_body_decode_parse_ms': parsed['end'] - parsed['start'],
                  'post_json_to_ready_ms': initial['readyMs'] - parsed['end'],
                  'radius_km': radius, 'radius': filtering, 'selection': selection,
                  'resources': resources, 'heap_initial': heap_initial, 'heap_after': heap_after,
                  'catalog_requests_before_after': [before, after], 'external_requests': 0,
                  'errors': errors, 'long_tasks_initial': initial['longTasks']}
        (output / f'{size}-{index}.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
        print(json.dumps({'size': size, 'run': index, 'ready_ms': round(result['ready_ms'], 1),
                         'radius_ms': round(filtering['feedbackMs'], 1),
                         'selection_ms': round(selection['feedbackMs'], 1)}), flush=True)
        return result
    finally:
        context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=CACHE / 'evidence')
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    artifacts = {str(path.relative_to(DIST)): digest(path) for path in DIST.rglob('*') if path.is_file()}
    assert 'index.html' in artifacts, 'Run npm.cmd run build first'
    server = ThreadingHTTPServer(('127.0.0.1', 0), LabHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    report = {'started_utc': datetime.now(timezone.utc).isoformat(), 'profile': PROFILE,
              'os': platform.platform(), 'processor': cpu_model(), 'logical_cpus': os.cpu_count(),
              'python': platform.python_version(), 'playwright': version('playwright'),
              'commit': subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip(),
              'artifacts_sha256': artifacts, 'basemap': 'disabled; readiness not measured',
              'compression': 'gzip level 6; local lab assumption', 'datasets': []}
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(headless=True)
            report['chromium'] = browser.version
            try:
                for size in [30, 100, 200]:
                    fixture = CACHE / 'fixtures' / f'{size}.json'
                    records = json.loads(fixture.read_text(encoding='utf-8'))
                    assert len(records) == size and all(record['id'].startswith('synthetic-') for record in records)
                    server.catalog = fixture.read_bytes()
                    buttons = ''.join(f'<li><button type="button" data-place-id="{html.escape(record["id"])}" aria-controls="place-card" aria-pressed="false">{html.escape(record["name"])}</button></li>' for record in records)
                    template = (DIST / 'index.html').read_text(encoding='utf-8')
                    substituted, count = re.subn(r'(<ul\b[^>]*id="place-list"[^>]*>).*?(</ul>)',
                                                lambda match: match[1] + buttons + match[2], template, count=1, flags=re.S)
                    assert count == 1, 'Expected exactly one server-rendered catalog list'
                    server.page = substituted.encode('utf-8')
                    runs = [run_sample(browser, server, size, index, records, args.output) for index in range(1, 6)]
                    dataset = {'size': size, 'fixture_sha256': digest(fixture),
                               'catalog_raw_bytes': len(server.catalog),
                               'catalog_gzip_bytes': len(gzip.compress(server.catalog, compresslevel=6, mtime=0)),
                               'html_raw_bytes': len(server.page), 'runs': runs,
                               'load_passes': sum(run['ready_ms'] <= 4000 for run in runs),
                               'radius_passes': sum(run['radius']['feedbackMs'] <= 200 for run in runs),
                               'selection_passes': sum(run['selection']['feedbackMs'] <= 200 for run in runs)}
                    report['datasets'].append(dataset)
                    (args.output / 'results.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
            finally:
                browser.close()
        assert artifacts == {str(path.relative_to(DIST)): digest(path) for path in DIST.rglob('*') if path.is_file()}
        print('Finished all sizes; dist unchanged. Evidence: ' + str(args.output / 'results.json'), flush=True)
    finally:
        server.shutdown()
        server.server_close()


if __name__ == '__main__':
    main()
