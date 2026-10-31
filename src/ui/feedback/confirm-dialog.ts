import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { WorkspaceMessageKey, WorkspaceMessageParameters } from '../../i18n/workspace-messages';

export interface ConfirmRequest {
  message: WorkspaceMessageKey;
  parameters?: WorkspaceMessageParameters;
  title?: WorkspaceMessageKey;
  confirm?: WorkspaceMessageKey;
  cancel?: WorkspaceMessageKey;
  // Destructive actions start with focus on the safe choice.
  tone?: 'neutral' | 'danger';
}

export interface Confirmations {
  ask(request: ConfirmRequest): Promise<boolean>;
  // The request that leaving a task with unsaved changes shows.
  discardChanges(message: WorkspaceMessageKey): Promise<boolean>;
  destroy(): void;
}

// A modal replacement for window.confirm. Resolves true only when the user picks the confirm button;
// Escape, the cancel button and a click on the backdrop all resolve false.
export function createConfirmations(dialog: HTMLDialogElement, language: WorkspaceLanguage): Confirmations {
  const part = (name: string) => dialog.querySelector<HTMLElement>(`[data-confirm-${name}]`)!;
  let pending: ((accepted: boolean) => void) | null = null;
  let opener: HTMLElement | null = null;
  const events = new AbortController();

  dialog.addEventListener('close', () => {
    const settle = pending; pending = null;
    settle?.(dialog.returnValue === 'confirm');
    if (opener?.isConnected) opener.focus();
    opener = null;
  }, { signal: events.signal });
  // A click on the backdrop lands on the dialog element itself, outside its content box.
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) dialog.close('cancel');
  }, { signal: events.signal });

  function ask(request: ConfirmRequest) {
    if (pending) return Promise.resolve(false);
    language.set(part('title'), request.title ?? 'workspaceAlertConfirmTitle');
    language.set(part('message'), request.message, request.parameters);
    language.set(part('confirm'), request.confirm ?? 'workspaceAlertConfirm');
    language.set(part('cancel'), request.cancel ?? 'workspaceAlertCancel');
    dialog.dataset.tone = request.tone ?? 'neutral';
    dialog.returnValue = '';
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return new Promise<boolean>((resolve) => {
      pending = resolve;
      dialog.showModal();
      (request.tone === 'danger' ? part('cancel') : part('confirm')).focus();
    });
  }
  return {
    ask,
    discardChanges: (message) => ask({ title: 'workspaceAlertLeaveTitle', message, confirm: 'workspaceAlertLeaveDiscard', cancel: 'workspaceAlertLeaveKeep', tone: 'danger' }),
    destroy() { events.abort(); if (dialog.open) dialog.close('cancel'); }
  };
}
