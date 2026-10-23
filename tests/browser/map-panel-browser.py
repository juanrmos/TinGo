"""Progressive map controls and keyboard recovery, without external requests."""
import argparse
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', default='http://127.0.0.1:4337')
origin = parser.parse_args().origin.rstrip('/')
if urlparse(origin).hostname not in ('localhost', '127.0.0.1'):
    raise ValueError('Loopback server required.')
evidence = Path(__file__).resolve().parents[2] / '.cache/map-panel-review'
evidence.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    for width, height in [(320, 568), (360, 800), (1440, 900)]:
        page = browser.new_page(viewport={'width': width, 'height': height}, locale='es-PE')
        errors, external = [], []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.add_init_script("Object.defineProperty(navigator,'permissions',{value:{query:async()=>({state:'denied'})}});")
        def intercept(route):
            if urlparse(route.request.url).netloc != urlparse(origin).netloc:
                external.append(route.request.url)
                route.abort()
            else:
                route.continue_()
        page.route('**/*', intercept)
        page.goto(origin + '/?tiles=off')
        expect(page.locator('#discover-places')).to_be_enabled()
        options = page.locator('#map-options')
        summary = options.locator('summary')
        panel = page.locator('.map-heading')
        assert not options.evaluate('(node)=>node.open')
        expect(page.locator('#radius-km')).to_be_hidden()
        expect(page.locator('#language-select')).to_be_hidden()
        expect(page.locator('#locate-me')).to_be_visible()
        expect(page.locator('#location-help')).not_to_be_empty()
        expect(page.locator('#location-status')).to_contain_text('Sin permiso')
        expect(page.locator('#location-help')).to_be_hidden()
        for control in [page.locator('#discover-places'), page.locator('#locate-me'), summary]:
            assert control.bounding_box()['height'] >= 44
        assert panel.bounding_box()['height'] < 340
        assert page.locator('.map-heading #location-status').count() == 1
        for button in page.locator('#map-category-filters button').all():
            assert button.evaluate('(node)=>{const r=node.getBoundingClientRect();return node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.screenshot(path=str(evidence / f'default-{width}.png'))
        summary.focus()
        summary.press('Enter')
        expect(page.locator('#language-select')).to_be_visible()
        expect(page.locator('#settings-location-help')).to_be_visible()
        expect(page.locator('#radius-km')).to_be_visible()
        page.screenshot(path=str(evidence / f'settings-{width}.png'))
        page.locator('#radius-km').fill('0')
        page.locator('#radius-form button').click()
        expect(page.locator('#radius-error')).not_to_be_empty()
        expect(page.locator('#radius-km')).to_be_focused()
        page.keyboard.press('Escape')
        assert not options.evaluate('(node)=>node.open')
        expect(summary).to_be_focused()
        summary.click()
        page.locator('#radius-km').fill('1')
        page.locator('#radius-form button').click()
        assert not options.evaluate('(node)=>node.open')
        expect(page.locator('#results-status')).to_contain_text('Toda la provincia')
        summary.click()
        page.locator('#language-select').select_option('en')
        page.locator('#close-map-options').click()
        expect(page.locator('#discover-places')).to_have_text('Explore')
        expect(summary).to_have_attribute('aria-label', 'Settings')
        expect(summary).to_have_attribute('title', 'Settings')
        assert panel.evaluate('(node)=>node.scrollTop') == 0
        page.locator('#discover-places').click()
        expect(page.locator('#catalog-discovery')).to_be_visible()
        page.locator('#discovery-all').click()
        page.locator('#category-places button[data-place-id="hotel-villa-rosa"]').click()
        expect(page.locator('#place-card')).to_be_visible()
        summary.click()
        page.locator('#language-select').focus()
        page.keyboard.press('Escape')
        expect(page.locator('#place-card')).to_be_visible()
        assert not options.evaluate('(node)=>node.open')
        expect(summary).to_be_focused()
        assert not errors, errors
        assert not external, external
        page.close()
    browser.close()
print('Passed: compact default panel, settings disclosure, language, radius validation/apply, Escape/focus recovery and retained place selection at three sizes; zero external requests/page errors.')
