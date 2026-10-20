"""Production-host/CSP regression with local app forwarding and synthetic tiles; no live provider traffic."""
import argparse
import base64
import re
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from browser_controls import settings

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', required=True)
origin = parser.parse_args().origin.rstrip('/')
if urlparse(origin).hostname not in ('127.0.0.1', 'localhost'):
    raise ValueError('Loopback production server required')
staging = 'https://tingo-staging.zentrycorp.dev'
pixel = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=')

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    for width in (390, 1440):
        context = browser.new_context(viewport={'width': width, 'height': 900}, locale='en-US')
        context.add_init_script('''
          window.__geoCalls=0;
          Object.defineProperty(navigator,'permissions',{value:{query:async()=>({state:'prompt'})}});
          Object.defineProperty(navigator,'geolocation',{value:{
            watchPosition(success){window.__geoCalls++;window.__fix=()=>success({coords:{latitude:-9.29532,longitude:-75.99574,accuracy:10},timestamp:Date.now()});return 1;},
            clearWatch(){}
          }});
        ''')
        page = context.new_page()
        errors, violations, unexpected, requests = [], [], [], []
        failing = [False]
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('console', lambda message: violations.append(message.text)
                if message.type == 'error' and 'Content Security Policy' in message.text else None)

        def intercept(route):
            request = route.request
            parsed = urlparse(request.url)
            if parsed.netloc == urlparse(staging).netloc:
                # The browser sees the staging origin; every application byte comes from local Nginx.
                response = route.fetch(url=origin + parsed.path + ('?' + parsed.query if parsed.query else ''))
                route.fulfill(response=response)
            elif parsed.netloc == urlparse(origin).netloc:
                route.continue_()
            elif parsed.netloc == 'tile.openstreetmap.org':
                assert parsed.scheme == 'https' and re.fullmatch(r'/\d+/\d+/\d+\.png', parsed.path)
                assert request.resource_type == 'image' and not parsed.query
                headers = request.all_headers()
                assert headers.get('referer') == staging + '/', headers
                assert headers.get('user-agent')
                assert 'no-cache' not in headers.get('cache-control', '')
                requests.append(request.url)
                if failing[0]:
                    route.fulfill(status=503, body='Test-only unavailable')
                else:
                    route.fulfill(content_type='image/png', body=pixel,
                                  headers={'Cache-Control': 'public, max-age=604800'})
            else:
                unexpected.append(request.url)
                route.abort()

        page.route('**/*', intercept)
        page.goto(staging + '/')
        page.wait_for_load_state('networkidle')
        expect(page.locator('#discovery-map')).to_have_attribute('data-tile-mode', 'ready')
        assert requests
        assert page.locator('.leaflet-tile-loaded').count() > 0
        attribution = page.locator('.map-attribution a')
        expect(attribution).to_be_visible()
        expect(attribution).to_have_attribute('href', 'https://www.openstreetmap.org/copyright')
        box = attribution.bounding_box()
        assert box['x'] >= 0 and box['y'] + box['height'] <= 900
        page.wait_for_function('window.__geoCalls === 1')
        page.evaluate('window.__fix()')
        expect(page.locator('.user-location-dot')).to_be_visible()
        settings(page).locator('#all-places').click()
        page.locator('[data-map-category="hotels"]').click()
        expect(page.locator('[data-map-category="hotels"]')).to_have_attribute('aria-pressed', 'true')
        expect(page.locator('.place-marker')).to_have_count(2)
        page.locator('[data-map-category=""]').click()
        expect(page.locator('.place-marker')).to_have_count(5)
        settings(page).locator('#radius-km').fill('1')
        page.locator('#radius-form button').click()
        expect(page.locator('#radius-error')).to_have_text('')
        settings(page).locator('#all-places').click()
        page.locator('#discover-places').click()
        page.locator('#discovery-all').click()
        page.locator('#category-places button[data-place-id="sample-01"]').click()
        expect(page.locator('#place-card')).to_be_visible()
        assert urlparse(page.locator('#get-directions').get_attribute('href')).netloc == 'www.google.com'
        page.locator('#view-place').click()
        expect(page.locator('#place-details')).to_be_visible()
        page.keyboard.press('Escape')
        expect(page.locator('#place-details')).not_to_be_visible()
        page.locator('.leaflet-control-zoom-in').click()
        expect(page.locator('#discovery-map')).to_have_attribute('data-tile-mode', 'ready')

        failing[0] = True
        page.reload()
        expect(page.locator('#retry-tiles')).to_be_visible()
        expect(page.locator('#discover-places')).to_be_enabled()
        failing[0] = False
        page.locator('#retry-tiles').click()
        expect(page.locator('#discovery-map')).to_have_attribute('data-tile-mode', 'ready')
        before = len(requests)
        page.goto(staging + '/?tiles=off')
        page.wait_for_load_state('networkidle')
        expect(page.locator('#discovery-map')).to_have_attribute('data-tile-mode', 'disabled')
        assert len(requests) == before
        page.goto(origin + '/')
        page.wait_for_load_state('networkidle')
        expect(page.locator('#discovery-map')).to_have_attribute('data-tile-mode', 'disabled')
        assert len(requests) == before
        assert not errors, errors
        assert not violations, violations
        assert not unexpected, unexpected
        context.close()
    # The tile host is allowed for images only, and unrelated image hosts stay blocked.
    context = browser.new_context()
    page = context.new_page()
    page.add_init_script("Object.defineProperty(navigator,'permissions',{value:{query:async()=>({state:'denied'})}})")
    page.goto(origin + '/?tiles=off')
    escaped = []
    def block_probe(route):
        escaped.append(route.request.url)
        route.abort()
    page.route('https://**/*', block_probe)
    blocked = page.evaluate('''async () => {
      const blocked=[];
      document.addEventListener('securitypolicyviolation', event=>blocked.push(event.effectiveDirective));
      const image=new Image(); image.src='https://unapproved.example/blocked.png';
      await fetch('https://tile.openstreetmap.org/0/0/0.png').catch(()=>{});
      await new Promise(resolve=>setTimeout(resolve,100));
      return blocked;
    }''')
    assert 'img-src' in blocked and 'connect-src' in blocked, blocked
    assert not escaped, escaped
    context.close()
    browser.close()
print('Production staging host: mobile/desktop tiles, Referer, attribution, GPS, filters, radius, details, directions, zoom, tile retry and tiles=off passed; zero live provider requests.')
