import { createMediaClient } from '../../infrastructure/http/media-client';
import { createAuthClient, AuthClientError, type PublicAccount } from '../../infrastructure/http/auth-client';
import { MAX_UPLOAD_BYTES, imageFormat } from '../../domain/catalog/media-policy';
import type { MediaUpload } from '../../application/catalog/media-service';
import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { WorkspaceMessageKey } from '../../i18n/workspace-messages';

const messages: Record<string, WorkspaceMessageKey> = {
  invalid_input: 'workspaceMediaErrorInvalidInput',
  unsupported_media_type: 'workspaceMediaErrorUnsupportedType',
  invalid_image: 'workspaceMediaErrorInvalidImage',
  image_too_small: 'workspaceMediaErrorTooSmall',
  image_too_large: 'workspaceMediaErrorTooLarge',
  body_too_large: 'workspaceMediaErrorBodyTooLarge',
  request_timeout: 'workspaceMediaErrorTimeout',
  temporarily_unavailable: 'workspaceMediaErrorUnavailable',
  quota_exceeded: 'workspaceMediaErrorQuota',
  rate_limited: 'workspaceMediaErrorRateLimited',
  conflict: 'workspaceMediaErrorConflict',
  not_found: 'workspaceMediaErrorNotFound',
  csrf_failed: 'workspaceMediaErrorCsrfFailed',
  reauthentication_required: 'workspaceMediaErrorReauthentication',
  invalid_credentials: 'workspaceMediaErrorInvalidCredentials'
};
const stateLabel = (row: MediaUpload): WorkspaceMessageKey => row.state === 'pending' ? 'workspaceMediaStatePending' : row.rightsStatus === 'pending' ? 'workspaceMediaStateAwaiting' : row.rightsStatus === 'approved' ? 'workspaceMediaStateApproved' : 'workspaceMediaStateRejected';
export function bindMediaManagement(root: HTMLElement, language: WorkspaceLanguage, principal: () => PublicAccount | null, available: (rows: MediaUpload[]) => void, sessionLost: () => void) {
  const panel = root.querySelector<HTMLDetailsElement>('#media-management')!;
  const find = <T extends HTMLElement>(id: string) => panel.querySelector<T>('#' + id)!;
  const client = createMediaClient(), auth = createAuthClient(), events = new AbortController();
  let current: MediaUpload | null = null, records: MediaUpload[] = [], uploadId = '', previewUrl = '';
  let listPending = false, busy = false, parentBusy = false, unlocked = false, generation = 0, transfer: AbortController | undefined;
  const input = (id: string) => find<HTMLInputElement>(id);
  function controls() {
    panel.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | HTMLButtonElement>('input, textarea, select, button').forEach((node) => { node.disabled = busy || parentBusy; });
    find<HTMLButtonElement>('media-cancel').disabled = !transfer; find('media-cancel').hidden = !transfer;
    find('media-review').hidden = principal()?.role !== 'administrator' || current?.state !== 'ready' || current.rightsStatus === 'rejected';
    find('media-reauth').hidden = unlocked; find('media-decision').hidden = !unlocked;
    input('media-rights-confirmed').required = find<HTMLSelectElement>('media-outcome').value === 'approved';
    panel.setAttribute('aria-busy', String(busy));
  }
  function fail(cause: unknown) {
    const code = cause instanceof AuthClientError ? cause.code : 'temporarily_unavailable';
    if (['session_required', 'forbidden', 'password_change_required'].includes(code)) { close(); sessionLost(); return; }
    unlocked = false; input('media-password').value = '';
    if (code === 'cancelled') { language.clear(find('media-error')); language.set(find('media-status'), 'workspaceMediaCancelled'); }
    else { language.set(find('media-error'), messages[code] ?? messages.temporarily_unavailable); language.clear(find('media-status')); }
  }
  async function run<T>(operation: () => Promise<T>, complete: (value: T) => void) {
    if (busy || parentBusy) return;
    const ticket = generation; busy = true; language.clear(find('media-error')); language.set(find('media-status'), 'workspaceCommonPleaseWait'); controls();
    try { const value = await operation(); if (ticket === generation) { language.clear(find('media-status')); complete(value); } }
    catch (cause) { if (ticket === generation) fail(cause); }
    finally { if (ticket === generation) { busy = false; transfer = undefined; controls(); } }
  }
  function show(row: MediaUpload) {
    current = row; unlocked = false; input('media-password').value = ''; input('media-rights-confirmed').checked = false;
    find('media-record').hidden = false; find('media-record-title').textContent = row.credit;
    language.set(find('media-record-state'), stateLabel(row));
    find<HTMLSelectElement>('media-outcome').value = row.rightsStatus === 'approved' ? 'rejected' : 'approved';
    const preview = find<HTMLImageElement>('media-server-preview'); preview.hidden = row.state !== 'ready';
    if (row.state === 'ready') preview.src = client.preview(row.id); else preview.removeAttribute('src');
    const evidence = find('media-evidence-details'); evidence.replaceChildren();
    for (const [label, value] of [['workspaceMediaEvidenceTerm', row.rightsEvidence], ['workspaceMediaSourceTerm', row.sourceUrl], ['workspaceMediaLicenseTerm', row.licenseUrl]] as const) {
      if (!value) continue; const term = document.createElement('dt'), detail = document.createElement('dd'); language.set(term, label); detail.textContent = value; evidence.append(term, detail);
    }
    controls();
  }
  function list(rows: MediaUpload[], truncated = false) {
    records = rows; find('media-truncated').hidden = !truncated; find('media-list').replaceChildren();
    for (const row of rows) {
      const item = document.createElement('li'), button = document.createElement('button'); button.type = 'button'; language.set(button, 'workspaceMediaListItem', { credit: row.credit, state: { message: stateLabel(row) } });
      button.addEventListener('click', () => { void run(() => client.read(row.id), show); }); item.append(button); find('media-list').append(item);
    }
    if (!rows.length) { const item = document.createElement('li'); language.set(item, 'workspaceMediaNoUploads'); find('media-list').append(item); }
    available(rows);
  }
  const refresh = () => run(() => client.list(input('media-query').value), (result) => {
    list(result.uploads, result.truncated);
    if (current) { const row = result.uploads.find((r) => r.id === current!.id); if (row) show(row); else { current = null; find('media-record').hidden = true; } }
  });
  function clearPreview() { if (previewUrl) URL.revokeObjectURL(previewUrl); previewUrl = ''; const image = find<HTMLImageElement>('media-local-preview'); image.hidden = true; image.removeAttribute('src'); }
  function close() {
    generation++; transfer?.abort(); transfer = undefined; busy = false; current = null; records = []; uploadId = ''; unlocked = false;
    clearPreview(); find<HTMLFormElement>('media-upload').reset(); find<HTMLFormElement>('media-search').reset();
    input('media-password').value = ''; language.clear(find('media-error')); language.clear(find('media-status')); find('media-list').replaceChildren();
    find('media-record').hidden = true; find<HTMLImageElement>('media-server-preview').removeAttribute('src'); find('media-evidence-details').replaceChildren();
    find('media-progress').hidden = true; find('media-progress-label').hidden = true; panel.open = false; controls();
  }
  const listen = (id: string, event: string, action: (event: Event) => void) => find(id).addEventListener(event, action, { signal: events.signal });
  listen('media-file', 'change', () => {
    clearPreview(); uploadId = ''; language.clear(find('media-error')); language.clear(find('media-status')); input('media-attestation').checked = false;
    const file = input('media-file').files?.[0]; if (!file) return;
    try { imageFormat(file.type, file.name.split('.').at(-1) ?? ''); if (file.size > MAX_UPLOAD_BYTES) throw new AuthClientError('body_too_large'); }
    catch (cause) { fail(cause instanceof AuthClientError ? cause : new AuthClientError('unsupported_media_type')); input('media-file').value = ''; return; }
    previewUrl = URL.createObjectURL(file); const image = find<HTMLImageElement>('media-local-preview'); image.src = previewUrl; image.hidden = false;
  });
  listen('media-upload', 'submit', (event) => {
    event.preventDefault(); const file = input('media-file').files?.[0]; if (!file) return;
    const ticket = generation; uploadId ||= crypto.randomUUID(); const id = uploadId;
    const evidence = { credit: input('media-credit').value, sourceUrl: input('media-source-url').value || null, licenseUrl: input('media-license-url').value || null,
      rightsEvidence: find<HTMLTextAreaElement>('media-evidence').value };
    transfer = new AbortController(); const signal = transfer.signal;
    find('media-progress').hidden = false; find('media-progress-label').hidden = false; find<HTMLProgressElement>('media-progress').value = 0;
    void run(async () => {
      const reserved = await client.reserve(id, evidence);
      if (signal.aborted || ticket !== generation) throw new AuthClientError('cancelled');
      return reserved.state === 'ready' ? reserved : client.upload(id, file, signal, (percent) => { find<HTMLProgressElement>('media-progress').value = percent; });
    }, (row) => {
      find<HTMLProgressElement>('media-progress').value = 100; list([row, ...records.filter((r) => r.id !== row.id)]); show(row);
      clearPreview(); find<HTMLFormElement>('media-upload').reset(); uploadId = '';
      language.set(find('media-status'), 'workspaceMediaUploaded');
    });
  });
  listen('media-cancel', 'click', () => transfer?.abort());
  listen('media-search', 'submit', (event) => { event.preventDefault(); void refresh(); });
  listen('media-reauth', 'submit', (event) => {
    event.preventDefault(); const password = input('media-password').value; input('media-password').value = '';
    void run(() => auth.reauthenticate(password), () => { unlocked = true; input('media-rights-confirmed').checked = false; });
  });
  listen('media-outcome', 'change', controls);
  listen('media-decision', 'submit', (event) => {
    event.preventDefault(); if (!current || !unlocked || principal()?.role !== 'administrator') return;
    const row = current, outcome = find<HTMLSelectElement>('media-outcome').value as 'approved' | 'rejected';
    void run(() => client.decide(row, outcome, input('media-rights-confirmed').checked, outcome === 'rejected' ? find<HTMLSelectElement>('media-reason').value : null), (value) => {
      list(records.map((r) => r.id === value.id ? value : r)); show(value); language.set(find('media-status'), value.rightsStatus === 'approved' ? 'workspaceMediaDecisionApproved' : 'workspaceMediaDecisionRejected');
    });
  });
  // Opening while the catalog pane is still loading would drop the request silently; remember it and list once the pane is idle.
  panel.addEventListener('toggle', () => {
    if (!panel.open || records.length) return;
    if (busy || parentBusy) listPending = true; else void refresh();
  }, { signal: events.signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { input('media-password').value = ''; unlocked = false; controls(); } }, { signal: events.signal });
  controls();
  return { close, refresh, setDisabled(value: boolean) {
    parentBusy = value; controls();
    if (!value && listPending && panel.open && !busy) { listPending = false; void refresh(); }
  }, destroy() { close(); events.abort(); } };
}
