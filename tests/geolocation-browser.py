"""Geolocation UI checks with mocked browser APIs and all external requests blocked."""
import argparse
from browser_controls import settings, choose_language
import json
import re
from pathlib import Path
from urllib.parse import urlparse
from urllib.parse import parse_qs
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', default='http://127.0.0.1:4337')
origin = parser.parse_args().origin.rstrip('/')
if urlparse(origin).hostname not in ('127.0.0.1', 'localhost'):
    raise ValueError('Tests require a loopback development server.')
evidence = Path(__file__).resolve().parents[1] / '.cache' / 'geolocation-review'
evidence.mkdir(parents=True, exist_ok=True)

MOCKS = '''(() => {
  const config = __CONFIG__;
  window.__geo = {calls:0, queries:0, watches:0, options:[], explanations:[], callbacks:[], writes:[]};
  const nativeSetItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function(key,value) {
    window.__geo.writes.push({key,value});
    return nativeSetItem.call(this,key,value);
  };
  if (config.denyStorage) Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Test-only denied storage','SecurityError');}});
  if (config.insecure) Object.defineProperty(window,'isSecureContext',{value:false});
  Object.defineProperty(navigator,'permissions',{value:config.permission==='missing'?undefined:{query:async()=>{
    window.__geo.queries++;
    if(config.permission==='reject') throw new TypeError('Test-only unsupported permission');
    if(config.permission==='held') return new Promise(resolve => { window.__resolvePermission = state => resolve({state}); });
    return {state:config.permission};
  }}});
  Object.defineProperty(navigator,'geolocation',{value:config.unsupported?undefined:{
    getCurrentPosition(success,failure,options) {
      const help=document.querySelector('#location-help'), panel=document.querySelector('.map-heading');
      const rect=help.getBoundingClientRect(), clip=panel.getBoundingClientRect();
      window.__geo.calls++;
      window.__geo.options.push(options);
      window.__geo.explanations.push({text:help.textContent,visible:rect.top>=clip.top && rect.bottom<=clip.bottom && rect.bottom<=innerHeight});
      window.__geo.callbacks.push({success,failure});
    },
    watchPosition(){window.__geo.watches++;throw new Error('Unexpected continuous tracking');}
  }});
  window.__resolveLocation=(latitude,longitude,index=window.__geo.callbacks.length-1)=>window.__geo.callbacks[index].success({coords:{latitude,longitude,accuracy:10}});
  window.__failLocation=(code,index=window.__geo.callbacks.length-1)=>window.__geo.callbacks[index].failure({code,message:'Test-only error; never show this raw message'});
})();'''

def center(page):
    return page.evaluate('window.__testMap.getCenter()')

def assert_center(page, latitude, longitude):
    # Leaflet's same-zoom pan rounds the pixel offset; compare rendered map pixels.
    distance = page.evaluate('''point => {
      const map=window.__testMap;
      return map.project(map.getCenter()).distanceTo(map.project(point));
    }''',[latitude,longitude])
    assert distance <= 1.5, (center(page),distance)

