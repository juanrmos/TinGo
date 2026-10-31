"""Owner report and staff inbox journey; disposable PostgreSQL fixture only."""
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

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    context = browser.new_context(viewport={'width': 1440, 'height': 1000})
    use_english_workspace(context)
    page = context.new_page()
    errors, external = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    def isolate(route):
        if urlparse(route.request.url).netloc != urlparse(origin).netloc:
            external.append(route.request.url)
            route.abort()
        else:
            route.continue_()
    page.route('**/*', isolate)
    def wait():
        expect(page.locator('#price-reports')).to_have_attribute('aria-busy', 'false')
    def login(role):
        page.goto(origin + '/login/')
        page.locator('#access-email').fill(role + '@catalog.example.invalid')
        page.locator('#access-password').fill('Synthetic catalog password 2026!')
        page.locator('#access-login button').click()
        expect(page).to_have_url(origin + '/workspace/')
        wait()
    def logout():
        if not page.locator('#access-logout').is_visible(): page.locator('#workspace-menu-toggle').click()
        page.locator('#access-logout').click()
        expect(page).to_have_url(origin + '/login/')
    def rows(staff=False, state='pending'):
        path = '/api/v1/manage/price-reports/?state=' + state if staff else '/api/v1/owner/price-reports/'
        return page.evaluate('async path => (await fetch(path)).json()', path)['items']
    def open_report():
        expect(page.locator('#owner-businesses')).to_have_attribute('aria-busy', 'false')
        if page.locator('#owner-business-list a[href="/es/places/hotel-shushupe/"]').count() == 0:
            page.locator('#owner-business-next').click()
            expect(page.locator('#owner-businesses')).to_have_attribute('aria-busy', 'false')
        business = page.locator('#owner-business-list > li').filter(has=page.locator('a[href="/es/places/hotel-shushupe/"]'))
        business.get_by_role('button', name='Report price status').click()
        wait()
        expect(page.locator('#price-report-place')).to_have_text('Shushupe Hotel')
        expect(page.locator('#price-report-prices > li')).to_have_count(4)
        page.locator('#price-report-choice').select_option('unchanged')
        page.locator('#price-report-confirm').check()
    def report_id():
        return page.locator('.workspace-alert[data-kind="success"] [data-alert-message]').last.inner_text().split('Report received: ')[1].split('.')[0]
    def lost_response(route):
        if route.request.method == 'POST':
            saved = route.fetch()
            assert saved.status in [200, 201]
            route.fulfill(status=503, content_type='application/json', body='{"error":{"code":"temporarily_unavailable"}}')
        else:
            route.continue_()

    login('business_owner')
    before = len(rows())
    open_report()
    page.route('**/api/v1/owner/price-reports/', lost_response)
    page.locator('#price-report-submit').click()
    wait()
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_contain_text('could not be confirmed')
    expect(page.locator('#price-report-choice')).to_be_disabled()
    expect(page.locator('#price-report-submit')).to_have_text('Retry same report')
    assert len(rows()) == before + 1
    page.unroute('**/api/v1/owner/price-reports/', lost_response)
    page.locator('#price-report-submit').click()
    wait()
    first = report_id()
    assert len(rows()) == before + 1
    expect(page.locator('.workspace-alert[data-kind="success"] [data-alert-message]').last).to_contain_text('Public prices were not changed')
    open_report()
    page.locator('#price-report-choice').select_option('changed')
    page.set_viewport_size({'width': 320, 'height': 850})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.screenshot(path=str(evidence / 'price-report-owner-320.png'), full_page=True)
    page.locator('#price-report-submit').click()
    wait()
    second = report_id()
    open_report()
    page.locator('#price-report-submit').click()
    wait()
    third = report_id()
    assert page.evaluate("async () => (await fetch('/api/v1/manage/price-reports/')).status") == 403
    logout()

    login('operator')
    page.set_viewport_size({'width': 1440, 'height': 1000})
    expect(page.locator('#price-report-compose')).to_have_count(0)
    row = page.locator('[data-report-id="' + first + '"]')
    row.get_by_label('Review outcome').select_option('dismissed')
    review_path = '**/api/v1/manage/price-reports/' + first + '/reviews/'
    page.route(review_path, lost_response)
    row.get_by_role('button', name='Save review').click()
    wait()
    expect(row.get_by_role('button', name='Retry same review')).to_be_visible()
    page.unroute(review_path, lost_response)
    row.get_by_role('button', name='Retry same review').click()
    wait()
    expect(page.locator('[data-report-id="' + first + '"]')).to_have_count(0)
    draft = next(r['followupRequestId'] for r in rows(True, 'closed') if r['followupRequestId'])
    row = page.locator('[data-report-id="' + second + '"]')
    row.get_by_label('Review outcome').select_option('proposal_created')
    row.get_by_label('Draft request ID').fill(draft)
    row.get_by_role('button', name='Save review').click()
    wait()
    row = page.locator('[data-report-id="' + second + '"]')
    expect(row).to_contain_text('Linked draft: ' + draft)
    assert next(r for r in rows(True) if r['id'] == second)['state'] == 'pending'
    row.get_by_role('button', name='Save review').click()
    wait()
    row = page.locator('[data-report-id="' + third + '"]')
    row.get_by_role('button', name='Save review').click()
    wait()
    page.locator('#price-report-state').select_option('closed')
    wait()
    expect(page.locator('[data-report-id="' + second + '"]')).to_contain_text('Closed')
    page.screenshot(path=str(evidence / 'price-report-staff-desktop.png'), full_page=True)
    page.set_viewport_size({'width': 360, 'height': 850})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.screenshot(path=str(evidence / 'price-report-staff-360.png'), full_page=True)
    logout()
    login('other-owner')
    expect(page.locator('#price-report-list > li')).to_have_count(0)
    logout()
    assert not errors, errors
    assert not external, external
    browser.close()
print('Price-report browser checks passed: published tariff inspection, changed/unchanged intent, lost-response owner/review retry without duplication, staff closure/draft link, owner isolation and 320/360/1440px layouts. No external requests/page errors.')
