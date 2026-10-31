"""Workspace navigation and responsive presentation over the isolated access fixture."""
import argparse
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from browser_controls import use_english_workspace

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', default='http://127.0.0.1:4358')
origin = parser.parse_args().origin.rstrip('/')
if urlparse(origin).hostname != '127.0.0.1':
    raise ValueError('Isolated loopback access fixture required')
evidence = Path(__file__).resolve().parents[2] / '.cache/workspace-layout'
evidence.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    context = browser.new_context(viewport={'width': 1440, 'height': 1000})
    use_english_workspace(context)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('**/*', lambda route: route.continue_() if urlparse(route.request.url).netloc == urlparse(origin).netloc else route.abort())
    # Metrics are synthetic presentation data; authentication and task controllers are real.
    page.route('**/api/v1/admin/dashboard/**', lambda route: route.fulfill(json={
        'catalog': {'published': {'attraction': '3', 'restaurant': '0', 'hotel': '2'}, 'draftRequests': '2', 'pendingReviews': '1', 'updatedAt': '2026-10-27T12:00:00Z'},
        'metrics': {'status': 'available', 'timezone': 'UTC', 'from': '2026-10-21', 'to': '2026-10-27', 'updatedAt': '2026-10-27T12:00:00Z', 'collectionStartedAt': None, 'total': None, 'days': [], 'topPlaces': []}
    }))
    def nav_control(selector):
        control = page.locator(selector)
        menu = page.locator('#workspace-menu-toggle')
        if control.count() and not control.is_visible() and menu.is_visible() and menu.get_attribute('aria-expanded') == 'false':
            menu.click()
        return control
    def login(role):
        context.clear_cookies()
        page.goto(origin+'/login/')
        page.locator('#access-email').fill(role+'@example.invalid')
        page.locator('#access-password').fill('Temporary access password')
        page.locator('#access-login button').click()
        expect(page).to_have_url(origin+'/workspace/')
        expect(page.locator('#access-entry')).to_have_attribute('aria-busy', 'false')
        expect(page.locator('#account-title')).to_be_focused()
        assert page.locator('#account-title').evaluate('el => getComputedStyle(el).outlineStyle') == 'none', 'Script-focused headings must not draw a focus ring'
        if page.locator('#workspace-menu-toggle').is_visible():
            page.locator('#workspace-menu-toggle').click()
        expect(page.locator('#workspace-navigation')).to_be_visible()
        expect(page.locator('#access-entry')).to_have_attribute('aria-busy', 'false')
    def fits():
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'Horizontal page overflow'
    context.request.post(origin+'/api/v1/test/reset/')
    login('admin')
    expect(page.locator('[data-dashboard-count]')).to_have_count(5)
    expect(page.locator('#dashboard-title')).to_have_text('Overview')
    for width in [375, 768, 1280, 1440]:
        page.set_viewport_size({'width':width, 'height':1000})
        fits()
        expect(nav_control('#content-open')).to_be_visible()
        page.screenshot(path=str(evidence/f'admin-overview-{width}.png'),full_page=True)
        nav_control('#management-open').click()
        expect(page.locator('#account-management')).to_be_visible()
        expect(page.locator('#admin-dashboard')).to_be_hidden()
        expect(page.locator('#access-signed-in')).to_be_hidden()
        expect(nav_control('#management-open')).to_have_attribute('aria-current','page')
        # One visible title per task screen, named like its sidebar entry.
        expect(page.locator('#management-title')).to_have_text('Accounts')
        expect(page.locator('#management-back')).to_have_text('Back to overview')
        assert page.locator('#account-title').bounding_box()['height'] <= 1, 'Task screens must not stack a second visible title'
        fits()
        page.screenshot(path=str(evidence/f'admin-accounts-{width}.png'),full_page=True)
        nav_control('#ownership-open').click()
        expect(page.locator('#account-management')).to_be_hidden()
        expect(page.locator('#ownership-management')).to_be_visible()
        fits()
        nav_control('[data-workspace-home]').click()
        expect(page.locator('#ownership-management')).to_be_hidden()
        expect(page.locator('#admin-dashboard')).to_be_visible()
        expect(page.locator('#account-title')).to_be_focused()
        assert page.locator('#account-title').evaluate('el => getComputedStyle(el).outlineStyle') == 'none', 'Script-focused headings must not draw a focus ring'
    nav_control('#content-open').click()
    expect(page.locator('#content-title')).to_have_text('Places')
    expect(page.locator('#content-back')).to_be_hidden()  # the sidebar already leads back to the overview
    expect(page.locator('#content-catalog-title')).to_have_text('Tourism catalog')
    expect(page.locator('#media-management')).to_be_hidden()
    assert page.locator('#account-title').bounding_box()['height'] <= 1, 'Places must not stack a second visible title'
    nav_control('[data-workspace-home]').click()
    expect(page.locator('#account-title')).to_be_focused()
    assert page.locator('#account-title').bounding_box()['height'] <= 1, 'The dashboard shows its own title instead of stacking the page title'
    expect(page.locator('#dashboard-title')).to_be_visible()
    # Coherence: the sticky sidebar sits exactly below the navbar and ends inside the viewport.
    page.set_viewport_size({'width':1440,'height':800})
    page.evaluate('window.scrollTo(0, 300)')
    sidebar = page.locator('#workspace-sidebar').bounding_box()
    navbar = page.locator('.workspace-navbar').bounding_box()
    assert abs(sidebar['y'] - (navbar['y'] + navbar['height'])) <= 1, f'Sidebar must start below the navbar: {sidebar} {navbar}'
    assert sidebar['y'] + sidebar['height'] <= 800.5, f'Sidebar must end inside the viewport: {sidebar}'
    page.evaluate('window.scrollTo(0, 0)')
    page.set_viewport_size({'width':1440,'height':1000})
    # Focus ring contrast: a green ring around the green selected item stays distinguishable
    # because a 2px gap shows the sidebar surface; ring vs that surface must reach 3:1 (WCAG 1.4.11).
    def luminance(color):
        channels = [int(v) / 255 for v in color[color.index('(') + 1:color.index(')')].split(',')[:3]]
        lin = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]
        return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]
    nav_control('[data-workspace-home]').focus()
    page.keyboard.press('Shift+Tab'); page.keyboard.press('Tab')
    expect(nav_control('[data-workspace-home]')).to_be_focused()
    ring = page.locator('[data-workspace-home]').evaluate('el => { const s = getComputedStyle(el); return { width: s.outlineWidth, offset: s.outlineOffset, color: s.outlineColor, fill: s.backgroundColor } }')
    surface = page.locator('#workspace-sidebar').evaluate('el => getComputedStyle(el).backgroundColor')
    assert ring['width'] == '2px' and ring['offset'] == '2px', f'Selected item needs a 2px ring with a 2px gap: {ring}'
    hi, lo = sorted([luminance(ring['color']), luminance(surface)], reverse=True)
    assert (hi + 0.05) / (lo + 0.05) >= 3, f'Focus ring must reach 3:1 against the sidebar surface: {ring} on {surface}'
    # Shell: a 64px navbar with identity and a profile menu; global actions live in the menu and Settings.
    navbar = page.locator('.workspace-navbar').bounding_box()
    assert abs(navbar['height'] - 64) <= 1, f'Navbar must be about 64px: {navbar}'
    expect(page.locator('.workspace-navbar a[href="/"]')).to_have_count(1)
    expect(page.locator('.workspace-navbar #access-explore, .workspace-navbar #access-change-open')).to_have_count(0)
    expect(page.locator('.workspace-navbar .workspace-role')).to_have_text('Administrator')
    expect(page.locator('#workspace-avatar')).to_be_visible()
    expect(page.locator('.workspace-navbar #access-logout')).to_have_count(0)
    expect(nav_control('#access-logout')).to_be_visible()
    expect(page.locator('#workspace-settings-open svg')).to_have_count(1)
    # Sidebar: a fixed 230px column on desktop with no collapse control.
    assert abs(page.locator('#workspace-sidebar').bounding_box()['width'] - 230) <= 1
    settings_box = page.locator('#access-logout').bounding_box()
    sidebar_box = page.locator('#workspace-sidebar').bounding_box()
    assert sidebar_box['y'] + sidebar_box['height'] - (settings_box['y'] + settings_box['height']) <= 32, 'Settings and sign out must stay anchored at the bottom'
    expect(page.locator('#workspace-collapse-toggle')).to_have_count(0)
    # Settings: General, Account and Security reach the public view and the password form.
    nav_control('#workspace-settings-open').click()
    expect(page.locator('#workspace-settings')).to_be_visible()
    expect(page.locator('#settings-title')).to_be_focused()
    expect(nav_control('#workspace-settings-open')).to_have_attribute('aria-current', 'page')
    expect(page.locator('#admin-dashboard')).to_be_hidden()
    for heading in ['General', 'Account', 'Security']:
        expect(page.get_by_role('heading', name=heading)).to_be_visible()
    assert page.locator('#workspace-settings #access-explore').get_attribute('href') == '/'
    expect(page.locator('#workspace-settings dd')).to_have_text('Administrator')
    nav_control('[data-workspace-home]').click()
    expect(page.locator('#workspace-settings')).to_be_hidden()
    expect(page.locator('#admin-dashboard')).to_be_visible()
    nav_control('#management-open').focus()
    page.keyboard.press('Enter')
    expect(page.locator('#management-password')).to_be_focused()
    nav_control('[data-workspace-home]').focus()
    page.keyboard.press('Enter')
    expect(page.locator('#account-title')).to_be_focused()
    nav_control('#workspace-media-open').click()
    expect(page.locator('#media-management')).to_have_attribute('open', '')
    expect(page.locator('#content-title')).to_have_text('Media')
    expect(page.locator('.content-catalog')).to_be_hidden()
    expect(nav_control('#workspace-media-open')).to_have_attribute('aria-current', 'page')
    nav_control('[data-workspace-home]').click()
    # Existing assignment edit guards must also protect sidebar navigation.
    nav_control('#ownership-open').click()
    page.locator('#ownership-create').click()
    expect(page.locator('#ownership-record')).to_be_visible()
    page.locator('#ownership-business-id').fill('55555555-5555-4555-8555-555555555555')
    page.locator('#ownership-business-version').fill('1')
    page.locator('#ownership-owner-id').fill('33333333-3333-4333-8333-333333333333')
    page.locator('#ownership-member button').click()
    expect(page.locator('#ownership-dirty')).to_be_visible()
    nav_control('#management-open').click()
    page.locator('#workspace-confirm [data-confirm-cancel]').click()
    expect(page.locator('#ownership-management')).to_be_visible()
    expect(page.locator('#account-management')).to_be_hidden()
    expect(page.locator('#ownership-dirty')).to_be_visible()
    nav_control('#workspace-settings-open').click()
    page.locator('#workspace-confirm [data-confirm-cancel]').click()
    expect(page.locator('#ownership-management')).to_be_visible()
    expect(page.locator('#workspace-settings')).to_be_hidden()
    nav_control('#access-logout').click()
    page.locator('#workspace-confirm [data-confirm-cancel]').click()
    expect(page.locator('#ownership-management')).to_be_visible()
    assert page.url.split('#')[0] == origin+'/workspace/', 'Guarded sign out must stay on the workspace'
    nav_control('#management-open').click()
    page.locator('#workspace-confirm [data-confirm-confirm]').click()
    expect(page.locator('#ownership-management')).to_be_hidden()
    expect(page.locator('#account-management')).to_be_visible()
    nav_control('[data-workspace-home]').click()
    nav_control('#workspace-settings-open').click()
    expect(page.locator('#workspace-settings')).to_be_visible()
    expect(nav_control('#workspace-settings-open')).to_have_attribute('aria-current', 'page')
    page.locator('#access-change-open').click()
    expect(page.locator('#workspace-settings-open')).to_be_hidden()
    expect(page.locator('#access-logout')).to_be_visible()
    page.locator('#access-change-cancel').click()
    nav_control('[data-workspace-home]')
    expect(page.locator('#workspace-navigation')).to_be_visible()
    page.set_viewport_size({'width':640,'height':900})
    fits()
    # Zoom-equivalent reflow and long task labels keep navigation reachable.
    page.set_viewport_size({'width':320,'height':900})
    fits()
    if page.locator('#workspace-menu-toggle').get_attribute('aria-expanded') == 'true':
        page.locator('#workspace-menu-toggle').click()
    expect(page.locator('#workspace-navigation')).to_be_hidden()
    page.locator('#workspace-menu-toggle').click()
    expect(page.locator('#workspace-navigation')).to_be_visible()
    page.keyboard.press('Escape')
    expect(page.locator('#workspace-navigation')).to_be_hidden()
    expect(page.locator('#workspace-menu-toggle')).to_be_focused()
    page.screenshot(path=str(evidence/'admin-reflow-320.png'),full_page=True)
    # Mobile menu is an overlay panel under the navbar: it keeps the role visible,
    # never pushes page content and closes from the scrim.
    page.set_viewport_size({'width':375,'height':800})
    nav_control('[data-workspace-home]').click()
    expect(page.locator('#workspace-settings')).to_be_hidden()
    expect(page.locator('#workspace-navigation')).to_be_hidden()
    content_top = page.locator('#account-title').bounding_box()['y']
    page.locator('#workspace-menu-toggle').click()
    expect(page.locator('#workspace-navigation')).to_be_visible()
    assert page.locator('#workspace-sidebar').evaluate('el => getComputedStyle(el).position') == 'fixed', 'Mobile menu must overlay content'
    assert page.locator('#account-title').bounding_box()['y'] == content_top, 'Mobile menu must not move page content'
    panel = page.locator('#workspace-sidebar').bounding_box()
    navbar = page.locator('.workspace-navbar').bounding_box()
    assert panel['y'] >= navbar['y'] + navbar['height'] - 1, 'Menu panel must sit below the navbar'
    assert panel['y'] + panel['height'] <= 800, 'Menu panel must stay inside the viewport'
    fits()
    # Accessibility: focus enters the panel, background content is inert, and every close returns focus.
    expect(page.locator('#workspace-navigation [aria-current="page"]')).to_be_focused()
    expect(page.locator('.access-account')).to_have_attribute('inert', '')
    page.keyboard.press('Tab')
    assert page.evaluate("document.activeElement.closest('#workspace-navigation') !== null"), 'Focus must continue inside the open panel'
    # Hierarchy: groups are named for assistive technology and items keep one type scale.
    for group in ['Workspace', 'Management']:
        expect(page.get_by_role('group', name=group)).to_have_count(1)
    sizes = page.locator('#workspace-navigation a, #workspace-navigation button').evaluate_all('els => els.filter(e => e.offsetParent).map(e => getComputedStyle(e).fontSize)')
    assert set(sizes) == {'15px'}, f'Navigation items must share one type size on mobile: {sizes}'
    page.screenshot(path=str(evidence/'admin-menu-open-375.png'))
    page.mouse.click(187, 795)
    expect(page.locator('#workspace-navigation')).to_be_hidden()
    expect(page.locator('#workspace-menu-toggle')).to_have_attribute('aria-expanded', 'false')
    expect(page.locator('#workspace-menu-toggle')).to_be_focused()
    expect(page.locator('.access-account')).not_to_have_attribute('inert', '')
    for role in ['operator','owner']:
        login(role)
        expect(nav_control('#management-open')).to_have_count(0)
        if role=='owner':
            expect(page.locator('#content-open, #ownership-open')).to_have_count(0)
            expect(nav_control('a[href="#owner-businesses"]')).to_be_visible()
        else:
            expect(page.locator('#content-open, #ownership-open')).to_have_count(2)
        fits()
        page.screenshot(path=str(evidence/f'{role}-320.png'),full_page=True)
    assert not errors, errors
    browser.close()
print('Workspace layout passed: four viewports, 320px reflow, role navigation, task switching, focus, password state and unsaved-change guard. Synthetic screenshots: '+str(evidence))
