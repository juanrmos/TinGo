"""Photo upload/rights/publication against the disposable PostgreSQL test only."""
import argparse
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from browser_controls import use_english_workspace

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--origin', required=True)
parser.add_argument('--photo', required=True)
parser.add_argument('--verified-at', required=True)
parser.add_argument('--checked-on', required=True)
args = parser.parse_args()
origin = args.origin.rstrip('/')
if urlparse(origin).hostname != '127.0.0.1':
    raise ValueError('Disposable loopback server required')
password = 'Synthetic catalog password 2026!'
evidence = Path(__file__).resolve().parents[2] / '.cache/content-workspace-integration'

# Editor sections are identified by stable ids, not by their translated titles.
SECTIONS = {'Place and location': 'basic', 'Name and visitor information': 'visitor', 'Images': 'images', 'Reference sources': 'sources'}
STEP_INDEX = {'basic': 0, 'visitor': 1, 'images': 2, 'sources': 2}
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    context = browser.new_context(viewport={'width': 1440, 'height': 1000}, timezone_id='UTC')
    use_english_workspace(context)
    page = context.new_page()
    errors, external = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    def isolate(route):
        parsed = urlparse(route.request.url)
        if parsed.scheme in ('http', 'https') and parsed.netloc != urlparse(origin).netloc:
            external.append(route.request.url)
            route.abort()
        else:
            route.continue_()
    page.route('**/*', isolate)
    def wait():
        expect(page.locator('#media-management')).to_have_attribute('aria-busy', 'false')
    def content_wait():
        expect(page.locator('#content-management')).to_have_attribute('aria-busy', 'false')
    def login(role):
        page.goto(origin + '/login/')
        page.locator('#access-email').fill(role + '@catalog.example.invalid')
        page.locator('#access-password').fill(password)
        page.locator('#access-login button').click()
        expect(page).to_have_url(origin + '/workspace/')
        page.locator('#workspace-media-open').click()
        content_wait()
        expect(page.locator('#media-management')).to_have_attribute('open', '')
        wait()
    def logout():
        if not page.locator('#access-logout').is_visible(): page.locator('#workspace-menu-toggle').click()
        page.locator('#access-logout').click()
        expect(page).to_have_url(origin + '/login/')
    def private_status(path):
        return page.evaluate('async path => (await fetch(path)).status', path)
    def details(title):
        page.locator('#content-editor .content-step').nth(STEP_INDEX[SECTIONS[title]]).click()
        node = page.locator('#content-editor details[data-section="' + SECTIONS[title] + '"]')
        if not node.evaluate('(node)=>node.open'):
            node.locator('summary').click()
        return node
    def upload_metadata(credit):
        page.locator('#media-credit').fill(credit)
        page.locator('#media-source-url').fill('https://example.invalid/photo-source')
        page.locator('#media-evidence').fill('Synthetic permission evidence PRIVATE_PERMISSION_RECORD')
        page.locator('#media-attestation').check()
    def unlock_media():
        page.locator('#media-password').fill(password)
        page.locator('#media-reauth button').click()
        wait()

    login('operator')
    # The list opens first: it starts empty with a call to action, and uploading is a dialog opened from the toolbar.
    expect(page.locator('#media-list .content-empty')).to_have_count(1)
    expect(page.locator('#media-upload-dialog')).not_to_be_visible()
    page.locator('#media-new').click()
    expect(page.locator('#media-upload-dialog')).to_be_visible()
    page.locator('#media-file').set_input_files({'name': 'forged.jpg', 'mimeType': 'image/jpeg', 'buffer': b'<svg onload="alert(1)"></svg>'})
    upload_metadata('Synthetic forged image')
    page.locator('#media-upload button[type=submit]').click()
    wait()
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_contain_text('could not be decoded')
    page.locator('#media-file').set_input_files(args.photo)
    expect(page.locator('#media-local-preview')).to_be_visible()
    expect(page.locator('#media-local-preview')).not_to_have_js_property('naturalWidth', 0)
    upload_metadata('Synthetic uploaded photo')
    with page.expect_response(lambda r: r.url.endswith('/bytes/') and r.request.method == 'POST') as response:
        page.locator('#media-upload button[type=submit]').click()
        wait()
    assert response.value.status == 200
    # Read the committed record independently: Chromium may evict an intercepted
    # XHR response body after the UI has consumed it.
    record_url = response.value.url.removesuffix('bytes/')
    upload = page.evaluate('async url => (await fetch(url)).json()', record_url)['upload']
    upload_id = upload['id']
    assert upload['rightsStatus'] == 'pending'
    assert 'storageKey' not in upload
    expect(page.locator('#media-progress')).to_have_attribute('value', '100')
    # A finished upload closes the dialog and opens its record view, with a three-level trail.
    expect(page.locator('#media-upload-dialog')).not_to_be_visible()
    expect(page.locator('#content-breadcrumbs')).to_contain_text('Photo review')
    expect(page.locator('#media-kpi-awaiting')).to_have_text('1')
    expect(page.locator('#media-server-preview')).to_have_js_property('naturalWidth', 1200)
    expect(page.locator('#media-review')).to_be_hidden()
    assert page.request.get(origin + '/media/' + upload_id + '/').status == 404
    denied = page.evaluate('''async id => {
      const {csrfToken}=await (await fetch('/api/v1/auth/csrf/')).json();
      return (await fetch('/api/v1/manage/media-uploads/'+id+'/decision/', {method:'POST',
        headers:{'Content-Type':'application/json','X-CSRF-Token':csrfToken},
        body:JSON.stringify({version:'2',outcome:'approved',rightsConfirmed:true,reasonCode:null})})).status;
    }''', upload_id)
    assert denied == 403
    recovered = page.evaluate('''async id => {
      const {csrfToken}=await (await fetch('/api/v1/auth/csrf/')).json();
      return (await fetch('/api/v1/manage/media-uploads/'+id+'/bytes/', {method:'POST',
        headers:{'Content-Type':'image/jpeg','X-Image-Extension':'jpg','X-CSRF-Token':csrfToken},body:'different retry bytes'})).json();
    }''', upload_id)
    assert recovered['upload']['version'] == upload['version']
    assert recovered['upload']['width'] == 1200
    page.locator('#media-record-title').scroll_into_view_if_needed()
    page.screenshot(path=str(evidence / 'upload-pending-desktop.png'))
    logout()

    login('admin')
    expect(page.locator('#media-list tr', has_text='Synthetic uploaded photo').locator('.content-state')).to_have_text('Awaiting rights approval')
    page.screenshot(path=str(evidence / 'media-list-desktop.png'))
    page.set_viewport_size({'width': 390, 'height': 800})
    assert page.locator('body').evaluate('(node)=>node.scrollWidth<=window.innerWidth')
    page.screenshot(path=str(evidence / 'media-list-mobile.png'))
    page.set_viewport_size({'width': 1440, 'height': 1000})
    page.locator('#media-filter').select_option('approved')
    expect(page.locator('#media-list .content-empty')).to_have_count(1)
    page.locator('#media-filter').select_option('')
    page.locator('#media-list').get_by_role('button', name='Synthetic uploaded photo', exact=True).click()
    wait()
    page.locator('#media-record-back').click()
    expect(page.locator('#media-record')).to_be_hidden()
    shortcut = page.locator('#media-list').get_by_role('button', name='Review rights for Synthetic uploaded photo')
    expect(shortcut).to_have_count(1)
    shortcut.click()
    wait()
    expect(page.locator('#media-review')).to_be_visible()
    expect(page.locator('#media-password')).to_be_focused()
    page.locator('#media-record-back').click()
    expect(page.locator('#media-record')).to_be_hidden()
    page.locator('#media-list').get_by_role('button', name='Synthetic uploaded photo', exact=True).click()
    wait()
    expect(page.locator('#media-evidence-details')).to_contain_text('PRIVATE_PERMISSION_RECORD')
    page.locator('#media-password').fill('Wrong synthetic password')
    page.locator('#media-reauth button').click()
    wait()
    expect(page.locator('.workspace-alert[data-kind="error"] [data-alert-message]')).to_contain_text('password is incorrect')
    unlock_media()
    expect(page.locator('#media-reason-field')).to_be_hidden()
    page.locator('#media-decision button').click()
    wait()
    expect(page.locator('#media-record')).to_be_hidden()
    expect(page.locator('#content-breadcrumbs')).not_to_contain_text('Photo review')
    expect(page.locator('#media-list tr', has_text='Synthetic uploaded photo').locator('.content-state')).to_have_text('Rights approved')
    assert page.request.get(origin + '/media/' + upload_id + '/').status == 404

    # Media is its own view; Places in the sidebar returns to the catalog before a place is added.
    page.locator('#content-open').click()
    content_wait()
    page.locator('#content-new-place').click()
    page.locator('#content-kind-dialog [data-kind="attraction"]').click()
    content_wait()
    basic = details('Place and location')
    basic.get_by_label('Category', exact=True).select_option(label='Atractivos')
    for label, value in [('Map latitude', '-9.295000'), ('Map longitude', '-75.995000'),
                         ('Visitor entrance latitude', '-9.295000'), ('Visitor entrance longitude', '-75.995000')]:
        basic.get_by_label(label, exact=True).fill(value)
    basic.get_by_label('Entrance verified on', exact=True).fill(args.verified_at)
    basic.get_by_label('Place information verified on', exact=True).fill(args.verified_at)
    basic.get_by_label('Sources checked on', exact=True).fill(args.checked_on)
    basic.get_by_label('Admission', exact=True).select_option('free')
    texts = details('Name and visitor information').get_by_role('group', name='Spanish', exact=True)
    texts.get_by_label('Place name', exact=True).fill('Synthetic photo publication')
    texts.get_by_label('Description', exact=True).fill('A synthetic place to verify image publication and rights withdrawal.')
    gallery = details('Images')
    gallery.get_by_role('button', name='Add image', exact=True).click()
    dialog = page.locator('.content-item-dialog')
    dialog.get_by_label('Image', exact=True).select_option(label='Synthetic uploaded photo')
    dialog.get_by_role('group', name='Spanish', exact=True).get_by_label('Image description', exact=True).fill('Synthetic test photo.')
    dialog.get_by_role('button', name='Done', exact=True).click()
    sources = details('Reference sources')
    sources.get_by_role('button', name='Add source', exact=True).click()
    dialog.get_by_label('Reference source', exact=True).select_option(label='Synthetic reference')
    dialog.get_by_label('Checked on', exact=True).fill(args.checked_on)
    dialog.get_by_role('button', name='Done', exact=True).click()
    page.locator('#content-save').click()
    content_wait()
    page.locator('#content-submit').click()
    content_wait()
    expect(page.locator('#content-summary')).to_contain_text('Awaiting administrator review')
    # A place is edited without its proposal controls; review happens from the Proposals tab of the catalog.
    page.locator('#content-open').click()
    content_wait()
    page.locator('#content-tab-proposals').click()
    page.locator('#content-proposals').get_by_role('button', name='Synthetic photo publication', exact=True).click()
    content_wait()
    expect(page.locator('#content-review')).to_be_visible()
    page.locator('#content-password').fill(password)
    page.locator('#content-reauth button').click()
    content_wait()
    page.locator('#content-confirm').check()
    page.locator('#content-decision button').click()
    content_wait()
    expect(page.locator('#content-summary')).to_contain_text('Approved')
    public = page.request.get(origin + '/media/' + upload_id + '/')
    assert public.status == 200
    assert public.headers['content-type'] == 'image/webp'
    assert b'PRIVATE_CAMERA_AUTHOR' not in public.body() and b'PRIVATE_GPS_REFERENCE' not in public.body()
    etag = public.headers['etag']
    # Returning to Media starts a fresh view, so the upload is reopened from the list.
    page.locator('#workspace-media-open').click()
    content_wait()
    expect(page.locator('#media-list tr', has_text='Synthetic uploaded photo').locator('.content-state')).to_have_text('Rights approved')
    page.locator('#media-list').get_by_role('button', name='Synthetic uploaded photo', exact=True).click()
    wait()
    unlock_media()
    page.locator('#media-outcome').select_option('rejected')
    page.locator('#media-reason').select_option('rights_missing')
    page.locator('#media-decision button').click()
    wait()
    expect(page.locator('#media-record')).to_be_hidden()
    expect(page.locator('#media-list tr', has_text='Synthetic uploaded photo').locator('.content-state')).to_have_text('Rights rejected or withdrawn')
    assert page.request.get(origin + '/media/' + upload_id + '/', headers={'If-None-Match': etag}).status == 404
    for width in (320, 360):
        page.set_viewport_size({'width': width, 'height': 800})
        assert page.locator('body').evaluate('(node)=>node.scrollWidth<=window.innerWidth')
    page.locator('#media-catalog-title').scroll_into_view_if_needed()
    page.screenshot(path=str(evidence / 'upload-review-mobile.png'))
    logout()
    page.goto(origin + '/login/')
    page.locator('#access-email').fill('business_owner@catalog.example.invalid')
    page.locator('#access-password').fill(password)
    page.locator('#access-login button').click()
    expect(page).to_have_url(origin + '/workspace/')
    expect(page.locator('#media-management')).to_have_count(0)
    assert private_status('/api/v1/manage/media-uploads/') == 403
    assert private_status('/api/v1/manage/media-uploads/' + upload_id + '/preview/') == 403
    assert not errors, errors
    assert not external, external
    context.close()
    browser.close()
    print('Media browser passed: local/private previews, forged-file denial, bounded upload/progress, immutable retry, operator/owner denial, admin rights review, publication gating, metadata stripping and immediate public/ETag denial after rights withdrawal. No external requests/page errors.')
