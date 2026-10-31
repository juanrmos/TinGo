import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { WorkspaceMessageKey, WorkspaceMessageParameters } from '../../i18n/workspace-messages';
import { admitAlert, alertRole, alertSignature, alertTimeout, type AlertKind, type VisibleAlert } from './alert-policy';

export interface AlertRequest { kind: AlertKind; message: WorkspaceMessageKey; parameters?: WorkspaceMessageParameters }
export interface Alerts {
  show(request: AlertRequest): void;
  success(message: WorkspaceMessageKey, parameters?: WorkspaceMessageParameters): void;
  info(message: WorkspaceMessageKey, parameters?: WorkspaceMessageParameters): void;
  warning(message: WorkspaceMessageKey, parameters?: WorkspaceMessageParameters): void;
  error(message: WorkspaceMessageKey, parameters?: WorkspaceMessageParameters): void;
  // A new operation supersedes the errors of the previous one; results and notices keep their own timing.
  clearErrors(): void;
  clear(): void;
  destroy(): void;
}

const kindTitle: Record<AlertKind, WorkspaceMessageKey> = {
  success: 'workspaceAlertKindSuccess', info: 'workspaceAlertKindInfo', warning: 'workspaceAlertKindWarning', error: 'workspaceAlertKindError'
};

interface Entry extends VisibleAlert { element: HTMLElement; timer: number | undefined }

// Floating notifications for operation results. The region owns the markup templates (AlertRegion.astro);
// messages are inserted as translated text only, and re-render when the workspace language changes.
export function createAlerts(region: HTMLElement, language: WorkspaceLanguage): Alerts {
  const list = region.querySelector<HTMLElement>('[data-alert-list]')!;
  let sequence = 0;
  const entries = new Map<number, Entry>();

  function remove(id: number) {
    const entry = entries.get(id);
    if (!entry) return;
    window.clearTimeout(entry.timer);
    entry.element.remove();
    entries.delete(id);
  }
  function arm(entry: Entry) {
    window.clearTimeout(entry.timer);
    entry.timer = window.setTimeout(() => remove(entry.id), alertTimeout(entry.kind));
  }
  function show({ kind, message, parameters }: AlertRequest) {
    const signature = alertSignature(kind, message, parameters);
    const { duplicateOf, evict } = admitAlert([...entries.values()], signature);
    if (duplicateOf !== null) { arm(entries.get(duplicateOf)!); return; }
    evict.forEach(remove);
    const template = region.querySelector<HTMLTemplateElement>(`template[data-alert-kind="${kind}"]`)!;
    const element = (template.content.firstElementChild as HTMLElement).cloneNode(true) as HTMLElement;
    element.setAttribute('role', alertRole(kind));
    language.set(element.querySelector<HTMLElement>('[data-alert-kind-title]')!, kindTitle[kind]);
    language.set(element.querySelector<HTMLElement>('[data-alert-message]')!, message, parameters);
    const close = element.querySelector<HTMLButtonElement>('[data-alert-close]')!;
    language.attribute(close, 'aria-label', 'workspaceAlertClose');
    const entry: Entry = { id: ++sequence, kind, signature, element, timer: undefined };
    close.addEventListener('click', () => remove(entry.id));
    // Reading or focusing an alert keeps it on screen.
    element.addEventListener('pointerenter', () => window.clearTimeout(entry.timer));
    element.addEventListener('pointerleave', () => arm(entry));
    element.addEventListener('focusin', () => window.clearTimeout(entry.timer));
    element.addEventListener('focusout', () => arm(entry));
    element.addEventListener('keydown', (event) => { if (event.key === 'Escape') remove(entry.id); });
    entries.set(entry.id, entry);
    list.append(element);
    arm(entry);
  }
  const alerts: Alerts = {
    show,
    success: (message, parameters) => show({ kind: 'success', message, parameters }),
    info: (message, parameters) => show({ kind: 'info', message, parameters }),
    warning: (message, parameters) => show({ kind: 'warning', message, parameters }),
    error: (message, parameters) => show({ kind: 'error', message, parameters }),
    clearErrors() { [...entries.values()].filter((entry) => entry.kind === 'error').forEach((entry) => remove(entry.id)); },
    clear() { [...entries.keys()].forEach(remove); },
    destroy() { alerts.clear(); }
  };
  return alerts;
}
