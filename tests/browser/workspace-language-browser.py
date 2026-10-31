"""Workspace language: Spanish default, persistence, all roles and work preserved across a language change."""
import argparse
import re
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', default='http://127.0.0.1:4358')
origin = parser.parse_args().origin.rstrip('/')
if urlparse(origin).hostname not in ('localhost', '127.0.0.1'):
    raise ValueError('Loopback fixture required')
evidence = Path(__file__).resolve().parents[2] / '.cache/workspace-language'
evidence.mkdir(parents=True, exist_ok=True)
password = 'Temporary access password'
KEY = 'tingo.workspace.locale'
SWITCH = '(code) => { const s = document.querySelector("#workspace-language-select"); s.value = code; s.dispatchEvent(new Event("change", { bubbles: true })); }'

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    # An English browser must still start the workspace in Spanish.
    context = browser.new_context(viewport={'width': 1440, 'height': 1000}, locale='en-US')
    page = context.new_page()
    errors, external, dashboard_requests = [], [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('dialog', lambda dialog: dialog.accept())

    def isolate(route):
        if urlparse(route.request.url).netloc != urlparse(origin).netloc:
            external.append(route.request.url)
            route.abort()
        else:
            route.continue_()
    page.route('**/*', isolate)
    held = []
    DASHBOARD = {
        'catalog': {'published': {'attraction': '1234', 'restaurant': '0', 'hotel': '2'}, 'draftRequests': '2', 'pendingReviews': '1', 'updatedAt': '2026-10-27T12:00:00Z'},
        'metrics': {'status': 'available', 'timezone': 'UTC', 'from': '2026-10-21', 'to': '2026-10-27', 'updatedAt': '2026-10-27T12:00:00Z', 'collectionStartedAt': '2026-10-22T08:00:00Z',
                    'total': '5', 'days': [{'date': '2026-10-21', 'views': None}, {'date': '2026-10-22', 'views': '5'}], 'topPlaces': []}
    }
    hold_dashboard = {'on': False}

    def dashboard(route):
        dashboard_requests.append(route.request.url)
        if hold_dashboard['on']:
            held.append(route)
        else:
            route.fulfill(json=DASHBOARD)
    page.route('**/api/v1/admin/dashboard/**', dashboard)
    context.request.post(origin + '/api/v1/test/reset/')

    def stored():
        return page.evaluate('(key) => localStorage.getItem(key)', KEY)

    def login(role):
        context.clear_cookies()
        page.goto(origin + '/login/')
        page.locator('#access-email').fill(role + '@example.invalid')
        page.locator('#access-password').fill(password)
        page.locator('#access-login button').click()
        expect(page).to_have_url(origin + '/workspace/')
        expect(page.locator('#access-entry')).to_have_attribute('aria-busy', 'false')
        if page.locator('#workspace-menu-toggle').is_visible():
            page.locator('#workspace-menu-toggle').click()
        expect(page.locator('#workspace-navigation')).to_be_visible()

    def open_settings():
        page.locator('#workspace-settings-open').click()
        expect(page.locator('#workspace-settings')).to_be_visible()

    # Spanish by default, independent of the browser language and of the public map preference.
    page.goto(origin + '/login/')
    expect(page.locator('html')).to_have_attribute('lang', 'es')
    expect(page.locator('#account-title')).to_have_text('Iniciar sesión')
    assert page.title() == 'Iniciar sesión · TinGO', page.title()
    expect(page.locator('#access-login button[type=submit]')).to_have_text('Iniciar sesión')
    expect(page.locator('label[for=access-email]')).to_have_text('Correo electrónico')
    expect(page.locator('.access-skip')).to_have_text('Ir a la cuenta')
    assert stored() is None, 'Reading the default must not write a preference'
    page.evaluate("localStorage.setItem('tingo.locale', 'en')")
    page.reload()
    expect(page.locator('#account-title')).to_have_text('Iniciar sesión')
    # Invalid and unavailable storage still work.
    page.evaluate('(key) => localStorage.setItem(key, "fr")', KEY)
    page.reload()
    expect(page.locator('html')).to_have_attribute('lang', 'es')
    page.evaluate('(key) => localStorage.removeItem(key)', KEY)
    # Recovery messages on the login page follow the saved language.
    page.locator('#access-email').fill('admin@example.invalid')
    page.locator('#access-password').fill('wrong password value here')
    page.locator('#access-login button').click()
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_have_text('El correo o la contraseña no son correctos. Revisa tus datos e inténtalo de nuevo.')
    page.evaluate('(key) => localStorage.setItem(key, "en")', KEY)
    page.reload()
    expect(page.locator('html')).to_have_attribute('lang', 'en')
    expect(page.locator('#account-title')).to_have_text('Sign in')
    assert page.title() == 'Sign in · TinGO'
    page.locator('#access-email').fill('admin@example.invalid')
    page.locator('#access-password').fill('wrong password value here')
    page.locator('#access-login button').click()
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_have_text('The email or password is incorrect. Check your details and try again.')
    page.evaluate('(key) => localStorage.removeItem(key)', KEY)

    # Every role: Spanish workspace, selector in Settings > General, persistent choice.
    expected = {
        'admin': ('Administración', ['Inicio', 'Lugares', 'Multimedia', 'Asignaciones', 'Cuentas', 'Reportes', 'Configuración', 'Cerrar sesión'], 'Administrador'),
        'operator': ('Espacio del catálogo', ['Inicio', 'Lugares', 'Multimedia', 'Asignaciones', 'Reportes', 'Configuración', 'Cerrar sesión'], 'Operador'),
        'owner': ('Espacio del negocio', ['Inicio', 'Negocios asignados', 'Reportes', 'Configuración', 'Cerrar sesión'], 'Propietario de negocio'),
    }
    english = {
        'admin': ('Administration', ['Home', 'Places', 'Media', 'Assignments', 'Accounts', 'Reports', 'Settings', 'Sign out'], 'Administrator'),
        'operator': ('Catalog workspace', ['Home', 'Places', 'Media', 'Assignments', 'Reports', 'Settings', 'Sign out'], 'Operator'),
        'owner': ('Business workspace', ['Home', 'Assigned businesses', 'Reports', 'Settings', 'Sign out'], 'Business owner'),
    }
    for role in ['admin', 'operator', 'owner']:
        login(role)
        title, items, label = expected[role]
        expect(page.locator('html')).to_have_attribute('lang', 'es')
        expect(page.locator('#account-title')).to_have_text(title)
        expect(page.locator('#workspace-navigation a:visible, #workspace-navigation button:visible')).to_have_text(items)
        assert page.title() == 'Espacio de trabajo · TinGO', page.title()
        expect(page.locator('.workspace-navbar .workspace-role')).to_have_text(label)
        open_settings()
        expect(page.locator('#settings-title')).to_have_text('Configuración')
        select = page.locator('#workspace-language-select')
        expect(select).to_be_visible()
        assert page.locator('label[for=workspace-language-select]').inner_text() == 'Idioma del espacio de trabajo'
        assert select.locator('option').all_inner_texts() == ['Español', 'English']
        assert select.input_value() == 'es'
        assert select.get_attribute('aria-describedby') == 'workspace-language-help'
        select.focus()
        select.select_option('en')
        expect(page.locator('html')).to_have_attribute('lang', 'en')
        assert page.title() == 'Workspace · TinGO'
        assert stored() == 'en'
        title, items, label = english[role]
        expect(page.locator('#workspace-navigation a:visible, #workspace-navigation button:visible')).to_have_text(items)
        expect(page.locator('#settings-title')).to_have_text('Settings')
        expect(page.locator('#workspace-language-status')).to_have_text('Language changed to English.')
        expect(page.locator('.workspace-navbar .workspace-role')).to_have_text(label)
        expect(page.locator('#workspace-settings dl dd')).to_have_text(label)
        assert page.evaluate("localStorage.getItem('tingo.locale')") == 'en', 'The public map preference must stay untouched'
        # Keyboard-operable selector keeps focus through the change.
        expect(select).to_be_focused()
        page.screenshot(path=str(evidence / f'{role}-settings-en.png'), full_page=True)
        page.reload()
        expect(page.locator('html')).to_have_attribute('lang', 'en')
        expect(page.locator('#account-title')).to_have_text(title)
        open_settings()
        page.locator('#workspace-language-select').select_option('es')
        expect(page.locator('#workspace-language-status')).to_have_text('Idioma cambiado a Español.')
        assert stored() == 'es'
        page.evaluate('(key) => localStorage.removeItem(key)', KEY)
        if not page.locator('#access-logout').is_visible(): page.locator('#workspace-menu-toggle').click()
        page.locator('#access-logout').click()
        expect(page.locator('#access-login')).to_be_visible()

    # Work in progress survives a language change: unsaved form values, draft state, focus and requests.
    login('operator')
    page.locator('#ownership-open').click()
    expect(page.locator('#ownership-management')).to_be_visible()
    expect(page.locator('#ownership-title')).to_have_text('Asignaciones de negocios')
    page.locator('#ownership-create').click()
    expect(page.locator('#ownership-record')).to_be_visible()
    proposal = page.locator('#ownership-request-id').input_value()
    page.locator('#ownership-business-id').fill('11111111-1111-4111-8111-111111111111')
    page.locator('#ownership-business-version').fill('7')
    page.locator('#ownership-owner-id').focus()
    page.keyboard.type('3333')
    expect(page.locator('#ownership-dirty')).to_be_visible()
    expect(page.locator('#ownership-dirty')).to_contain_text('Asignaciones sin guardar')
    page.locator('#ownership-business-options > summary').click()
    page.locator('#ownership-business-name').fill('Cafe sintético')
    expect(page.locator('#ownership-metadata')).to_contain_text('Borrador')
    page.locator('#ownership-owner-id').focus()
    page.evaluate(SWITCH, 'en')
    expect(page.locator('#ownership-dirty')).to_contain_text('Unsaved assignments')
    expect(page.locator('#ownership-metadata')).to_contain_text('Draft')
    expect(page.locator('#ownership-title')).to_have_text('Business assignments')
    assert page.locator('#ownership-business-id').input_value() == '11111111-1111-4111-8111-111111111111'
    assert page.locator('#ownership-business-version').input_value() == '7'
    assert page.locator('#ownership-owner-id').input_value() == '3333'
    assert page.locator('#ownership-business-name').input_value() == 'Cafe sintético'
    assert page.locator('#ownership-request-id').input_value() == proposal
    expect(page.locator('#ownership-owner-id')).to_be_focused()
    assert page.locator('#ownership-business-options').evaluate('(node) => node.open'), 'Open sections stay open'
    expect(page.locator('#ownership-member button[type=submit]')).to_have_text('Add or update assignment')
    page.evaluate(SWITCH, 'es')
    expect(page.locator('#ownership-member button[type=submit]')).to_have_text('Añadir o actualizar asignación')
    assert page.locator('#ownership-owner-id').input_value() == '3333'
    expect(page.locator('#ownership-owner-id')).to_be_focused()
    page.locator('#ownership-owner-id').fill('')
    # The fixture has no directory endpoint, so this exercises a localized fallback for an unavailable service.
    page.locator('#ownership-directory-requests > summary').click()
    page.locator('#ownership-search-requests button[type=submit]').click()
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_have_text('Las asignaciones de negocios no están disponibles por el momento. Inténtalo de nuevo.')
    page.evaluate(SWITCH, 'en')
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_have_text('Business assignments are temporarily unavailable. Try again.')
    page.screenshot(path=str(evidence / 'operator-assignments-en.png'), full_page=True)
    page.evaluate(SWITCH, 'es')
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_have_text('Las asignaciones de negocios no están disponibles por el momento. Inténtalo de nuevo.')
    # Errors that are already visible switch language, and a later error uses the active one.
    page.locator('#ownership-lookup input').fill('not-a-proposal-id')
    page.locator('#ownership-lookup button').click()
    if page.locator('#workspace-confirm').is_visible(): page.locator('#workspace-confirm [data-confirm-confirm]').click()
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).not_to_have_count(0)
    spanish_error = page.locator('.workspace-alert[data-kind="error"] [data-alert-message]').inner_text()
    page.evaluate(SWITCH, 'en')
    english_error = page.locator('.workspace-alert[data-kind="error"] [data-alert-message]').inner_text()
    assert spanish_error != english_error and re.search(r'[A-Za-z]', english_error)
    page.evaluate(SWITCH, 'es')
    page.locator('#ownership-back').click()
    if page.locator('#workspace-confirm').is_visible(): page.locator('#workspace-confirm [data-confirm-confirm]').click()

    # A request in flight completes once, in the language active when it finishes.
    hold_dashboard['on'] = True
    held.clear()
    before = len(dashboard_requests)
    login('admin')
    expect(page.locator('#dashboard-status')).to_have_text('Cargando el resumen…')
    page.evaluate(SWITCH, 'en')
    expect(page.locator('#dashboard-status')).to_have_text('Loading overview…')
    expect(page.locator('#admin-dashboard')).to_have_attribute('aria-busy', 'true')
    assert len(held) == 1, 'The language change must not repeat the pending request'
    held[0].fulfill(json=DASHBOARD)
    expect(page.locator('#admin-dashboard')).to_have_attribute('aria-busy', 'false')
    assert len(dashboard_requests) - before == 1, dashboard_requests[before:]
    expect(page.locator('#dashboard-status')).to_contain_text('Updated Oct 27, 2026, 7:00 AM (Lima time)')
    expect(page.locator('.dashboard-kpis')).to_contain_text('1,234')
    expect(page.locator('#dashboard-days')).to_contain_text('Oct 22, 2026')
    expect(page.locator('#dashboard-days')).to_contain_text('Unavailable history')
    expect(page.locator('#dashboard-total')).to_have_text('Page views: 5 (available collection days only).')
    page.evaluate(SWITCH, 'es')
    expect(page.locator('#dashboard-status')).to_contain_text('Actualizado 27 oct 2026')
    expect(page.locator('.dashboard-kpis')).to_contain_text('1234')
    expect(page.locator('#dashboard-days')).to_contain_text('22 oct 2026')
    expect(page.locator('#dashboard-days')).to_contain_text('Historial no disponible')
    expect(page.locator('#dashboard-total')).to_have_text('Visitas: 5 (solo días con recopilación disponible).')
    hold_dashboard['on'] = False
    assert len(dashboard_requests) - before == 1, 'Language changes must never refetch'

    # Validation messages in the password change flow follow the language of the moment.
    open_settings()
    page.locator('#access-change-open').click()
    page.locator('#access-current').fill(password)
    page.locator('#access-new').fill('a perfectly long synthetic password')
    page.locator('#access-confirm').fill('a different long synthetic password')
    page.locator('#access-change button[type=submit]').click()
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_have_text('Las contraseñas nuevas no coinciden. Escribe la misma contraseña en ambos campos.')
    page.evaluate(SWITCH, 'en')
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_have_text('The new passwords do not match. Enter the same password in both fields.')
    expect(page.locator('label[for=access-confirm]')).to_have_text('Confirm new password')
    assert page.locator('#access-new').input_value() == 'a perfectly long synthetic password'
    page.evaluate(SWITCH, 'es')

    # Fits without clipping in Spanish and English on desktop and mobile.
    for width in [320, 375, 768, 1440]:
        page.set_viewport_size({'width': width, 'height': 900})
        for code in ['es', 'en']:
            page.evaluate(SWITCH, code)
            assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), f'Horizontal overflow at {width}px ({code})'
            clipped = page.evaluate('''() => [...document.querySelectorAll('.workspace-navbar *, #workspace-navigation *')]
              .filter((n) => n.offsetParent && n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).overflow !== 'visible').map((n) => n.id || n.className || n.tagName)''')
            assert not clipped, f'Clipped text at {width}px ({code}): {clipped}'
            page.screenshot(path=str(evidence / f'fit-{width}-{code}.png'), full_page=True)
    page.set_viewport_size({'width': 1440, 'height': 1000})

    assert not errors, errors
    assert not external, external
    browser.close()
print('Workspace language passed: Spanish default, persistent selector for all roles, invalid storage, public preference untouched, preserved forms/focus/dirty state, in-flight request, localized errors/dates/numbers and 320-1440px fit. No page errors or external requests.')
