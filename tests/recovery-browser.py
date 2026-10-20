"""Independent resource recovery using loopback responses and mocked/disabled tiles only."""
import argparse
import json
import re
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from browser_controls import settings, choose_language

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', default='http://127.0.0.1:4337')
origin = parser.parse_args().origin.rstrip('/')
if urlparse(origin).hostname not in ('localhost','127.0.0.1'):
    raise ValueError('Loopback server required.')
root = Path(__file__).resolve().parents[1]
records = json.loads((root/'src/data/places.json').read_text(encoding='utf-8'))
evidence = root/'.cache/recovery-review'
evidence.mkdir(parents=True, exist_ok=True)

MOCK = '''
window.__online=true;window.__documentToken=Math.random();window.__geoCalls=0;
Object.defineProperty(navigator,'onLine',{get:()=>window.__online});
window.__connect=value=>{window.__online=value;dispatchEvent(new Event(value?'online':'offline'));};
Object.defineProperty(navigator,'permissions',{value:{query:async()=>({state:'denied'})}});
Object.defineProperty(navigator,'geolocation',{value:{watchPosition(){__geoCalls++;throw Error('Unexpected location');},clearWatch(){}}});
'''

with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    reports=[]

    def scenario(name, *, width=360, height=800, path='/?tiles=off', catalog='ok', images='ok', tiles=False, details='ok',
                 clock=False, tile_mode='fail', ignore_catalog_abort=False):
        page=browser.new_page(viewport={'width':width,'height':height},locale='es-PE')
        page.set_default_timeout(10000)
        page.add_init_script(MOCK)
        if ignore_catalog_abort:
            page.add_init_script('''
              window.__nativeFetch=window.fetch;
              window.fetch=(input,options)=>new URL(input,location.href).pathname==='/catalog.json'
                ?new Promise(resolve=>window.__oldCatalogReply=records=>resolve(new Response(JSON.stringify(records))))
                :window.__nativeFetch(input,options);
            ''')
        if clock:page.clock.install()
        errors,external=[],[]
        state={'catalog':catalog,'images':images,'details':details,'tiles':tile_mode if tiles else 'off',
               'catalog_requests':0,'image_requests':[],'detail_requests':0,'tile_requests':0,'documents':0,
               'held_catalog':[],'held_details':[],'held_images':[],'held_tiles':[]}
        page.on('pageerror',lambda error:errors.append(str(error)))
        module=page.request.get(origin+'/src/map/leaflet-adapter.ts').text()
        dependency=re.search(r'from\s+["\']([^"\']*/leaflet\.js\?v=[^"\']+)',module).group(1)
        hook='<script type="module">import L from '+json.dumps(dependency)+';window.__L=L;L.Map.addInitHook(function(){window.__recoveryMap=this;});</script>'
        def intercept(route):
            parsed=urlparse(route.request.url)
            if parsed.netloc != urlparse(origin).netloc:
                external.append(route.request.url);route.abort()
            elif parsed.path=='/src/config/tile-source.json' and tiles:
                config={'url':origin+'/test-tiles/{z}/{x}/{y}.svg','attribution':'Test-only tiles',
                        'attributionUrl':origin+'/','localDevelopmentOnly':True,'tileSize':256,'maxZoom':19}
                route.fulfill(content_type='application/javascript',body='export default '+json.dumps(config))
            elif parsed.path.startswith('/test-tiles/'):
                state['tile_requests']+=1
                if state['tiles']=='held':state['held_tiles'].append(route)
                elif state['tiles']=='fail':route.abort()
                else:route.fulfill(content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#b9d3b4"/></svg>')
            elif route.request.resource_type=='document':
                state['documents']+=1
                response=route.fetch()
                route.fulfill(response=response,body=response.text().replace('<head>','<head>'+hook,1))
            elif parsed.path=='/catalog.json':
                state['catalog_requests']+=1
                if state['catalog']=='held':state['held_catalog'].append(route)
                elif state['catalog']=='abort':route.abort()
                elif state['catalog']=='503':route.fulfill(status=503,body='Test-only unavailable')
                elif state['catalog']=='invalid':route.fulfill(content_type='application/json',body='{}')
                else:route.fulfill(json=state.get('records',records))
            elif parsed.path.startswith('/images/places/'):
                state['image_requests'].append(route.request.url)
                if state['images']=='held':state['held_images'].append(route)
                elif state['images']=='fail':route.abort()
                else:route.continue_()
            elif re.match(r'^/(es|en)/places/[^/]+/$',parsed.path):
                state['detail_requests']+=1
                if state['details']=='held':state['held_details'].append(route)
                elif state['details']=='fail':route.abort()
                elif state['details']=='503':route.fulfill(status=503,body='Test-only unavailable')
                elif state['details']=='invalid':route.fulfill(content_type='text/html',body='<main>Test-only invalid details</main>')
                elif state['details']=='incomplete':route.fulfill(content_type='text/html',body='<article data-place-details data-place-id="hotel-villa-rosa" data-locale="es"></article>')
                elif state['details']=='wrong':
                    response=route.fetch(url=origin+'/es/places/sample-01/?tiles=off')
                    route.fulfill(response=response)
                else:route.continue_()
            else:route.continue_()
        page.route('**/*',intercept)
        page.goto(origin+path,wait_until='domcontentloaded')
        if catalog!='held' and images!='held' and tile_mode!='held' and not ignore_catalog_abort:
            page.wait_for_load_state('networkidle')
        def done():
            assert not errors, errors
            assert not external, external
            assert state['documents']==1, state
            assert page.evaluate('__geoCalls')==0
            reports.append({'case':name,'catalog_requests':state['catalog_requests'],'detail_requests':state['detail_requests'],
                            'image_requests':len(state['image_requests']),'mock_tile_requests':state['tile_requests'],
                            'external_requests':0,'page_errors':[]})
            for route in state['held_catalog']+state['held_details']+state['held_images']+state['held_tiles']:
                try:route.abort()
                except Exception:pass  # The application may already have cancelled this held transport.
            page.unroute_all(behavior='wait');page.close()
        return page,state,done

    for failure in ['abort','503','invalid']:
        page,state,done=scenario('cold catalog '+failure,catalog=failure)
        expect(page.locator('#retry-catalog')).to_be_visible()
        assert page.locator('#results-status').inner_text()==''
        expect(page.locator('#discover-places')).to_be_disabled()
        choose_language(page,'en')
        state['catalog']='held'
        page.locator('#retry-catalog').click()
        page.wait_for_function("document.querySelector('#retry-catalog').getAttribute('aria-busy')==='true'")
        page.locator('#retry-catalog').press('Enter')
        assert state['catalog_requests']==2
        assert len(state['held_catalog'])==1
        state['held_catalog'].pop().fulfill(json=records[:2])
        expect(page.locator('#discover-places')).to_be_enabled()
        expect(page.locator('#retry-catalog')).to_be_hidden()
        expect(page.locator('#places-summary')).to_be_focused()
        assert page.locator('#place-list button').count()==2
        assert page.locator('.place-marker').count()==2
        expect(page.locator('#results-status')).to_contain_text('2 places')
        done()

    page,state,done=scenario('reconnect retries only an unusable initial catalog',catalog='abort')
    expect(page.locator('#retry-catalog')).to_be_visible()
    state['catalog']='ok'
    page.evaluate('__connect(false)')
    expect(page.locator('#connection-status')).to_contain_text('no hay conexión')
    page.evaluate('__connect(true);__connect(true)')
    expect(page.locator('#discover-places')).to_be_enabled()
    assert state['catalog_requests']==2
    page.evaluate('__connect(false);__connect(true)')
    assert state['catalog_requests']==2
    done()

    page,state,done=scenario('catalog timeout permits retry without stale results',catalog='held')
    page.clock.install()
    # Timer already exists, so use a real controlled fetch promise for the deadline setup below.
    # Reloading would violate the document invariant; install the clock then explicitly retry instead.
    state['held_catalog'].pop().abort()
    expect(page.locator('#retry-catalog')).to_be_visible()
    page.locator('#retry-catalog').click()
    page.wait_for_function("document.querySelector('#retry-catalog').getAttribute('aria-busy')==='true'")
    page.clock.fast_forward(15001)
    expect(page.locator('#retry-catalog')).to_have_attribute('aria-busy','false')
    expect(page.locator('#catalog-status')).not_to_be_empty()
    state['catalog']='ok'
    page.locator('#retry-catalog').click()
    expect(page.locator('#discover-places')).to_be_enabled()
    done()

    for width,height in [(320,568),(1440,900)]:
        page,state,done=scenario('photo failure, independent retry and warm reconnect '+str(width),width=width,height=height,
                                 path='/es/places/hotel-villa-rosa/?tiles=off',images='fail')
        modal=page.locator('#place-details')
        expect(page.locator('#place-details:modal')).to_be_visible()
        expect(modal.locator('[data-photo-feedback]')).to_be_visible()
        expect(modal.locator('h1')).to_have_text('Grand Hotel Villa Rosa')
        expect(modal.locator('[data-place-contacts]')).to_be_visible()
        modal.locator('[data-photo-feedback]').scroll_into_view_if_needed()
        page.screenshot(path=str(evidence/f'photo-failed-{width}.png'))
        token=page.evaluate('__documentToken')
        page.evaluate('__connect(false)')
        assert page.locator('#place-list button').count()==5
        expect(modal.locator('#detail-directions')).to_have_attribute('href',re.compile('dir_action=navigate'))
        state['images']='ok'
        modal.locator('[data-retry-photo]').click()
        expect(modal.locator('.detail-photo img')).to_be_visible()
        page.wait_for_function("document.querySelector('.detail-photo img').naturalWidth>0")
        expect(modal.locator('[data-photo-feedback]')).to_be_hidden()
        expect(modal.locator('h1')).to_be_focused()
        assert len(state['image_requests'])==2 and state['image_requests'][0]==state['image_requests'][1]
        page.evaluate('__connect(true)')
        assert state['catalog_requests']==1 and page.evaluate('__documentToken')==token
        page.screenshot(path=str(evidence/f'photo-recovered-{width}.png'))
        done()

    for failure in ['fail','503','invalid','wrong','incomplete']:
        page,state,done=scenario('detail failure '+failure,details=failure,path='/?tiles=off&place=hotel-villa-rosa')
        camera=page.evaluate('__recoveryMap.getCenter()')
        token=page.evaluate('__documentToken')
        page.locator('#view-place').click()
        expect(page.locator('#details-recovery')).to_be_visible()
        expect(page.locator('[data-retry-details]')).to_be_visible()
        expect(page.locator('#place-card')).to_be_visible()
        page.locator('#details-recovery').scroll_into_view_if_needed()
        page.screenshot(path=str(evidence/f'details-failed-{failure}.png'))
        assert page.evaluate('__recoveryMap.getCenter()')==camera
        assert page.evaluate('__documentToken')==token
        assert 'hotel-villa-rosa' not in urlparse(page.url).path
        choose_language(page,'en')
        expect(page.locator('#details-recovery')).to_contain_text('We could not load')
        state['details']='ok'
        page.locator('[data-retry-details]').click()
        expect(page.locator('#place-details:modal')).to_be_visible()
        expect(page.locator('#place-details h1')).to_have_text('Grand Hotel Villa Rosa')
        assert page.evaluate('__recoveryMap.getCenter()')==camera
        expect(page.locator('#details-recovery')).to_be_hidden()
        done()

    page,state,done=scenario('locale failure preserves loaded article and retries its requested locale',
                             path='/es/places/hotel-villa-rosa/?tiles=off',details='fail')
    modal=page.locator('#place-details')
    modal.locator('[data-public-place-link][lang="en"]').click()
    expect(modal.locator('[data-retry-details]')).to_be_visible()
    expect(modal.locator('[data-place-details]')).to_have_attribute('data-locale','es')
    assert '/es/places/' in page.url
    state['details']='ok'
    modal.locator('[data-retry-details]').click()
    expect(modal.locator('[data-place-details]')).to_have_attribute('data-locale','en')
    assert '/en/places/' in page.url
    done()

    page,state,done=scenario('cancel and late detail response cannot replace newer selection',path='/?tiles=off&place=sample-01',details='held')
    page.locator('#view-place').click()
    expect(page.locator('[data-dismiss-details]')).to_be_visible()
    page.locator('[data-dismiss-details]').click()
    expect(page.locator('#details-recovery')).to_be_hidden()
    page.locator('#discover-places').click();page.locator('#discovery-all').click()
    page.locator('#category-places button[data-place-id="sample-02"]').click()
    state['details']='ok'
    page.locator('#view-place').click()
    expect(page.locator('#place-details:modal')).to_be_visible()
    expect(page.locator('#place-details h1')).to_have_text('Catarata Gloriapata')
    for route in state['held_details']:
        try:route.fulfill(status=200,content_type='text/html',body='<article data-place-details data-place-id="sample-01" data-locale="es"></article>')
        except Exception:pass
    state['held_details'].clear()
    expect(page.locator('#place-details h1')).to_have_text('Catarata Gloriapata')
    done()

    page,state,done=scenario('detail timeout preserves context and enables retry',path='/?tiles=off&place=sample-01',details='held')
    page.clock.install()
    page.locator('#view-place').click()
    expect(page.locator('[data-dismiss-details]')).to_be_visible()
    page.clock.fast_forward(15001)
    expect(page.locator('[data-retry-details]')).to_be_visible()
    expect(page.locator('#place-card')).to_be_visible()
    state['details']='ok'
    page.locator('[data-retry-details]').click()
    expect(page.locator('#place-details:modal')).to_be_visible()
    done()

    page,state,done=scenario('mock basemap failure and explicit retry preserve context',path='/?tiles=mock&place=hotel-villa-rosa',tiles=True)
    expect(page.locator('#retry-tiles')).to_be_visible()
    page.wait_for_function('''()=>{let idle=true;__recoveryMap.eachLayer(layer=>{if(layer instanceof __L.TileLayer)idle=!layer.isLoading()});return idle;}''')
    camera=page.evaluate('__recoveryMap.getCenter()')
    marker_count=page.locator('.place-marker').count()
    state['tiles']='ok'
    page.locator('#retry-tiles').click()
    # Release the stalled transport too: browsers can coalesce same-URL image requests.
    for route in state['held_tiles']:
        try:route.fulfill(content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#b9d3b4"/></svg>')
        except Exception:pass
    state['held_tiles'].clear()
    expect(page.locator('#discovery-map')).to_have_attribute('data-tile-mode','ready')
    expect(page.locator('#retry-tiles')).to_be_hidden()
    expect(page.locator('#place-card')).to_be_visible()
    assert page.evaluate('__recoveryMap.getCenter()')==camera
    assert page.locator('.place-marker').count()==marker_count
    assert state['catalog_requests']==1
    page.screenshot(path=str(evidence/'mock-basemap-recovered.png'))
    done()

    page,state,done=scenario('stale catalog promise ignores abort but cannot overwrite recovered data',
                             clock=True,ignore_catalog_abort=True)
    page.wait_for_function('typeof __oldCatalogReply==="function"')
    page.clock.fast_forward(15001)
    expect(page.locator('#retry-catalog')).to_be_visible()
    state['records']=records[:2]
    page.evaluate('window.fetch=window.__nativeFetch')
    page.locator('#retry-catalog').click()
    expect(page.locator('#discover-places')).to_be_enabled()
    page.evaluate('records=>__oldCatalogReply(records)',records)
    assert page.locator('#place-list button').count()==2
    assert page.locator('.place-marker').count()==2
    done()

    for action in ['selection','language']:
        page,state,done=scenario('old detail response ignores abort after '+action,path='/?tiles=off&place=sample-01')
        old_html=page.request.get(origin+'/es/places/sample-01/?tiles=off').text()
        page.evaluate('''html=>{
          const native=window.fetch;
          window.fetch=(input,options)=>new URL(input,location.href).pathname==='/es/places/sample-01/'
            ?new Promise(resolve=>window.__oldDetailReply=()=>resolve(new Response(html)))
            :native(input,options);
        }''',old_html)
        page.locator('#view-place').click()
        expect(page.locator('[data-dismiss-details]')).to_be_visible()
        if action=='selection':
            page.locator('#discover-places').click();page.locator('#discovery-all').click()
            page.locator('#category-places button[data-place-id="sample-02"]').click()
            expect(page.locator('#details-recovery')).to_be_hidden()
            page.evaluate('__oldDetailReply()')
            expect(page.locator('#place-details')).to_be_hidden()
            expect(page.locator('#place-name')).to_have_text('Catarata Gloriapata')
        else:
            # The requested replacement may open immediately after changing locale.
            settings(page).locator('#language-select').select_option('en')
            expect(page.locator('#place-details:modal')).to_be_visible()
            page.evaluate('__oldDetailReply()')
            expect(page.locator('[data-place-details]')).to_have_attribute('data-locale','en')
        done()

    page,state,done=scenario('failed forward navigation can be dismissed without URL/content mismatch',path='/?tiles=off&place=sample-01')
    page.locator('#view-place').click()
    expect(page.locator('#place-details:modal')).to_be_visible()
    page.keyboard.press('Escape')
    expect(page.locator('#place-details')).to_be_hidden()
    state['details']='fail'
    page.go_forward()
    expect(page.locator('[data-retry-details]')).to_be_visible()
    page.locator('[data-dismiss-details]').click()
    expect(page.locator('#details-recovery')).to_be_hidden()
    assert urlparse(page.url).path=='/'
    expect(page.locator('#place-card')).to_be_visible()
    done()

    page,state,done=scenario('public text remains usable if its discovery catalog cannot load',
                             catalog='503',path='/en/places/hotel-villa-rosa/?tiles=off')
    expect(page.locator('#place-details:modal')).to_be_visible()
    expect(page.locator('#place-details h1')).to_have_text('Grand Hotel Villa Rosa')
    expect(page.locator('#place-details [data-place-contacts]')).to_be_visible()
    page.keyboard.press('Escape')
    expect(page.locator('#retry-catalog')).to_be_visible()
    state['catalog']='ok'
    page.locator('#retry-catalog').click()
    expect(page.locator('#discover-places')).to_be_enabled()
    done()

    page,state,done=scenario('stalled initial image becomes retryable while details remain usable',
                             path='/es/places/hotel-villa-rosa/?tiles=off',images='held',clock=True)
    page.wait_for_selector('#place-details:modal')
    page.clock.fast_forward(15001)
    expect(page.locator('[data-photo-feedback]')).to_be_visible()
    expect(page.locator('[data-retry-photo]')).to_have_attribute('aria-disabled','false')
    state['images']='ok'
    page.locator('[data-retry-photo]').click()
    expect(page.locator('[data-photo-feedback]')).to_be_hidden()
    page.wait_for_function("document.querySelector('.detail-photo img').naturalWidth>0")
    done()

    page,state,done=scenario('stalled mock tiles become retryable without replacing the map',
                             path='/?tiles=mock&place=sample-01',tiles=True,tile_mode='held',clock=True)
    page.wait_for_selector('#discovery-map[data-marker-count="5"]')
    page.clock.fast_forward(15001)
    expect(page.locator('#retry-tiles')).to_be_visible()
    state['tiles']='ok'
    page.locator('#retry-tiles').click()
    # A recovered server now answers previously stalled/coalesced requests as well.
    for route in state['held_tiles']:
        try:route.fulfill(content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#b9d3b4"/></svg>')
        except Exception:pass
    state['held_tiles'].clear()
    expect(page.locator('#discovery-map')).to_have_attribute('data-tile-mode','ready')
    assert state['catalog_requests']==1
    done()

    browser.close()
(evidence/'report.json').write_text(json.dumps(reports,indent=2),encoding='utf-8')
print(f'Passed {len(reports)} recovery scenarios; zero external requests/page errors and no document reloads.')
