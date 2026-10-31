export type AlertKind = 'success' | 'info' | 'warning' | 'error';

export const maxVisibleAlerts = 3;

const timeouts: Record<AlertKind, number> = { success: 5000, info: 5000, warning: 8000, error: 12000 };

// Errors stay longest, and every alert waits while it is hovered or focused; a new operation also clears the previous errors.
export const alertTimeout = (kind: AlertKind): number => timeouts[kind];

// Warnings and errors interrupt assistive technology; success and information wait their turn.
export const alertRole = (kind: AlertKind): 'alert' | 'status' => kind === 'error' || kind === 'warning' ? 'alert' : 'status';

export interface VisibleAlert { id: number; kind: AlertKind; signature: string }

export const alertSignature = (kind: AlertKind, key: string, parameters?: unknown) => `${kind}|${key}|${parameters ? JSON.stringify(parameters) : ''}`;

// Decide how a new alert fits among the visible ones: an identical alert is refreshed in place,
// otherwise the oldest alerts leave first (non-errors before errors) to stay within the limit.
export function admitAlert(visible: readonly VisibleAlert[], incoming: string): { duplicateOf: number | null; evict: number[] } {
  const duplicate = visible.find((alert) => alert.signature === incoming);
  if (duplicate) return { duplicateOf: duplicate.id, evict: [] };
  const evict: number[] = [];
  const remaining = [...visible];
  while (remaining.length >= maxVisibleAlerts) {
    const index = Math.max(0, remaining.findIndex((alert) => alert.kind !== 'error'));
    evict.push(remaining.splice(index, 1)[0].id);
  }
  return { duplicateOf: null, evict };
}
