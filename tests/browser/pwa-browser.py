"""Verify public installation metadata without installation or external traffic."""
import argparse
import json
import atexit
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', default='http://127.0.0.1:4349')
parser.add_argument('--directory', help='Serve a static build on an ephemeral loopback port.')
args = parser.parse_args()
origin = args.origin.rstrip('/')
if args.directory:
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=args.directory))
    Thread(target=server.serve_forever, daemon=True).start()
    atexit.register(server.server_close)
    atexit.register(server.shutdown)
    origin = f'http://127.0.0.1:{server.server_port}'
if urlparse(origin).hostname not in ('localhost', '127.0.0.1'):
    raise ValueError('Loopback server required.')
evidence = Path(__file__).resolve().parents[2] / '.cache/pwa-review'
evidence.mkdir(parents=True, exist_ok=True)

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True)
    context = browser.new_context(viewport={'width': 360, 'height': 800})
    context.grant_permissions([])
    context.add_init_script("""Object.defineProperty(navigator, 'geolocation', {value: {
      watchPosition() { return 1; }, clearWatch() {}, getCurrentPosition() {}
    }});""")
    external, errors = [], []

    def intercept(route):
        if urlparse(route.request.url).netloc != urlparse(origin).netloc:
            external.append(route.request.url)
            route.abort()
        else:
            route.continue_()

    context.route('**/*', intercept)
    page = context.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    client = context.new_cdp_session(page)
    results = []
    for route in ['/', '/es/places/sample-01/', '/en/places/sample-01/']:
        response = page.goto(origin + route + '?tiles=off')
        assert response.status == 200
        page.wait_for_load_state('networkidle')
        assert page.locator('link[rel="manifest"]').get_attribute('href') == '/manifest.webmanifest'
        result = client.send('Page.getAppManifest')
        assert not result['errors'], result['errors']
        manifest = json.loads(result['data'])
        assert manifest['start_url'] == '/' and manifest['scope'] == '/'
        assert manifest['display'] == 'standalone'
        for icon in manifest['icons']:
            asset = page.request.get(origin + icon['src'])
            assert asset.status == 200 and 'image/png' in asset.headers['content-type']
        touch = page.locator('link[rel="apple-touch-icon"]').get_attribute('href')
        assert page.request.get(origin + touch).status == 200
        assert page.evaluate('navigator.serviceWorker.getRegistrations().then(items => items.length)') == 0
        assert page.evaluate('caches.keys()') == []
        results.append({'route': route, 'manifestErrors': result['errors'],
                        'installabilityErrors': client.send('Page.getInstallabilityErrors')['installabilityErrors']})
    page.goto(origin + '/?tiles=off')
    page.wait_for_load_state('networkidle')
    page.screenshot(path=str(evidence / 'public-mobile.png'))
    assert not external, external
    assert not errors, errors
    (evidence / 'report.json').write_text(json.dumps({
        'origin': origin, 'browser': browser.version,
        'routes': results, 'externalRequests': external, 'pageErrors': errors,
        'installation': 'not performed; requires native-device acceptance'
    }, indent=2), encoding='utf-8')
    browser.close()
    print('PWA metadata: three public routes, icons, mobile rendering and no caches pass.')