def settle(page):
    page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))))')

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    reports = []

    def scenario(name, *, width=360, coarse=True, permission='prompt', deny_storage=False, unsupported=False, insecure=False):
        page = browser.new_page(viewport={'width':width,'height':800}, has_touch=coarse, locale='es-PE')
        requests, errors, external = [], [], []
        page.on('pageerror', lambda error: errors.append(str(error)))
        config = {'permission':permission,'denyStorage':deny_storage,'unsupported':unsupported,'insecure':insecure}
        page.add_init_script(MOCKS.replace('__CONFIG__', json.dumps(config)))
        source = page.request.get(origin+'/src/map/leaflet-adapter.ts').text()
        dependency = re.search(r'from\s+["\']([^"\']*/leaflet\.js\?v=[^"\']+)', source).group(1)
        hook = '<script type="module">import L from '+json.dumps(dependency)+';L.Map.addInitHook(function(){window.__testMap=this;});</script>'

        def intercept(route):
            parsed = urlparse(route.request.url)
            requests.append({'url':route.request.url,'body':route.request.post_data})
            if parsed.netloc != urlparse(origin).netloc:
                external.append(route.request.url)
                route.abort()
            elif parsed.path == '/':
                response = route.fetch()
                route.fulfill(response=response,body=response.text().replace('<head>','<head>'+hook,1))
            else:
                route.continue_()

        page.route('**/*',intercept)
        page.goto(origin+'/?tiles=off')
        page.wait_for_selector('#discovery-map[data-tile-mode="disabled"]')
        page.wait_for_load_state('networkidle')
        settle(page)

        def complete():
            data = page.evaluate('({calls:__geo.calls,queries:__geo.queries,watches:__geo.watches,options:__geo.options,explanations:__geo.explanations,writes:__geo.writes,sessionKeys:Object.keys(sessionStorage)})')
            assert not errors, errors
            assert not external, external
            assert data['watches'] == 0
            assert data['sessionKeys'] == []
            assert all(write['key']=='tingo.locale' and write['value'] in ('es','en') for write in data['writes']), data['writes']
            assert all(option=={'maximumAge':0,'timeout':10000,'enableHighAccuracy':False} for option in data['options'])
            # Examine outgoing traffic, not downloaded source code that contains public marker coordinates.
            for request in requests:
                value = request['url']+(request['body'] or '')
                assert not any(token in value for token in ['-9.3289','-76.0274','latitude=','longitude=','geolocation=']), request
            reports.append({'case':name,'calls':data['calls'],'queries':data['queries'],'external_requests':len(external),'page_errors':errors})
            page.unroute_all(behavior='wait')
            page.close()

        return page, complete

    page, complete = scenario('desktop automatic success',width=1440,coarse=False)
    assert page.evaluate('__geo.calls') == 1 and page.evaluate('__geo.queries') == 1
    assert page.locator('#locate-me').get_attribute('aria-disabled') == 'true'
    page.locator('#locate-me').focus()
    page.locator('#locate-me').press('Enter')
    assert page.evaluate('__geo.calls') == 1
    page.evaluate('__resolveLocation(-9.3289,-76.0274)')
    assert_center(page,-9.3289,-76.0274)
    assert 'Mostrando tu zona' in page.locator('#location-status').inner_text()
    assert page.evaluate('document.activeElement.id') == 'locate-me'
    assert page.locator('#locate-me').get_attribute('aria-disabled') == 'false'
    choose_language(page, 'en')
    assert 'Showing your area' in page.locator('#location-status').inner_text()
    assert page.locator('#locate-me').inner_text() == 'Locate me'
    # Nearby results follow the successful location, and directions use the device origin.
    settings(page).locator('#radius-km').fill('1')
    settings(page).locator('#radius-km').press('Enter')
    assert page.locator('#place-list li:not([hidden])').count() == 1
    page.locator('#places-summary').click()
    page.locator('#place-list button[data-place-id="sample-01"]').click()
    parameters = parse_qs(urlparse(page.locator('#get-directions').get_attribute('href')).query)
    assert parameters['dir_action'] == ['navigate'] and 'origin' not in parameters
    page.screenshot(path=str(evidence/'desktop-located.png'))
    complete()

    page, complete = scenario('province maximum and current-location directions',width=1440,coarse=False,permission='unknown')
    radius = settings(page).locator('#radius-km')
    maximum = int(radius.get_attribute('max'))
    assert radius.input_value() == '15'
    assert maximum == page.evaluate('async () => (await import("/src/config/discovery.ts")).MAX_RADIUS_KM')
    radius.fill(str(maximum))
    radius.press('Enter')
    assert page.locator('#all-places').get_attribute('aria-pressed') == 'true'
    assert page.locator('#widen-radius').is_disabled()
    assert page.locator('#map-center-crosshair').is_hidden()
    settings(page)
    assert not page.locator('#radius-limit').is_hidden()
    assert page.locator('#place-list li:not([hidden])').count() == 5
    assert 'Toda la provincia' in page.locator('#results-status').inner_text()
    page.evaluate('__testMap.setView(__testMap.options.maxBounds.getNorthWest(),14,{animate:false})')
    assert page.locator('#place-list li:not([hidden])').count() == 5
    choose_language(page, 'en')
    assert 'whole province' in page.locator('#results-status').inner_text()
    settings(page)
    radius.fill(str(maximum+1))
    radius.press('Enter')
    assert radius.get_attribute('aria-invalid') == 'true'
    radius.fill('1')
    radius.press('Enter')
    assert radius.get_attribute('aria-invalid') is None
    assert page.locator('#all-places').get_attribute('aria-pressed') == 'false'
    assert page.locator('#place-list li:not([hidden])').count() == 0
    settings(page).locator('#all-places').click()
    assert radius.input_value() == str(maximum)
    fixtures = json.loads((Path(__file__).resolve().parents[1]/'src/data/places.json').read_text())
    for place in fixtures:
        page.locator('#place-list button[data-place-id="'+place['id']+'"]').click()
        link = page.locator('#get-directions')
        url = urlparse(link.get_attribute('href'))
        parameters = parse_qs(url.query)
        assert url.netloc == 'www.google.com' and url.path == '/maps/dir/'
        assert parameters == {'api':['1'],'dir_action':['navigate'],'destination':[str(place['latitude'])+','+str(place['longitude'])]}
        assert link.get_attribute('target') == '_blank'
        assert 'noopener' in link.get_attribute('rel')
        assert 'current location' in page.locator('#directions-origin-help').inner_text()
        assert page.evaluate('__geo.calls') == 1
        page.locator('#close-place').click()
    page.screenshot(path=str(evidence/'province-maximum.png'))
    complete()

    page, complete = scenario('mobile automatic outside',permission='granted')
    assert page.evaluate('__geo.calls') == 1
    assert page.evaluate('__geo.explanations[0].visible'), page.evaluate('__geo.explanations')
    page.evaluate('__resolveLocation(0,0)')
    assert_center(page,-9.29532,-75.99574)
    assert 'fuera de la provincia' in page.locator('#location-status').inner_text()
    assert page.locator('#location-status').get_attribute('role') == 'status'
    page.screenshot(path=str(evidence/'mobile-outside.png'))
    complete()

    for label, config, expected in [
        ('mobile prompt',{},1),('767 coarse',{'width':767},1),('768 coarse',{'width':768},1),
        ('tablet coarse',{'width':1024},1),('small fine pointer',{'coarse':False},1),
        ('permission denied',{'permission':'denied'},0),('permission unknown',{'permission':'unknown'},1),
        ('permission missing',{'permission':'missing'},1),('permission rejected',{'permission':'reject'},1)
    ]:
        page, complete = scenario(label,**config)
        assert page.evaluate('__geo.calls') == expected, label
        page.set_viewport_size({'width':360,'height':800})
        choose_language(page, 'en')
        settle(page)
        assert page.evaluate('__geo.calls') == expected, 'Resize/language must not start an entry request'
        if not expected:
            page.locator('#locate-me').click()
            page.wait_for_function('__geo.calls === 1')
            assert page.evaluate('__geo.calls') == 1
        page.evaluate('__failLocation(1)')
        assert 'permission' in page.locator('#location-status').inner_text().lower()
        settle(page)
        assert page.evaluate('__geo.calls') == 1
        page.locator('#locate-me').click()
        page.wait_for_function('__geo.calls === 2')
        assert page.evaluate('__geo.calls') == 2
        page.evaluate('__resolveLocation(-9.3289,-76.0274)')
        assert_center(page,-9.3289,-76.0274)
        complete()

    for code, message in [(2,'No se pudo obtener'),(3,'tardó demasiado')]:
        page, complete = scenario('position error '+str(code),width=1440,coarse=False)
        before = center(page)
        page.evaluate('__failLocation('+str(code)+')')
        assert center(page) == before
        assert message in page.locator('#location-status').inner_text()
        assert not page.locator('#locate-me').is_disabled()
        complete()

    page, complete = scenario('pending manual exploration')
    assert page.evaluate('__geo.calls') == 1
    page.mouse.move(330,500)
    page.mouse.wheel(0,-120)
    page.wait_for_function('__testMap.getZoom()>14')
    before = center(page)
    page.evaluate('__resolveLocation(-9.3289,-76.0274)')
    assert center(page) == before
    assert 'Conservamos tu exploración' in page.locator('#location-status').inner_text()
    complete()

    page, complete = scenario('pending selected place')
    settings(page).locator('#all-places').click()
    page.locator('#place-list button[data-place-id="sample-02"]').click()
    page.evaluate('__resolveLocation(-9.3289,-76.0274)')
    assert page.locator('#place-name').inner_text() == 'Catarata Gloriapata'
    assert not page.locator('#place-card').is_hidden()
    page.locator('#locate-me').click()
    settle(page)
    assert page.evaluate('__geo.calls') == 1
    assert 'Cierra el lugar seleccionado' in page.locator('#location-status').inner_text()
    complete()

    page, complete = scenario('pending radius edit')
    settings(page).locator('#radius-km').fill('5')
    settings(page).locator('#radius-km').press('Enter')
    page.evaluate('__resolveLocation(-9.3289,-76.0274)')
    assert page.locator('#radius-km').input_value() == '5'
    assert 'Conservamos tu exploración' in page.locator('#location-status').inner_text()
    complete()

    page, complete = scenario('late permission after browsing',permission='held')
    assert page.evaluate('__geo.calls') == 0
    settings(page).locator('#all-places').click()
    page.evaluate('__resolvePermission("granted")')
    settle(page)
    assert page.evaluate('__geo.calls') == 0
    complete()

    page, complete = scenario('denied storage',deny_storage=True)
    assert page.evaluate('__geo.calls') == 1
    page.evaluate('__failLocation(1)')
    choose_language(page, 'en')
    assert page.locator('#locate-me').inner_text() == 'Locate me'
    assert 'permission' in page.locator('#location-status').inner_text().lower()
    complete()

    for config in [{'unsupported':True},{'insecure':True}]:
        page, complete = scenario('unsupported '+str(config),**config)
        assert page.locator('#locate-me').is_disabled()
        assert page.evaluate('__geo.calls') == 0 and page.evaluate('__geo.queries') == 0
        assert 'no está disponible' in page.locator('#location-status').inner_text()
        settings(page).locator('#all-places').click()
        assert page.locator('#place-list li:not([hidden])').count() == 5
        complete()

    page, complete = scenario('manual retry paints explanation before requesting',permission='denied')
    page.evaluate("document.querySelector('#locate-me').click();document.querySelector('#locate-me').click();")
    settle(page)
    assert page.evaluate('__geo.calls') == 1
    assert page.evaluate('__geo.explanations[0].visible')
    complete()

    page, complete = scenario('manual request cancelled during explanation',permission='denied')
    page.evaluate("""() => {
      document.querySelector('#locate-me').click();
      const radius=document.querySelector('#radius-km');
      radius.value='5';radius.dispatchEvent(new Event('input',{bubbles:true}));
    }""")
    settle(page)
    assert page.evaluate('__geo.calls') == 0
    complete()

    browser.close()
    (evidence/'browser-results.json').write_text(json.dumps(reports,indent=2))
    print(json.dumps(reports,indent=2))
