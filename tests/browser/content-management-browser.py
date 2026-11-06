"""Real content workflow against the disposable server created by the PostgreSQL test.

Never point this scenario at the owner's development or deployed database.
"""
import re
import argparse
import json
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from browser_controls import use_english_workspace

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

# Editor sections are identified by stable ids, not by their translated titles.
SECTIONS = {'Place and location': 'basic', 'Name and visitor information': 'visitor', 'Images': 'images', 'Reference sources': 'sources'}
STEP_INDEX = {'basic': 0, 'visitor': 1, 'images': 2, 'sources': 2}
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    context = browser.new_context(viewport={'width': 1440, 'height': 1000}, timezone_id='UTC')
    use_english_workspace(context)
    page = context.new_page()
    errors, external, creations = [], [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    # A proposal is created on the server by the first save, never by opening an empty one.
    page.on('request', lambda request: creations.append(request.url) if request.method == 'POST' and request.url.rstrip('/').endswith('/manage/content-requests') else None)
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
    def dismiss_alerts():
        # Alerts float over the page and pause while hovered, so a covered control would never become clickable.
        if page.locator('dialog[open]').count():
            return  # A modal dialog makes the rest of the page inert; its own errors stay inside it.
        for close in page.locator('.workspace-alert [data-alert-close]').all():
            if close.is_visible():
                close.click()
    def click(selector):
        dismiss_alerts()
        page.locator(selector).click()
        wait()
    def details(title):
        page.locator('#content-editor .content-step').nth(STEP_INDEX[SECTIONS[title]]).click()
        node = page.locator('#content-editor details[data-section="' + SECTIONS[title] + '"]')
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
        if not page.locator('#access-logout').is_visible(): page.locator('#workspace-menu-toggle').click()
        page.locator('#access-logout').click()
        expect(page).to_have_url(origin + '/login/')

    def contrast(first, second):
        def luminance(rgb):
            channels = [float(value) / 255 for value in rgb]
            linear = [value / 12.92 if value <= .04045 else ((value + .055) / 1.055) ** 2.4 for value in channels]
            return sum(value * weight for value, weight in zip(linear, [.2126, .7152, .0722]))
        values = sorted([luminance(first), luminance(second)])
        return (values[1] + .05) / (values[0] + .05)

    contrast_evidence = []
    def check_control_contrast(selector):
        control = page.locator(selector).first
        colors = control.evaluate(r"""el => {
            const s = getComputedStyle(el);
            const rgb = value => value.match(/[\d.]+/g).slice(0, 3).map(Number);
            return {border: rgb(s.borderTopColor), background: rgb(s.backgroundColor), text: rgb(s.color)};
        }""")
        border = contrast(colors['border'], colors['background'])
        text = contrast(colors['text'], colors['background'])
        assert border >= 3, (selector, 'control border contrast', border)
        assert text >= 4.5, (selector, 'text contrast', text)
        contrast_evidence.append({'selector': selector, 'borderRatio': border, 'textRatio': text})

    login('operator')
    expect(page.locator('#content-places')).to_contain_text('Cueva de las Lechuzas')
    # The keyboard bypass link must paint above the sticky workspace navbar.
    page.locator('.access-skip').focus()
    assert page.locator('.access-skip').evaluate("""el => {
        const r = el.getBoundingClientRect();
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return top === el || el.contains(top);
    }"""), 'Skip link is obscured by the workspace navbar'
    page.keyboard.press('Enter')
    expect(page.locator('#account-title')).to_be_focused()
    check_control_contrast('#content-query-places')
    check_control_contrast('#content-filter-places')
    for preferences in [dict(forced_colors='active', reduced_motion='reduce'), dict(forced_colors='none', reduced_motion='no-preference')]:
        page.emulate_media(**preferences)
        page.locator('#content-query-places').focus()
        page.keyboard.press('Tab')
        expect(page.locator('#content-filter-places')).to_be_focused()
        assert page.locator(':focus').evaluate('(el)=>getComputedStyle(el).outlineStyle') != 'none'
    page.emulate_media(forced_colors='none', reduced_motion='no-preference')
    # Presentation checks use this disposable catalog, never the managed database.
    for width in [360, 768, 1024, 1440]:
        page.set_viewport_size({'width': width, 'height': 900})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), str(width)
        expect(page.locator('#content-results')).to_contain_text('Showing 5 places')
        for row in page.locator('#content-places > tr').all():
            name = row.locator('.content-record-button').inner_text()
            expect(row.get_by_role('button', name='Actions for ' + name, exact=True)).to_be_visible()
        assert page.locator('.content-table-wrap').first.evaluate('(e)=>e.scrollWidth <= e.clientWidth'), 'table overflows at ' + str(width)
        page.screenshot(path=str(evidence / ('catalog-content-' + str(width) + '.png')), full_page=True)
    # Search is live: typing needs no submit button, and the clear control is part of the field.
    page.locator('#content-query-places').focus()
    page.keyboard.type('no-such-catalog-entry-visual-check')
    expect(page.locator('#content-results')).to_contain_text('Showing 0 places')
    expect(page.locator('#content-query-places')).to_be_focused()
    expect(page.locator('#content-places')).to_contain_text('Clear the search')
    page.locator('#content-clear-places').focus()
    page.keyboard.press('Space')
    expect(page.locator('#content-query-places')).to_be_focused()
    expect(page.locator('#content-results')).to_contain_text('Showing 5 places')
    # A delayed response must neither lock typing nor take focus away from the field.
    pending_search = []
    catalog_url = '**/api/v1/manage/catalog/**'
    def delay_search(route):
        pending_search.append(route)
    page.route(catalog_url, delay_search)
    page.locator('#content-query-places').focus()
    with page.expect_request(lambda request: '/api/v1/manage/catalog/' in request.url):
        page.keyboard.type('c')
    expect(page.locator('#content-management')).to_have_attribute('aria-busy', 'false')
    page.locator('#content-filter-places').focus()
    assert pending_search
    for route in pending_search:
        route.continue_()
    page.unroute(catalog_url, delay_search)
    wait()
    expect(page.locator('#content-filter-places')).to_be_focused()

    def unavailable_search(route):
        route.fulfill(status=503, json={'error': {'code': 'temporarily_unavailable'}})
    page.route(catalog_url, unavailable_search)
    page.locator('#content-query-places').focus()
    page.keyboard.press('Enter')
    wait()
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_contain_text('service is unavailable')
    expect(page.locator('#content-query-places')).to_be_focused()
    page.unroute(catalog_url, unavailable_search)
    page.keyboard.press('Enter')
    wait()
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_have_count(0)
    page.set_viewport_size({'width': 1440, 'height': 1000})

    click('#content-new-place')
    page.locator('#content-kind-dialog [data-kind="attraction"]').click()
    wait()
    expect(page.locator('#content-record-title')).to_be_focused()
    assert not creations, 'opening a new place must not create a draft: ' + str(creations)
    expect(page.locator('#content-record-title')).to_have_text('New place')
    expect(page.locator('#content-save')).to_be_enabled()
    # A single place is edited without its proposal wrapper and in operator wording.
    expect(page.locator('#content-save')).to_have_text('Save and continue later')
    expect(page.locator('#content-submit')).to_have_text('Send to publish')
    for hidden in ['#content-reload', '#content-proposal-title', '#content-record-new-place', '#content-record-new-category', '#content-members']:
        expect(page.locator(hidden)).to_be_hidden()
    basic = details('Place and location')
    # Section headings are fixed: clicking one must not hide its fields.
    basic.locator('summary').click()
    expect(basic.get_by_label('Category', exact=True)).to_be_visible()
    basic.get_by_label('Category', exact=True).select_option(label='Atractivos')
    check_control_contrast('#content-editor input:not([type=checkbox])')
    check_control_contrast('#content-editor select')
    for label, value in [('Map latitude', '-9.295000'), ('Map longitude', '-75.995000'),
                         ('Visitor entrance latitude', '-9.295000'), ('Visitor entrance longitude', '-75.995000')]:
        basic.get_by_label(label, exact=True).fill(value)
    expect(basic.locator('.content-field-help').first).to_have_text('Local time (UTC).')
    basic.get_by_label('Entrance verified on', exact=True).fill(args.verified_at)
    basic.get_by_label('Place information verified on', exact=True).fill(args.verified_at)
    basic.get_by_label('Sources checked on', exact=True).fill(args.checked_on)
    basic.get_by_label('Admission', exact=True).select_option('free')
    texts = details('Name and visitor information')
    texts.get_by_role('group', name='Spanish', exact=True).get_by_label('Place name', exact=True).fill('Synthetic reviewed attraction')
    texts.get_by_role('group', name='Spanish', exact=True).get_by_label('Description', exact=True).fill('Synthetic content for an isolated workflow test. <script>unsafe</script>')
    texts.get_by_role('group', name='English', exact=True).get_by_label('Place name', exact=True).fill('Synthetic reviewed attraction EN')
    texts.get_by_role('group', name='English', exact=True).get_by_label('Description', exact=True).fill('Synthetic English visitor description.')
    page.locator('#content-editor .content-step').nth(2).click()
    # Images and sources are listed compactly and edited in a dialog; a new source is registered inside its dialog.
    gallery = details('Images')
    gallery.get_by_role('button', name='Add image', exact=True).click()
    dialog = page.locator('.content-item-dialog')
    dialog.get_by_label('Image', exact=True).select_option(label='TinGO · Reference image placeholder')
    dialog.get_by_role('group', name='Spanish', exact=True).get_by_label('Image description', exact=True).fill('Imagen de referencia para la prueba.')
    dialog.get_by_role('button', name='Done', exact=True).click()
    expect(gallery.locator('.content-compact-row')).to_have_count(1)
    sources = details('Reference sources')
    sources.get_by_role('button', name='Add source', exact=True).click()
    # A new source starts with today's date, which the operator only corrects.
    expect(dialog.get_by_label('Checked on', exact=True)).not_to_have_value('')
    page.locator('#content-source-title').fill('Browser synthetic reference')
    page.locator('#content-source-url').fill('https://example.invalid/browser-reference')
    page.locator('#content-source button').click()
    wait()
    expect(dialog.get_by_label('Reference source', exact=True)).to_have_value(re.compile('.+'))
    dialog.get_by_label('Checked on', exact=True).fill(args.checked_on)
    dialog.get_by_role('button', name='Done', exact=True).click()
    # A place may already start with a registered source, so look for the new one among the rows.
    expect(sources.locator('.content-compact-row').filter(has_text='Browser synthetic reference')).to_have_count(1)
    # Services common to the kind are offered as a checklist and stored as ordinary features.
    page.locator('#content-editor .content-step').nth(3).click()
    features = page.locator('#content-editor details[data-section="features"]')
    features.locator('[data-suggestion="toilets"]').check()
    expect(features.locator('.content-compact-row')).to_have_count(1)
    expect(features.locator('[data-suggestion="toilets"]')).to_be_checked()
    expect(features.locator('[data-suggestion="wifi"]')).to_have_count(0)
    with page.expect_response(lambda r: '/members/' in r.url and r.request.method == 'PUT') as response:
        click('#content-save')
    assert response.value.status == 200, response.value.text()
    assert len(creations) == 1, 'the first save creates exactly one draft: ' + str(creations)
    expect(page.locator('#content-record-title')).to_be_focused()
    saved = response.value.json()['request']
    request_id = saved['id']
    place_id = saved['places'][0]['publicId']
    assert all(place['id'] != place_id for place in public_places())
    expect(page.locator('#content-dirty')).to_be_hidden()
    # A withdrawal remains a draft change and removing it does not publish anything.
    published_before = public_places()
    page.locator('#content-record-back').click()
    page.locator('#content-tab-categories').click()
    page.get_by_role('button', name='Actions for Atractivos', exact=True).click()
    page.get_by_role('menuitem', name='Propose withdrawal').click()
    wait()
    with page.expect_response(lambda r: '/members/' in r.url and r.request.method == 'PUT') as response:
        click('#content-save')
    assert any(member['action'] == 'withdraw' for member in response.value.json()['request']['categories'])
    assert public_places() == published_before
    page.get_by_role('button', name='Remove from proposal: Atractivos', exact=True).click()
    page.locator('#workspace-confirm [data-confirm-confirm]').click()
    wait()
    # Nothing remains to open, so focus returns to the record title; leaving discards the emptied draft.
    expect(page.locator('#content-record-title')).to_be_focused()
    page.locator('#content-record-back').click()
    page.locator('#workspace-confirm [data-confirm-confirm]').click()
    assert public_places() == published_before
    # The place proposal is still a draft: reopen it from the Proposals tab to submit it.
    page.locator('#content-tab-proposals').click()
    page.locator('#content-proposals').get_by_role('button', name='Synthetic reviewed attraction', exact=True).click()
    wait()

    page.locator('#content-record-title').scroll_into_view_if_needed()
    page.screenshot(path=str(evidence / 'draft-desktop.png'))
    click('#content-submit')
    expect(page.locator('#content-record-title')).to_be_focused()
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
    # Verify the administrator surface separately from the operator screenshots.
    for width in [360, 768, 1024, 1440]:
        page.set_viewport_size({'width': width, 'height': 900})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), str(width)
        page.locator('#content-query-places').focus()
        page.keyboard.press('Tab')
        expect(page.locator('#content-filter-places')).to_be_focused()
        assert page.locator(':focus').evaluate('(e)=>getComputedStyle(e).outlineStyle') == 'solid'
        page.screenshot(path=str(evidence / ('catalog-admin-' + str(width) + '.png')), full_page=True)
    page.set_viewport_size({'width': 320, 'height': 900})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    # Synthetic GET response exercises volume/long names without creating records.
    stress_catalog = catalog()
    seed_place = stress_catalog['places'][0]
    stress_catalog['places'] = [{**seed_place, 'name': 'Long catalog place ' + str(i) + ' ' + ('x' * 80)} for i in range(24)]
    stress_catalog['truncated'] = True
    def stress_response(route):
        if urlparse(route.request.url).path == '/api/v1/manage/catalog/':
            route.fulfill(json={'catalog': stress_catalog})
        else:
            route.continue_()
    page.route('**/api/v1/manage/catalog/**', stress_response)
    page.locator('#content-query-places').fill('x')
    page.locator('#content-query-places').fill('')
    expect(page.locator('#content-results')).to_contain_text('Showing 24 places')
    expect(page.locator('#content-results')).to_contain_text('Some results are not shown')
    for width in [360, 768, 1024, 1440]:
        page.set_viewport_size({'width': width, 'height': 900})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), str(width)
        assert page.locator('.content-table-wrap').first.evaluate('(e)=>e.scrollWidth <= e.clientWidth'), 'table overflows at ' + str(width)
        for selector in ['#content-new-place', '#content-places .content-record-button', '#content-places .content-menu-trigger']:
            box = page.locator(selector).first.bounding_box()
            minimum = 44 if width <= 768 else 36  # full touch target where touch is the main input; compact beside a mouse
            assert box['width'] >= minimum and box['height'] >= minimum, (selector, box)
    page.unroute('**/api/v1/manage/catalog/**', stress_response)
    page.locator('#content-query-places').fill('x')
    page.locator('#content-query-places').fill('')
    expect(page.locator('#content-places')).to_contain_text('Cueva de las Lechuzas')
    page.set_viewport_size({'width': 1440, 'height': 1000})
    page.locator('#content-tab-proposals').click()
    page.locator('#content-proposals').get_by_role('button', name='Synthetic reviewed attraction', exact=True).click()
    wait()
    expect(page.locator('#content-review')).to_be_visible()
    check_control_contrast('#content-password')
    (evidence / 'catalog-contrast.json').write_text(json.dumps(contrast_evidence, indent=2), encoding='utf-8')
    page.locator('#content-password').fill('Incorrect synthetic password')
    page.locator('#content-reauth button').click()
    wait()
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_contain_text('password is incorrect')
    expect(page.locator('#content-reauth button')).to_be_focused()
    page.locator('#content-password').fill(password)
    page.locator('#content-reauth button').click()
    wait()
    expect(page.locator('#content-outcome')).to_be_focused()
    expect(page.locator('#content-confirm')).to_be_visible()
    page.locator('#content-confirm').check()
    page.locator('#content-decision button').click()
    wait()
    expect(page.locator('#content-record-title')).to_be_focused()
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
    page.locator('#content-tab-proposals').click()
    page.locator('#content-proposals').get_by_role('button', name=reviewed_name, exact=True).click()
    wait()
    expect(page.locator('#content-comparison-status')).to_contain_text('could not be verified')
    page.locator('#content-password').fill(password)
    click('#content-reauth button')
    expect(page.locator('#content-outcome')).to_be_focused()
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
    page.locator('#content-back').dispatch_event('click')  # hidden on purpose: breadcrumbs and the sidebar drive it
    expect(page.locator('#content-management')).to_be_hidden()
    assert pending_comparison
    for route in pending_comparison:
        route.continue_()
    page.unroute(base_url, delay_base)
    expect(page.locator('#content-comparison')).to_be_empty()
    page.locator('#content-open').click()
    wait()
    page.locator('#content-tab-proposals').click()
    page.locator('#content-proposals').get_by_role('button', name=reviewed_name, exact=True).click()
    wait()
    expect(page.locator('#content-comparison-status')).to_contain_text('match the proposal’s base version')
    page.locator('#content-password').fill(password)
    click('#content-reauth button')
    expect(page.locator('#content-outcome')).to_be_focused()
    page.locator('#content-confirm').check()
    click('#content-decide')
    expect(page.locator('#content-summary')).to_contain_text('Approved')
    assert next(place for place in public_places() if place['id'] == place_id)['name'] == reviewed_name
    logout()

    # Proposal context: the list names the author, a title and a discarded draft, and a rejection explains itself.
    operator_email = 'operator@catalog.example.invalid'
    def add_category(name):
        page.locator('#content-tab-categories').click()
        click('#content-new-category')
        dialog = page.locator('#content-category-dialog')
        expect(dialog).to_be_visible()
        dialog.get_by_role('group', name='Spanish', exact=True).get_by_label('Category name', exact=True).fill(name)
        click('#content-category-confirm')
        expect(dialog).to_be_hidden()
        page.locator('#content-tab-proposals').click()
    def open_proposal(name):
        page.locator('#content-tab-proposals').click()
        page.locator('#content-proposals').get_by_role('button', name=name, exact=True).click()
        wait()

    login('operator')
    add_category('Context category')
    expect(page.locator('#content-proposals tr', has_text='Context category')).to_contain_text(operator_email)
    open_proposal('Context category')
    expect(page.locator('#content-proposal-details')).to_contain_text(operator_email)
    page.locator('#content-proposal-title').fill('Context route')
    click('#content-save')
    expect(page.locator('#content-proposal-title')).to_have_value('Context route')
    page.locator('#content-record-back').click()
    expect(page.locator('#content-proposals')).to_contain_text('Context route')
    page.get_by_role('button', name='Actions for Context route', exact=True).click()
    page.get_by_role('menuitem', name='Discard draft').click()
    page.locator('#workspace-confirm [data-confirm-confirm]').click()
    expect(page.locator('.workspace-alert[data-kind="success"] [data-alert-message]').last).to_contain_text('Draft discarded')
    expect(page.locator('#content-proposals')).not_to_contain_text('Context route')
    page.locator('#content-filter-proposals').select_option('discarded')
    expect(page.locator('#content-proposals')).to_contain_text('Context route')
    expect(page.locator('#content-proposals')).to_contain_text('Discarded')
    page.locator('#content-filter-proposals').select_option('')

    add_category('Rejected category')
    open_proposal('Rejected category')
    click('#content-submit')
    expect(page.locator('#content-summary')).to_contain_text('Awaiting administrator review')
    logout()

    login('admin')
    open_proposal('Rejected category')
    page.locator('#content-password').fill(password)
    click('#content-reauth button')
    expect(page.locator('#content-outcome')).to_be_focused()
    page.locator('#content-outcome').select_option('rejected')
    page.locator('#content-reason').select_option('source_missing')
    page.locator('#content-review-note').fill('Add the source.\nThen resubmit.')
    page.locator('#content-confirm').check()
    click('#content-decide')
    expect(page.locator('#content-summary')).to_contain_text('Rejected')
    for fragment in ['Missing source', 'Add the source.', operator_email, 'admin@catalog.example.invalid']:
        expect(page.locator('#content-proposal-details')).to_contain_text(fragment)
    logout()

    login('operator')
    open_proposal('Rejected category')
    expect(page.locator('#content-proposal-details')).to_contain_text('Add the source.')
    expect(page.locator('#content-proposal-title')).to_be_disabled()
    click('#content-reopen')
    expect(page.locator('.workspace-alert[data-kind="info"] [data-alert-message]').last).to_contain_text('New draft created')
    expect(page.locator('#content-proposal-details')).to_be_hidden()
    expect(page.locator('#content-save')).to_be_enabled()
    click('#content-save')
    expect(page.locator('#content-summary')).to_contain_text('Draft')
    expect(page.locator('#content-proposal-details')).to_contain_text(operator_email)
    page.locator('#content-record-back').click()
    expect(page.locator('#content-proposals')).to_contain_text('Rejected')
    expect(page.locator('#content-proposals')).to_contain_text('Draft')
    logout()

    login('operator')
    published = catalog()
    hotel = next(row for row in published['places'] if row['publicId'] == 'hotel-shushupe')
    before = get_private('/api/v1/manage/catalog/place/' + hotel['entityId'] + '/')['body']['member']['snapshot']
    page.locator('#content-places').get_by_role('button', name='Shushupe Hotel', exact=True).click()
    wait()
    texts = details('Name and visitor information')
    texts.get_by_role('group', name='Spanish', exact=True).get_by_label('Place name', exact=True).fill('Synthetic hotel edit')
    page.locator('#content-back').dispatch_event('click')  # hidden on purpose: breadcrumbs and the sidebar drive it
    page.locator('#workspace-confirm [data-confirm-cancel]').click()
    expect(page.locator('#content-management')).to_be_visible()
    expect(texts.get_by_role('group', name='Spanish', exact=True).get_by_label('Place name', exact=True)).to_have_value('Synthetic hotel edit')

    with page.expect_response(lambda r: '/members/' in r.url and r.request.method == 'PUT') as response:
        click('#content-save')
    assert response.value.status == 200, response.value.text()
    after = response.value.json()['request']['places'][0]['snapshot']
    for key in before:
        if key != 'place_translations':
            assert before[key] == after[key], key
    assert before['place_translations'][0]['locale'] == after['place_translations'][0]['locale']
    click('#content-submit')
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_contain_text('publication checks')
    assert next(place for place in public_places() if place['id'] == 'hotel-shushupe')['name'] == 'Shushupe Hotel'
    for width in (320, 360):
        page.set_viewport_size({'width': width, 'height': 800})
        assert page.locator('body').evaluate('(node)=>node.scrollWidth<=window.innerWidth')
    page.locator('#content-record-title').scroll_into_view_if_needed()
    page.screenshot(path=str(evidence / 'draft-mobile.png'))
    for zone in ['UTC', 'America/Bogota']:
        zone_context = browser.new_context(viewport={'width': 1440, 'height': 1000}, timezone_id=zone)
        use_english_workspace(zone_context)
        zone_context.add_cookies(context.cookies())
        zone_page = zone_context.new_page()
        zone_page.goto(origin + '/workspace/')
        zone_page.wait_for_load_state('networkidle')
        zone_page.locator('#content-open').click()
        expect(zone_page.locator('#content-places')).to_contain_text('Shushupe Hotel')
        zone_page.locator('#content-places').get_by_role('button', name='Shushupe Hotel', exact=True).click()
        expect(zone_page.locator('#content-save')).to_be_enabled()
        expect(zone_page.locator('#content-editor .content-field-help').first).to_have_text('Local time (' + zone + ').')
        with zone_page.expect_response(lambda r: '/members/' in r.url and r.request.method == 'PUT') as saved_zone:
            zone_page.locator('#content-save').click()
        preserved = saved_zone.value.json()['request']['places'][0]['snapshot']
        assert preserved['root']['verified_at'] == before['root']['verified_at']
        assert preserved['root']['arrival_verified_at'] == before['root']['arrival_verified_at']
        zone_context.close()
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
    print('Real PostgreSQL/browser content workflow passed: draft privacy, explicit approval, exact before/after review, failed/stale-base approval denial, late-response privacy, safe text, operator/owner denials, bilingual public output, hotel snapshot preservation, honest publication validation, four-width administrator layout, keyboard search/error recovery, delayed-response focus preservation, proposal/review focus transitions, 24-row synthetic reflow, draft withdrawal/removal and UTC/Bogota date preservation. No external requests/page errors.')
