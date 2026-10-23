"""Contact actions/copy regressions with no real calls, messages, GPS or external traffic."""
import argparse
import json
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', default='http://127.0.0.1:4337')
origin = parser.parse_args().origin.rstrip('/')
if urlparse(origin).hostname not in ('localhost', '127.0.0.1'):
    raise ValueError('Loopback server required.')
evidence = Path(__file__).resolve().parents[2] / '.cache/contact-review'
evidence.mkdir(parents=True, exist_ok=True)

MOCK = '''
window.__geoCalls=0;window.__copied=[];
Object.defineProperty(navigator,'permissions',{value:{query:async()=>({state:'denied'})}});
Object.defineProperty(navigator,'geolocation',{value:{watchPosition(){__geoCalls++;throw Error('Unexpected location');},clearWatch(){}}});
Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>__copied.push(value)}});
// Inspect external actions without invoking a phone handler or contacting WhatsApp.
document.addEventListener('click',event=>{
  const link=event.target.closest?.('[data-contact-type]');
  if(link){event.preventDefault();window.__contactAction=link.href;}
});
'''

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    reports = []

    def monitor(page):
        errors, external = [], []
        page.on('pageerror', lambda error: errors.append(str(error)))
        def intercept(route):
            if urlparse(route.request.url).netloc != urlparse(origin).netloc:
                external.append(route.request.url)
                route.abort()
            else:
                route.continue_()
        page.route('**/*', intercept)
        return errors, external

    for locale in ['es', 'en']:
        context = browser.new_context(java_script_enabled=False)
        page = context.new_page()
        errors, external = monitor(page)
        for place_id, phone, whatsapp in [
            ('hotel-shushupe', '+51987604849', False),
            ('hotel-villa-rosa', '+51941656297', True)
        ]:
            page.goto(f'{origin}/{locale}/places/{place_id}/?tiles=off')
            contacts = page.locator('#place-details [data-place-contacts]')
            expect(contacts.locator('[data-contact-type="phone"]')).to_have_attribute('href', 'tel:' + phone)
            assert contacts.locator('[data-contact-type="whatsapp"]').count() == int(whatsapp)
            assert contacts.locator('.contact-number').all_text_contents() == [phone] * (2 if whatsapp else 1)
            assert contacts.locator('[data-copy-contact]:not([hidden])').count() == 0
            expect(contacts.locator('.contact-number').first).to_be_visible()
        page.goto(f'{origin}/{locale}/places/sample-01/?tiles=off')
        assert page.locator('[data-place-contacts]').count() == 0
        assert not errors and not external, (errors, external)
        context.close()

    for width, height in [(320,568), (360,800), (1023,800), (1024,800), (1440,900)]:
        page = browser.new_page(viewport={'width':width,'height':height}, locale='es-PE')
        page.set_default_timeout(10000)
        page.add_init_script(MOCK)
        errors, external = monitor(page)
        page.goto(origin+'/es/places/hotel-villa-rosa/?tiles=off')
        page.wait_for_load_state('networkidle')
        modal = page.locator('#place-details')
        expect(page.locator('#place-details:modal')).to_be_visible()
        contacts = modal.locator('[data-place-contacts]')
        expect(contacts.locator('[data-copy-contact]')).to_have_count(2)
        expect(contacts.locator('[data-copy-contact]').first).to_be_visible()
        for control in contacts.locator('a, button').all():
            assert control.bounding_box()['height'] >= 44
            assert control.get_attribute('aria-label')
        assert contacts.locator('.contact-copy').first.bounding_box()['width'] == 44
        assert contacts.locator('.contact-number').first.evaluate('(node)=>getComputedStyle(node).userSelect') == 'text'
        assert modal.evaluate('(node)=>node.scrollWidth<=node.clientWidth')
        phone = contacts.locator('[data-contact-type="phone"]')
        phone.focus()
        phone.press('Enter')
        assert page.evaluate('__contactAction') == 'tel:+51941656297'
        whatsapp = contacts.locator('[data-contact-type="whatsapp"]')
        expect(whatsapp).to_have_attribute('href','https://wa.me/51941656297')
        expect(whatsapp).to_have_attribute('target','_blank')
        assert 'noopener' in whatsapp.get_attribute('rel')
        whatsapp.focus();whatsapp.press('Enter')
        assert page.evaluate('__contactAction') == 'https://wa.me/51941656297'
        copy = contacts.locator('[data-copy-contact]').first
        copy.focus();copy.press('Enter')
        expect(contacts.locator('[data-contact-status]')).to_have_text('Número copiado.')
        assert page.evaluate('__copied') == ['+51941656297']
        expect(copy).to_be_focused()
        for clipboard in ['undefined', '{writeText:async()=>{throw Error("Test-only denied");}}']:
            page.evaluate('value=>Object.defineProperty(navigator,"clipboard",{configurable:true,value:eval(value)})', clipboard)
            copy.click()
            fallback = contacts.locator('.contact-fallback').first
            expect(fallback).to_be_visible()
            expect(fallback).to_be_focused()
            expect(fallback).to_have_value('+51941656297')
            assert fallback.evaluate('(node)=>node.selectionStart===0 && node.selectionEnd===node.value.length')
            expect(contacts.locator('[data-contact-status]')).to_have_text('Puedes seleccionar y copiar este número.')
        contacts.scroll_into_view_if_needed()
        page.screenshot(path=str(evidence/f'detail-{width}.png'))

        # A late failed copy from the old language must not focus the replacement article.
        page.evaluate('Object.defineProperty(navigator,"clipboard",{value:{writeText:()=>new Promise((resolve,reject)=>window.__rejectCopy=reject)}})')
        copy.click()
        modal.locator('[data-public-place-link][lang="en"]').click()
        expect(modal.locator('[data-contact-type="phone"]')).to_have_attribute('aria-label','Call Grand Hotel Villa Rosa: +51941656297')
        page.evaluate('__rejectCopy(Error("Late test-only failure"))')
        expect(modal.locator('[data-contact-status]')).to_be_empty()
        expect(modal.locator('.contact-fallback').first).to_be_hidden()
        expect(modal.locator('h1')).to_be_focused()
        page.keyboard.press('Escape')

        card = page.locator('#place-card')
        expect(card).to_be_visible()
        contacts = card.locator('#place-contacts')
        expect(contacts.locator('[data-contact-type="whatsapp"]')).to_have_attribute('href','https://wa.me/51941656297')
        page.evaluate('Object.defineProperty(navigator,"clipboard",{value:{writeText:async value=>__copied.push(value)}})')
        contacts.locator('[data-copy-contact]').last.click()
        expect(contacts.locator('[data-contact-status]')).to_have_text('Number copied.')
        contacts.scroll_into_view_if_needed()
        assert contacts.evaluate('(node)=>node.scrollWidth<=node.clientWidth')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.screenshot(path=str(evidence/f'card-{width}.png'))

        # Closing/changing selection invalidates a pending clipboard callback.
        page.evaluate('Object.defineProperty(navigator,"clipboard",{value:{writeText:()=>new Promise((resolve,reject)=>window.__rejectCardCopy=reject)}})')
        contacts.locator('[data-copy-contact]').first.click()
        page.locator('#close-place').click()
        page.locator('#discover-places').click()
        page.locator('#discovery-all').click()
        page.locator('#category-places button[data-place-id="sample-01"]').click()
        page.evaluate('__rejectCardCopy(Error("Late selection test-only failure"))')
        expect(page.locator('#place-contacts')).to_be_hidden()
        assert page.locator('#place-contacts a').count() == 0
        expect(page.locator('#place-name')).to_be_focused()
        assert page.evaluate('__geoCalls') == 0
        assert not errors and not external, (errors, external)
        reports.append({'viewport':[width,height],'external_requests':0,'page_errors':[]})
        page.unroute_all(behavior='wait');page.close()

    # Test-only catalog override: multiple channels, ties, unsafe private metadata.
    page = browser.new_page(viewport={'width':1024,'height':800}, locale='es-PE')
    page.add_init_script(MOCK)
    errors, external = monitor(page)
    def fixture(route):
        response = route.fetch()
        records = response.json()
        records[0]['contacts'] = [
            {'id':'phone-z','type':'phone','number':'+12025550103','order':1},
            {'id':'whatsapp','type':'whatsapp','number':'+12025550101','order':0,'privateEvidence':'CONTACT_PRIVATE'},
            {'id':'phone-a','type':'phone','number':'+12025550102','order':1}
        ]
        route.fulfill(json=records)
    page.route('**/catalog.json',fixture)
    page.goto(origin+'/?tiles=off&place=sample-01')
    page.wait_for_load_state('networkidle')
    rows=page.locator('#place-contacts .contact-channel')
    expect(rows).to_have_count(3)
    assert rows.evaluate_all('(nodes)=>nodes.map(n=>n.dataset.contactId)') == ['whatsapp','phone-a','phone-z']
    assert page.locator('#place-contacts .contact-number').all_text_contents() == ['+12025550101','+12025550102','+12025550103']
    assert 'CONTACT_PRIVATE' not in page.locator('#place-contacts').inner_html()
    assert not errors and not external, (errors,external)
    page.unroute_all(behavior='wait');page.close()
    browser.close()

(evidence/'report.json').write_text(json.dumps(reports,indent=2),encoding='utf-8')
print('Passed: bilingual no-JavaScript contacts, five viewport sizes, keyboard/actions, copy success/denial/missing API, late callbacks, absent channels and multiple-channel ordering; zero external requests/page errors.')
