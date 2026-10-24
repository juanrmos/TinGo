import { AuthClientError, createPrivateClient } from './auth-client';
import type { MediaUpload, MediaEvidence } from '../../application/catalog/media-service';

const uuid = (id: unknown): id is string => typeof id === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
function upload(value: unknown): MediaUpload {
  const row = value as MediaUpload;
  if (!row || !uuid(row.id) || typeof row.version !== 'string' || !/^[1-9][0-9]{0,18}$/.test(row.version) ||
    !['pending', 'ready'].includes(row.state) || !['pending', 'approved', 'rejected'].includes(row.rightsStatus) ||
    typeof row.credit !== 'string' || typeof row.rightsEvidence !== 'string' || typeof row.createdAt !== 'string' ||
    (row.state === 'ready' && (!Number.isInteger(row.width) || !Number.isInteger(row.height)))) throw new AuthClientError('temporarily_unavailable');
  for (const key of ['sourceUrl', 'licenseUrl'] as const) {
    if (row[key] !== null) {
      let url: URL; try { url = new URL(row[key]!); } catch { throw new AuthClientError('temporarily_unavailable'); }
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new AuthClientError('temporarily_unavailable');
    }
  }
  return { id: row.id, version: row.version, state: row.state, rightsStatus: row.rightsStatus, credit: row.credit,
    sourceUrl: row.sourceUrl, licenseUrl: row.licenseUrl, rightsEvidence: row.rightsEvidence,
    width: row.width, height: row.height, createdAt: row.createdAt, reasonCode: row.reasonCode };
}
type Transfer = (path: string, file: File, csrf: string, signal: AbortSignal, progress: (percent: number) => void) => Promise<unknown>;
const browserTransfer: Transfer = (path, file, csrf, signal, progress) => new Promise((accept, reject) => {
  const xhr = new XMLHttpRequest(); let settled = false;
  const abort = () => { xhr.abort(); done(new AuthClientError('cancelled')); };
  function done(error?: AuthClientError, value?: unknown) {
    if (settled) return; settled = true; signal.removeEventListener('abort', abort);
    if (error) reject(error); else accept(value);
  }
  if (signal.aborted) { done(new AuthClientError('cancelled')); return; }
  xhr.open('POST', path); xhr.withCredentials = true; xhr.timeout = 60000;
  xhr.setRequestHeader('Content-Type', file.type); xhr.setRequestHeader('X-Image-Extension', file.name.split('.').at(-1) ?? ''); xhr.setRequestHeader('X-CSRF-Token', csrf);
  xhr.upload.onprogress = (event) => { if (event.lengthComputable) progress(Math.min(100, event.loaded / event.total * 100)); };
  xhr.onerror = () => done(new AuthClientError('temporarily_unavailable'));
  xhr.ontimeout = () => done(new AuthClientError('request_timeout'));
  xhr.onabort = () => done(new AuthClientError('cancelled'));
  xhr.onload = () => {
    try {
      if (xhr.responseURL !== new URL(path, window.location.origin).href) throw new Error('Unexpected upload redirect');
      const data = JSON.parse(xhr.responseText);
      if (xhr.status < 200 || xhr.status >= 300) done(new AuthClientError(data?.error?.code ?? 'temporarily_unavailable'));
      else done(undefined, data.upload);
    } catch { done(new AuthClientError('temporarily_unavailable')); }
  };
  signal.addEventListener('abort', abort, { once: true }); xhr.send(file);
});
export function createMediaClient(send: typeof fetch = fetch, transfer: Transfer = browserTransfer) {
  const http = createPrivateClient(send);
  const path = (id: string) => { if (!uuid(id)) throw new AuthClientError('invalid_input'); return 'manage/media-uploads/' + id; };
  return {
    async reserve(id: string, evidence: MediaEvidence) {
      const value = await http.mutate('manage/media-uploads', { id, ...evidence }) as { upload?: unknown };
      return upload(value?.upload);
    },
    async upload(id: string, file: File, signal: AbortSignal, progress: (percent: number) => void) {
      const target = path(id), csrf = (await http.request('auth/csrf'))?.csrfToken;
      if (signal.aborted) throw new AuthClientError('cancelled');
      if (typeof csrf !== 'string') throw new AuthClientError('temporarily_unavailable');
      return upload(await transfer('/api/v1/' + target + '/bytes/', file, csrf, signal, progress));
    },
    async list(query = '') {
      const value = await http.request('manage/media-uploads' + (query ? '?q=' + encodeURIComponent(query) : '')) as { uploads?: unknown[]; truncated?: boolean };
      if (!Array.isArray(value?.uploads) || value.uploads.length > 100 || typeof value.truncated !== 'boolean') throw new AuthClientError('temporarily_unavailable');
      return { uploads: value.uploads.map(upload), truncated: value.truncated };
    },
    async read(id: string) { return upload((await http.request(path(id)) as { upload?: unknown })?.upload); },
    preview(id: string) { return '/api/v1/' + path(id) + '/preview/'; },
    async decide(row: MediaUpload, outcome: 'approved' | 'rejected', confirmed: boolean, reasonCode: string | null) {
      return upload((await http.mutate(path(row.id) + '/decision', { version: row.version, outcome, rightsConfirmed: confirmed, reasonCode }) as { upload?: unknown })?.upload);
    }
  };
}
