"""Assigned-business owner journey; run only against the disposable test server."""
import argparse
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from browser_controls import use_english_workspace

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', required=True)
origin = parser.parse_args().origin.rstrip('/')
if urlparse(origin).hostname != '127.0.0.1':
    raise ValueError('Disposable loopback server required')
evidence = Path(__file__).resolve().parents[2] / '.cache/content-workspace-integration'
evidence.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    context = browser.new_context(viewport={'width': 1440, 'height': 1000})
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
    def login(email):
        page.goto(origin + '/login/')
        page.locator('#access-email').fill(email + '@catalog.example.invalid')
        page.locator('#access-password').fill('Synthetic catalog password 2026!')
        page.locator('#access-login button').click()
        expect(page).to_have_url(origin + '/workspace/')
    def wait():
        expect(page.locator('#owner-businesses')).to_have_attribute('aria-busy', 'false')
        expect(page.locator('#owner-business-refresh')).to_be_enabled()
    def logout():
        if not page.locator('#access-logout').is_visible(): page.locator('#workspace-menu-toggle').click()
        page.locator('#access-logout').click()
        expect(page).to_have_url(origin + '/login/')

    login('business_owner')
    wait()
    expect(page.locator('#owner-business-list > li')).to_have_count(20)
    expect(page.locator('#management-open, #content-open, #ownership-open')).to_have_count(0)
    expect(page.locator('#owner-business-status')).to_contain_text('More businesses')
    page.screenshot(path=str(evidence / 'owner-businesses-desktop.png'), full_page=True)
    page.locator('#owner-business-next').click()
    wait()
    expect(page.locator('#owner-business-list > li')).to_have_count(2)
    expect(page.locator('#owner-business-next')).to_be_hidden()
    page.locator('#owner-business-refresh').click()
    wait()
    if page.locator('#owner-business-list a[href="/es/places/hotel-shushupe/"]').count() == 0:
        page.locator('#owner-business-next').click()
        wait()
    spanish = page.locator('#owner-business-list a[href="/es/places/hotel-shushupe/"]')
    expect(spanish).to_have_accessible_name('View in Spanish: Shushupe Hotel')
    expect(page.locator('#owner-business-list a[href="/en/places/hotel-shushupe/"]')).to_be_visible()
    spanish.click()
    expect(page).to_have_url(origin + '/es/places/hotel-shushupe/')
    expect(page.locator('#detail-place-name')).to_contain_text('Shushupe')
    page.goto(origin + '/workspace/')
    wait()
    for width in [320, 360]:
        page.set_viewport_size({'width': width, 'height': 850})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'Horizontal overflow'
        expect(page.locator('#owner-business-refresh')).to_be_visible()
        page.screenshot(path=str(evidence / f'owner-businesses-{width}.png'), full_page=True)
    # Transient failure clears displayed assignments; the same button retries.
    def unavailable(route):
        route.fulfill(status=503, content_type='application/json', body='{"error":{"code":"temporarily_unavailable"}}')
    page.route('**/api/v1/owner/businesses/**', unavailable)
    page.locator('#owner-business-refresh').click()
    wait()
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_contain_text('could not be loaded')
    expect(page.locator('#owner-business-list > li')).to_have_count(0)
    page.unroute('**/api/v1/owner/businesses/**', unavailable)
    page.locator('#owner-business-refresh').click()
    wait()
    expect(page.locator('#owner-business-list > li')).to_have_count(20)
    # A session restoration finishing in a hidden tab must not repopulate the list.
    with page.expect_response('**/api/v1/auth/session/'):
        page.evaluate("""() => {
            Object.defineProperty(document, 'hidden', {configurable: true, value: true});
            document.dispatchEvent(new Event('visibilitychange'));
            window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true}));
        }""")
    expect(page.locator('#access-entry')).to_have_attribute('aria-busy', 'false')
    expect(page.locator('#owner-businesses')).to_be_hidden()
    expect(page.locator('#owner-business-list > li')).to_have_count(0)
    page.evaluate("() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }")
    wait()
    expect(page.locator('#owner-business-list > li')).to_have_count(20)
    pending = []
    page.route('**/api/v1/owner/businesses/**', lambda route: pending.append(route))
    page.locator('#owner-business-refresh').click()
    expect(page.locator('#owner-businesses')).to_have_attribute('aria-busy', 'true')
    if not page.locator('#access-change-open').is_visible():
        toggle = page.locator('#workspace-menu-toggle')
        if toggle.is_visible() and toggle.get_attribute('aria-expanded') == 'false': toggle.click()
        page.locator('#workspace-settings-open').click()
    page.locator('#access-change-open').click()
    expect(page.locator('#owner-businesses')).to_be_hidden()
    expect(page.locator('#owner-business-list > li')).to_have_count(0)
    assert len(pending) == 1
    pending[0].fulfill(status=200, content_type='application/json', body='{"items":[{"id":"stale","name":"Stale private business","places":[],"placesTruncated":false}],"nextCursor":null}')
    page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
    expect(page.locator('#owner-business-list > li')).to_have_count(0)
    page.unroute('**/api/v1/owner/businesses/**')
    page.locator('#access-change-cancel').click()
    wait()
    logout()
    login('other-owner')
    wait()
    expect(page.locator('#owner-business-status')).to_have_text('You have no assigned businesses yet.')
    expect(page.locator('#owner-business-list > li')).to_have_count(0)
    logout()
    login('operator')
    expect(page.locator('#owner-businesses')).to_have_count(0)
    assert page.evaluate("async () => (await fetch('/api/v1/owner/businesses/')).status") == 403
    logout()
    assert page.evaluate("async () => (await fetch('/api/v1/owner/businesses/')).status") == 401
    assert not errors, errors
    assert not external, external
    browser.close()
print('Owner browser checks passed: 22 assignments, pagination, public Spanish/English links, empty account, retry, password privacy, role boundaries and 320/360/1440px layouts; no external requests or page errors.')
