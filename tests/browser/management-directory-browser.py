"""Management search journeys; invoked only by the disposable PostgreSQL harness."""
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
password = 'Synthetic catalog password 2026!'

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    errors, external = [], []

    def session(role):
        context = browser.new_context(viewport={'width': 1440, 'height': 1000})
        use_english_workspace(context)
        page = context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))

        def isolate(route):
            if urlparse(route.request.url).netloc != urlparse(origin).netloc:
                external.append(route.request.url)
                route.abort()
            else:
                route.continue_()
        page.route('**/*', isolate)
        page.goto(origin + '/login/')
        page.locator('#access-email').fill(role + '@catalog.example.invalid')
        page.locator('#access-password').fill(password)
        page.locator('#access-login button').click()
        expect(page).to_have_url(origin + '/workspace/')
        return context, page

    context, page = session('admin')
    page.locator('#management-open').click()
    page.locator('#management-password').fill(password)
    page.locator('#management-reauth button').click()
    expect(page.locator('#management-tools')).to_be_visible()
    page.locator('#management-query').fill('DIRECTORY-')
    page.locator('#management-search button').click()
    expect(page.locator('#management-search-results button')).to_have_count(25)
    first_emails = page.locator('#management-search-results button').all_text_contents()
    page.locator('#management-search-next').click()
    expect(page.locator('#management-search-results button')).to_have_count(5)
    assert not set(first_emails).intersection(page.locator('#management-search-results button').all_text_contents())
    page.locator('#management-search-first').click()
    expect(page.locator('#management-search-results button')).to_have_count(25)
    page.locator('#management-search-status').select_option('disabled')
    expect(page.locator('#management-search-results button')).to_have_count(0)
    page.locator('#management-search button').click()
    expect(page.locator('#management-search-results button')).to_have_count(1)
    page.locator('#management-search-results button').click()
    expect(page.locator('#management-record-title')).to_have_text('directory-29@example.invalid')
    expect(page.locator('#management-record-title')).to_be_focused()
    expect(page.locator('#management-account-status')).to_have_value('disabled')
    page.locator('#management-query').fill('does-not-exist')
    page.locator('#management-search button').click()
    expect(page.locator('#management-search-feedback')).to_contain_text('No accounts match')
    page.locator('#management-query').fill('directory-')
    page.locator('#management-search-status').select_option('')
    page.route('**/api/v1/admin/accounts/?*', lambda route: route.fulfill(status=503, json={'error': {'code': 'temporarily_unavailable'}}))
    page.locator('#management-search button').click()
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_contain_text('Try again')
    expect(page.locator('#management-search-results button')).to_have_count(0)
    page.unroute('**/api/v1/admin/accounts/?*')
    page.locator('#management-search button').click()
    expect(page.locator('#management-search-results button')).to_have_count(25)
    for width in [320, 360, 1440]:
        page.set_viewport_size({'width': width, 'height': 1000})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.locator('#management-directory').scroll_into_view_if_needed()
        page.screenshot(path=str(evidence / f'directory-accounts-{width}.png'))
    page.locator('#management-back').click()
    expect(page.locator('#management-search-results button')).to_have_count(0)
    context.close()

    context, page = session('operator')
    assert page.locator('#management-open').count() == 0
    page.locator('#ownership-open').click()
    page.locator('#ownership-create').click()
    expect(page.locator('#ownership-record')).to_be_visible()
    for kind, query in [('businesses', 'Directory fixture 00'), ('owners', 'directory-00@')]:
        page.locator(f'#ownership-tab-{kind}').click()
        page.locator(f'#ownership-query-{kind}').fill(query)
        page.locator(f'#ownership-search-{kind} button').click()
        expect(page.locator(f'#ownership-results-{kind} button')).to_have_count(1)
        page.locator(f'#ownership-results-{kind} button').click()
    business_id = page.locator('#ownership-business-id').input_value()
    owner_id = page.locator('#ownership-owner-id').input_value()
    assert len(business_id) == 36 and len(owner_id) == 36
    expect(page.locator('#ownership-business-version')).to_have_value('1')
    page.locator('#ownership-member button').click()
    page.locator('#ownership-save').click()
    expect(page.locator('#ownership-management')).to_have_attribute('aria-busy', 'false')
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_have_count(0)
    proposal_id = page.locator('#ownership-request-id').input_value()
    page.locator('#ownership-submit').click()
    expect(page.locator('#ownership-metadata')).to_contain_text('Submitted')
    page.locator('#ownership-tab-requests').click()
    page.locator('#ownership-query-requests').fill('Directory fixture 00')
    page.locator('#ownership-search-state').select_option('submitted')
    page.locator('#ownership-search-requests button').click()
    expect(page.locator('#ownership-results-requests button')).to_have_count(1)
    page.locator('#ownership-results-requests button').click()
    expect(page.locator('#ownership-request-id')).to_have_value(proposal_id)
    expect(page.locator('#ownership-record-title')).to_be_focused()
    assert page.evaluate("async () => (await fetch('/api/v1/admin/accounts/')).status") == 403
    page.locator('#ownership-tab-owners').click()
    page.locator('#ownership-query-owners').fill('directory-29')
    page.locator('#ownership-search-owners button').click()
    expect(page.locator('#ownership-feedback-owners')).to_contain_text('No results match')
    for width in [320, 360, 1440]:
        page.set_viewport_size({'width': width, 'height': 1000})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.locator('#ownership-directory-owners').scroll_into_view_if_needed()
        page.screenshot(path=str(evidence / f'directory-assignments-{width}.png'))
    # Finish a search after leaving: a late response must not repopulate private data.
    held = []
    page.route('**/api/v1/manage/owners/?*', lambda route: held.append(route))
    page.locator('#ownership-query-owners').fill('directory-00')
    page.locator('#ownership-search-owners button').click()
    page.wait_for_timeout(100)
    assert held
    page.locator('#ownership-back').click()
    held[0].fulfill(json={'items': [{'id': owner_id, 'email': 'LATE_PRIVATE_EMAIL'}], 'nextAfter': None})
    page.wait_for_timeout(100)
    expect(page.locator('#ownership-results-owners button')).to_have_count(0)
    assert 'LATE_PRIVATE_EMAIL' not in page.locator('body').inner_text()
    context.close()

    context, page = session('admin')
    page.locator('#ownership-open').click()
    page.locator('#ownership-tab-requests').click()
    page.locator('#ownership-query-requests').fill(proposal_id)
    page.locator('#ownership-search-state').select_option('submitted')
    page.locator('#ownership-search-requests button').click()
    expect(page.locator('#ownership-results-requests button')).to_have_count(1)
    page.locator('#ownership-results-requests button').click()
    expect(page.locator('#ownership-decision')).to_be_visible()
    expect(page.locator('#ownership-members')).to_contain_text(owner_id)
    context.close()

    context, page = session('business_owner')
    assert page.locator('#ownership-open').count() == 0
    assert page.evaluate("async () => (await fetch('/api/v1/manage/owners/')).status") == 403
    context.close()
    assert not errors, errors
    assert not external, external
    browser.close()
print('Directory Chromium passed: account pagination/filter/open, empty/error/retry, operator candidate selection/save/submit, administrator inbox, owner denials, 320/360/1440px, close cleanup and late-response privacy.')
