"""Browser checks against the production server; loopback only, no external requests."""
import argparse
import json
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', required=True)
origin = parser.parse_args().origin.rstrip('/')
if urlparse(origin).hostname not in ('127.0.0.1', 'localhost'):
    raise ValueError('Loopback origin required')
records = json.loads((Path(__file__).resolve().parents[1] / 'src/data/places.json').read_text(encoding='utf-8'))
errors, external, policy_errors = [], [], []

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    static = browser.new_context(java_script_enabled=False)
    page = static.new_page()
    for locale in ('es', 'en'):
        for place in records:
            response = page.goto(f'{origin}/{locale}/places/{place["id"]}/')
            assert response.status == 200
            expect(page.locator('#detail-place-name')).to_be_visible()
            if place['id'] == 'sample-01':
                expect(page.locator('.detail-photo img')).to_be_visible()
            else:
                expect(page.locator('[data-photo-unavailable]')).to_be_visible()
                assert page.locator('.detail-photo img').count() == 0
    static.close()

    context = browser.new_context(viewport={'width': 390, 'height': 844})
    context.add_init_script("""
      Object.defineProperty(navigator, 'permissions', {value: {query: async () => ({state:'denied'})}});
      Object.defineProperty(navigator, 'geolocation', {value: {
        watchPosition() { throw Error('Unexpected geolocation request'); }, clearWatch() {}
      }});
    """)
    page = context.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda message: policy_errors.append(message.text)
            if message.type == 'error' and 'Content Security Policy' in message.text else None)

    def intercept(route):
        if urlparse(route.request.url).netloc != urlparse(origin).netloc:
            external.append(route.request.url)
            route.abort()
        else:
            route.continue_()

    page.route('**/*', intercept)
    page.goto(origin + '/?tiles=off')
    expect(page.locator('#discovery-controls')).to_be_enabled()
    page.locator('#discover-places').click()
    page.locator('#discovery-all').click()
    page.locator('#category-places button[data-place-id="sample-01"]').click()
    expect(page.locator('#view-place')).to_be_visible()
    page.locator('#view-place').click()
    expect(page.locator('#place-details')).to_be_visible()
    expect(page.locator('#detail-place-name')).to_be_visible()
    page.keyboard.press('Escape')
    expect(page.locator('#place-details')).not_to_be_visible()
    # Failure/retry of the actual static catalog behind the production CSP.
    context.close()
    context = browser.new_context()
    context.add_init_script("Object.defineProperty(navigator,'permissions',{value:{query:async()=>({state:'denied'})}})")
    page = context.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    failed = [True]

    def catalog_failure(route):
        if urlparse(route.request.url).netloc != urlparse(origin).netloc:
            external.append(route.request.url)
            route.abort()
        elif route.request.url.endswith('/catalog.json') and failed[0]:
            route.fulfill(status=503, body='Unavailable')
        else:
            route.continue_()

    page.route('**/*', catalog_failure)
    page.goto(origin + '/?tiles=off')
    expect(page.locator('#retry-catalog')).to_be_visible()
    failed[0] = False
    page.locator('#retry-catalog').click()
    expect(page.locator('#discovery-controls')).to_be_enabled()
    assert not errors, errors
    assert not external, external
    assert not policy_errors, policy_errors
    browser.close()
print('10 no-JavaScript routes; production CSP discovery/modal and catalog recovery passed; zero external requests.')
