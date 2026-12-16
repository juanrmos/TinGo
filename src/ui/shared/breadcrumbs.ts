import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { WorkspaceMessageKey } from '../../i18n/workspace-messages';

// `go` is absent on the last item: it names the current page and is not a link.
export interface Crumb { key: WorkspaceMessageKey; go?: () => void }

// Renders the trail into a <nav><ol> shell; labels go through the language controller so they follow the active language.
export function renderBreadcrumbs(nav: HTMLElement, language: WorkspaceLanguage, crumbs: Crumb[]) {
  const list = nav.querySelector('ol')!;
  list.replaceChildren(...crumbs.map((crumb, index) => {
    const item = document.createElement('li');
    if (crumb.go && index < crumbs.length - 1) {
      const link = document.createElement('button');
      link.type = 'button'; link.className = 'workspace-crumb'; language.set(link, crumb.key);
      link.addEventListener('click', crumb.go); item.append(link);
    } else {
      const page = document.createElement('span');
      page.className = 'workspace-crumb-current'; page.setAttribute('aria-current', 'page'); language.set(page, crumb.key); item.append(page);
    }
    return item;
  }));
}
