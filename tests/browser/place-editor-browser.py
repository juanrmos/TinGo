"""Place editor form over synthetic data: no database, server session or real catalog.

Run with the isolated access fixture, for example:
python skills/06-webapp-testing/scripts/with_server.py --server "node scripts/astro.mjs dev --root tests/browser/fixtures/access-site --host 127.0.0.1 --port 4358" --port 4358 -- python tests/browser/place-editor-browser.py
"""
import argparse
import datetime
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from browser_controls import use_english_workspace

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', default='http://127.0.0.1:4358')
origin = parser.parse_args().origin.rstrip('/')
if urlparse(origin).hostname != '127.0.0.1':
    raise ValueError('Isolated loopback access fixture required')
today = datetime.datetime.now(datetime.timezone.utc).date().isoformat()

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    context = browser.new_context(viewport={'width': 1280, 'height': 1000}, timezone_id='UTC')
    use_english_workspace(context)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('**/*', lambda route: route.continue_() if urlparse(route.request.url).netloc == urlparse(origin).netloc else route.abort())

    def open_editor(kind='restaurant', sources=0, confirm='accept'):
        page.goto(f'{origin}/place-editor/?kind={kind}&sources={sources}&confirm={confirm}')
        page.wait_for_selector('html[data-ready="true"]', timeout=90000)
    def step(index):
        page.locator('#content-editor .content-step').nth(index).click()
    def section(name):
        return page.locator(f'#content-editor details[data-section="{name}"]')
    def state():
        return page.evaluate('window.__editor.read()')
    dialog = page.locator('.content-item-dialog')
    def done():
        dialog.get_by_role('button', name='Done', exact=True).click()
    def add_menu_section(name):
        step(3)
        section('menu').get_by_role('button', name='Add menu section', exact=True).click()
        dialog.get_by_role('group', name='Spanish', exact=True).get_by_label('Section name', exact=True).fill(name)
        done()
    def add_source():
        step(2)
        section('sources').get_by_role('button', name='Add source', exact=True).click()
        dialog.get_by_label('Reference source', exact=True).select_option(label='Synthetic source')
        done()

    # --- A new restaurant shows only what a restaurant needs.
    open_editor('restaurant')
    expect(page.locator('#content-editor .content-step')).to_have_count(5)
    legends = page.locator('#content-editor details[data-section="basic"] > fieldset > legend').all_inner_texts()
    assert legends == ['Place', 'Address and map', 'Visitor entrance', 'Verification and admission'], legends
    assert page.get_by_label('Admission', exact=True).count() == 0, 'admission belongs to attractions'
    assert section('menu').count() == 1 and section('lodging').count() == 0
    assert 'Dishes and prices' in section('items').locator('summary').inner_text()
    step(3)
    section('items').get_by_role('button', name='Add item', exact=True).click()
    kinds = dialog.get_by_label('Item type', exact=True).locator('option').all_inner_texts()
    assert 'Dish' in kinds and 'Other' in kinds and 'Room' not in kinds and 'Admission' not in kinds, kinds
    expect(dialog.get_by_label('Highlighted dish', exact=True)).to_be_visible()
    expect(dialog.get_by_label('Guests (rooms only)', exact=True)).to_have_count(0)
    # A dish needs a menu section: Done keeps the dialog open until the form is valid.
    done()
    expect(dialog).to_be_visible()
    dialog.get_by_role('button', name='Cancel', exact=True).click()
    expect(dialog).to_have_count(0)
    assert state()['price_items'] == [] if 'price_items' in state() else True
    expect(section('items').locator('.content-compact-row')).to_have_count(0)

    # --- Cancel restores the state; Done adds the record.
    step(2)
    section('images').get_by_role('button', name='Add image', exact=True).click()
    dialog.get_by_label('Image', exact=True).select_option(label='Synthetic photo')
    dialog.get_by_role('button', name='Cancel', exact=True).click()
    expect(section('images').locator('.content-compact-row')).to_have_count(0)
    assert state().get('place_media', []) == []
    section('images').get_by_role('button', name='Add image', exact=True).click()
    dialog.get_by_label('Image', exact=True).select_option(label='Synthetic photo')
    dialog.get_by_role('group', name='Spanish', exact=True).get_by_label('Image description', exact=True).fill('Fachada del local.')
    done()
    expect(section('images').locator('.content-compact-row')).to_have_count(1)
    assert state()['place_media'][0]['is_primary'] is True

    # --- With no source registered, registering one comes first and the new source starts with today's date.
    section('sources').get_by_role('button', name='Add source', exact=True).click()
    expect(dialog.locator('#content-source-options')).to_be_visible()
    dialog.locator('#content-source-title').fill('Municipal tourism office')
    dialog.locator('#content-source-url').fill('https://example.invalid/office')
    dialog.locator('#content-source button[type="submit"]').click()
    expect(dialog.get_by_label('Reference source', exact=True)).not_to_have_value('')
    expect(dialog.get_by_label('Checked on', exact=True)).to_have_value(today)
    done()
    assert len(state()['place_sources']) == 1

    # --- Suggested services are stored as ordinary features in both languages.
    step(3)
    features = section('features')
    expect(features.locator('[data-suggestion="delivery"]')).to_be_visible()
    assert features.locator('[data-suggestion="wifi"]').count() == 0 and features.locator('[data-suggestion="guide"]').count() == 0
    features.locator('[data-suggestion="delivery"]').check()
    expect(features.locator('.content-compact-row')).to_have_count(1)
    translations = {(t['locale'], t['description']) for t in state()['place_feature_translations']}
    assert translations == {('es', 'Reparto a domicilio'), ('en', 'Delivery')}, translations
    features.locator('[data-suggestion="delivery"]').uncheck()
    expect(features.locator('.content-compact-row')).to_have_count(0)
    assert state()['place_features'] == []

    # --- Menu section, dish and a price: the quote inherits the place's source and date.
    add_menu_section('Platos de fondo')
    section('items').get_by_role('button', name='Add item', exact=True).click()
    dialog.get_by_label('Menu section (dishes only)', exact=True).select_option(label='Platos de fondo')
    spanish = dialog.get_by_role('group', name='Spanish', exact=True)
    spanish.get_by_label('Item name', exact=True).fill('Juane')
    spanish.get_by_label('Features or dish description', exact=True).fill('Arroz con gallina envuelto en bijao')
    dialog.get_by_label('Highlighted dish', exact=True).check()
    dialog.get_by_role('button', name='Add price', exact=True).click()
    dialog.get_by_label('Amount / from amount', exact=True).fill('20')
    done()
    expect(section('items').locator('.content-compact-row')).to_have_count(1)
    quote = state()['price_quotes'][0]
    assert quote['source_id'] and quote['checked_on'] == today and quote['charging_unit'] == 'dish', quote

    # --- Review lists what is missing, with Fix buttons that go to the right step, and keeps advice apart.
    step(4)
    review = page.locator('.content-review-step')
    expect(review.locator('li').first).to_be_visible()
    assert 'featured dish' not in review.inner_text(), 'the featured dish is complete'
    review.locator('li button', has_text='Fix').first.click()
    expect(page.locator('#content-editor .content-step[aria-current="step"]')).to_contain_text('Location')

    # --- Section headings are fixed, not collapsible.
    section('basic').locator('summary').click()
    expect(page.get_by_label('Category', exact=True)).to_be_visible()

    # --- A complete restaurant has nothing pending, only optional advice.
    page.get_by_label('Category', exact=True).select_option(label='Synthetic category')
    for label, value in [('Map latitude', '-9.295'), ('Map longitude', '-75.995'), ('Visitor entrance latitude', '-9.295'), ('Visitor entrance longitude', '-75.995')]:
        page.get_by_label(label, exact=True).fill(value)
    page.get_by_label('Entrance verified on', exact=True).fill(f'{today}T10:00')
    page.get_by_label('Place information verified on', exact=True).fill(f'{today}T10:00')
    step(1)
    es = page.get_by_role('group', name='Spanish', exact=True)
    es.get_by_label('Place name', exact=True).fill('Sabor Selvatico')
    es.get_by_label('Description', exact=True).fill('Cocina amazonica.')
    step(4)
    pending = page.locator('.content-review-step ul').first.inner_text()
    assert 'Nothing is missing' in pending, pending
    advice = page.locator('.content-review-step h5 + ul').inner_text()
    assert 'opening hours' in advice and 'phone or WhatsApp' in advice, advice

    # --- Changing the kind asks first; accepting clears what belongs to the old kind, declining keeps everything.
    step(0)
    page.get_by_label('Place type', exact=True).select_option(label='Hotel or lodging')
    page.wait_for_function('window.__editor.asked().length > 0')
    snapshot = state()
    assert snapshot['root']['kind'] == 'lodging' and snapshot['menu_sections'] == [] and snapshot['price_items'] == [], snapshot['root']
    open_editor('restaurant', confirm='reject')
    add_menu_section('Entradas')
    step(0)
    page.get_by_label('Place type', exact=True).select_option(label='Hotel or lodging')
    page.wait_for_function('window.__editor.asked().length > 0')
    snapshot = state()
    assert snapshot['root']['kind'] == 'restaurant' and len(snapshot['menu_sections']) == 1
    expect(page.get_by_label('Place type', exact=True)).to_have_value('restaurant')

    # --- Other kinds show their own sections.
    open_editor('lodging')
    assert section('lodging').count() == 1 and section('menu').count() == 0
    assert 'Rooms and rates' in section('items').locator('summary').inner_text()
    step(3)
    expect(page.get_by_label('Booking URL (optional)', exact=True)).to_be_visible()
    section('items').get_by_role('button', name='Add item', exact=True).click()
    expect(dialog.get_by_label('Guests (rooms only)', exact=True)).to_be_visible()
    expect(dialog.get_by_label('Highlighted dish', exact=True)).to_have_count(0)
    dialog.get_by_role('button', name='Cancel', exact=True).click()

    open_editor('attraction')
    expect(page.get_by_label('Admission', exact=True)).to_have_count(1)
    assert section('menu').count() == 0 and section('lodging').count() == 0
    assert 'Admission prices' in section('items').locator('summary').inner_text()

    open_editor('other')
    assert page.locator('[data-suggestion]').count() == 0
    step(3)
    section('items').get_by_role('button', name='Add item', exact=True).click()
    assert dialog.get_by_label('Item type', exact=True).locator('option').all_inner_texts()[-1] == 'Other'

    assert errors == [], errors
    browser.close()
print('place editor browser checks passed')
