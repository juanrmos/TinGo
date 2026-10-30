import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { WorkspaceMessageKey } from '../../i18n/workspace-messages';

export interface RowMenuItem { label: WorkspaceMessageKey; run: () => void }
const ellipsis = 'M5 12h.01 M12 12h.01 M19 12h.01';

// Accessible actions menu (WAI-ARIA menu button): Enter, Space and arrows open it, Escape and Tab close it.
// The popup uses fixed positioning so a scrolling table wrapper cannot clip it.
export function createRowMenu(language: WorkspaceLanguage, signal: AbortSignal, name: string, items: RowMenuItem[]) {
  const root = document.createElement('span'), trigger = document.createElement('button'), list = document.createElement('ul');
  root.className = 'content-menu'; trigger.type = 'button'; trigger.className = 'content-menu-trigger';
  trigger.setAttribute('aria-haspopup', 'menu'); trigger.setAttribute('aria-expanded', 'false');
  language.attribute(trigger, 'aria-label', 'workspacePlacesRowActions', { name });
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  icon.setAttribute('viewBox', '0 0 24 24'); icon.setAttribute('width', '20'); icon.setAttribute('height', '20'); icon.setAttribute('aria-hidden', 'true');
  for (const [name, value] of Object.entries({ fill: 'none', stroke: 'currentColor', 'stroke-width': '3', 'stroke-linecap': 'round' })) path.setAttribute(name, value);
  path.setAttribute('d', ellipsis); icon.append(path); trigger.append(icon);
  list.className = 'content-menu-list'; list.setAttribute('role', 'menu'); list.hidden = true;
  language.attribute(list, 'aria-label', 'workspacePlacesRowActions', { name });
  const buttons = items.map((item) => {
    const entry = document.createElement('li'), button = document.createElement('button');
    entry.setAttribute('role', 'none'); button.type = 'button'; button.setAttribute('role', 'menuitem'); button.tabIndex = -1;
    language.set(button, item.label);
    button.addEventListener('click', () => { close(); trigger.focus(); item.run(); }, { signal });
    entry.append(button); list.append(entry); return button;
  });
  function close() { list.hidden = true; trigger.setAttribute('aria-expanded', 'false'); }
  function open(index: number) {
    document.dispatchEvent(new CustomEvent('content-menu-open', { detail: root }));
    const box = trigger.getBoundingClientRect();
    list.hidden = false; trigger.setAttribute('aria-expanded', 'true');
    list.style.top = box.bottom + 4 + 'px';
    list.style.left = Math.max(8, Math.min(box.right - list.offsetWidth, window.innerWidth - list.offsetWidth - 8)) + 'px';
    buttons.at(index)?.focus({ preventScroll: true });
  }
  trigger.addEventListener('click', () => { if (list.hidden) open(0); else close(); }, { signal });
  trigger.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') { event.preventDefault(); open(0); } else if (event.key === 'ArrowUp') { event.preventDefault(); open(-1); }
  }, { signal });
  list.addEventListener('keydown', (event) => {
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const target = event.key === 'ArrowDown' ? (at + 1) % buttons.length : event.key === 'ArrowUp' ? (at + buttons.length - 1) % buttons.length :
      event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : -1;
    if (target >= 0) { event.preventDefault(); buttons[target].focus(); }
    else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); trigger.focus(); }
    else if (event.key === 'Tab') close();
  }, { signal });
  // Only one menu stays open; any outside press, scroll or resize closes it.
  document.addEventListener('content-menu-open', (event) => { if ((event as CustomEvent).detail !== root) close(); }, { signal });
  document.addEventListener('pointerdown', (event) => { if (!root.contains(event.target as Node)) close(); }, { signal });
  window.addEventListener('resize', close, { signal });
  document.addEventListener('scroll', close, { signal, capture: true });
  root.append(trigger, list);
  return root;
}
