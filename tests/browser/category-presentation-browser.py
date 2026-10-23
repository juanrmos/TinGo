"""Category icons, filters, translated labels and selection; loopback only."""
import argparse
from browser_controls import settings, choose_language
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', default='http://127.0.0.1:4337')
origin = parser.parse_args().origin.rstrip('/')
if urlparse(origin).hostname not in ('localhost', '127.0.0.1'):
    raise ValueError('Loopback server required.')
evidence = Path(__file__).resolve().parents[2] / '.cache/category-presentation'
evidence.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    for width, height in [(360, 800), (1440, 900)]:
        context = browser.new_context(viewport={'width': width, 'height': height}, locale='es-PE')
        context.add_init_script('''
          Object.defineProperty(navigator,'permissions',{value:{query:async()=>({state:'denied'})}});
          Object.defineProperty(navigator,'geolocation',{value:{clearWatch(){},watchPosition(){throw Error('Unexpected geolocation');}}});
        ''')
        page = context.new_page()
        errors, external = [], []
        page.on('pageerror', lambda error: errors.append(str(error)))
        def intercept(route):
            if urlparse(route.request.url).netloc != urlparse(origin).netloc:
                external.append(route.request.url)
                route.abort()
            else:
                route.continue_()
        page.route('**/*', intercept)
        page.goto(origin + '/?tiles=off')
        filters = page.locator('#map-category-filters')
        hotels = filters.locator('[data-map-category="hotels"]')
        attractions = filters.locator('[data-map-category="natural-attractions"]')
        all_categories = filters.locator('[data-map-category=""]')
        expect(hotels).to_be_enabled()
        settings(page).locator('#all-places').click()
        expect(page.locator('.place-marker')).to_have_count(5)
        assert page.locator('.place-marker svg').count() == 5
        assert filters.locator('button[aria-pressed="true"]').count() == 1
        for button in filters.locator('button').all():
            assert button.bounding_box()['height'] >= 44
        hotels.click()
        expect(page.locator('.place-marker')).to_have_count(2)
        expect(page.locator('#place-list li:not([hidden])')).to_have_count(2)
        expect(hotels).to_have_attribute('aria-pressed', 'true')
        assert page.locator('.place-pin.category-hotels').count() == 2
        expect(page.locator('#place-list button[data-place-id="hotel-villa-rosa"] .place-row-meta')).to_contain_text('S/120')
        page.locator('#place-list button[data-place-id="hotel-villa-rosa"]').click()
        marker = page.locator('.place-marker[data-place-id="hotel-villa-rosa"]')
        expect(marker).to_have_attribute('aria-pressed', 'true')
        expect(page.locator('#place-card')).to_be_visible()
        expect(page.locator('#place-list button[data-place-id="hotel-villa-rosa"]')).to_have_attribute('aria-pressed', 'true')
        expect(page.locator('#place-name')).to_have_text('Grand Hotel Villa Rosa')
        page.locator('#view-place').click()
        expect(page.locator('#place-details:modal')).to_be_visible()
        page.locator('[data-close-details]').click()
        expect(hotels).to_have_attribute('aria-pressed', 'true')
        attractions.click()
        expect(page.locator('#place-card')).to_be_hidden()
        expect(page.locator('.place-marker')).to_have_count(3)
        expect(page.locator('#place-list li:not([hidden])')).to_have_count(3)
        choose_language(page, 'en')
        expect(attractions).to_contain_text('Attractions')
        all_categories.click()
        expect(page.locator('.place-marker')).to_have_count(5)
        expect(page.locator('.place-marker[data-place-id="sample-02"] .place-map-label')).to_have_text('Gloriapata Waterfall')
        page.locator('.places-list summary').click()
        if not page.locator('.places-list').evaluate('(node)=>node.open'):
            page.locator('.places-list summary').click()
        page.locator('#place-list button[data-place-id="sample-02"]').click()
        selected = page.locator('.place-marker[data-place-id="sample-02"]')
        expect(page.locator('#place-card')).to_be_visible()
        page.locator('#close-place').click()
        choose_language(page, 'es')
        # Keyboard selection works after markers were removed and re-added.
        marker = page.locator('.place-marker[data-place-id="hotel-villa-rosa"]')
        marker.focus()
        marker.press('Space')
        expect(page.locator('#place-name')).to_have_text('Grand Hotel Villa Rosa')
        page.locator('#close-place').click()
        for _ in range(3):
            zoom_out = page.locator('.leaflet-control-zoom-out')
            if zoom_out.get_attribute('aria-disabled') == 'true':
                break
            zoom_out.click()
        boxes = page.locator('.place-marker.is-label-visible .place-map-label').evaluate_all('(nodes)=>nodes.map(node=>{const r=node.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};})')
        for index, a in enumerate(boxes):
            for b in boxes[index + 1:]:
                assert not (a['left'] < b['right'] and a['right'] > b['left'] and a['top'] < b['bottom'] and a['bottom'] > b['top'])
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.screenshot(path=str(evidence / f'map-{width}.png'))
        page.locator('#discover-places').click()
        expect(page.locator('#category-list button')).to_have_count(2)
        page.screenshot(path=str(evidence / f'categories-{width}.png'))
        page.locator('#category-list button').filter(has_text='Hoteles').click()
        expect(page.locator('#category-places .place-row-name')).to_have_count(2)
        page.screenshot(path=str(evidence / f'hotels-{width}.png'))
        assert not errors, errors
        assert not external, external
        context.close()
    browser.close()
print('Passed: category icons, visible filters, map/list counts, price summaries, selected state, keyboard, language, label collisions and modals at mobile/desktop; zero external requests/page errors.')
