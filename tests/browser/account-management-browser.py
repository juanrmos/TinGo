"""Administrator account journeys on the isolated loopback access fixture."""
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
evidence = Path(__file__).resolve().parents[2] / '.cache/account-management-ui'
evidence.mkdir(parents=True, exist_ok=True)
password = 'Temporary access password'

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
    context.request.post(origin + '/api/v1/test/reset/')
    page.goto(origin + '/login/')

    def login(target, email, supplied):
        expect(target.locator('#access-login')).to_be_visible()
        target.locator('#access-email').fill(email)
        target.locator('#access-password').fill(supplied)
        target.locator('#access-login button').click()
        expect(target.locator('#access-entry')).to_have_attribute('aria-busy', 'false')
        target.wait_for_function("() => ['access-signed-in','access-change'].some(id => { const node=document.getElementById(id); return node && !node.hidden; })")
        if target.locator('#access-signed-in').is_visible():
            expect(target).to_have_url(origin + '/workspace/')

    def unlock(supplied=password):
        page.locator('#management-password').fill(supplied)
        page.locator('#management-reauth button').click()
        expect(page.locator('#account-management')).to_have_attribute('aria-busy', 'false')

    def confirm_dialog():
        expect(page.locator('#workspace-confirm')).to_be_visible()
        page.locator('#workspace-confirm [data-confirm-confirm]').click()

    def open_account(email):
        page.locator('#management-search-results button', has_text=email).click()

    def save_access(role, status, session_expires=False):
        page.locator('#management-role').select_option(role)
        page.locator('#management-account-status').select_option(status)
        page.locator('#management-access button').click()
        confirm_dialog()
        if session_expires:
            expect(page).to_have_url(origin + '/login/')
        else:
            expect(page.locator('#account-management')).to_have_attribute('aria-busy', 'false')

    login(page, 'admin@example.invalid', password)
    if not page.locator('#management-open').is_visible():
        page.locator('#workspace-menu-toggle').click()
    page.locator('#management-open').click()
    unlock('Incorrect synthetic password')
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_contain_text('password is incorrect')
    expect(page.locator('#management-password')).to_have_value('')
    unlock()
    expect(page.locator('#management-tools')).to_be_visible()
    # The account list is shown right after unlocking; there is no search by id and one primary action.
    expect(page.locator('#management-search-feedback')).to_be_visible()
    expect(page.locator('#management-lookup')).to_have_count(0)
    page.locator('#management-create-open').click()
    expect(page.locator('#management-create-open')).to_be_hidden()
    page.locator('#management-email').fill('new-owner@example.invalid')
    page.locator('#management-create-role').select_option('business_owner')
    page.locator('#management-create button[type="submit"]').click()
    expect(page.locator('#management-record')).to_be_visible()
    expect(page.locator('#management-credential')).to_be_visible()
    expect(page.locator('#management-secret')).to_have_attribute('type', 'password')
    # System data stays folded until the administrator asks for it.
    expect(page.locator('#management-record .management-details')).not_to_have_attribute('open', '')
    target_id = page.locator('#management-record-id').text_content()
    assert target_id
    expect(page.locator('#management-version')).to_have_text('1')
    # Nothing changed yet, so there is nothing to save.
    expect(page.locator('#management-access button')).to_be_disabled()
    page.locator('#management-reveal').click()
    expect(page.locator('#management-secret')).to_have_attribute('type', 'text')
    page.screenshot(path=str(evidence / 'created-desktop.png'), mask=[page.locator('#management-secret')])
    page.locator('#management-dismiss').click()
    expect(page.locator('#management-secret')).to_have_value('')

    save_access('operator', 'disabled')
    expect(page.locator('#management-version')).to_have_text('2')
    context.request.post(origin + '/api/v1/test/conflict/')
    save_access('business_owner', 'active')
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_contain_text('account changed')
    expect(page.locator('#management-record')).to_be_hidden()
    open_account('new-owner@example.invalid')
    expect(page.locator('#management-version')).to_have_text('3')
    save_access('business_owner', 'active')
    expect(page.locator('#management-version')).to_have_text('4')

    # Declining the confirmation leaves the account untouched.
    page.locator('#management-reset button').click()
    expect(page.locator('#workspace-confirm')).to_be_visible()
    page.locator('#workspace-confirm [data-confirm-cancel]').click()
    expect(page.locator('#management-version')).to_have_text('4')
    page.locator('#management-reset button').click()
    confirm_dialog()
    expect(page.locator('#management-version')).to_have_text('5')
    expect(page.locator('#management-credential')).to_be_visible()
    temporary = page.locator('#management-secret').input_value()
    assert temporary
    assert page.evaluate('Object.keys(localStorage).filter((key) => key !== "tingo.workspace.locale").length') == 0
    assert page.evaluate('sessionStorage.length') == 0
    page.set_viewport_size({'width': 360, 'height': 800})
    page.locator('#management-record-title').scroll_into_view_if_needed()
    page.screenshot(path=str(evidence / 'account-mobile.png'), mask=[page.locator('#management-secret')])
    assert page.locator('#access-entry').evaluate('(node)=>node.scrollWidth <= node.clientWidth')
    page.locator('#management-back').click()
    expect(page.locator('#management-secret')).to_have_value('')
    expect(page.locator('#account-management')).to_be_hidden()

    # A separately signed-in newly provisioned owner cannot enter management.
    owner_context = browser.new_context()
    use_english_workspace(owner_context)
    owner = owner_context.new_page()
    owner.route('**/*', isolate)
    owner.goto(origin + '/login/')
    login(owner, 'new-owner@example.invalid', temporary)
    expect(owner.locator('#access-change')).to_be_visible()
    expect(owner.locator('#management-open')).to_be_hidden()
    owner_context.close()

    if not page.locator('#management-open').is_visible():
        page.locator('#workspace-menu-toggle').click()
    page.locator('#management-open').click()
    unlock()
    expect(page.locator('#management-search-results button', has_text='new-owner@example.invalid')).to_be_visible()
    context.request.post(origin + '/api/v1/test/stale/')
    open_account('new-owner@example.invalid')
    expect(page.locator('#management-reauth')).to_be_visible()
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_contain_text('Confirm your password again')
    unlock()
    # Reauthentication does not replay the preceding read or any mutation.
    expect(page.locator('#management-record')).to_be_hidden()
    open_account('new-owner@example.invalid')
    expect(page.locator('#management-record')).to_be_visible()
    context.request.post(origin + '/api/v1/test/expire/')
    save_access('operator', 'active', session_expires=True)
    expect(page.locator('#access-login')).to_be_visible()
    expect(page.locator('#account-management')).to_be_hidden()
    expect(page.locator('#management-secret')).to_have_count(0)
    expect(page.locator('#access-entry')).to_have_attribute('data-access-page', 'login')
    assert not errors, errors
    assert not external, external
    context.close()
    browser.close()
    print('Administrator UI passed: reauthentication, create/read/access/reset, version conflict, masked credential cleanup, mobile, new restricted owner, stale assurance and expired session; no page errors/external requests.')
