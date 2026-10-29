import type { PublicAccount } from '../../infrastructure/http/auth-client';
import { AuthClientError } from '../../infrastructure/http/auth-client';
import { createOwnerBusinessClient } from '../../infrastructure/http/owner-business-client';
import { placePath } from '../../domain/navigation/place-links';
import type { WorkspaceLanguage } from '../settings/workspace-language';

export function bindOwnerBusinesses(surface: HTMLElement, language: WorkspaceLanguage, accessChanged: () => void) {
  const root = surface.querySelector<HTMLElement>('#owner-businesses');
  if (!root) return { setAccount(_account: PublicAccount | null) {}, close() {}, destroy() {} };
  const find = <T extends HTMLElement>(id: string) => root.querySelector<T>('#' + id)!;
  const list = find('owner-business-list'), status = find('owner-business-status'), error = find('owner-business-error');
  const refresh = find<HTMLButtonElement>('owner-business-refresh'), next = find<HTMLButtonElement>('owner-business-next');
  const events = new AbortController(), client = createOwnerBusinessClient();
  let accountId: string | null = null, cursor: string | null = null, generation = 0, destroyed = false;
  function close() {
    generation++; accountId = null; cursor = null; root!.hidden = true;
    list.replaceChildren(); language.clear(status); language.clear(error); next.hidden = true;
    root!.setAttribute('aria-busy', 'false');
  }
  async function load(after: string | null = null, focus = false) {
    const current = ++generation;
    list.replaceChildren(); language.clear(error); language.set(status, 'workspaceBusinessesLoading');
    root!.setAttribute('aria-busy', 'true'); refresh.disabled = true; next.hidden = true;
    try {
      const result = await client.list(after);
      if (destroyed || current !== generation) return;
      for (const business of result.items) {
        const item = document.createElement('li'), title = document.createElement('h3');
        title.textContent = business.name; item.append(title);
        if (!business.places.length) {
          const message = document.createElement('p'); language.set(message, 'workspaceBusinessesNoPages'); item.append(message);
        } else {
          const pages = document.createElement('ul');
          for (const place of business.places) {
            const page = document.createElement('li'), name = document.createElement('span');
            name.textContent = place.name; page.append(name);
            for (const [locale, label] of [['es', 'workspaceBusinessesViewSpanish'], ['en', 'workspaceBusinessesViewEnglish']] as const) {
              const link = document.createElement('a'); link.href = placePath(place.publicId, locale);
              language.set(link, label); language.attribute(link, 'aria-label', 'workspaceBusinessesViewLabel', { view: { message: label }, name: place.name }); page.append(link);
            }
            const report = document.createElement('button'); report.type = 'button'; language.set(report, 'workspaceBusinessesReportPrice');
            report.addEventListener('click', () => surface.dispatchEvent(new CustomEvent('price-report-open', { detail: place.publicId })));
            page.append(report);
            pages.append(page);
          }
          item.append(pages);
        }
        if (business.placesTruncated) {
          const message = document.createElement('p'); language.set(message, 'workspaceBusinessesTruncated'); item.append(message);
        }
        list.append(item);
      }
      cursor = result.nextCursor; next.hidden = !cursor;
      if (result.items.length) language.set(status, cursor ? 'workspaceBusinessesShownMore' : 'workspaceBusinessesShown', { count: result.items.length });
      else language.set(status, after ? 'workspaceBusinessesNoMore' : 'workspaceBusinessesNone');
      if (focus) find('owner-business-title').focus();
    } catch (cause) {
      if (destroyed || current !== generation) return;
      cursor = null; language.clear(status);
      if (cause instanceof AuthClientError && ['session_required', 'password_change_required', 'forbidden'].includes(cause.code)) {
        close(); accessChanged(); return;
      }
      language.set(error, 'workspaceBusinessesErrorLoad');
    } finally {
      if (!destroyed && current === generation) { root!.setAttribute('aria-busy', 'false'); refresh.disabled = false; }
    }
  }
  refresh.addEventListener('click', () => { void load(null, true); }, { signal: events.signal });
  next.addEventListener('click', () => { if (cursor) void load(cursor, true); }, { signal: events.signal });
  return {
    setAccount(account: PublicAccount | null) {
      if (!account || account.role !== 'business_owner' || account.passwordChangeRequired) { close(); return; }
      root.hidden = false;
      if (accountId !== account.id) { accountId = account.id; void load(); }
    },
    close,
    destroy() { destroyed = true; close(); events.abort(); }
  };
}
