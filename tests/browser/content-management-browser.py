"""Real content workflow against the disposable server created by the PostgreSQL test.

Never point this scenario at the owner's development or deployed database.
"""
import argparse
import json
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', required=True)
parser.add_argument('--verified-at', required=True)
parser.add_argument('--checked-on', required=True)
args = parser.parse_args()
origin = args.origin.rstrip('/')
if urlparse(origin).hostname != '127.0.0.1':
    raise ValueError('Disposable loopback server required')
password = 'Synthetic catalog password 2026!'
evidence = Path(__file__).resolve().parents[2] / '.cache/content-workspace-integration'
evidence.mkdir(parents=True, exist_ok=True)

class ScriptContent(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_script = False
        self.scripts = []
    def handle_starttag(self, tag, attrs):
        self.in_script = tag == 'script'
    def handle_endtag(self, tag):
        if tag == 'script':
            self.in_script = False
    def handle_data(self, value):
        if self.in_script:
            self.scripts.append(value.strip())

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    context = browser.new_context(viewport={'width': 1440, 'height': 1000}, timezone_id='UTC')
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
    def login(role):
        page.goto(origin + '/login/')
        page.locator('#access-email').fill(role + '@catalog.example.invalid')
        page.locator('#access-password').fill(password)
        page.locator('#access-login button').click()
        expect(page).to_have_url(origin + '/workspace/')
        page.locator('#content-open').click()
        wait()
    def wait():
        expect(page.locator('#content-management')).to_have_attribute('aria-busy', 'false')
    def click(selector):
        page.locator(selector).click()
        wait()
    def details(title):
        node = page.locator('#content-editor details[data-section="' + title + '"]')
        if not node.evaluate('(node)=>node.open'):
            node.locator('summary').click()
        return node
    def get_private(path):
        return page.evaluate('async path => { const r=await fetch(path); return {status:r.status,body:await r.json()}; }', path)
    def catalog():
        return get_private('/api/v1/manage/catalog/')['body']['catalog']
    def public_places():
        return page.request.get(origin + '/api/v1/public/catalog/').json()['places']
    def logout():
        page.locator('#access-logout').click()
        expect(page).to_have_url(origin + '/login/')

    login('operator')
    expect(page.locator('#content-places')).to_contain_text('Cueva de las Lechuzas')
    click('#content-new-place')
    basic = details('Place and location')
    basic.get_by_label('Category', exact=True).select_option(label='Atractivos')
    for label, value in [('Map latitude', '-9.295000'), ('Map longitude', '-75.995000'),
                         ('Visitor entrance latitude', '-9.295000'), ('Visitor entrance longitude', '-75.995000')]:
        basic.get_by_label(label, exact=True).fill(value)
    basic.get_by_label('Entrance verified on', exact=True).fill(args.verified_at)
    basic.get_by_label('Place information verified on', exact=True).fill(args.verified_at)
    basic.get_by_label('Sources checked on', exact=True).fill(args.checked_on)
    basic.get_by_label('Admission', exact=True).select_option('free')
    texts = details('Name and visitor information')
    texts.get_by_role('group', name='Spanish', exact=True).get_by_label('Place name', exact=True).fill('Synthetic reviewed attraction')
    texts.get_by_role('group', name='Spanish', exact=True).get_by_label('Description', exact=True).fill('Synthetic content for an isolated workflow test. <script>unsafe</script>')
    texts.get_by_role('group', name='English', exact=True).get_by_label('Place name', exact=True).fill('Synthetic reviewed attraction EN')
    texts.get_by_role('group', name='English', exact=True).get_by_label('Description', exact=True).fill('Synthetic English visitor description.')
    page.locator('#content-source-options > summary').click()
    page.locator('#content-source-title').fill('Browser synthetic reference')
    page.locator('#content-source-url').fill('https://example.invalid/browser-reference')
    page.locator('#content-source button').click()
    wait()
    gallery = details('Images')
    gallery.get_by_role('button', name='Add image', exact=True).click()
    gallery.get_by_label('Image', exact=True).select_option(label='TinGO · Reference image placeholder')
    gallery.get_by_role('group', name='Spanish', exact=True).get_by_label('Image description', exact=True).fill('Imagen de referencia para la prueba.')
    sources = details('Reference sources')
    sources.get_by_role('button', name='Add source', exact=True).click()
    sources.get_by_label('Reference source', exact=True).select_option(label='Browser synthetic reference')
    sources.get_by_label('Checked on', exact=True).fill(args.checked_on)
    with page.expect_response(lambda r: '/members/' in r.url and r.request.method == 'PUT') as response:
        click('#content-save')
    assert response.value.status == 200, response.value.text()
    saved = response.value.json()['request']
    request_id = saved['id']
    place_id = saved['places'][0]['publicId']
    assert all(place['id'] != place_id for place in public_places())
    expect(page.locator('#content-dirty')).to_be_hidden()
    page.locator('#content-record-title').scroll_into_view_if_needed()
    page.screenshot(path=str(evidence / 'draft-desktop.png'))
    click('#content-submit')
    expect(page.locator('#content-summary')).to_contain_text('Awaiting administrator review')
    expect(page.locator('#content-editor input').first).to_be_disabled()
    expect(page.locator('#content-review')).to_be_hidden()
    assert all(place['id'] != place_id for place in public_places())
    denied = page.evaluate('''async id => {
      const {csrfToken}=await (await fetch('/api/v1/auth/csrf/')).json();
      return (await fetch('/api/v1/manage/content-requests/'+id+'/decision/', {method:'POST',
        headers:{'Content-Type':'application/json','X-CSRF-Token':csrfToken},
        body:JSON.stringify({version:'3',submittedVersion:'3',outcome:'approved',reasonCode:null})})).status;
    }''', request_id)
    assert denied == 403
    logout()

    login('admin')
    page.locator('#content-proposals').get_by_role('button', name='Synthetic reviewed attraction · submitted', exact=True).click()
    wait()
    expect(page.locator('#content-review')).to_be_visible()
    page.locator('#content-password').fill('Incorrect synthetic password')
    page.locator('#content-reauth button').click()
    wait()
    expect(page.locator('#content-error')).to_contain_text('password is incorrect')
    page.locator('#content-password').fill(password)
    page.locator('#content-reauth button').click()
    wait()
    expect(page.locator('#content-confirm')).to_be_visible()
    page.locator('#content-confirm').check()
    page.locator('#content-decision button').click()
    wait()
    expect(page.locator('#content-summary')).to_contain_text('Approved')
    assert next(place for place in public_places() if place['id'] == place_id)['name'] == 'Synthetic reviewed attraction'
    for locale in ('es', 'en'):
        response = page.request.get(origin + '/' + locale + '/places/' + place_id + '/')
        assert response.status == 200
        markup = ScriptContent()
        markup.feed(response.text())
        assert 'unsafe' not in markup.scripts
    logout()

    login('operator')
    # Existing-public-entry review must show actual old/new values, fail closed
    # on missing/stale bases and ignore a late private comparison after close.
    page.locator('#content-places').get_by_role('button', name='Synthetic reviewed attraction', exact=True).click()
    wait()
    texts = details('Name and visitor information')
    reviewed_name = 'Updated attraction <script>comparison-test</script>'
    texts.get_by_role('group', name='Spanish', exact=True).get_by_label('Place name', exact=True).fill(reviewed_name)
    click('#content-save')
    click('#content-submit')
    expect(page.locator('#content-summary')).to_contain_text('Awaiting administrator review')
    changed_id = next(row['id'] for row in catalog()['requests'] if row['name'] == reviewed_name)
    changed = get_private('/api/v1/manage/content-requests/' + changed_id + '/')['body']['request']
    changed_entity = changed['places'][0]['entityId']
    expect(page.locator('#content-review')).to_be_hidden()
    logout()

    login('admin')
    base_url = '**/api/v1/manage/catalog/place/' + changed_entity + '/'
    def missing_base(route):
        route.fulfill(status=503, content_type='application/json', body=json.dumps({'error': {'code': 'temporarily_unavailable'}}))
    page.route(base_url, missing_base)
    page.locator('#content-proposals').get_by_role('button', name=reviewed_name + ' · submitted', exact=True).click()
    wait()
    expect(page.locator('#content-comparison-status')).to_contain_text('could not be verified')
    page.locator('#content-password').fill(password)
    click('#content-reauth button')
    expect(page.locator('#content-decide')).to_be_disabled()
    page.locator('#content-outcome').select_option('rejected')
    expect(page.locator('#content-decide')).to_be_enabled()
    page.locator('#content-outcome').select_option('approved')
    expect(page.locator('#content-decide')).to_be_disabled()
    page.unroute(base_url, missing_base)
    page.locator('#content-comparison-retry').click()
    expect(page.locator('#content-comparison-status')).to_contain_text('match the proposal’s base version')
    expect(page.locator('#content-comparison')).to_contain_text('Synthetic reviewed attraction')
    expect(page.locator('#content-comparison')).to_contain_text(reviewed_name)
    expect(page.locator('#content-comparison script')).to_have_count(0)
    expect(page.locator('#content-decide')).to_be_enabled()
    for width in (320, 360):
        page.set_viewport_size({'width': width, 'height': 800})
        assert page.locator('body').evaluate('(node)=>node.scrollWidth<=window.innerWidth')
    page.locator('#content-comparison-title').scroll_into_view_if_needed()
    page.screenshot(path=str(evidence / 'review-comparison-mobile.png'))
    page.set_viewport_size({'width': 1440, 'height': 900})
    def changed_base(route):
        response = route.fetch()
        payload = response.json()
        payload['member']['baseHeadVersion'] = str(int(payload['member']['baseHeadVersion']) + 1)
        route.fulfill(response=response, json=payload)
    page.route(base_url, changed_base)
    page.locator('#content-comparison-retry').click()
    expect(page.locator('#content-comparison-status')).to_contain_text('public version changed')
    expect(page.locator('#content-decide')).to_be_disabled()
    expect(page.locator('#content-comparison')).to_be_empty()
    page.unroute(base_url, changed_base)
    pending_comparison = []
    def delay_base(route):
        pending_comparison.append(route)
    page.route(base_url, delay_base)
    with page.expect_request(lambda request: request.url.endswith('/manage/catalog/place/' + changed_entity + '/')):
        page.locator('#content-comparison-retry').click()
    page.locator('#content-back').click()
    expect(page.locator('#content-management')).to_be_hidden()
    assert pending_comparison
    for route in pending_comparison:
        route.continue_()
    page.unroute(base_url, delay_base)
    expect(page.locator('#content-comparison')).to_be_empty()
    page.locator('#content-open').click()
    wait()
    page.locator('#content-proposals').get_by_role('button', name=reviewed_name + ' · submitted', exact=True).click()
    wait()
    expect(page.locator('#content-comparison-status')).to_contain_text('match the proposal’s base version')
    page.locator('#content-password').fill(password)
    click('#content-reauth button')
    page.locator('#content-confirm').check()
    click('#content-decide')
    expect(page.locator('#content-summary')).to_contain_text('Approved')
    assert next(place for place in public_places() if place['id'] == place_id)['name'] == reviewed_name
    logout()

    login('operator')
    published = catalog()
    hotel = next(row for row in published['places'] if row['publicId'] == 'hotel-shushupe')
    before = get_private('/api/v1/manage/catalog/place/' + hotel['entityId'] + '/')['body']['member']['snapshot']
    page.locator('#content-places').get_by_role('button', name='Shushupe Hotel', exact=True).click()
    wait()
    texts = details('Name and visitor information')
    texts.get_by_role('group', name='Spanish', exact=True).get_by_label('Place name', exact=True).fill('Synthetic hotel edit')
    with page.expect_response(lambda r: '/members/' in r.url and r.request.method == 'PUT') as response:
        click('#content-save')
    assert response.value.status == 200, response.value.text()
    after = response.value.json()['request']['places'][0]['snapshot']
    for key in before:
        if key != 'place_translations':
            assert before[key] == after[key], key
    assert before['place_translations'][0]['locale'] == after['place_translations'][0]['locale']
    click('#content-submit')
    expect(page.locator('#content-error')).to_contain_text('publication checks')
    assert next(place for place in public_places() if place['id'] == 'hotel-shushupe')['name'] == 'Shushupe Hotel'
    for width in (320, 360):
        page.set_viewport_size({'width': width, 'height': 800})
        assert page.locator('body').evaluate('(node)=>node.scrollWidth<=window.innerWidth')
    page.locator('#content-record-title').scroll_into_view_if_needed()
    page.screenshot(path=str(evidence / 'draft-mobile.png'))
    logout()
    page.goto(origin + '/login/')
    page.locator('#access-email').fill('business_owner@catalog.example.invalid')
    page.locator('#access-password').fill(password)
    page.locator('#access-login button').click()
    expect(page).to_have_url(origin + '/workspace/')
    expect(page.locator('#content-management')).to_have_count(0)
    assert get_private('/api/v1/manage/catalog/')['status'] == 403
    assert not errors, errors
    assert not external, external
    context.close()
    browser.close()
    print('Real PostgreSQL/browser content workflow passed: draft privacy, explicit approval, exact before/after review, failed/stale-base approval denial, late-response privacy, safe text, operator/owner denials, bilingual public output, hotel snapshot preservation, honest publication validation and mobile reflow. No external requests/page errors.')
