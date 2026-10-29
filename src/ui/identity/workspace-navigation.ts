// Coordinate presentation navigation through each task's existing close guard.
export function bindWorkspaceNavigation(surface: HTMLElement) {
  const navigation = surface.querySelector<HTMLElement>('#workspace-navigation');
  if (!navigation) return { destroy() {} };
  const events = new AbortController();
  const tasks = [
    { state: 'is-managing', opener: 'management-open', back: 'management-back' },
    { state: 'is-assigning', opener: 'ownership-open', back: 'ownership-back' },
    { state: 'is-editing-content', opener: 'content-open', back: 'content-back' }
  ];
  const menu = surface.querySelector<HTMLButtonElement>('#workspace-menu-toggle');
  let detailId = '';
  const navbar = surface.querySelector<HTMLElement>('.workspace-navbar');
  function measureNavbar() {
    if (navbar) surface.style.setProperty('--workspace-navbar-height', navbar.getBoundingClientRect().height + 'px');
  }
  const content = surface.querySelector<HTMLElement>('.access-account');
  function setMenu(open: boolean, restoreFocus = false) {
    if (open) measureNavbar();
    surface.dataset.navigationOpen = String(open);
    menu?.setAttribute('aria-expanded', String(open));
    // The overlay panel owns interaction: page content is inert and focus enters it.
    content?.toggleAttribute('inert', open);
    if (open) (navigation!.querySelector<HTMLElement>('[aria-current="page"]') ?? navigation!.querySelector<HTMLElement>('a, button'))?.focus();
    else if (restoreFocus) menu?.focus();
  }
  window.addEventListener('resize', () => {
    measureNavbar();
    // The toggle is hidden once the sidebar is a static column again.
    if (surface.dataset.navigationOpen === 'true' && menu && !menu.offsetParent) setMenu(false);
  }, { signal: events.signal });
  surface.addEventListener('click', (event) => {
    // A tap on the scrim (the surface itself) closes the overlay menu.
    if (event.target === surface && surface.dataset.navigationOpen === 'true') setMenu(false, true);
  }, { signal: events.signal });
  const avatar = surface.querySelector<HTMLButtonElement>('#workspace-avatar');
  const profile = surface.querySelector<HTMLElement>('#workspace-profile-menu');
  function setProfile(open: boolean, restoreFocus = false) {
    if (!avatar || !profile) return;
    profile.hidden = !open;
    avatar.setAttribute('aria-expanded', String(open));
    if (!open && restoreFocus) avatar.focus();
  }
  avatar?.addEventListener('click', () => {
    const open = profile?.hidden !== false;
    if (open) setMenu(false);
    setProfile(open);
  }, { signal: events.signal });
  profile?.addEventListener('focusout', (event) => {
    const next = event.relatedTarget as Node | null;
    if (next && !profile.contains(next) && next !== avatar) setProfile(false);
  }, { signal: events.signal });
  surface.addEventListener('click', (event) => {
    if (profile && !profile.hidden && !(event.target as HTMLElement).closest('#workspace-account-actions')) setProfile(false);
  }, { signal: events.signal });
  const settings = surface.querySelector<HTMLElement>('#workspace-settings');
  function setSettings(open: boolean) {
    if (!settings || settings.hidden === !open) return;
    settings.hidden = !open;
    surface.classList.toggle('is-viewing-settings', open);
    if (open) surface.setAttribute('aria-labelledby', 'settings-title');
    else if (surface.getAttribute('aria-labelledby') === 'settings-title') surface.setAttribute('aria-labelledby', 'account-title');
  }
  // Starting a password change leaves Settings, so completing or cancelling returns to the overview.
  surface.addEventListener('click', (event) => {
    if ((event.target as HTMLElement).closest('#access-change-open')) { setSettings(false); update(); }
  }, { signal: events.signal });
  menu?.addEventListener('click', () => { setProfile(false); setMenu(surface.dataset.navigationOpen !== 'true', true); }, { signal: events.signal });
  surface.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && profile && !profile.hidden) setProfile(false, true);
    else if (event.key === 'Escape' && surface.dataset.navigationOpen === 'true') {
      setMenu(false, true);
    }
  }, { signal: events.signal });
  surface.addEventListener('click', (event) => {
    const action = (event.target as HTMLElement).closest('#access-change-open, #access-logout');
    if (!action) return;
    const active = tasks.find((task) => surface.classList.contains(task.state));
    if (!active) return;
    surface.querySelector<HTMLButtonElement>('#' + active.back)?.click();
    if (surface.classList.contains(active.state)) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, { capture: true, signal: events.signal });
  function update() {
    const active = tasks.find((task) => surface.classList.contains(task.state));
    const hash = window.location.hash;
    navigation!.querySelectorAll<HTMLElement>('a, button').forEach((control) => {
      const selected = settings && !settings.hidden ? control.hasAttribute('data-workspace-settings') : active ? (detailId ? control.dataset.workspaceDetail === detailId : control.id === active.opener) :
        control.getAttribute('href') === (hash === '#price-reports' || hash === '#owner-businesses' ? hash : '#account-title');
      if (selected) control.setAttribute('aria-current', 'page');
      else control.removeAttribute('aria-current');
    });
  }
  navigation.addEventListener('click', (event) => {
    const control = (event.target as HTMLElement).closest<HTMLAnchorElement | HTMLButtonElement>('a, button');
    if (!control) return;
    if (control.dataset.workspaceTrigger) {
      const opener = surface.querySelector<HTMLButtonElement>('#' + control.dataset.workspaceTrigger);
      if (!opener || opener.disabled || opener.hidden) { event.preventDefault(); return; }
    }
    const active = tasks.find((task) => surface.classList.contains(task.state));
    if (active) {
      // Going back invokes the controller's unsaved-change confirmation and cleanup.
      surface.querySelector<HTMLButtonElement>('#' + active.back)?.click();
      if (surface.classList.contains(active.state)) {
        event.preventDefault(); event.stopImmediatePropagation(); return;
      }
    }
    // Release the inert page content first so task controllers can move focus into it.
    setMenu(false);
    detailId = control.dataset.workspaceDetail ?? '';
    if (control.hasAttribute('data-workspace-settings')) {
      setSettings(true);
      update();
      surface.querySelector<HTMLElement>('#settings-title')?.focus();
      return;
    }
    setSettings(false);
    if (control.dataset.workspaceTrigger) {
      const requestedDetail = detailId;
      surface.querySelector<HTMLButtonElement>('#' + control.dataset.workspaceTrigger)?.click();
      detailId = requestedDetail;
      const detail = surface.querySelector<HTMLDetailsElement>('#' + requestedDetail);
      if (detail && surface.classList.contains('is-editing-content')) {
        detail.open = true;
        detail.querySelector<HTMLElement>('summary')?.focus();
      }
    }
    update();
    if (control instanceof HTMLAnchorElement) {
      const target = surface.querySelector<HTMLElement>(control.hash);
      target?.querySelector<HTMLElement>('h2, h3')?.focus();
      if (control.hasAttribute('data-workspace-home')) surface.querySelector<HTMLElement>('#account-title')?.focus();
    }
  }, { capture: true, signal: events.signal });
  const observer = new MutationObserver(update);
  observer.observe(surface, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('hashchange', update, { signal: events.signal });
  update();
  return { destroy() { observer.disconnect(); events.abort(); } };
}
