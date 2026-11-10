import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { WorkspaceMessageKey } from '../../i18n/workspace-messages';

export type CanonicalBadgeState =
  | 'published'
  | 'approved'
  | 'active'
  | 'submitted'
  | 'pending'
  | 'awaiting'
  | 'draft'
  | 'rejected'
  | 'disabled'
  | 'discarded';

// Create a localized status pill using the canonical workspace status map.
export function createStatusBadge(
  language: WorkspaceLanguage,
  state: string,
  key: WorkspaceMessageKey,
  className = 'content-state'
): HTMLSpanElement {
  const node = document.createElement('span');
  node.className = className;
  node.dataset.state = state;
  language.set(node, key);
  return node;
}

// Reflect pending action counts on sidebar navigation items via data-action-count (rendered by CSS ::after)
// so assistive text and button textContent remain unchanged.
export function setSidebarActionCount(surface: ParentNode | null, selector: string, count: number): void {
  if (!surface) return;
  const control = surface.querySelector<HTMLElement>(`#workspace-navigation ${selector}`);
  if (!control) return;
  if (count > 0) control.dataset.actionCount = count > 99 ? '99+' : String(count);
  else delete control.dataset.actionCount;
}
