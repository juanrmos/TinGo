"""Full-page access with production HTTP/session guards over synthetic stores only."""
import argparse
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from browser_controls import use_english_workspace

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', default='http://127.0.0.1:4358')
origin = parser.parse_args().origin.rstrip('/')
if urlparse(origin).hostname not in ('localhost', '127.0.0.1'):
    raise ValueError('Loopback fixture required')
evidence = Path(__file__).resolve().parents[2] / '.cache/access-ui'
evidence.mkdir(parents=True, exist_ok=True)
temporary = 'Temporary access password'
replacement = 'A new synthetic password 2026'

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    context = browser.new_context(viewport={'width': 1440, 'height': 900}, locale='en-US')
    use_english_workspace(context)
    context.add_init_script('''window.__locationRequests=0;
      Object.defineProperty(navigator, 'geolocation', {value: {
        getCurrentPosition(){window.__locationRequests++;},
        watchPosition(){window.__locationRequests++; return 1;}, clearWatch(){}
      }});''')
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
    def reset():
        context.request.post(origin + '/api/v1/test/reset/')
        context.clear_cookies()
        page.goto(origin + '/login/')
        expect(page.locator('#access-login')).to_be_visible()
        expect(page.locator('#access-entry')).to_have_attribute('aria-busy', 'false')
    def sign_in(email='admin@example.invalid', password=temporary):
        page.locator('#access-email').fill(email)
        page.locator('#access-password').fill(password)
        page.locator('#access-login button[type=submit]').click()
    def workspace():
        expect(page).to_have_url(origin + '/workspace/')
        expect(page.locator('#access-signed-in')).to_be_visible()
        expect(page.locator('#access-entry')).to_have_attribute('aria-busy', 'false')
        expect(page.locator('#discovery-map')).to_have_count(0)
        assert page.evaluate('window.__locationRequests') == 0

    reset()
    denied = context.request.get(origin + '/workspace/', max_redirects=0)
    assert denied.status == 303 and denied.headers['location'] == '/login/'
    assert denied.headers['cache-control'] == 'no-store'
    assert 'account-management' not in denied.text()
    expect(page.locator('dialog[open]')).to_have_count(0)
    expect(page.locator('#account-management')).to_have_count(0)
    expect(page.locator('#discovery-map')).to_have_count(0)
    assert page.locator('#access-entry').bounding_box()['width'] == 1440
    assert page.evaluate('window.__locationRequests') == 0
    page.screenshot(path=str(evidence / 'entry-desktop.png'))
    page.locator('#access-email').focus()
    page.keyboard.press('Tab')
    expect(page.locator('#access-password')).to_be_focused()
    page.keyboard.press('Tab')
    expect(page.locator('#access-login button')).to_be_focused()

    sign_in(password='Incorrect synthetic password')
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_contain_text('email or password is incorrect')
    expect(page.locator('#access-password')).to_have_value('')
    sign_in()
    workspace()
    expect(page.locator('#access-role')).to_have_text('Administrator')
    cookies = {item['name']: item for item in context.cookies()}
    session = cookies['__Host-tingo_session']
    assert session['secure'] and session['httpOnly'] and session['sameSite'] == 'Lax'
    assert '__Host-tingo_session' not in page.evaluate('document.cookie')
    assert page.evaluate('Object.keys(localStorage).filter((key) => key !== "tingo.workspace.locale").length + sessionStorage.length') == 0
    old_session = session['value']
    page.goto(origin + '/login/')
    workspace()
    page.locator('#management-open').click()
    expect(page.locator('#account-management')).to_be_visible()
    assert page.locator('#access-entry').bounding_box()['width'] == 1440
    page.screenshot(path=str(evidence / 'workspace-admin-desktop.png'))
    page.locator('#management-back').click()
    if not page.locator('#access-change-open').is_visible():
        toggle = page.locator('#workspace-menu-toggle')
        if toggle.is_visible() and toggle.get_attribute('aria-expanded') == 'false': toggle.click()
        page.locator('#workspace-settings-open').click()
    page.locator('#access-change-open').click()
    page.locator('#access-current').fill(temporary)
    page.locator('#access-new').fill(replacement)
    page.locator('#access-confirm').fill('Different synthetic password')
    page.locator('#access-change button').click()
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_contain_text('do not match')
    page.locator('#access-confirm').fill(replacement)
    page.locator('#access-change button').click()
    expect(page.locator('#access-signed-in')).to_be_visible()
    new_session = next(item for item in context.cookies() if item['name'] == '__Host-tingo_session')
    assert old_session != new_session['value']
    expect(page.locator('#access-new')).to_have_value('')
    if not page.locator('#access-logout').is_visible(): page.locator('#workspace-menu-toggle').click()
    page.locator('#access-logout').click()
    expect(page).to_have_url(origin + '/login/')
    expect(page.locator('#access-login')).to_be_visible()
    assert not any(item['name'].startswith('__Host-tingo_') for item in context.cookies())

    reset()
    sign_in('temporary@example.invalid')
    expect(page.locator('#access-change')).to_be_visible()
    expect(page.locator('#access-description')).to_contain_text('temporary password')
    assert context.request.get(origin + '/workspace/', max_redirects=0).headers['location'] == '/login/'
    expect(page.locator('#account-management')).to_have_count(0)
    expect(page.locator('#access-change-cancel')).to_be_hidden()
    page.screenshot(path=str(evidence / 'required-password-desktop.png'))
    page.locator('#access-current').fill(temporary)
    page.locator('#access-new').fill(replacement)
    page.locator('#access-confirm').fill(replacement)
    page.locator('#access-change button').click()
    workspace()

    for role, label in [('operator', 'Operator'), ('owner', 'Business owner')]:
        reset()
        sign_in(role + '@example.invalid')
        workspace()
        expect(page.locator('#access-role')).to_have_text(label)
        expect(page.locator('#account-management')).to_have_count(0)
        if role == 'owner':
            expect(page.locator('#ownership-management')).to_have_count(0)
        else:
            expect(page.locator('#ownership-open')).to_be_visible()
        forbidden = page.evaluate("async () => (await fetch('/api/v1/admin/accounts/11111111-1111-4111-8111-111111111111/')).status")
        assert forbidden == 403, forbidden
        for width in (320, 360):
            page.set_viewport_size({'width': width, 'height': 800})
            assert page.locator('body').evaluate('(node)=>node.scrollWidth <= window.innerWidth')
        page.screenshot(path=str(evidence / ('workspace-' + role + '-mobile.png')))
        context.request.post(origin + '/api/v1/test/expire/')
        page.reload()
        expect(page).to_have_url(origin + '/login/')
        expect(page.locator('#access-login')).to_be_visible()

    reset()
    page.route('**/api/v1/auth/session/', lambda route: route.fulfill(status=503, json={'error': {'code': 'temporarily_unavailable'}}))
    page.reload()
    expect(page.locator('#access-retry')).to_be_visible()
    page.unroute('**/api/v1/auth/session/')
    page.locator('#access-retry').click()
    expect(page.locator('#access-login')).to_be_visible()
    for code, status in [('csrf_failed', 403), ('rate_limited', 429)]:
        def fail_login(route):
            route.fulfill(status=status, json={'error': {'code': code}})
        page.route('**/api/v1/auth/login/', fail_login)
        sign_in()
        expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).not_to_have_count(0)
        expect(page.locator('#access-login')).to_be_visible()
        page.unroute('**/api/v1/auth/login/')
    page.route('**/api/v1/auth/csrf/', lambda route: route.abort())
    sign_in()
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_contain_text('temporarily unavailable')
    page.unroute('**/api/v1/auth/csrf/')
    page.screenshot(path=str(evidence / 'entry-mobile.png'))
    assert page.locator('#access-contact').get_attribute('href').startswith('mailto:')
    page.goto(origin + '/?tiles=off')
    expect(page.locator('#access-entry')).to_have_count(0)
    expect(page.locator('#account-management')).to_have_count(0)
    expect(page.locator('#discovery-map')).to_have_attribute('data-marker-count', '5')
    page.locator('#map-options > summary').click()
    page.locator('#open-account').click()
    expect(page).to_have_url(origin + '/login/')
    page.goto(origin + '/?tiles=off&place=missing-synthetic-place')
    expect(page.locator('#catalog-status')).to_contain_text('unavailable')
    expect(page.locator('#access-entry')).to_have_count(0)
    assert page.evaluate('window.__locationRequests') == 0
    assert not errors, errors
    assert not external, external
    context.close()
    browser.close()
    print('Access pages passed: public discovery, full-page login/workspace, passive server guards, all roles, restricted/expired sessions, native cookies, rotation/logout, endpoint denial, recovery and mobile keyboard/reflow. No page errors or external requests.')
