"""Shared user interaction for secondary map controls."""
def settings(page):
    if not page.locator('#map-options').evaluate('(node)=>node.open'):
        page.locator('#map-options > summary').click()
    return page

def choose_language(page, locale):
    settings(page).locator('#language-select').select_option(locale)
    page.locator('#close-map-options').click()
