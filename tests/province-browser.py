"""Provider-free smoke checks against a running Astro dev server; requires Python Playwright."""
import argparse
from browser_controls import settings, choose_language
import json
import math
import re
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', default='http://127.0.0.1:4337')
origin = parser.parse_args().origin.rstrip('/')
if urlparse(origin).hostname not in ('127.0.0.1', 'localhost'):
    raise ValueError('Browser checks require a loopback development server.')
evidence = Path(__file__).resolve().parents[1] / '.cache' / 'boundary-review'
evidence.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    results = []
    for width, height in [(360, 800), (1440, 900)]:
        page = browser.new_page(viewport={'width': width, 'height': height}, locale='es-PE', has_touch=width < 768)
        page.add_init_script('''
          window.__locationCalls = 0;
          Object.defineProperty(navigator,'permissions',{value:{query:async()=>({state:'denied'})}});
          Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(){window.__locationCalls++;},watchPosition(){throw Error('Unexpected tracking');}}});
        ''')
        errors = []
        external = []
        requested_tiles = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        source = page.request.get(origin + '/src/map/leaflet-adapter.ts').text()
        dependency = re.search(r'from\s+["\']([^"\']*/leaflet\.js\?v=[^"\']+)', source).group(1)
        hook = '<script type="module">import L from ' + json.dumps(dependency) + ';window.__leaflet=L;L.Map.addInitHook(function(){window.__boundaryMap=this;});</script>'

        def intercept(route):
            request_url = route.request.url
            parsed = urlparse(request_url)
            if parsed.scheme in ('http', 'https') and parsed.netloc != urlparse(origin).netloc:
                external.append(request_url)
                route.abort()
            elif parsed.path.startswith('/test-tiles/'):
                requested_tiles.append(parsed.path)
                route.fulfill(status=200, content_type='image/svg+xml', body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#c5d8bd"/></svg>')
            elif parsed.path == '/':
                response = route.fetch()
                route.fulfill(response=response, body=response.text().replace('<head>', '<head>' + hook, 1))
            else:
                route.continue_()

        page.route('**/*', intercept)
        page.goto(origin + '/?tiles=off')
        page.wait_for_load_state('networkidle')
        page.wait_for_selector('#discovery-map[data-tile-mode="disabled"]')
        state = page.evaluate('''() => ({ center: window.__boundaryMap.getCenter(), zoom: window.__boundaryMap.getZoom(), minimum: window.__boundaryMap.getMinZoom(), maximum: window.__boundaryMap.getMaxZoom() })''')
        assert math.isclose(state['center']['lat'], -9.29532, abs_tol=1e-10), state
        assert math.isclose(state['center']['lng'], -75.99574, abs_tol=1e-10), state
        assert state['zoom'] == 14 and state['maximum'] == 19, state
        assert page.locator('#radius-km').input_value() == '15'
        assert page.locator('#place-list li:not([hidden])').count() == 4
        assert page.locator('.province-mask, .province-outline, .leaflet-province-mask-pane').count() == 0
        settings(page).locator('#all-places').click()
        assert page.locator('#place-list li:not([hidden])').count() == 5
        page.locator('#place-list button[data-place-id="sample-01"]').click()
        assert page.locator('#place-name').inner_text() == 'Cueva de las Lechuzas'
        choose_language(page, 'en')
        assert page.locator('#place-name').inner_text() == "Cueva de las Lechuzas (Owls' Cave)"
        assert page.locator('#all-places').get_attribute('aria-pressed') == 'true'
        page.locator('#close-place').click()
        assert page.locator('#place-card').is_hidden()
        # Allow the combined center-limit tolerance and pixel-origin rounding (under two pixels).
        page.evaluate('''() => {
          window.__viewportOverflow = () => {
            const map = window.__boundaryMap, bounds = map.options.maxBounds;
            const visible = map.getPixelBounds();
            const nw = map.project(bounds.getNorthWest()), se = map.project(bounds.getSouthEast());
            return [nw.x-visible.min.x,nw.y-visible.min.y,visible.max.x-se.x,visible.max.y-se.y];
          };
          window.__viewportWithinLimits = () => window.__viewportOverflow().every(value => value <= 2);
        }''')
        assert page.evaluate('window.__viewportWithinLimits()')
        edge_checks = page.evaluate('''() => {
          const map = window.__boundaryMap, b = map.options.maxBounds;
          const points = [b.getNorthWest(),b.getNorthEast(),b.getSouthWest(),b.getSouthEast()];
          return points.map(point => {
            map.setView(point,14,{animate:false});
            const events = [];
            const record = () => events.push({inside:window.__viewportWithinLimits(),overflow:window.__viewportOverflow(),zoom:map.getZoom()});
            map.on('moveend',record);
            for (let z=13;z>=map.getMinZoom();z--) map.setZoom(z,{animate:false});
            map.off('moveend',record);
            return {events,inside:window.__viewportWithinLimits()};
          });
        }''')
        assert all(check['inside'] and len(check['events']) == 14 - state['minimum'] and
                   all(event['inside'] for event in check['events']) for check in edge_checks), edge_checks
        # Mouse-wheel zoom and repeated zoom-out at the limit must stay in the rectangle.
        page.mouse.move(width - 30, height * 0.55)
        page.mouse.wheel(0, -120)
        page.wait_for_function('window.__boundaryMap.getZoom() > window.__boundaryMap.getMinZoom()')
        assert page.evaluate('window.__viewportWithinLimits()')
        page.evaluate('window.__boundaryMap.setZoom(window.__boundaryMap.getMinZoom(),{animate:false})')
        before = page.evaluate('window.__boundaryMap.getCenter()')
        page.mouse.wheel(0, 1200)
        page.wait_for_load_state('networkidle')
        assert page.evaluate('window.__boundaryMap.getCenter()') == before
        assert page.locator('.leaflet-control-zoom-out').get_attribute('aria-disabled') == 'true'
        assert page.evaluate('window.__viewportWithinLimits()')
        # Drag toward each screen edge; inspect intermediate moves, not only the final correction.
        page.evaluate('''() => {
          window.__dragBounds = [];
          window.__recordDrag = () => window.__dragBounds.push(window.__viewportWithinLimits());
          window.__boundaryMap.on('move',window.__recordDrag);
        }''')
        for destination in [(1,height*0.55),(width-1,height*0.55),(width-30,1),(width-30,height-1)]:
            page.mouse.move(width-30,height*0.55)
            page.mouse.down()
            page.mouse.move(*destination,steps=8)
            page.mouse.up()
        drag_bounds = page.evaluate('''() => {
          window.__boundaryMap.off('move',window.__recordDrag);
          return window.__dragBounds;
        }''')
        assert drag_bounds and all(drag_bounds), drag_bounds
        # Viewport rotation/resizing must recalculate the minimum zoom and keep all four edges inside.
        page.set_viewport_size({'width':height,'height':width})
        page.wait_for_function('window.__boundaryMap.getSize().x === ' + str(height))
        assert page.evaluate('window.__viewportWithinLimits()')
        page.set_viewport_size({'width':width,'height':height})
        page.wait_for_function('window.__boundaryMap.getSize().x === ' + str(width))
        assert page.evaluate('window.__viewportWithinLimits()')
        if width < 768:
            # Real Chromium touch input: zoom out from a corner and inspect each rendered frame.
            page.evaluate('window.__boundaryMap.setView(window.__boundaryMap.options.maxBounds.getNorthWest(),14,{animate:false})')
            touch = page.context.new_cdp_session(page)
            touches = lambda gap: [{'x':width/2-gap,'y':height*0.65,'id':1}, {'x':width/2+gap,'y':height*0.65,'id':2}]
            touch.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':touches(80)})
            pinch_frames = []
            for gap in [60,40,20]:
                touch.send('Input.dispatchTouchEvent', {'type':'touchMove','touchPoints':touches(gap)})
                page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
                pinch_frames.append(page.evaluate('window.__viewportOverflow()'))
            touch.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})
            page.wait_for_function('window.__viewportWithinLimits()')
            assert all(max(frame) <= 2 for frame in pinch_frames), pinch_frames
            assert page.evaluate('window.__boundaryMap.getMinZoom()') == state['minimum']
            # The same pinch can still zoom out when there is room around the center.
            page.evaluate('window.__boundaryMap.setView(window.__boundaryMap.options.maxBounds.getCenter(),14,{animate:false})')
            touch.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':touches(80)})
            touch.send('Input.dispatchTouchEvent', {'type':'touchMove','touchPoints':touches(20)})
            page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
            assert page.evaluate('window.__viewportWithinLimits()')
            touch.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})
            assert page.evaluate('window.__boundaryMap.getZoom()') < 14
            assert page.evaluate('window.__boundaryMap.getMinZoom()') == state['minimum']
        # Exercise standard Leaflet tiles against loopback-only generated images.
        page.evaluate('''() => {
          window.__testTiles = window.__leaflet.tileLayer('/test-tiles/{z}/{x}/{y}.png', {
            maxZoom:19, noWrap:true, keepBuffer:0, updateWhenIdle:true, updateWhenZooming:false,
            detectRetina:false
          }).addTo(window.__boundaryMap);
        }''')
        page.wait_for_load_state('networkidle')
        page.evaluate('window.__boundaryMap.setZoom(window.__boundaryMap.getMinZoom())')
        page.wait_for_load_state('networkidle')
        assert requested_tiles, 'Mock tile layer made no viewport requests'
        has_neighbors = page.evaluate('''async () => {
          const {provinceRegion} = await import('/src/domain/region.ts');
          const map = window.__boundaryMap;
          map.setView(map.options.maxBounds.getNorthWest(),map.getMinZoom(),{animate:false});
          const bounds = map.getBounds();
          return [bounds.getNorthWest(),bounds.getNorthEast(),bounds.getSouthWest(),bounds.getSouthEast()]
            .some(p => !provinceRegion.contains({latitude:p.lat,longitude:p.lng}));
        }''')
        assert has_neighbors, 'Neighboring background tiles must remain visible at the provincial edge'
        page.wait_for_load_state('networkidle')
        # The whole rectangular viewport must have loaded background imagery without blank cutouts.
        page.wait_for_function('''() => {
          const map = document.querySelector('#discovery-map').getBoundingClientRect();
          const images = [...document.querySelectorAll('.leaflet-tile-pane img.leaflet-tile-loaded')]
            .filter(image => image.complete && image.naturalWidth > 0).map(image => image.getBoundingClientRect());
          return [0.01,0.25,0.5,0.75,0.99].every(x => [0.01,0.25,0.5,0.75,0.99].every(y => {
            const px=map.left+map.width*x, py=map.top+map.height*y;
            return images.some(rect => px>=rect.left && px<=rect.right && py>=rect.top && py<=rect.bottom);
          }));
        }''')
        page.screenshot(path=str(evidence / f'province-{width}.png'), full_page=True)
        assert not errors, errors
        assert not external, external
        assert page.evaluate('window.__locationCalls') == 0
        results.append({'viewport': [width,height], 'initial': state, 'mock_tile_requests': len(requested_tiles), 'external_requests': external, 'errors': errors})
        page.close()
    browser.close()
    (evidence / 'browser-results.json').write_text(json.dumps(results, indent=2))
    print(json.dumps(results, indent=2))
