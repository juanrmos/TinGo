import { isLeavePending, whenLeaveSettled } from '../feedback/leave-guard';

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
  menu?.addEventListener('click', () => { setMenu(surface.dataset.navigationOpen !== 'true', true); }, { signal: events.signal });
  surface.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && surface.dataset.navigationOpen === 'true') {
      setMenu(false, true);
    }
  }, { signal: events.signal });
  // Going back invokes the controller's unsaved-change guard and cleanup. The guard may ask the user first;
  // then the click is held back and repeated once the user has agreed to leave.
  function mayLeave(control: HTMLElement) {
    const active = tasks.find((task) => surface.classList.contains(task.state));
    if (!active) return true;
    const back = surface.querySelector<HTMLButtonElement>('#' + active.back);
    back?.click();
    if (!surface.classList.contains(active.state)) return true;
    if (back && isLeavePending(back)) void whenLeaveSettled(back).then((left) => { if (left) control.click(); });
    return false;
  }
  surface.addEventListener('click', (event) => {
    const action = (event.target as HTMLElement).closest<HTMLElement>('#access-change-open, #access-logout');
    if (!action) return;
    if (!mayLeave(action)) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, { capture: true, signal: events.signal });
  surface.addEventListener('click', (event) => {
    const home = (event.target as HTMLElement).closest<HTMLElement>('[data-workspace-breadcrumb-home]');
    if (!home) return;
    event.preventDefault();
    navigation!.querySelector<HTMLElement>('a[data-workspace-home]')?.click();
  }, { signal: events.signal });
  // The location changes only after the click handlers; until then the clicked anchor decides the selection.
  let pendingHash = '';
  function update() {
    const hash = pendingHash || window.location.hash;
    const active = tasks.find((task) => surface.classList.contains(task.state));
    const viewingSettings = Boolean(settings && !settings.hidden);
    const viewingReports = !active && !viewingSettings && !surface.classList.contains('is-changing-password') && hash === '#price-reports';
    if (surface.classList.contains('is-viewing-reports') !== viewingReports) surface.classList.toggle('is-viewing-reports', viewingReports);
    navigation!.querySelectorAll<HTMLElement>('a, button').forEach((control) => {
      const selected = viewingSettings ? control.hasAttribute('data-workspace-settings') : active ? (detailId ? control.dataset.workspaceDetail === detailId : control.id === active.opener) :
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
    if (!mayLeave(control)) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    // Release the inert page content first so task controllers can move focus into it.
    setMenu(false);
    detailId = control.dataset.workspaceDetail ?? '';
    if (control.getAttribute('href') !== '#price-reports') {
      if (window.location.hash === '#price-reports') history.replaceState(null, '', window.location.pathname + window.location.search);
      if (pendingHash === '#price-reports') pendingHash = '';
    }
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
    pendingHash = control instanceof HTMLAnchorElement ? control.hash : '';
    update();
    if (control instanceof HTMLAnchorElement) {
      const target = surface.querySelector<HTMLElement>(control.hash);
      // The browser clears focus when it follows an anchor to a non-focusable section, so move focus afterwards.
      setTimeout(() => target?.querySelector<HTMLElement>('h2, h3')?.focus(), 0);
      if (control.hasAttribute('data-workspace-home')) surface.querySelector<HTMLElement>('#account-title')?.focus();
    }
  }, { capture: true, signal: events.signal });
  const observer = new MutationObserver(update);
  observer.observe(surface, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('hashchange', () => { pendingHash = ''; update(); }, { signal: events.signal });
  update();
  return { destroy() { observer.disconnect(); events.abort(); } };
}
