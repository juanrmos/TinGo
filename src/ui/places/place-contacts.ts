import { contactUrl } from '../../domain/catalog/contacts';
import type { Place } from '../../domain/catalog/places';
import type { Translator } from '../../i18n/messages';
import { contactLabels, contactIconPaths } from './contact-presentation';

function icon(path: string): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  shape.setAttribute('d', path);
  svg.append(shape);
  return svg;
}

export function renderPlaceContacts(root: HTMLElement, place: Place | null, name: string, text: Translator): void {
  root.replaceChildren();
  root.hidden = !place?.contacts?.length;
  if (root.hidden || !place) return;
  root.setAttribute('aria-label', text('contacts'));
  const list = document.createElement('ul');
  list.className = 'contact-list';
  for (const contact of place.contacts ?? []) {
    const labels = contactLabels(contact, name, text);
    const row = document.createElement('li');
    row.className = 'contact-channel';
    row.dataset.contactId = contact.id;
    const link = document.createElement('a');
    link.className = 'contact-action';
    link.href = contactUrl(contact);
    link.setAttribute('aria-label', labels.label);
    link.dataset.contactType = contact.type;
    if (contact.type === 'whatsapp') { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
    link.append(icon(contactIconPaths[contact.type]), document.createTextNode(labels.action));
    const number = document.createElement('span');
    number.className = 'contact-number';
    number.textContent = contact.number;
    const copy = document.createElement('button');
    copy.type = 'button'; copy.className = 'contact-copy'; copy.hidden = true;
    copy.dataset.copyContact = contact.number;
    copy.setAttribute('aria-label', labels.copy);
    copy.append(icon(contactIconPaths.copy));
    const input = document.createElement('input');
    input.className = 'contact-fallback'; input.readOnly = true; input.hidden = true;
    input.value = contact.number;
    input.setAttribute('aria-label', labels.number);
    row.append(link, number, copy, input);
    list.append(row);
  }
  const status = document.createElement('p');
  status.dataset.contactStatus = '';
  status.setAttribute('role', 'status');
  root.append(list, status);
}

export function bindContactActions(root: HTMLElement, text: Translator) {
  const events = new AbortController();
  let revision = 0;
  function refresh(): void {
    revision++;
    root.querySelectorAll<HTMLButtonElement>('[data-copy-contact]').forEach((button) => { button.hidden = false; });
  }
  root.addEventListener('click', async (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('[data-copy-contact]');
    if (!button || !root.contains(button)) return;
    const number = button.dataset.copyContact!;
    const attempt = ++revision;
    const status = root.querySelector<HTMLElement>('[data-contact-status]')!;
    root.querySelectorAll<HTMLInputElement>('.contact-fallback').forEach((input) => { input.hidden = true; });
    status.textContent = '';
    try {
      await navigator.clipboard.writeText(number);
      if (!events.signal.aborted && attempt === revision && root.isConnected) status.textContent = text('contactCopied');
    } catch {
      if (events.signal.aborted || attempt !== revision || !root.isConnected) return;
      const input = button.closest('li')!.querySelector<HTMLInputElement>('.contact-fallback')!;
      input.hidden = false;
      status.textContent = text('contactCopyFallback');
      input.focus(); input.select();
    }
  }, { signal: events.signal });
  refresh();
  return { refresh, destroy() { revision++; events.abort(); } };
}
