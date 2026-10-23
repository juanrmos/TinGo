"""Live location regression: simulated positions, loopback traffic and disabled tiles only."""
import argparse
import json
import re
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect
from browser_controls import settings, choose_language

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', default='http://127.0.0.1:4337')
origin = parser.parse_args().origin.rstrip('/')
if urlparse(origin).hostname not in ('localhost', '127.0.0.1'):
    raise ValueError('Loopback server required.')
evidence = Path(__file__).resolve().parents[2] / '.cache/live-location-review'
evidence.mkdir(parents=True, exist_ok=True)

MOCK = r'''(() => {
  const config = __CONFIG__;
  window.__geo = {watches:[], clears:[], queries:0, writes:[], explanations:[], single:0};
  const native = Storage.prototype.setItem;
  Storage.prototype.setItem = function(key,value) { __geo.writes.push({key,value}); return native.call(this,key,value); };
  if (config.denyStorage) Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Test-only','SecurityError');}});
  if (config.insecure) Object.defineProperty(window,'isSecureContext',{value:false});
  Object.defineProperty(navigator,'permissions',{value:config.permission==='missing'?undefined:{query:async()=>{
    __geo.queries++;
    if(config.permission==='reject') throw new TypeError('Test-only unsupported query');
    if(config.permission==='held') return new Promise(resolve=>window.__resolvePermission=state=>resolve({state}));
    return {state:config.permission};
  }}});
  Object.defineProperty(navigator,'geolocation',{value:config.unsupported?undefined:{
    getCurrentPosition(){__geo.single++;throw Error('One-shot transport must not run');},
    watchPosition(success,failure,options) {
      const help=document.querySelector('#location-help');
      const rect=help.getBoundingClientRect(),panel=document.querySelector('.map-heading').getBoundingClientRect();
      __geo.explanations.push(!help.hidden && rect.height>0 && rect.top>=panel.top && rect.bottom<=panel.bottom && rect.bottom<=innerHeight);
      const id=__geo.watches.length;
      __geo.watches.push({success,failure,options});return id;
    },
    clearWatch(id){__geo.clears.push(id);}
  }});
  let sequence=0;
  window.__fix=(latitude,longitude,accuracy=10,index=__geo.watches.length-1,timestamp=Date.now()+(++sequence))=>
    __geo.watches[index].success({coords:{latitude,longitude,accuracy},timestamp});
  window.__fail=(code,index=__geo.watches.length-1)=>__geo.watches[index].failure({code,message:'Raw test-only error'});
  window.__hide=hidden=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:hidden});
    document.dispatchEvent(new Event('visibilitychange'));
  };
})();'''

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    reports = []

    def scenario(name, *, width=360, height=800, permission='granted', path='/?tiles=off', deny_storage=False, unsupported=False, insecure=False):
        page = browser.new_page(viewport={'width':width,'height':height}, locale='es-PE', has_touch=width<768, reduced_motion='reduce')
        page.set_default_timeout(10000)
        errors, external, requests = [], [], []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.add_init_script(MOCK.replace('__CONFIG__', json.dumps({'permission':permission,'denyStorage':deny_storage,'unsupported':unsupported,'insecure':insecure})))
        source = page.request.get(origin+'/src/map/leaflet-adapter.ts').text()
        dependency = re.search(r'from\s+["\']([^"\']*/leaflet\.js\?v=[^"\']+)',source).group(1)
        hook='<script type="module">import L from '+json.dumps(dependency)+';window.__L=L;L.Map.addInitHook(function(){window.__testMap=this;});</script>'
        def intercept(route):
            parsed = urlparse(route.request.url)
            requests.append(route.request.url + (route.request.post_data or ''))
            if parsed.netloc != urlparse(origin).netloc:
                external.append(route.request.url); route.abort()
            elif route.request.resource_type == 'document':
                response = route.fetch()
                route.fulfill(response=response,body=response.text().replace('<head>','<head>'+hook,1))
            else:
                route.continue_()
        page.route('**/*',intercept)
        page.goto(origin+path)
        page.wait_for_selector('#discovery-map[data-tile-mode="disabled"]')
        page.wait_for_load_state('networkidle')
        def complete():
            assert not errors, errors
            assert not external, external
            assert page.evaluate('__geo.single') == 0
            assert page.evaluate('Object.keys(sessionStorage)') == []
            data=page.evaluate('({watches:__geo.watches.length,clears:__geo.clears,writes:__geo.writes,options:__geo.watches.map(w=>w.options)})')
            assert all(o=={'maximumAge':0,'timeout':10000,'enableHighAccuracy':False} for o in data['options'])
            assert all(w['key']=='tingo.locale' and w['value'] in ('es','en') for w in data['writes']), data
            assert all(not any(token in request for token in ['-9.3289','-76.0274','latitude=','longitude=','geolocation=']) for request in requests)
            reports.append({'case':name,'watches':data['watches'],'clears':data['clears'],'external_requests':0,'page_errors':[]})
            page.unroute_all(behavior='wait');page.close()
        return page, complete

    def counts(page):
        return page.locator('#place-list li:not([hidden])').count()

    def center(page):
        return page.evaluate('({lat:__testMap.getCenter().lat,lng:__testMap.getCenter().lng})')

    def assert_center(page, lat, lng):
        assert page.evaluate('p=>__testMap.project(__testMap.getCenter()).distanceTo(__testMap.project(p))',[lat,lng]) <= 1.5

    for width,height in [(320,568),(360,800),(1440,900)]:
        page,done=scenario(f'movement, camera separation, selection and keyboard at {width}',width=width,height=height,deny_storage=True)
        assert page.evaluate('__geo.watches.length')==1
        assert page.evaluate('__geo.explanations')==[True]
        assert counts(page)==5  # No invented nearby origin while waiting.
        page.evaluate('__fix(-9.3289,-76.0274,37)')
        expect(page.locator('.user-location')).to_have_attribute('aria-label','Tu ubicación · precisión reportada de 37 m')
        assert_center(page,-9.3289,-76.0274)
        page.screenshot(path=str(evidence/f'position-{width}.png'))
        assert page.evaluate('''() => {let radius;__testMap.eachLayer(l=>{if(l instanceof __L.Circle && l.options.className==='user-location-accuracy')radius=l.getRadius()});return radius;}''')==37
        settings(page).locator('#radius-km').fill('1')
        page.locator('#radius-km').press('Enter')
        assert counts(page)==1
        page.locator('#discovery-map').focus()
        page.keyboard.press('ArrowRight')
        page.wait_for_timeout(300)
        camera=center(page)
        assert counts(page)==1
        page.evaluate('__fix(-9.4240594275035,-75.98014606693746,80)')
        expect(page.locator('#location-status')).to_contain_text('explora libremente')
        assert center(page)==camera
        assert counts(page)==1
        page.locator('#locate-me').click()
        page.wait_for_function("document.querySelector('#location-status').textContent.includes('el mapa te sigue')")
        assert_center(page,-9.4240594275035,-75.98014606693746)
        assert page.evaluate('__geo.watches.length')==1
        page.locator('#places-summary').click()
        page.locator('#place-list button[data-place-id="sample-02"]').click()
        expect(page.locator('#place-card')).to_be_visible()
        focus=page.evaluate('document.activeElement.id')
        camera=center(page)
        page.evaluate('__fix(-9.3289,-76.0274,12)')
        assert counts(page)==1
        expect(page.locator('#place-filter-status')).to_be_visible()
        assert page.locator('#place-card').get_attribute('data-place-id')=='sample-02'
        assert center(page)==camera
        assert page.evaluate('document.activeElement.id')==focus
        assert page.locator('.place-marker').count()==2  # One result plus retained inspection.
        params=parse_qs(urlparse(page.locator('#get-directions').get_attribute('href')).query)
        assert params['dir_action']==['navigate'] and 'origin' not in params
        page.locator('#view-place').click()
        expect(page.locator('#place-details:modal')).to_be_visible()
        page.evaluate('__fix(-9.33,-76.03,60)')
        assert page.evaluate("document.querySelector('#place-details').contains(document.activeElement)")
        assert center(page)==camera
        page.keyboard.press('Escape')
        expect(page.locator('#place-card')).to_be_visible()
        choose_language(page,'en')
        expect(page.locator('.user-location')).to_have_attribute('aria-label','Your location · reported accuracy 60 m')
        expect(page.locator('#place-filter-status')).to_contain_text('outside the current results')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.screenshot(path=str(evidence/f'live-{width}.png'))
        settings(page).locator('#pause-location').click()
        expect(page.locator('#location-status')).to_have_text('Location paused. Showing the province catalog.')
        expect(page.locator('.user-location')).to_have_class(re.compile('is-last-known'))
        assert counts(page)==5
        page.screenshot(path=str(evidence/f'paused-{width}.png'))
        assert page.evaluate('__geo.clears')==[0]
        page.evaluate('__hide(true);__hide(false);__fix(-12.05,-77.03,10,0)')
        assert page.evaluate('__geo.watches.length')==1
        page.locator('#pause-location').click()
        page.wait_for_function('__geo.watches.length===2')
        page.evaluate('__fix(-9.3289,-76.0274)')
        expect(page.locator('#location-status')).to_contain_text('Live location')
        page.locator('#close-map-options').click()
        page.locator('#close-place').click()
        assert page.locator('.place-marker').count()==1
        expect(page.locator('#places-summary')).to_be_focused()
        done()

    page,done=scenario('nearby category composition, empty recovery and explicit whole-catalog mode')
    page.evaluate('__fix(-9.3289,-76.0274)')
    settings(page).locator('#radius-km').fill('0.01')
    page.locator('#radius-km').press('Enter')
    page.locator('[data-map-category="hotels"]').click()
    assert counts(page)==0
    expect(page.locator('#results-status')).to_contain_text('No hay lugares')
    settings(page).locator('#all-places').click()
    assert counts(page)==5
    page.evaluate('__fix(-9.4240594275035,-75.98014606693746)')
    assert counts(page)==5
    assert page.locator('#all-places').get_attribute('aria-pressed')=='true'
    settings(page).locator('#radius-km').fill('1')
    page.locator('#radius-km').press('Enter')
    assert counts(page)==1
    page.evaluate('__fix(-12.05,-77.03)')
    assert counts(page)==5
    page.evaluate('__fix(-9.3289,-76.0274)')
    assert counts(page)==1
    assert page.evaluate('__geo.watches.length')==1
    done()

    page,done=scenario('stale, transient error recovery, invalid and out-of-order fixes')
    page.clock.install()
    page.evaluate('__fix(-9.3289,-76.0274,20)')
    before=page.locator('.user-location').get_attribute('aria-label')
    page.evaluate('__fix(NaN,0);__fix(-9.33,-76.03,-1);__fix(-9.33,-76.03,10,0,Date.now()-60000);__fix(-9.33,-76.03,10,0,Date.now()+60000)')
    assert page.locator('.user-location').get_attribute('aria-label')==before
    page.clock.fast_forward(31_000)
    expect(page.locator('#location-status')).to_contain_text('dejó de actualizarse')
    expect(page.locator('.user-location')).to_have_class(re.compile('is-last-known'))
    assert counts(page)==5
    page.evaluate('__fix(-9.3289,-76.0274,25)')
    expect(page.locator('.user-location')).not_to_have_class(re.compile('is-last-known'))
    for code in (2,3):
        page.evaluate(f'__fail({code})')
        assert counts(page)==5
        expect(page.locator('.user-location')).to_have_class(re.compile('is-last-known'))
        page.evaluate('__fix(-9.3289,-76.0274,10)')
        expect(page.locator('#location-status')).to_contain_text('en vivo')
    assert page.evaluate('__geo.watches.length')==1
    done()

    page,done=scenario('hide/show and pagehide/pageshow, old callbacks, denial and explicit retry')
    page.evaluate('__fix(-9.3289,-76.0274);__hide(true)')
    assert page.evaluate('__geo.clears')==[0]
    page.evaluate('__fix(-12.05,-77.03,10,0)')
    expect(page.locator('#location-status')).to_contain_text('suspendida')
    page.evaluate('__hide(false);__hide(false)')
    assert page.evaluate('__geo.watches.length')==2
    page.evaluate('__fix(-9.3289,-76.0274);__fail(1)')
    assert page.evaluate('__geo.clears')==[0,1]
    assert page.locator('.user-location').count()==0
    assert counts(page)==5
    page.evaluate('__hide(true);__hide(false)')
    assert page.evaluate('__geo.watches.length')==2
    page.locator('#locate-me').click()
    page.wait_for_function('__geo.watches.length===3')
    page.evaluate('__fix(-9.3289,-76.0274);dispatchEvent(new PageTransitionEvent("pagehide"))')
    assert page.evaluate('__geo.clears')==[0,1,2]
    page.evaluate('dispatchEvent(new PageTransitionEvent("pageshow"))')
    assert page.evaluate('__geo.watches.length')==4
    done()

    page,done=scenario('outside province uses actual coordinate and whole catalog')
    camera=center(page)
    page.evaluate('__fix(-12.05,-77.03,100)')
    assert center(page)==camera
    assert counts(page)==5
    expect(page.locator('#location-status')).to_contain_text('fuera de Leoncio Prado')
    assert page.evaluate('''()=>{let point;__testMap.eachLayer(l=>{if(l instanceof __L.Marker&&l.options.icon.options.className==='user-location')point=l.getLatLng()});return point.lat}''')==-12.05
    done()

    for permission in ['denied','prompt','missing','reject']:
        page,done=scenario('permission '+permission,permission=permission)
        assert page.evaluate('__geo.watches.length')==(0 if permission=='denied' else 1)
        assert counts(page)==5
        if permission=='denied':
            page.locator('#locate-me').click()
            page.wait_for_function('__geo.watches.length===1')
            page.evaluate('__fix(-9.3289,-76.0274)')
        done()

    for kw in [{'unsupported':True},{'insecure':True}]:
        page,done=scenario('unsupported '+str(kw),**kw)
        assert counts(page)==5 and page.evaluate('__geo.watches.length')==0
        expect(page.locator('#locate-me')).to_be_disabled()
        done()

    for path in ['/?tiles=off&place=sample-01','/en/places/sample-01/?tiles=off']:
        page,done=scenario('direct link '+path,path=path)
        assert page.evaluate('__geo.watches.length')==0 and page.evaluate('__geo.queries')==0
        if '/en/' in path:
            page.keyboard.press('Escape')
        camera=center(page)
        page.locator('#locate-me').click()
        page.wait_for_function('__geo.watches.length===1')
        page.evaluate('__fix(-9.4240594275035,-75.98014606693746)')
        assert_center(page,-9.4240594275035,-75.98014606693746)
        expect(page.locator('#place-card')).to_be_visible()
        done()

    for action in ['browse','pause','explicit']:
        page,done=scenario('delayed permission '+action,permission='held')
        if action=='browse':
            page.locator('#discovery-map').focus();page.keyboard.press('ArrowRight')
        elif action=='pause':
            page.evaluate('__hide(true)')
        else:
            page.locator('#locate-me').click()
            page.wait_for_function('__geo.watches.length===1')
        page.evaluate('__resolvePermission("granted")')
        page.wait_for_timeout(100)
        assert page.evaluate('__geo.watches.length')==(1 if action=='explicit' else 0)
        done()

    browser.close()
(evidence/'report.json').write_text(json.dumps(reports,indent=2),encoding='utf-8')
print(f'Passed {len(reports)} live-location scenarios; zero external requests/page errors. Evidence: {evidence}')
