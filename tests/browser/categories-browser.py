"""Category discovery checks using only loopback requests and mocked location."""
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
if urlparse(origin).hostname not in ('127.0.0.1', 'localhost'):
    raise ValueError('Tests require a loopback development server.')
places = json.loads((Path(__file__).resolve().parents[2] / 'src/data/places.json').read_text(encoding='utf-8'))
evidence = Path(__file__).resolve().parents[2] / '.cache' / 'category-review'
evidence.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    reports = []
    for width, sparse, map_failed in [(360, False, False), (1440, False, False), (360, True, False), (360, False, True)]:
        page = browser.new_page(viewport={'width': width, 'height': 800}, locale='es-PE')
        errors, external = [], []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.add_init_script('''
          Object.defineProperty(navigator,'permissions',{value:{query:async()=>({state:'denied'})}});
          Object.defineProperty(navigator,'geolocation',{value:{clearWatch(){},watchPosition(){throw Error('Unexpected location request');}}});
        ''')
        source = page.request.get(origin + '/src/map/leaflet-adapter.ts').text()
        dependency = re.search(r'from\s+["\']([^"\']*/leaflet\.js\?v=[^"\']+)', source).group(1)
        hook = '<script type="module">import L from ' + json.dumps(dependency) + ';L.Map.addInitHook(function(){window.__categoryMap=this;});</script>'

        def intercept(route):
            parsed = urlparse(route.request.url)
            if parsed.netloc != urlparse(origin).netloc:
                external.append(route.request.url)
                route.abort()
            elif parsed.path == '/':
                response = route.fetch()
                route.fulfill(response=response, body=response.text().replace('<head>', '<head>' + hook, 1))
            elif parsed.path == '/catalog.json' and sparse:
                route.fulfill(json=places[:2])
            elif parsed.path == '/src/map/leaflet-adapter.ts' and map_failed:
                route.fulfill(content_type='application/javascript', body="export function createLeafletMap(){throw Error('Test-only map failure');}")
            else:
                route.continue_()

        page.route('**/*', intercept)
        page.goto(origin + '/?tiles=off')
        page.wait_for_load_state('networkidle')
        expect(page.locator('#discover-places')).to_be_enabled()
        assert page.locator('#catalog-status').inner_text() == ''
        if not map_failed:
            settings(page).locator('#radius-km').fill('1')
            page.locator('#radius-form button').click()
            before = page.evaluate('window.__categoryMap.getCenter()')
        page.locator('#discover-places').click()
        expect(page.locator('#catalog-discovery')).to_be_visible()
        bounds = page.locator('#catalog-discovery').bounding_box()
        assert bounds['x'] >= 0 and bounds['y'] >= 0 and bounds['x'] + bounds['width'] <= width
        assert bounds['y'] + bounds['height'] <= 800
        page.screenshot(path=str(evidence / f'grid-{width}-{sparse}-{map_failed}.png'))
        assert page.locator('#category-list button').count() == (1 if sparse else 2)
        if sparse:
            expect(page.locator('#category-empty')).to_be_hidden()
            page.locator('#discovery-all').click()
            assert page.locator('#category-places button').count() == 2
        else:
            assert page.locator('#category-list button').first.inner_text() == 'Atractivos (3)'
            page.locator('#category-list button').first.click()
            assert page.locator('#category-places button').count() == 3
        # Native dialog keeps keyboard focus inside; Escape restores the opener.
        page.keyboard.press('Tab')
        assert page.evaluate("document.activeElement.closest('#catalog-discovery') !== null")
        page.keyboard.press('Escape')
        expect(page.locator('#discover-places')).to_be_focused()
        if not map_failed:
            assert page.evaluate('window.__categoryMap.getCenter()') == before
            assert page.locator('#radius-km').input_value() == '1'
        choose_language(page, 'en')
        page.locator('#discover-places').click()
        if not sparse:
            assert page.locator('#category-results').inner_text() == 'Attractions: 3 places'
        assert page.locator('#category-places .place-row-name').first.inner_text() == "Cueva de las Lechuzas (Owls' Cave)"
        page.locator('#category-places button[data-place-id="sample-02"]').click()
        expect(page.locator('#catalog-discovery')).not_to_be_visible()
        expect(page.locator('#place-name')).to_have_text('Gloriapata Waterfall')
        if not map_failed:
            distance = page.evaluate('''point => {
              const map=window.__categoryMap;
              return map.project(map.getCenter()).distanceTo(map.project(point));
            }''', [places[1]['latitude'], places[1]['longitude']])
            assert distance <= 1.5, distance
            assert page.locator('#radius-km').input_value() == '1'
        choose_language(page, 'es')
        expect(page.locator('#place-name')).to_have_text('Catarata Gloriapata')
        page.locator('#close-place').click()
        page.locator('#discover-places').click()
        page.locator('#discovery-all').click()
        assert page.locator('#category-places button').count() == (2 if sparse else len(places))
        if not sparse:
            # Simulate a configured category becoming unavailable while browsing it.
            page.locator('#back-categories').click()
            page.locator('#category-list button').first.click()
            page.evaluate('''async () => {
              // Use the exact Vite module instance, including any HMR timestamp.
              const resource=performance.getEntriesByType('resource').find(entry=>new URL(entry.name).pathname==='/src/config/categories.ts');
              const {categories}=await import(resource.name);
              categories[0].id='test-only-unavailable';
              const language=document.querySelector('#language-select');
              language.value='en'; language.dispatchEvent(new Event('change'));
            }''')
            expect(page.locator('#category-places button')).to_have_count(len(places))
            assert page.locator('#category-results').inner_text() == f'All places: {len(places)} places'
        page.screenshot(path=str(evidence / f'category-{width}-{sparse}-{map_failed}.png'))
        assert not errors, errors
        assert not external, external
        reports.append({'width': width, 'sparse': sparse, 'map_failed': map_failed, 'errors': errors, 'external': external})
        page.close()
    browser.close()
    print(json.dumps(reports, indent=2))
