"""Anchored selection card: pointer, keyboard, resizing, modal and map fallback."""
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
root = Path(__file__).resolve().parents[1]
places = json.loads((root / 'src/data/places.json').read_text(encoding='utf-8'))
evidence = root / '.cache/place-card-review'
evidence.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    for width, height in [(360, 800), (1440, 900), (320, 568)]:
        page = browser.new_page(viewport={'width': width, 'height': height}, locale='es-PE')
        errors, external = [], []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.add_init_script('''
          Object.defineProperty(navigator,'permissions',{value:{query:async()=>({state:'denied'})}});
          Object.defineProperty(navigator,'geolocation',{value:{clearWatch(){},watchPosition(){throw Error('Unexpected location');}}});
        ''')
        module = page.request.get(origin + '/src/map/leaflet-adapter.ts').text()
        dependency = re.search(r'from\s+["\']([^"\']*/leaflet\.js\?v=[^"\']+)', module).group(1)
        hook = '<script type="module">import L from ' + json.dumps(dependency) + ';L.Map.addInitHook(function(){window.__cardMap=this;});</script>'
        def intercept(route):
            if urlparse(route.request.url).netloc != urlparse(origin).netloc:
                external.append(route.request.url)
                route.abort()
            elif route.request.resource_type == 'document':
                response = route.fetch()
                route.fulfill(response=response, body=response.text().replace('<head>', '<head>' + hook, 1))
            else:
                route.continue_()
        page.route('**/*', intercept)
        page.goto(origin + '/?tiles=off')
        settings(page).locator('#all-places').click()
        card = page.locator('#place-card')
        def assert_bounds():
            page.wait_for_function("Boolean(document.querySelector('#place-card').dataset.placement)")
            page.wait_for_function("""() => {
              const box=document.querySelector('#place-card').getBoundingClientRect();
              return box.x>=0 && box.y>=0 && box.right<=innerWidth && box.bottom<=innerHeight;
            }""")
            box = card.bounding_box()
            assert box['x'] >= 0 and box['y'] >= 0, box
            assert box['x'] + box['width'] <= width and box['y'] + box['height'] <= height, box
            assert card.locator('.place-card-content').evaluate('(node)=>node.scrollWidth <= node.clientWidth')
            for selector in ['#view-place', '#get-directions', '#close-place']:
                expect(page.locator(selector)).to_be_visible()
                assert page.locator(selector).bounding_box()['height'] >= 44
        for place in places:
            page.evaluate('point=>window.__cardMap.setView(point,14,{animate:false})', [place['latitude'], place['longitude']])
            if height < 640:
                # Browse the marker into the map area below the existing controls.
                page.evaluate('window.__cardMap.panBy([0,-70],{animate:false})')
            marker = page.locator(f'.place-marker[data-place-id="{place["id"]}"]')
            center = page.evaluate('window.__cardMap.getCenter()')
            marker.click()
            expect(card).to_be_visible()
            expect(page.locator('#place-name')).to_have_text(place['name'])
            expect(page.locator('#place-category')).to_have_text('Hoteles' if place['categoryId'] == 'hotels' else 'Atractivos')
            assert page.evaluate('window.__cardMap.getCenter()') == center
            assert_bounds()
            if height >= 640:
                assert card.get_attribute('data-placement') != 'compact'
            assert page.locator('#place-card').count() == 1
            page.screenshot(path=str(evidence / f'{place["id"]}-{width}.png'))
            page.locator('#view-place').click()
            expect(page.locator('#place-details:modal')).to_be_visible()
            page.locator('[data-close-details]').click()
            expect(card).to_be_visible()
            expect(page.locator('#view-place')).to_be_focused()
            page.keyboard.press('Escape')
            expect(card).to_be_hidden()
            expect(marker).to_be_focused()
        marker.press('Enter')
        expect(card).to_be_visible()
        choose_language(page, 'en')
        expect(page.locator('#place-category')).to_have_text('Hotels')
        expect(page.locator('#place-summary')).to_contain_text('S/120')
        page.evaluate('window.__cardMap.panBy([80,40],{animate:false})')
        assert_bounds()
        page.evaluate("Object.defineProperty(navigator,'share',{configurable:true,value:undefined});Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('Test-only denied');}}});")
        card.locator('[data-share-place]').click()
        expect(card.locator('[data-share-fallback]')).to_be_visible()
        assert_bounds()
        page.locator('#close-place').click()
        expect(card).to_be_hidden()
        assert not errors, errors
        assert not external, external
        page.close()
    page = browser.new_page(viewport={'width': 360, 'height': 800}, locale='es-PE')
    def without_map(route):
        parsed = urlparse(route.request.url)
        if parsed.netloc != urlparse(origin).netloc:
            route.abort()
        elif parsed.path == '/src/map/leaflet-adapter.ts':
            route.fulfill(content_type='application/javascript', body="export function createLeafletMap(){throw Error('Test-only renderer failure');}")
        else:
            route.continue_()
    page.route('**/*', without_map)
    page.goto(origin + '/?tiles=off')
    page.locator('#discover-places').click()
    page.locator('#discovery-all').click()
    page.locator('#category-places button').first.click()
    card = page.locator('#place-card')
    expect(card).to_be_visible()
    expect(card).to_have_attribute('data-placement', 'compact')
    box = card.bounding_box()
    assert box['x'] >= 0 and box['y'] >= 0 and box['x'] + box['width'] <= 360 and box['y'] + box['height'] <= 800
    page.screenshot(path=str(evidence / 'map-unavailable.png'))
    page.locator('#view-place').click()
    expect(page.locator('#place-details:modal')).to_be_visible()
    page.close()
    browser.close()
print('Passed: five places at three viewport sizes; anchored cards, summaries, actions, no camera jump, modal/focus return, Escape, keyboard, language and pan; zero external requests/page errors.')
