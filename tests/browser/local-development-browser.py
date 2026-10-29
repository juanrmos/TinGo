"""Verify connected login, seeded discovery and empty-catalog map recovery locally."""
import argparse
import re
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from browser_controls import use_english_workspace

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', default='http://127.0.0.1:4360')
parser.add_argument('--skip-login', action='store_true', help='Use after choosing a private password; discovery checks still run.')
args = parser.parse_args()
origin = args.origin.rstrip('/')
if urlparse(origin).hostname not in ('127.0.0.1', 'localhost'):
    raise ValueError('Loopback only')
root = Path(__file__).resolve().parents[2]
if not args.skip_login:
    access = (root / '.cache/local-development/default/administrator.txt').read_text(encoding='utf-8')
    email = re.search(r'^Email: (.+)$', access, re.M).group(1)
    secret_match = re.search(r'^Initial temporary password: (.+)$', access, re.M)
    if not secret_match:
        raise ValueError('Use --skip-login after choosing a private password. No account will be reset.')
    secret = secret_match.group(1)
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    context = browser.new_context(viewport={'width': 1440, 'height': 900})
    use_english_workspace(context)
    page = context.new_page()
    errors, external = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    def isolate(route):
        if urlparse(route.request.url).netloc != urlparse(origin).netloc:
            external.append(route.request.url)
            route.abort()
        else:
            route.continue_()
    page.route('**/*', isolate)
    response = page.goto(origin + '/?tiles=off&lang=en')
    assert response.status == 200
    expect(page.locator('#access-entry')).to_have_count(0)
    page.goto(origin + '/login/')
    expect(page.locator('#access-login')).to_be_visible()
    if not args.skip_login:
        page.locator('#access-email').fill(email)
        page.locator('#access-password').fill(secret)
        page.locator('#access-login button').click()
        expect(page.locator('#access-change')).to_be_visible()
        expect(page.locator('#access-description')).to_contain_text('temporary password')
        expect(page.locator('#management-open')).to_be_hidden()
        session = next((cookie for cookie in context.cookies() if cookie['name'] == '__Host-tingo_session'), None)
        assert session and session['secure'] and session['httpOnly']
        if not page.locator('#access-logout').is_visible(): page.locator('#workspace-menu-toggle').click()
        page.locator('#access-logout').click()
        expect(page.locator('#access-login')).to_be_visible()
    assert page.locator('#access-contact').get_attribute('href').startswith('mailto:')
    page.goto(origin + '/?tiles=off&lang=en')
    expect(page.locator('#access-entry')).to_have_count(0)
    expect(page.locator('#discovery-map')).to_have_attribute('data-marker-count', '5')
    expect(page.locator('#discovery-map .leaflet-map-pane')).to_have_count(1)
    expect(page.locator('#catalog-status')).to_have_text('')
    expect(page.locator('#retry-catalog')).to_be_hidden()
    catalog = page.request.get(origin + '/api/v1/public/catalog/').json()
    ids = {'sample-01', 'sample-02', 'sample-03', 'hotel-shushupe', 'hotel-villa-rosa'}
    assert {place['id'] for place in catalog['places']} == ids
    page.locator('.places-list summary').click()
    page.locator('#place-list [data-place-id="hotel-villa-rosa"]').click()
    page.locator('#view-place').click()
    expect(page.locator('#place-details:modal')).to_be_visible()
    expect(page.locator('#detail-place-name')).to_have_text('Grand Hotel Villa Rosa')
    assert 'null' not in page.locator('#detail-directions').get_attribute('href')
    expect(page.locator('#place-details img')).to_have_js_property('naturalWidth', 960)
    page.locator('[data-close-details]').click()
    for locale in ('es', 'en'):
        for place_id in ids:
            response = page.request.get(f'{origin}/{locale}/places/{place_id}/')
            assert response.status == 200
            assert f'data-place-id="{place_id}"' in response.text()
    # Simulate a valid empty database response; the basemap must still initialize.
    page.route('**/api/v1/public/catalog/', lambda route: route.fulfill(json={'revision': '0', 'categories': [], 'places': []}))
    page.goto(origin + '/?tiles=off&lang=en')
    expect(page.locator('#access-login')).to_have_count(0)
    expect(page.locator('#catalog-status')).to_have_text('No places are available yet.')
    expect(page.locator('#discovery-map')).to_have_attribute('data-marker-count', '0')
    expect(page.locator('#discovery-map .leaflet-map-pane')).to_have_count(1)
    expect(page.locator('#retry-catalog')).to_be_hidden()
    expect(page.locator('#discover-places')).to_be_enabled()
    page.locator('#map-options > summary').click()
    page.locator('#language-select').select_option('es')
    expect(page.locator('#catalog-status')).not_to_have_text('No places are available yet.')
    assert not errors, errors
    assert not external, external
    context.close()
    browser.close()
    print('Local development passed: login entry, five connected markers, modal/media/directions, ten localized public pages and empty-catalog map recovery. Bootstrap authentication/cookies checked unless --skip-login. No password changes, page errors or external requests.')
