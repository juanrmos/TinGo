"""Access UI with native browser cookies and production auth HTTP over synthetic stores.

Run against the isolated access-site fixture; never point this at a live account service.
"""
import argparse
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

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
    errors, external = [], []
    context = browser.new_context(viewport={'width': 1440, 'height': 900})
    context.add_init_script('''window.__locationRequests=0; window.__locationClears=0;
      Object.defineProperty(navigator, 'geolocation', {value: {
        getCurrentPosition(){window.__locationRequests++;},
        watchPosition(){window.__locationRequests++; return 1;}, clearWatch(){window.__locationClears++;}
      }});''')
    page = context.new_page()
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
        page.goto(origin + '/?tiles=off')
        expect(page.locator('#access-login')).to_be_visible()
        expect(page.locator('#access-entry')).to_have_attribute('aria-busy', 'false')

    def sign_in(email='admin@example.invalid', password=temporary):
        page.locator('#access-email').fill(email)
        page.locator('#access-password').fill(password)
        page.locator('#access-login button[type=submit]').click()
        expect(page.locator('#access-entry')).to_have_attribute('aria-busy', 'false')

    reset()
    expect(page.locator('#access-entry')).to_be_visible()
    assert page.evaluate('window.__locationRequests') == 0
    assert page.locator('#access-entry').evaluate('(dialog)=>dialog.matches(":modal")')
    # Tab traversal stays inside the native modal.
    for _ in range(14):
        page.keyboard.press('Tab')
        assert page.evaluate('document.activeElement===document.body || document.querySelector("#access-entry").contains(document.activeElement)')
    page.screenshot(path=str(evidence / 'entry-desktop.png'))

    sign_in(password='Incorrect synthetic password')
    expect(page.locator('#access-error')).to_contain_text('email or password is incorrect')
    expect(page.locator('#access-password')).to_have_value('')
    sign_in()
    expect(page.locator('#access-signed-in')).to_be_visible()
    expect(page.locator('#access-role')).to_have_text('Administrator')
    cookies = {item['name']: item for item in context.cookies()}
    session = cookies['__Host-tingo_session']
    assert session['secure'] and session['httpOnly'] and session['sameSite'] == 'Lax'
    assert '__Host-tingo_session' not in page.evaluate('document.cookie')
    assert page.evaluate('localStorage.length') == 0
    assert page.evaluate('sessionStorage.length') == 0
    old_session = session['value']
    page.reload()
    expect(page.locator('#access-signed-in')).to_be_visible()

    page.locator('#access-change-open').click()
    page.locator('#access-current').fill(temporary)
    page.locator('#access-new').fill(replacement)
    page.locator('#access-confirm').fill('Different synthetic password')
    page.locator('#access-change button').click()
    expect(page.locator('#access-error')).to_contain_text('do not match')
    page.locator('#access-confirm').fill(replacement)
    page.locator('#access-change button').click()
    expect(page.locator('#access-signed-in')).to_be_visible()
    new_session = next(item for item in context.cookies() if item['name'] == '__Host-tingo_session')
    assert old_session != new_session['value']
    expect(page.locator('#access-new')).to_have_value('')
    page.locator('#access-logout').click()
    expect(page.locator('#access-login')).to_be_visible()
    assert not any(item['name'].startswith('__Host-tingo_') for item in context.cookies())

    reset()
    sign_in('temporary@example.invalid')
    expect(page.locator('#access-change')).to_be_visible()
    expect(page.locator('#access-description')).to_contain_text('temporary password')
    expect(page.locator('#access-signed-in')).to_be_hidden()
    expect(page.locator('#access-change-cancel')).to_be_hidden()
    page.screenshot(path=str(evidence / 'required-password-desktop.png'))
    page.locator('#access-current').fill(temporary)
    page.locator('#access-new').fill(replacement)
    page.locator('#access-confirm').fill(replacement)
    page.locator('#access-change button').click()
    expect(page.locator('#access-signed-in')).to_be_visible()
    expect(page.locator('#access-status')).to_contain_text('password was changed')
    reset()
    sign_in('temporary@example.invalid')
    expect(page.locator('#access-change')).to_be_visible()
    context.request.post(origin + '/api/v1/test/expire/')
    page.locator('#access-current').fill(temporary)
    page.locator('#access-new').fill(replacement)
    page.locator('#access-confirm').fill(replacement)
    page.locator('#access-change button').click()
    expect(page.locator('#access-login')).to_be_visible()
    expect(page.locator('#access-error')).to_contain_text('session has expired')

    for role, label in [('operator', 'Operator'), ('owner', 'Business owner')]:
        reset()
        sign_in(role + '@example.invalid')
        expect(page.locator('#access-role')).to_have_text(label)

    reset()
    # Recoverable service failures must not trap anonymous visitors.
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
        expect(page.locator('#access-error')).not_to_be_empty()
        expect(page.locator('#access-login')).to_be_visible()
        page.unroute('**/api/v1/auth/login/')
    page.route('**/api/v1/auth/csrf/', lambda route: route.abort())
    sign_in()
    expect(page.locator('#access-error')).to_contain_text('temporarily unavailable')
    page.unroute('**/api/v1/auth/csrf/')

    page.set_viewport_size({'width': 360, 'height': 800})
    page.screenshot(path=str(evidence / 'entry-mobile.png'))
    assert page.locator('#access-entry').evaluate('(node)=>node.scrollWidth <= node.clientWidth')
    page.locator('#access-explore').click()
    expect(page.locator('#access-entry')).to_be_hidden()
    assert page.evaluate('window.__locationRequests') == 0
    page.locator('#locate-me').click()
    page.wait_for_function('window.__locationRequests > 0')
    page.locator('#map-options > summary').click()
    page.locator('#open-account').click()
    expect(page.locator('#access-entry')).to_be_visible()
    assert page.evaluate('window.__locationClears') > 0
    page.keyboard.press('Escape')
    expect(page.locator('#access-entry')).to_be_hidden()
    # A shared-place query bypasses welcome and does not ask for location.
    page.goto(origin + '/?tiles=off&place=missing-synthetic-place')
    expect(page.locator('#catalog-status')).to_contain_text('unavailable')
    expect(page.locator('#access-entry')).to_be_hidden()
    assert page.evaluate('window.__locationRequests') == 0
    page.goto(origin + '/?tiles=off&public-only')
    expect(page.locator('#access-entry')).to_have_count(0)
    assert not errors, errors
    assert not external, external
    context.close()
    browser.close()
    print('Access UI passed: native Secure/HttpOnly cookies, login, roles, rotation, logout, session expiry, error recovery, modal keyboard, mobile and public bypass. No page errors or external requests.')
