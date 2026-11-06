"""Administrator dashboard and anonymous collection; disposable loopback fixture."""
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
    context.grant_permissions([])
    page = context.new_page()
    errors, signals = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('request', lambda request: signals.append(request) if '/public/page-views/' in request.url else None)
    def isolate(route):
        if urlparse(route.request.url).netloc != urlparse(origin).netloc:
            route.abort()
        else:
            route.continue_()
    page.route('**/*', isolate)
    page.goto(origin + '/es/places/hotel-shushupe/?tiles=off&secret=not-collected')
    expect(page.locator('#detail-place-name')).to_be_visible()
    page.wait_for_function("() => document.querySelector('[data-page-view]') !== null")
    page.wait_for_timeout(300)
    assert len(signals) == 1
    assert signals[0].post_data_json == {'routeKind': 'place', 'placeId': 'hotel-shushupe'}
    assert 'cookie' not in signals[0].headers and 'referer' not in signals[0].headers
    page.locator('[data-close-details]').click()
    expect(page.locator('#place-details')).not_to_be_visible()
    page.wait_for_timeout(300)
    assert len(signals) == 2 and signals[1].post_data_json == {'routeKind': 'discovery'}
    page.goto(origin + '/login/')
    page.locator('#access-email').fill('admin@catalog.example.invalid')
    page.locator('#access-password').fill('Synthetic catalog password 2026!')
    page.locator('#access-login button').click()
    expect(page).to_have_url(origin + '/workspace/')
    dashboard = page.locator('#admin-dashboard')
    expect(dashboard).to_be_visible()
    expect(dashboard).to_have_attribute('aria-busy', 'false')
    expect(page.locator('.dashboard-kpis')).to_contain_text('Published hotels')
    expect(page.locator('#dashboard-total')).to_contain_text('Page views:')
    expect(page.locator('#dashboard-metrics-status')).to_contain_text('UTC')
    assert len(signals) == 2
    page.locator('[data-dashboard-days="30"]').click()
    expect(dashboard).to_have_attribute('aria-busy', 'false')
    assert page.locator('#dashboard-days tr').count() == 30
    expect(page.locator('#dashboard-days')).to_contain_text('Unavailable history')
    for width in [320, 360, 1440]:
        page.set_viewport_size({'width': width, 'height': 1000})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.screenshot(path=str(evidence / f'dashboard-{width}.png'), full_page=True)
    page.route('**/api/v1/admin/dashboard/**', lambda route: route.fulfill(status=503, json={'error': {'code': 'temporarily_unavailable'}}))
    page.locator('#dashboard-refresh').click()
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_contain_text('Refresh overview')
    expect(page.locator('#dashboard-kpi-hotel')).to_be_empty()
    # The alert floats over the header actions and pauses while hovered; close it before retrying.
    page.locator('.workspace-alert[data-kind="error"] [data-alert-close]').click()
    page.unroute('**/api/v1/admin/dashboard/**')
    def metrics_outage(route):
        response = route.fetch()
        data = response.json()
        data['metrics'] = {'status': 'unavailable'}
        route.fulfill(response=response, json=data)
    page.route('**/api/v1/admin/dashboard/**', metrics_outage)
    page.locator('#dashboard-refresh').click()
    expect(page.locator('#dashboard-metrics-status')).to_contain_text('temporarily unavailable')
    expect(page.locator('.dashboard-kpis')).to_contain_text('Published hotels')
    expect(page.locator('#dashboard-metrics')).to_be_hidden()
    page.unroute('**/api/v1/admin/dashboard/**')
    page.locator('#dashboard-refresh').click()
    expect(page.locator('.dashboard-kpis')).to_contain_text('Published hotels')
    if not page.locator('#access-change-open').is_visible():
        toggle = page.locator('#workspace-menu-toggle')
        if toggle.is_visible() and toggle.get_attribute('aria-expanded') == 'false': toggle.click()
        page.locator('#workspace-settings-open').click()
    page.locator('#access-change-open').click()
    expect(dashboard).to_be_hidden()
    expect(page.locator('#dashboard-kpi-hotel')).to_be_empty()
    page.locator('#access-change-cancel').click()
    expect(dashboard).to_be_visible()
    expect(dashboard).to_have_attribute('aria-busy', 'false')
    if not page.locator('#access-logout').is_visible(): page.locator('#workspace-menu-toggle').click()
    page.locator('#access-logout').click()
    expect(page).to_have_url(origin + '/login/')
    page.locator('#access-email').fill('operator@catalog.example.invalid')
    page.locator('#access-password').fill('Synthetic catalog password 2026!')
    page.locator('#access-login button').click()
    expect(page).to_have_url(origin + '/workspace/')
    assert page.locator('#admin-dashboard').count() == 0
    assert page.evaluate("async () => (await fetch('/api/v1/admin/dashboard/?from='+new Date().toISOString().slice(0,10)+'&to='+new Date().toISOString().slice(0,10))).status") == 403
    assert not errors, errors
    browser.close()
print('Dashboard Chromium passed: anonymous private-free signal, administrator-only overview, 30 UTC days, unavailable history, 320/360/1440px, outage/retry and password/logout privacy.')
