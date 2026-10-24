import { createMediaClient } from '../../infrastructure/http/media-client';
import { createAuthClient, AuthClientError, type PublicAccount } from '../../infrastructure/http/auth-client';
import { MAX_UPLOAD_BYTES, imageFormat } from '../../domain/catalog/media-policy';
import type { MediaUpload } from '../../application/catalog/media-service';

const messages: Record<string, string> = {
  invalid_input: 'Check the photo credit, source links and permission evidence.',
  unsupported_media_type: 'Choose a static JPEG, PNG or WebP with its matching file extension.',
  invalid_image: 'The file could not be decoded as a valid static image. Choose another photo.',
  image_too_small: 'The processed image must be at least 640 × 360 pixels. Choose a larger original.',
  image_too_large: 'The image exceeds the processing limits. Use a smaller photo, up to 40 megapixels.',
  body_too_large: 'Choose a photo no larger than 10 MiB.',
  request_timeout: 'The upload or processing took too long. Refresh uploads to check the result before retrying.',
  temporarily_unavailable: 'The result could not be confirmed. Refresh uploads before retrying; confirmed uploads will be reused.',
  quota_exceeded: 'The account has reached its daily upload limit. Try again later.',
  rate_limited: 'Image processing is busy. Wait briefly and try again.',
  conflict: 'This upload or review changed. Refresh uploads and review the latest version.',
  not_found: 'This upload is unavailable to your account. Refresh the list.',
  csrf_failed: 'The form or session changed. Refresh uploads before trying again.',
  reauthentication_required: 'Confirm your password, inspect the image and evidence, then decide again.',
  invalid_credentials: 'The password is incorrect. Try again.'
};
const stateLabel = (row: MediaUpload) => row.state === 'pending' ? 'Waiting for image bytes' : row.rightsStatus === 'pending' ? 'Awaiting rights approval' : row.rightsStatus === 'approved' ? 'Rights approved' : 'Rights rejected or withdrawn';
export function bindMediaManagement(root: HTMLElement, principal: () => PublicAccount | null, available: (rows: MediaUpload[]) => void, sessionLost: () => void) {
  const panel = root.querySelector<HTMLDetailsElement>('#media-management')!;
  const find = <T extends HTMLElement>(id: string) => panel.querySelector<T>('#' + id)!;
  const client = createMediaClient(), auth = createAuthClient(), events = new AbortController();
  let current: MediaUpload | null = null, records: MediaUpload[] = [], uploadId = '', previewUrl = '';
  let busy = false, parentBusy = false, unlocked = false, generation = 0, transfer: AbortController | undefined;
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
    find('media-error').textContent = code === 'cancelled' ? '' : messages[code] ?? messages.temporarily_unavailable;
    find('media-status').textContent = code === 'cancelled' ? 'Upload cancelled. Refresh uploads to check whether it had already completed.' : '';
  }
  async function run<T>(operation: () => Promise<T>, complete: (value: T) => void) {
    if (busy || parentBusy) return;
    const ticket = generation; busy = true; find('media-error').textContent = ''; find('media-status').textContent = 'Please wait…'; controls();
    try { const value = await operation(); if (ticket === generation) { find('media-status').textContent = ''; complete(value); } }
    catch (cause) { if (ticket === generation) fail(cause); }
    finally { if (ticket === generation) { busy = false; transfer = undefined; controls(); } }
  }
  function show(row: MediaUpload) {
    current = row; unlocked = false; input('media-password').value = ''; input('media-rights-confirmed').checked = false;
    find('media-record').hidden = false; find('media-record-title').textContent = row.credit;
    find('media-record-state').textContent = stateLabel(row);
    find<HTMLSelectElement>('media-outcome').value = row.rightsStatus === 'approved' ? 'rejected' : 'approved';
    const preview = find<HTMLImageElement>('media-server-preview'); preview.hidden = row.state !== 'ready';
    if (row.state === 'ready') preview.src = client.preview(row.id); else preview.removeAttribute('src');
    const evidence = find('media-evidence-details'); evidence.replaceChildren();
    for (const [label, value] of [['Permission evidence (private)', row.rightsEvidence], ['Source', row.sourceUrl], ['License', row.licenseUrl]]) {
      if (!value) continue; const term = document.createElement('dt'), detail = document.createElement('dd'); term.textContent = label!; detail.textContent = value; evidence.append(term, detail);
    }
    controls();
  }
  function list(rows: MediaUpload[], truncated = false) {
    records = rows; find('media-truncated').hidden = !truncated; find('media-list').replaceChildren();
    for (const row of rows) {
      const item = document.createElement('li'), button = document.createElement('button'); button.type = 'button'; button.textContent = `${row.credit} · ${stateLabel(row)}`;
      button.addEventListener('click', () => { void run(() => client.read(row.id), show); }); item.append(button); find('media-list').append(item);
    }
    if (!rows.length) { const item = document.createElement('li'); item.textContent = 'No matching uploads.'; find('media-list').append(item); }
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
    input('media-password').value = ''; find('media-error').textContent = ''; find('media-status').textContent = ''; find('media-list').replaceChildren();
    find('media-record').hidden = true; find<HTMLImageElement>('media-server-preview').removeAttribute('src'); find('media-evidence-details').replaceChildren();
    find('media-progress').hidden = true; find('media-progress-label').hidden = true; panel.open = false; controls();
  }
  const listen = (id: string, event: string, action: (event: Event) => void) => find(id).addEventListener(event, action, { signal: events.signal });
  listen('media-file', 'change', () => {
    clearPreview(); uploadId = ''; find('media-error').textContent = ''; find('media-status').textContent = ''; input('media-attestation').checked = false;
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
      find('media-status').textContent = 'Uploaded privately. Awaiting administrator rights approval. You can select this image in your draft; submission requires approved rights.';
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
      list(records.map((r) => r.id === value.id ? value : r)); show(value); find('media-status').textContent = value.rightsStatus === 'approved' ? 'Rights approved. Publishing the place still requires content approval.' : 'Rights rejected or withdrawn. The public image endpoint will no longer serve it.';
    });
  });
  panel.addEventListener('toggle', () => { if (panel.open && !records.length) void refresh(); }, { signal: events.signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { input('media-password').value = ''; unlocked = false; controls(); } }, { signal: events.signal });
  controls();
  return { close, refresh, setDisabled(value: boolean) { parentBusy = value; controls(); }, destroy() { close(); events.abort(); } };
}
