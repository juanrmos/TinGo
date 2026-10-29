// Roving-tabindex tabs (WAI-ARIA tabs pattern): arrows, Home and End move between tabs.
export function bindContentTabs(root: HTMLElement, signal: AbortSignal) {
  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const panel = (tab: HTMLElement) => root.querySelector<HTMLElement>('#' + tab.getAttribute('aria-controls'))!;
  function select(tab: HTMLButtonElement, focus = false) {
    for (const other of tabs) {
      const active = other === tab;
      other.setAttribute('aria-selected', String(active));
      other.tabIndex = active ? 0 : -1;
      panel(other).hidden = !active;
    }
    if (focus) tab.focus();
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(tab), { signal });
    tab.addEventListener('keydown', (event) => {
      const target = event.key === 'ArrowRight' ? tabs[(index + 1) % tabs.length] : event.key === 'ArrowLeft' ? tabs[(index + tabs.length - 1) % tabs.length] :
        event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[tabs.length - 1] : null;
      if (!target) return;
      event.preventDefault(); select(target, true);
    }, { signal });
  });
  return { select: (id: string) => { const tab = tabs.find((item) => item.id === id); if (tab) select(tab); } };
}
