import type { WorkspaceLanguage } from '../settings/workspace-language';
import { createAlerts, type Alerts } from './alerts';
import { createConfirmations, type Confirmations } from './confirm-dialog';

// What a workspace task receives to report results (alerts) and to ask before discarding work (confirm).
export interface Feedback { alerts: Alerts; confirm: Confirmations }

export function createFeedback(surface: HTMLElement, language: WorkspaceLanguage): Feedback {
  const region = surface.querySelector<HTMLElement>('#workspace-alerts')!;
  const alerts = createAlerts(region, language);
  const confirm = createConfirmations(region.querySelector<HTMLDialogElement>('#workspace-confirm')!, language);
  return { alerts, confirm };
}
