"""Exercise native secure cookies through an owned loopback TLS proxy fixture."""
import argparse
import json
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from browser_controls import use_english_workspace

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', required=True)
origin = parser.parse_args().origin.rstrip('/')
if urlparse(origin).scheme != 'https' or urlparse(origin).hostname != '127.0.0.1':
    raise ValueError('Owned HTTPS loopback fixture required.')
evidence = Path(__file__).resolve().parents[2] / '.cache/ingress-review'
evidence.mkdir(parents=True, exist_ok=True)
# Some Windows Chromium subprocesses write debug.log in their working directory.
os.chdir(evidence)

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True)
    # Trust is scoped to this context's one-day synthetic certificate. No OS trust change.
    context = browser.new_context(ignore_https_errors=True)
    use_english_workspace(context)
    page = context.new_page()
    external, errors = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))

    def intercept(route):
        if urlparse(route.request.url).netloc != urlparse(origin).netloc:
            external.append(route.request.url)
            route.abort()
        else:
            route.continue_()

    context.route('**/*', intercept)
    response = page.goto(origin + '/login/')
    assert response.status == 200
    page.wait_for_load_state('networkidle')
    assert page.evaluate('window.isSecureContext')
    result = page.evaluate("""async () => {
      const csrf = await fetch('/api/v1/auth/csrf/');
      const token = (await csrf.json()).csrfToken;
      const session = await fetch('/api/v1/auth/session/');
      const logout = await fetch('/api/v1/auth/logout/', {method: 'POST',
        headers: {'Content-Type': 'application/json', 'X-CSRF-Token': token}, body: '{}'});
      return {csrf: csrf.status, session: session.status, logout: logout.status,
        cache: csrf.headers.get('cache-control'), tokenVisibleInDocumentCookie: document.cookie.includes('tingo_csrf')};
    }""")
    assert result == {'csrf': 200, 'session': 401, 'logout': 204, 'cache': 'no-store',
                      'tokenVisibleInDocumentCookie': False}, result
    # Rebootstrap after logout to inspect the actual native cookie attributes.
    assert page.evaluate("fetch('/api/v1/auth/csrf/').then(response => response.status)") == 200
    cookie = next(item for item in context.cookies() if item['name'] == '__Host-tingo_csrf')
    assert cookie['secure'] and cookie['httpOnly'] and cookie['path'] == '/' and cookie['sameSite'] == 'Lax'
    assert cookie['domain'] == '127.0.0.1'
    denied = context.request.post(origin + '/api/v1/auth/logout/', data='{}', headers={
        'Origin': 'https://foreign.example', 'Content-Type': 'application/json'})
    assert denied.status == 403
    assert denied.headers['cache-control'] == 'no-store'
    manifest = context.request.get(origin + '/manifest.webmanifest')
    assert manifest.status == 200 and manifest.json()['display'] == 'standalone'
    assert 'application/manifest+json' in manifest.headers['content-type']
    for icon in manifest.json()['icons']:
        assert context.request.get(origin + icon['src']).status == 200
    authenticated = False
    if os.environ.get('TINGO_TEST_LOGIN_EMAIL'):
        email = os.environ['TINGO_TEST_LOGIN_EMAIL']
        assert email.endswith('@connected.example.invalid'), 'Only the disposable connected-container account is supported.'
        page.locator('#access-email').fill(email)
        page.locator('#access-password').fill(os.environ['TINGO_TEST_LOGIN_PASSWORD'])
        page.locator('#access-login button[type="submit"]').click()
        page.wait_for_url(origin + '/workspace/')
        expect(page.locator('#access-role')).to_have_text('Administrator')
        session_cookie = next(item for item in context.cookies() if item['name'] == '__Host-tingo_session')
        assert session_cookie['secure'] and session_cookie['httpOnly'] and session_cookie['domain'] == '127.0.0.1'
        page.reload()
        expect(page.locator('#management-open')).to_be_visible()
        session = context.request.get(origin + '/api/v1/auth/session/')
        assert session.status == 200 and session.json()['account']['role'] == 'administrator'
        if not page.locator('#access-logout').is_visible(): page.locator('#workspace-menu-toggle').click()
        page.locator('#access-logout').click()
        page.wait_for_url(origin + '/login/')
        assert not any(item['name'] == '__Host-tingo_session' for item in context.cookies())
        authenticated = True
    assert not external and not errors, (external, errors)
    (evidence / 'browser-report.json').write_text(json.dumps({
        'browser': browser.version, 'origin': origin, 'statuses': result,
        'secureCookieAccepted': True, 'crossOriginStatus': denied.status,
        'authenticatedDatabaseLogin': authenticated,
        'externalRequests': external, 'pageErrors': errors,
        'certificate': 'one-day synthetic loopback certificate; context-local validation bypass only',
        'limits': 'Only disposable synthetic accounts/data when enabled; no native installation or deployed ingress.'
    }, indent=2), encoding='utf-8')
    browser.close()
    print('Local HTTPS proxy: native secure cookies, same-origin logout, cross-origin denial and PWA assets pass.')
    if authenticated:
        print('Connected container: synthetic PostgreSQL administrator login, native session cookie, SSR reload and logout pass.')
