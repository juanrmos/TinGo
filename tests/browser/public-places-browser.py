"""Place modal, tourist content and history checks with local images and mocked location."""
import argparse
from browser_controls import settings, choose_language
import json
import re
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', default='http://127.0.0.1:4337')
origin = parser.parse_args().origin.rstrip('/')
if urlparse(origin).hostname not in ('localhost', '127.0.0.1'):
    raise ValueError('Loopback server required.')
root = Path(__file__).resolve().parents[2]
places = json.loads((root / 'src/data/places.json').read_text(encoding='utf-8'))
approved_images = set(json.loads((root / 'src/config/public-media.json').read_text(encoding='utf-8'))['approvedImages'])
evidence = root / '.cache/public-place-review'
evidence.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    errors, external = [], []

    def monitor(page, capture_map=False):
        page.on('pageerror', lambda error: errors.append(str(error)))
        hook = ''
        if capture_map:
            module = page.request.get(origin + '/src/map/leaflet-adapter.ts').text()
            dependency = re.search(r'from\s+["\']([^"\']*/leaflet\.js\?v=[^"\']+)', module).group(1)
            hook = '<script type="module">import L from ' + json.dumps(dependency) + ';L.Map.addInitHook(function(){window.__modalMap=this;});</script>'
        def intercept(route):
            if urlparse(route.request.url).netloc != urlparse(origin).netloc:
                external.append(route.request.url)
                route.abort()
            elif capture_map and route.request.resource_type == 'document':
                response = route.fetch()
                route.fulfill(response=response, body=response.text().replace('<head>', '<head>' + hook, 1))
            else:
                route.continue_()
        page.route('**/*', intercept)

    for lang in ('es', 'en'):
        context = browser.new_context(java_script_enabled=False)
        page = context.new_page()
        monitor(page)
        for place in places:
            response = page.goto(f'{origin}/{lang}/places/{place["id"]}/?tiles=off')
            assert response.status == 200
            modal = page.locator('#place-details')
            expect(modal).to_be_visible()
            expect(modal.locator('h1')).to_have_text(place['nameEn'] if lang == 'en' else place['name'])
            expect(modal.locator('.place-text').first).to_have_text(place['descriptionEn'] if lang == 'en' else place['description'])
            assert modal.locator('dd').count() == 0
            if place['categoryId'] == 'hotels':
                expect(modal.locator('.hotel-rooms li')).to_have_count(4 if place['id'] == 'hotel-shushupe' else 8)
                expect(modal.locator('a[href^="tel:"]')).to_be_visible()
                assert modal.locator('.detail-hotel').count() == 1
                if place['id'] == 'hotel-villa-rosa':
                    expect(modal.locator('.hotel-rate')).to_contain_text('S/120')
                else:
                    assert 'S/' not in modal.locator('.hotel-rooms').inner_text()
            else:
                expect(modal.locator('.detail-visit')).to_contain_text('S/')
            if place['id'] == 'sample-01':
                image = modal.locator('img')
                expect(image).to_have_count(1)
                assert image.get_attribute('alt')
                assert image.get_attribute('src') in approved_images
                assert page.request.get(origin + image.get_attribute('src')).status == 200
                expect(modal.locator('[data-photo-unavailable]')).to_have_count(0)
            else:
                expect(modal.locator('img')).to_have_count(0)
                expect(modal.locator('[data-photo-unavailable]')).to_be_visible()
            assert modal.locator('details').get_attribute('open') is None
            for source in place['sources']:
                expect(modal.locator('.detail-sources a').filter(has_text=source['title'])).to_have_attribute('href', source['url'])
        assert page.goto(f'{origin}/{lang}/places/missing/').status == 404
        context.close()

    for width, height in [(360, 800), (1440, 900)]:
        context = browser.new_context(viewport={'width': width, 'height': height}, locale='es-PE')
        context.add_init_script('''
          window.__geoCalls = 0;
          window.__documentToken = Math.random();
          Object.defineProperty(navigator,'permissions',{value:{query:async()=>({state:'granted'})}});
          Object.defineProperty(navigator,'geolocation',{value:{watchPosition(){window.__geoCalls++;return 0;},clearWatch(){}}});
          Object.defineProperty(navigator,'share',{configurable:true,value:undefined});
          Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('Test-only denied');}}});
          localStorage.setItem('tingo.locale','es');
        ''')
        page = context.new_page()
        monitor(page, capture_map=True)
        page.goto(origin + '/en/places/sample-03/?tiles=off')
        modal = page.locator('#place-details')
        expect(page.locator('#place-details:modal')).to_be_visible()
        page.wait_for_function("document.querySelector('#discovery-map').dataset.markerCount === '5'")
        assert page.evaluate('window.__geoCalls') == 0
        expect(modal.locator('h1')).to_have_text('Honolulu Waterfall')
        expect(modal.locator('img')).to_have_count(0)
        expect(modal.locator('[data-photo-unavailable]')).to_be_visible()
        assert page.locator('main').evaluate('(node)=>getComputedStyle(node).filter') == 'blur(6px)'
        bounds = modal.bounding_box()
        assert bounds['x'] >= 0 and bounds['y'] >= 0
        assert bounds['x'] + bounds['width'] <= width and bounds['y'] + bounds['height'] <= height
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        url = urlparse(modal.locator('#detail-directions').get_attribute('href'))
        assert url.netloc == 'www.google.com'
        assert 'origin=' not in url.query and 'dir_action=navigate' in url.query
        page.screenshot(path=str(evidence / f'modal-{width}.png'))
        token = page.evaluate('window.__documentToken')
        for _ in range(12):
            page.keyboard.press('Tab')
            assert page.evaluate("document.querySelector('#place-details').contains(document.activeElement)")
        page.keyboard.press('Escape')
        expect(modal).to_be_hidden()
        expect(page.locator('#place-card')).to_be_visible()
        assert page.locator('#place-card').get_attribute('data-place-id') == 'sample-03'
        assert page.evaluate('window.__geoCalls') == 0
        assert page.locator('#view-place').evaluate('(node)=>node===document.activeElement')
        # A modal opened from the map preserves the actual document and map controls.
        settings(page).locator('#radius-km').fill('1')
        page.locator('#radius-form button').click()
        page.evaluate('window.__modalMap.panBy([25, 15], {animate:false})')
        camera = page.evaluate('window.__modalMap.getCenter()')
        page.locator('#view-place').click()
        expect(page.locator('#place-details:modal')).to_be_visible()
        assert page.evaluate('window.__documentToken') == token
        assert page.evaluate('window.__modalMap.getCenter()') == camera
        expect(modal.locator('[data-public-place-link][lang="es"]')).to_be_visible()
        modal.locator('[data-public-place-link][lang="es"]').click()
        expect(modal.locator('h1')).to_have_text('Catarata Honolulu')
        assert '/es/places/sample-03/' in page.url
        modal.locator('[data-share-place]').click()
        expect(modal.locator('[data-share-url]')).to_have_value(origin + '/es/places/sample-03/')
        expect(modal.locator('[data-share-status]')).to_have_text('Puedes seleccionar y copiar este enlace.')
        page.evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>window.__copied=value}})")
        modal.locator('[data-share-place]').click()
        expect(modal.locator('[data-share-status]')).to_have_text('Enlace copiado.')
        page.evaluate("Object.defineProperty(navigator,'share',{value:async()=>{throw new DOMException('Cancelled','AbortError')}})")
        modal.locator('[data-share-place]').click()
        expect(modal.locator('[data-share-status]')).to_be_empty()
        modal.locator('[data-close-details]').click()
        expect(modal).to_be_hidden()
        expect(page.locator('#radius-km')).to_have_value('1')
        assert page.evaluate('window.__modalMap.getCenter()') == camera
        page.go_forward()
        expect(page.locator('#place-details:modal')).to_be_visible()
        expect(modal.locator('h1')).to_have_text('Catarata Honolulu')
        page.reload()
        expect(page.locator('#place-details:modal')).to_be_visible()
        assert page.evaluate('window.__geoCalls') == 0
        for hotel in [place for place in places if place['categoryId'] == 'hotels']:
            modal.locator('[data-close-details]').click()
            page.locator('#discover-places').click()
            page.locator('#discovery-all').click()
            page.locator(f'#category-places button[data-place-id="{hotel["id"]}"]').click()
            expect(page.locator('#place-name')).to_have_text(hotel['name'])
            hotel_token = page.evaluate('window.__documentToken')
            page.locator('#view-place').click()
            expect(page.locator('#place-details:modal')).to_be_visible()
            expect(modal.locator('h1')).to_have_text(hotel['name'])
            expect(modal.locator('.hotel-rooms')).to_be_visible()
            assert page.evaluate('window.__documentToken') == hotel_token
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert modal.evaluate('(node)=>node.scrollWidth <= node.clientWidth')
            expect(modal.locator('img')).to_have_count(0)
            expect(modal.locator('[data-photo-unavailable]')).to_be_visible()
            page.screenshot(path=str(evidence / f'{hotel["id"]}-{width}.png'))
            modal.locator('.hotel-rooms').scroll_into_view_if_needed()
            page.screenshot(path=str(evidence / f'{hotel["id"]}-rooms-{width}.png'))
            expect(modal.locator('a[href^="tel:"]')).to_have_attribute('href', 'tel:+51987604849' if hotel['id'] == 'hotel-shushupe' else 'tel:+51941656297')
            assert modal.locator('.detail-visit h2').first.inner_text() == 'Precio por noche'
            assert page.evaluate('window.__geoCalls') == 0
        context.close()

    assert not external, external
    assert not errors, errors
    print(f'Passed: {len(places) * 2} no-JavaScript modal pages and local images; mobile/desktop modal, blur, focus trap, Escape/close, map preservation, history, reload, locale and sharing; zero external requests/page errors.')
    browser.close()
