"""Ownership proposal/review journeys against the isolated loopback fixture."""
import argparse
import re
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from browser_controls import use_english_workspace

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', default='http://127.0.0.1:4358')
origin = parser.parse_args().origin.rstrip('/')
if urlparse(origin).hostname not in ('localhost', '127.0.0.1'):
    raise ValueError('Loopback fixture required')
evidence = Path(__file__).resolve().parents[2] / '.cache/ownership-management-ui'
evidence.mkdir(parents=True, exist_ok=True)
password = 'Temporary access password'
owner_id = '33333333-3333-4333-8333-333333333333'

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

    def login(role):
        expect(page.locator('#access-login')).to_be_visible()
        page.locator('#access-email').fill(role + '@example.invalid')
        page.locator('#access-password').fill(password)
        page.locator('#access-login button').click()
        expect(page.locator('#access-signed-in')).to_be_visible()

    def wait():
        expect(page.locator('#ownership-management')).to_have_attribute('aria-busy', 'false')

    def assign(business, version, owner):
        page.locator('#ownership-business-id').fill(business)
        page.locator('#ownership-business-version').fill(version)
        page.locator('#ownership-owner-id').fill(owner)
        expect(page.locator('#ownership-submit')).to_be_disabled()
        page.locator('#ownership-member button').click()
        expect(page.locator('#ownership-dirty')).to_be_visible()
        page.locator('#ownership-save').click()
        wait()
        expect(page.locator('#ownership-dirty')).to_be_hidden()

    login('operator')
    expect(page.locator('#management-open')).to_be_hidden()
    page.locator('#ownership-open').click()
    page.locator('#ownership-business-options > summary').click()
    page.locator('#ownership-business-name').fill('Synthetic browser business')
    page.locator('#ownership-business button').click()
    expect(page.locator('#ownership-business-result')).to_be_visible()
    business = re.search(r'Business ID: ([0-9a-f-]{36})', page.locator('#ownership-business-result').inner_text()).group(1)
    page.locator('#ownership-directory-businesses > summary').click()
    page.locator('#ownership-query-businesses').fill('Synthetic browser')
    page.locator('#ownership-search-assignment').select_option('unassigned')
    page.locator('#ownership-search-businesses button[type=submit]').click()
    wait()
    expect(page.locator('#ownership-results-businesses li')).to_have_count(1)
    page.locator('#ownership-search-assignment').select_option('assigned')
    page.locator('#ownership-search-businesses button[type=submit]').click()
    wait()
    expect(page.locator('#ownership-results-businesses li')).to_have_count(0)
    page.locator('#ownership-directory-businesses > summary').click()
    page.locator('#ownership-create').click()
    expect(page.locator('#ownership-record')).to_be_visible()
    proposal = page.locator('#ownership-request-id').input_value()
    assign(business, '1', owner_id)
    expect(page.locator('#ownership-members')).to_contain_text('current owner: Unassigned')
    page.locator('#ownership-submit').click()
    wait()
    expect(page.locator('#ownership-metadata')).to_contain_text('Submitted')
    expect(page.locator('#ownership-member')).to_be_hidden()
    expect(page.locator('#ownership-decision')).to_be_hidden()
    page.screenshot(path=str(evidence / 'submitted-operator.png'))
    if not page.locator('#access-logout').is_visible(): page.locator('#workspace-menu-toggle').click()
    page.locator('#access-logout').click()
    login('admin')
    page.locator('#ownership-open').click()
    page.locator('#ownership-request-id').fill(proposal)
    page.locator('#ownership-lookup button').click()
    expect(page.locator('#ownership-decision')).to_be_visible()
    expect(page.locator('#ownership-members')).to_contain_text('current owner: Unassigned')

    context.request.post(origin + '/api/v1/test/stale/')
    page.locator('#ownership-confirm').check()
    page.locator('#ownership-decision button').click()
    expect(page.locator('#ownership-reauth')).to_be_visible()
    page.locator('#ownership-password').fill(password)
    page.locator('#ownership-reauth button').click()
    wait()
    expect(page.locator('#ownership-decision')).to_be_visible()
    expect(page.locator('#ownership-confirm')).not_to_be_checked()
    expect(page.locator('#ownership-metadata')).to_contain_text('Submitted')
    page.locator('#ownership-confirm').check()
    page.locator('#ownership-decision button').click()
    wait()
    expect(page.locator('#ownership-metadata')).to_contain_text('Approved')
    expect(page.locator('#ownership-members')).to_contain_text('current owner: ' + owner_id)
    expect(page.locator('#ownership-members')).to_contain_text('Current version 2')
    page.locator('#ownership-title').scroll_into_view_if_needed()
    page.screenshot(path=str(evidence / 'approved-admin.png'))

    page.locator('#ownership-create').click()
    wait()
    assign(business, '2', '')
    page.locator('#ownership-submit').click()
    wait()
    page.locator('#ownership-outcome').select_option('rejected')
    page.locator('#ownership-reason').select_option('conflict')
    page.locator('#ownership-confirm').check()
    page.locator('#ownership-decision button').click()
    wait()
    expect(page.locator('#ownership-metadata')).to_contain_text('Rejected')
    expect(page.locator('#ownership-members')).to_contain_text('current owner: ' + owner_id)
    expect(page.locator('#ownership-members')).to_contain_text('Current version 2')

    page.locator('#ownership-create').click()
    wait()
    assign(business, '2', owner_id)
    context.request.post(origin + '/api/v1/test/conflict/')
    page.locator('#ownership-business-id').fill(business)
    page.locator('#ownership-business-version').fill('2')
    page.locator('#ownership-owner-id').fill('')
    page.locator('#ownership-member button').click()
    page.locator('#ownership-save').click()
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_contain_text('proposal changed')
    expect(page.locator('#ownership-member')).to_be_hidden()
    page.locator('#ownership-reload').click()
    page.locator('#workspace-confirm [data-confirm-confirm]').click()
    wait()
    expect(page.locator('#ownership-member')).to_be_visible()
    expect(page.locator('#ownership-dirty')).to_be_hidden()
    page.set_viewport_size({'width': 360, 'height': 800})
    page.locator('#ownership-title').scroll_into_view_if_needed()
    page.screenshot(path=str(evidence / 'ownership-mobile.png'))
    assert page.locator('#access-entry').evaluate('(node)=>node.scrollWidth <= node.clientWidth')

    context.request.post(origin + '/api/v1/test/expire/')
    page.locator('#ownership-reload').click()
    expect(page.locator('#access-login')).to_be_visible()
    expect(page.locator('#ownership-management')).to_be_hidden()
    expect(page.locator('#ownership-metadata')).to_have_count(0)
    login('owner')
    expect(page.locator('#ownership-open')).to_be_hidden()
    assert not errors, errors
    assert not external, external
    context.close()
    browser.close()
    print('Ownership UI passed: operator proposal, saved/unsaved separation, frozen submission, admin reauthentication without replay, approval/rejection, active-owner preservation, conflict/reload, mobile, expiry cleanup and owner-role denial; zero external requests/page errors.')
