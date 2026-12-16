import { createMediaClient } from '../../infrastructure/http/media-client';
import { createAuthClient, AuthClientError, type PublicAccount } from '../../infrastructure/http/auth-client';
import { MAX_UPLOAD_BYTES, imageFormat } from '../../domain/catalog/media-policy';
import type { MediaUpload } from '../../application/catalog/media-service';
import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { Alerts } from '../feedback/alerts';
import type { WorkspaceMessageKey } from '../../i18n/workspace-messages';
import { createStatusBadge, setSidebarActionCount } from '../shared/status-badge';
import { normalizeHttpUrl, sanitizeHttpUrlInput, sanitizeSingleLineText } from './place-inputs';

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
type MediaStatus = 'pending' | 'awaiting' | 'approved' | 'rejected';
const statusOf = (row: MediaUpload): MediaStatus => row.state === 'pending' ? 'pending' : row.rightsStatus === 'pending' ? 'awaiting' : row.rightsStatus;
const statusLabel: Record<MediaStatus, WorkspaceMessageKey> = { pending: 'workspaceMediaStatePending', awaiting: 'workspaceMediaStateAwaiting', approved: 'workspaceMediaStateApproved', rejected: 'workspaceMediaStateRejected' };
// The shared status badge styles know the proposal states; an upload awaiting rights reads like a submission awaiting review.
const badgeState: Record<MediaStatus, string> = { pending: 'draft', awaiting: 'submitted', approved: 'approved', rejected: 'rejected' };
const stateLabel = (row: MediaUpload) => statusLabel[statusOf(row)];
export function bindMediaManagement(root: HTMLElement, language: WorkspaceLanguage, alerts: Alerts, principal: () => PublicAccount | null, available: (rows: MediaUpload[], uploaded?: MediaUpload) => void, sessionLost: () => void, changed: () => void) {
  const panel = root.querySelector<HTMLDetailsElement>('#media-management')!;
  const find = <T extends HTMLElement>(id: string) => panel.querySelector<T>('#' + id)!;
  const client = createMediaClient(), auth = createAuthClient(), events = new AbortController();
  const dialog = find<HTMLDialogElement>('media-upload-dialog');
  let current: MediaUpload | null = null, records: MediaUpload[] = [], uploadId = '', previewUrl = '';
  let searchTimer = 0, listPending = false, busy = false, parentBusy = false, unlocked = false, generation = 0, transfer: AbortController | undefined;
  const input = (id: string) => find<HTMLInputElement>(id);
  const text = (id: string) => input(id).value;
  function controls() {
    panel.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | HTMLButtonElement>('input, textarea, select, button').forEach((node) => { node.disabled = busy || parentBusy; });
    find<HTMLButtonElement>('media-cancel').disabled = !transfer; find('media-cancel').hidden = !transfer;
    find('media-review').hidden = principal()?.role !== 'administrator' || current?.state !== 'ready' || current.rightsStatus === 'rejected';
    find('media-reauth').hidden = unlocked; find('media-decision').hidden = !unlocked;
    // Approving asks for nothing more than the confirm button; only rejecting reveals the reason.
    find('media-reason-field').hidden = find<HTMLSelectElement>('media-outcome').value === 'approved';
    panel.setAttribute('aria-busy', String(busy));
  }
  function fail(cause: unknown) {
    const code = cause instanceof AuthClientError ? cause.code : 'temporarily_unavailable';
    if (['session_required', 'forbidden', 'password_change_required'].includes(code)) { close(); sessionLost(); return; }
    unlocked = false; input('media-password').value = '';
    if (code === 'cancelled') alerts.info('workspaceMediaCancelled');
    else alerts.error(messages[code] ?? messages.temporarily_unavailable);
  }
  async function run<T>(operation: () => Promise<T>, complete: (value: T) => void) {
    if (busy || parentBusy) return;
    const ticket = generation; busy = true; alerts.clearErrors(); controls();
    try { const value = await operation(); if (ticket === generation) complete(value); }
    catch (cause) { if (ticket === generation) fail(cause); }
    finally { if (ticket === generation) { busy = false; transfer = undefined; controls(); } }
  }
  function show(row: MediaUpload, focus = false) {
    current = row; unlocked = false; input('media-password').value = '';
    find('media-record').hidden = false; panel.dataset.record = ''; find('media-record-title').textContent = row.credit;
    const state = find('media-record-state'); state.dataset.state = badgeState[statusOf(row)]; language.set(state, stateLabel(row));
    find<HTMLSelectElement>('media-outcome').value = row.rightsStatus === 'approved' ? 'rejected' : 'approved';
    const preview = find<HTMLImageElement>('media-server-preview'); preview.hidden = row.state !== 'ready';
    if (row.state === 'ready') preview.src = client.preview(row.id); else preview.removeAttribute('src');
    const meta = find('media-record-meta'); meta.replaceChildren();
    const added = document.createElement('span'); language.set(added, 'workspacePlacesUpdated', { updatedAt: { utc: row.createdAt } }); meta.append(added);
    if (row.width && row.height) { const size = document.createElement('span'); language.set(size, 'workspaceMediaRecordSize', { width: row.width, height: row.height }); meta.append(size); }
    // Origin groups what the uploader declared (credit and links); the permission evidence has its own block so it reads as one statement.
    const origin = find('media-origin-details'); origin.replaceChildren();
    for (const [label, value, link] of [['workspaceMediaCreditTerm', row.credit, false], ['workspaceMediaSourceTerm', row.sourceUrl, true], ['workspaceMediaLicenseTerm', row.licenseUrl, true]] as const) {
      if (!value) continue; const term = document.createElement('dt'), detail = document.createElement('dd'); language.set(term, label);
      if (link && /^https?:\/\//i.test(value)) { const anchor = document.createElement('a'); anchor.href = value; anchor.target = '_blank'; anchor.rel = 'noopener noreferrer'; anchor.textContent = value; detail.append(anchor); }
      else detail.textContent = value;
      origin.append(term, detail);
    }
    const evidence = find('media-evidence-details'); evidence.replaceChildren();
    const quote = document.createElement('dd'); quote.textContent = row.rightsEvidence; evidence.append(quote);
    controls(); changed();
    if (focus) find('media-record-title').focus();
  }
  // Leaving the upload returns to the list; the page heading takes focus because the opening row may no longer be listed.
  function closeRecord() {
    current = null; unlocked = false; input('media-password').value = '';
    find('media-record').hidden = true; delete panel.dataset.record;
    find<HTMLImageElement>('media-server-preview').removeAttribute('src'); find('media-origin-details').replaceChildren(); find('media-evidence-details').replaceChildren();
    controls(); changed(); root.querySelector<HTMLElement>('#content-title')?.focus();
  }
  function totals(rows: MediaUpload[]) {
    const count = (status: MediaStatus) => rows.filter((row) => statusOf(row) === status).length;
    for (const [id, value] of [['total', rows.length], ['awaiting', count('awaiting')], ['approved', count('approved')], ['rejected', count('rejected')]] as const) language.set(find('media-kpi-' + id), 'workspaceFormatValue', { value });
    setSidebarActionCount(root.closest('#access-entry') ?? root, '#workspace-media-open', count('awaiting'));
  }
  function emptyRow(body: HTMLElement, key: WorkspaceMessageKey) {
    const row = document.createElement('tr'), cell = document.createElement('td'); cell.className = 'content-empty'; cell.colSpan = 4; language.set(cell, key); row.append(cell); body.append(row);
  }
  // Rows follow the search; the status filter narrows them here. The summary cards keep counting the whole search result.
  function render() {
    const body = find('media-list'), status = find<HTMLSelectElement>('media-filter').value, shown = records.filter((row) => !status || statusOf(row) === status);
    body.replaceChildren();
    for (const row of shown) {
      const tr = document.createElement('tr'), name = document.createElement('th'), button = document.createElement('button'), state = document.createElement('td'), added = document.createElement('td');
      name.scope = 'row'; name.className = 'media-name'; button.type = 'button'; button.className = 'content-record-button'; button.textContent = row.credit;
      // An upload still waiting for its bytes has no preview yet; an empty tile of the same size keeps the names aligned.
      if (row.state === 'ready') { const thumb = document.createElement('img'); thumb.className = 'media-thumb'; thumb.alt = ''; thumb.loading = 'lazy'; thumb.src = client.preview(row.id); name.append(thumb); }
      else { const thumb = document.createElement('span'); thumb.className = 'media-thumb'; thumb.setAttribute('aria-hidden', 'true'); name.append(thumb); }
      button.addEventListener('click', () => { void run(() => client.read(row.id), (value) => show(value, true)); });
      name.append(button);
      state.append(createStatusBadge(language, badgeState[statusOf(row)], stateLabel(row)));
      added.className = 'content-col-updated'; language.set(added, 'workspacePlacesUpdated', { updatedAt: { utc: row.createdAt } });
      const actions = document.createElement('td'); actions.className = 'content-col-actions';
      // Only an administrator can decide on a finished, not yet rejected upload, so only those rows offer the shortcut.
      if (principal()?.role === 'administrator' && row.state === 'ready' && row.rightsStatus !== 'rejected') {
        const review = document.createElement('button'), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), shape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        review.type = 'button'; review.className = 'media-review-action'; review.dataset.pending = String(row.rightsStatus === 'pending');
        language.attribute(review, 'aria-label', 'workspaceMediaReviewRow', { name: row.credit });
        svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', '20'); svg.setAttribute('height', '20'); svg.setAttribute('aria-hidden', 'true');
        for (const [key, value] of Object.entries({ fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) shape.setAttribute(key, value);
        shape.setAttribute('d', 'M15 2H9a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V3a1 1 0 0 0-1-1z M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2 M9 14l2 2 4-4');
        svg.append(shape); review.append(svg);
        // Fields are disabled while the read is in flight, so the password is focused only once `run` has re-enabled them.
        review.addEventListener('click', () => { void run(() => client.read(row.id), (value) => { show(value, true); find('media-review').scrollIntoView({ block: 'center' }); })
          .then(() => { if (current?.id === row.id) find('media-password').focus(); }); });
        actions.append(review);
      }
      tr.append(name, state, added, actions); body.append(tr);
    }
    if (!shown.length) emptyRow(body, records.length || text('media-query') ? 'workspaceMediaNoUploads' : 'workspaceMediaEmpty');
    language.set(find('media-results'), 'workspaceMediaResults', { count: shown.length });
  }
  function list(rows: MediaUpload[], truncated = false, uploaded?: MediaUpload) {
    records = rows; find('media-truncated').hidden = !truncated;
    if (!text('media-query')) totals(rows);
    render(); available(rows, uploaded);
  }
  const refresh = () => run(() => client.list(text('media-query')), (result) => {
    list(result.uploads, result.truncated);
    if (current) { const row = result.uploads.find((r) => r.id === current!.id); if (row) show(row); else closeRecord(); }
  });
  function clearPreview() { if (previewUrl) URL.revokeObjectURL(previewUrl); previewUrl = ''; const image = find<HTMLImageElement>('media-local-preview'); image.hidden = true; image.removeAttribute('src'); }
  function close() {
    generation++; transfer?.abort(); transfer = undefined; busy = false; current = null; records = []; uploadId = ''; unlocked = false;
    window.clearTimeout(searchTimer); dialog.close();
    clearPreview(); find<HTMLFormElement>('media-upload').reset(); find<HTMLFormElement>('media-search').reset(); find<HTMLSelectElement>('media-filter').value = ''; find('media-clear').hidden = true;
    input('media-password').value = ''; find('media-list').replaceChildren(); find('media-results').replaceChildren();
    for (const id of ['total', 'awaiting', 'approved', 'rejected']) language.clear(find('media-kpi-' + id));
    find('media-record').hidden = true; delete panel.dataset.record; find<HTMLImageElement>('media-server-preview').removeAttribute('src'); find('media-origin-details').replaceChildren(); find('media-evidence-details').replaceChildren(); find('media-record-meta').replaceChildren();
    find('media-progress').hidden = true; find('media-progress-label').hidden = true; panel.open = false; controls();
  }
  const listen = (id: string, event: string, action: (event: Event) => void) => find(id).addEventListener(event, action, { signal: events.signal });
  listen('media-file', 'change', () => {
    clearPreview(); uploadId = ''; input('media-attestation').checked = false;
    const file = input('media-file').files?.[0]; if (!file) return;
    try { imageFormat(file.type, file.name.split('.').at(-1) ?? ''); if (file.size > MAX_UPLOAD_BYTES) throw new AuthClientError('body_too_large'); }
    catch (cause) { fail(cause instanceof AuthClientError ? cause : new AuthClientError('unsupported_media_type')); input('media-file').value = ''; return; }
    previewUrl = URL.createObjectURL(file); const image = find<HTMLImageElement>('media-local-preview'); image.src = previewUrl; image.hidden = false;
  });
  for (const fieldId of ['media-source-url', 'media-license-url'] as const) {
    listen(fieldId, 'keydown', (event) => { if ((event as KeyboardEvent).key === ' ') event.preventDefault(); });
    listen(fieldId, 'input', () => {
      const node = input(fieldId);
      const clean = sanitizeHttpUrlInput(node.value);
      if (clean !== node.value) node.value = clean;
    });
    listen(fieldId, 'blur', () => {
      const node = input(fieldId);
      if (!node.value) return;
      const normalized = normalizeHttpUrl(node.value);
      if (normalized !== node.value) node.value = normalized;
    });
  }
  listen('media-credit', 'input', () => {
    const node = input('media-credit');
    const clean = sanitizeSingleLineText(node.value, 200);
    if (clean !== node.value) node.value = clean;
  });
  listen('media-upload', 'submit', (event) => {
    event.preventDefault(); const file = input('media-file').files?.[0]; if (!file) return;
    const ticket = generation; uploadId ||= crypto.randomUUID(); const id = uploadId;
    const sourceUrl = normalizeHttpUrl(input('media-source-url').value);
    const licenseUrl = normalizeHttpUrl(input('media-license-url').value);
    input('media-source-url').value = sourceUrl;
    input('media-license-url').value = licenseUrl;
    const evidence = { credit: input('media-credit').value.trim(), sourceUrl: sourceUrl || null, licenseUrl: licenseUrl || null,
      rightsEvidence: find<HTMLTextAreaElement>('media-evidence').value.trim() };
    transfer = new AbortController(); const signal = transfer.signal;
    find('media-progress').hidden = false; find('media-progress-label').hidden = false; find<HTMLProgressElement>('media-progress').value = 0;
    void run(async () => {
      const reserved = await client.reserve(id, evidence);
      if (signal.aborted || ticket !== generation) throw new AuthClientError('cancelled');
      return reserved.state === 'ready' ? reserved : client.upload(id, file, signal, (percent) => { find<HTMLProgressElement>('media-progress').value = percent; });
    }, (row) => {
      find<HTMLProgressElement>('media-progress').value = 100; list([row, ...records.filter((r) => r.id !== row.id)], false, row);
      clearPreview(); find<HTMLFormElement>('media-upload').reset(); uploadId = ''; dialog.close();
      if (panel.open) show(row, true);
      alerts.success('workspaceMediaUploaded');
    });
  });
  listen('media-cancel', 'click', () => transfer?.abort());
  const syncClear = () => { find('media-clear').hidden = !text('media-query'); };
  listen('media-search', 'submit', (event) => { event.preventDefault(); window.clearTimeout(searchTimer); void refresh(); });
  listen('media-query', 'input', () => { syncClear(); window.clearTimeout(searchTimer); searchTimer = window.setTimeout(() => { void refresh(); }, 300); });
  listen('media-query', 'keydown', (event) => { if ((event as KeyboardEvent).key === 'Escape' && text('media-query')) { event.preventDefault(); input('media-query').value = ''; syncClear(); void refresh(); } });
  listen('media-clear', 'click', () => { input('media-query').value = ''; syncClear(); input('media-query').focus(); void refresh(); });
  listen('media-filter', 'change', render);
  listen('media-refresh', 'click', () => { window.clearTimeout(searchTimer); void refresh(); });
  listen('media-new', 'click', () => { if (busy || parentBusy) return; dialog.showModal(); find('media-upload-title').focus(); });
  listen('media-upload-close', 'click', () => { if (!busy) dialog.close(); });
  listen('media-record-back', 'click', closeRecord);
  // An upload in flight keeps the dialog: it is cancelled with its own button, never by dismissing the dialog.
  dialog.addEventListener('cancel', (event) => { if (busy) event.preventDefault(); }, { signal: events.signal });
  dialog.addEventListener('close', () => {
    clearPreview(); uploadId = ''; find<HTMLFormElement>('media-upload').reset();
    if (!busy) { find('media-progress').hidden = true; find('media-progress-label').hidden = true; }
    if (!panel.open) {
      const target = root.querySelector<HTMLElement>('.content-item-dialog[open] select, #content-editor .content-upload-shortcut');
      target?.focus();
    }
  }, { signal: events.signal });
  listen('media-reauth', 'submit', (event) => {
    event.preventDefault(); const password = input('media-password').value; input('media-password').value = '';
    void run(() => auth.reauthenticate(password), () => { unlocked = true; });
  });
  listen('media-outcome', 'change', controls);
  listen('media-decision', 'submit', (event) => {
    event.preventDefault(); if (!current || !unlocked || principal()?.role !== 'administrator') return;
    const row = current, outcome = find<HTMLSelectElement>('media-outcome').value as 'approved' | 'rejected';
    void run(() => client.decide(row, outcome, true, outcome === 'rejected' ? find<HTMLSelectElement>('media-reason').value : null), (value) => {
      list(records.map((r) => r.id === value.id ? value : r)); closeRecord(); alerts[value.rightsStatus === 'approved' ? 'success' : 'info'](value.rightsStatus === 'approved' ? 'workspaceMediaDecisionApproved' : 'workspaceMediaDecisionRejected');
    });
  });
  // Opening while the catalog pane is still loading would drop the request silently; remember it and list once the pane is idle.
  panel.addEventListener('toggle', () => {
    if (!panel.open || records.length) return;
    if (busy || parentBusy) listPending = true; else void refresh();
  }, { signal: events.signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { input('media-password').value = ''; unlocked = false; controls(); } }, { signal: events.signal });
  controls();
  return { close, closeRecord, refresh, setDisabled(value: boolean) {
    parentBusy = value; controls();
    if (!value && listPending && panel.open && !busy) { listPending = false; void refresh(); }
  }, destroy() { close(); events.abort(); } };
}
