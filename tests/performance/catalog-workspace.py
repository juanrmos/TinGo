"""Measure the authenticated catalog only on the harness-owned disposable server."""
import argparse
import hashlib
import json
import platform
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[2]
PROFILE = {'width': 360, 'height': 800, 'downloadBitsPerSecond': 1600000,
           'uploadBitsPerSecond': 750000, 'latencyMs': 150, 'cpuSlowdown': 4}
OBSERVER = """(() => {
    const m = window.__catalogLab = {lcpMs: null, cls: 0, interactionMaxMs: null, eventCount: 0, shifts: []};
    let start = 0, last = 0, windowScore = 0;
    new PerformanceObserver(list => {
        for (const entry of list.getEntries()) m.lcpMs = entry.startTime;
    }).observe({type: 'largest-contentful-paint', buffered: true});
    new PerformanceObserver(list => {
        for (const e of list.getEntries()) {
            if (e.hadRecentInput) continue;
            m.shifts.push({at: e.startTime, value: e.value, sources: (e.sources || []).map(source => ({
                element: source.node?.id || source.node?.className || source.node?.tagName || 'detached',
                previous: source.previousRect.toJSON(), current: source.currentRect.toJSON()
            }))});
            if (e.startTime - last > 1000 || e.startTime - start > 5000) {
                start = e.startTime; windowScore = 0;
            }
            last = e.startTime; windowScore += e.value; m.cls = Math.max(m.cls, windowScore);
        }
    }).observe({type: 'layout-shift', buffered: true});
    new PerformanceObserver(list => {
        for (const e of list.getEntries()) {
            if (!e.interactionId) continue;
            m.eventCount++; m.interactionMaxMs = Math.max(m.interactionMaxMs || 0, e.duration);
        }
    }).observe({type: 'event', buffered: true, durationThreshold: 16});
})();"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--origin', required=True)
    args = parser.parse_args()
    origin = args.origin.rstrip('/')
    parsed = urlparse(origin)
    if parsed.scheme != 'http' or parsed.hostname != '127.0.0.1' or not parsed.port or parsed.path:
        raise ValueError('Harness-owned disposable loopback origin required')
    evidence = ROOT / '.cache/catalog-performance'
    evidence.mkdir(parents=True, exist_ok=True)
    # Invalidate old results before starting; a failed run must not look current.
    target = evidence / 'report.json'
    target.write_text(json.dumps({'status': 'running'}), encoding='utf-8')
    samples, errors, external = [], [], []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        auth = browser.new_context()
        page = auth.new_page()
        def isolate(route):
            if urlparse(route.request.url).netloc != parsed.netloc:
                external.append('blocked external request')
                route.abort()
            else:
                route.continue_()
        auth.route('**/*', isolate)
        page.goto(origin + '/login/')
        page.locator('#access-email').fill('admin@catalog.example.invalid')
        page.locator('#access-password').fill('Synthetic catalog password 2026!')
        page.locator('#access-login button').click()
        expect(page).to_have_url(origin + '/workspace/')
        cookies = auth.cookies()
        auth.close()
        for run in range(1, 6):
            context = browser.new_context(viewport={'width': 360, 'height': 800},
                                          is_mobile=True, has_touch=True, device_scale_factor=1,
                                          service_workers='block')
            # Routing disables the HTTP cache as well as rejecting external traffic.
            context.route('**/*', isolate)
            context.add_cookies(cookies)
            context.add_init_script(OBSERVER)
            page = context.new_page()
            page.on('pageerror', lambda error: errors.append(str(error)))
            cdp = context.new_cdp_session(page)
            cdp.send('Network.enable')
            cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
            cdp.send('Network.emulateNetworkConditions', {
                'offline': False, 'latency': 150, 'downloadThroughput': 1600000 / 8,
                'uploadThroughput': 750000 / 8})
            cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
            page.goto(origin + '/workspace/', wait_until='networkidle')
            expect(page.locator('#access-entry')).to_have_attribute('aria-busy', 'false')
            expect(page.locator('#workspace-menu-toggle')).to_be_visible()
            page.locator('#workspace-menu-toggle').click()
            expect(page.locator('#content-open')).to_be_visible()
            start = page.evaluate('performance.now()')
            page.locator('#content-open').click()
            expect(page.locator('#content-results')).to_contain_text('Showing 5 places')
            expect(page.locator('#content-management')).to_have_attribute('aria-busy', 'false')
            page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
            ready = page.evaluate('performance.now()') - start
            page.locator('#content-query-places').fill('no-match-performance-lab')
            start = page.evaluate('performance.now()')
            page.locator('#content-query-places').press('Enter')
            expect(page.locator('#content-results')).to_contain_text('Showing 0 places')
            expect(page.locator('#content-management')).to_have_attribute('aria-busy', 'false')
            page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
            search = page.evaluate('performance.now()') - start
            page.locator('#content-clear-places').click()
            expect(page.locator('#content-results')).to_contain_text('Showing 5 places')
            expect(page.locator('#content-management')).to_have_attribute('aria-busy', 'false')
            # Allow Event Timing observer delivery; this is not a readiness milestone.
            page.wait_for_timeout(250)
            metrics = page.evaluate('() => ({...window.__catalogLab, resourceTransferBytes: performance.getEntriesByType("resource").reduce((n,e) => n+e.transferSize,0), navigation: performance.getEntriesByType("navigation")[0].toJSON()})')
            assert metrics['lcpMs'] is not None, 'No LCP observation'
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            metrics['workspaceResponseMs'] = metrics.pop('navigation')['responseEnd']
            metrics.update({'run': run, 'catalogOpenToReadyMs': ready, 'searchToReadyMs': search})
            samples.append(metrics)
            page.screenshot(path=str(evidence / ('catalog-mobile-' + str(run) + '.png')), full_page=True)
            context.close()
        browser_version = browser.version
        browser.close()
    assert not errors, errors
    assert not external, external
    sources = [ROOT / path for path in [
        'src/components/identity/AccessEntry.astro', 'src/components/catalog/ContentManagement.astro',
        'src/ui/catalog/content-management.ts', 'src/ui/catalog/content-editor.ts',
        'src/styles/access-entry.css', 'src/styles/workspace.css', 'src/styles/content-management.css',
        'tests/performance/catalog-workspace.py']]
    sources += sorted((ROOT / '.cache/connected-dist').rglob('*.js'))
    sources += sorted((ROOT / '.cache/connected-dist').rglob('*.css'))
    sources += sorted((ROOT / '.cache/connected-dist').rglob('*.mjs'))
    report = {'status': 'complete', 'recordedAt': datetime.now(timezone.utc).isoformat(),
              'browser': browser_version, 'os': platform.platform(), 'processor': platform.processor(),
              'profile': PROFILE, 'samples': samples,
              'hashes': {str(path.relative_to(ROOT)): hashlib.sha256(path.read_bytes()).hexdigest() for path in sources},
              'limits': ['Disposable five-place catalog; warm server/OS/browser process; fresh contexts, HTTP cache disabled.',
                         'Workspace LCP precedes catalog opening; catalog readiness includes automation transport and API wait.',
                         'CLS is the maximum session window excluding recent-input shifts.',
                         'interactionMaxMs is the maximum observed Event Timing duration, not a field INP percentile; null means no qualifying entries.',
                         'CDP network/CPU emulation is a lab profile, not physical-device or deployed-host acceptance.']}
    target.write_text(json.dumps(report, indent=2), encoding='utf-8')
    print(json.dumps({'status': report['status'], 'profile': PROFILE, 'samples': [{key: value for key, value in sample.items() if key != 'shifts'} for sample in samples]}))


if __name__ == '__main__':
    main()
