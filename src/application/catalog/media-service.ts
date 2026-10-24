import type { IdentitySecurity } from '../identity/contracts.ts';
import { imageFormat, MAX_UPLOAD_BYTES, MediaPolicyError } from '../../domain/catalog/media-policy.ts';

export type MediaFailure = 'invalid_input' | 'session_required' | 'password_change_required' | 'forbidden' | 'reauthentication_required' |
  'not_found' | 'conflict' | 'quota_exceeded' | 'body_too_large' | 'request_timeout' | 'unsupported_media_type' | 'invalid_image' |
  'image_too_small' | 'image_too_large' | 'temporarily_unavailable';
export class MediaError extends Error {
  readonly code: MediaFailure;
  constructor(code: MediaFailure) { super(code); this.code = code; }
}
export interface MediaEvidence { credit: string; sourceUrl: string | null; licenseUrl: string | null; rightsEvidence: string }
export interface MediaUpload extends MediaEvidence {
  id: string; version: string; state: 'pending' | 'ready'; rightsStatus: 'pending' | 'approved' | 'rejected';
  width: number | null; height: number | null; createdAt: string; reasonCode: string | null;
}
export interface StoredUpload extends MediaUpload { storageKey: string | null }
export interface MediaStore {
  reserve(digest: string, id: string, evidence: MediaEvidence, audit: string): Promise<StoredUpload>;
  read(digest: string, id: string): Promise<StoredUpload>;
  list(digest: string, query: string): Promise<{ uploads: MediaUpload[]; truncated: boolean }>;
  finish(digest: string, id: string, version: string, key: string, width: number, height: number, hash: string, audit: string): Promise<StoredUpload>;
  decide(digest: string, id: string, version: string, outcome: 'approved' | 'rejected', confirmed: boolean, reason: string | null, audit: string): Promise<StoredUpload>;
}
export interface MediaProcessor {
  process(bytes: Uint8Array, mime: string, extension: string): Promise<{ bytes: Uint8Array; width: number; height: number }>;
  write(id: string, bytes: Uint8Array): Promise<{ key: string; hash: string }>;
  read(key: string): Promise<{ bytes: Uint8Array; type: string }>;
}
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const invalid = (): never => { throw new MediaError('invalid_input'); };
export function createMediaService(store: MediaStore, processor: MediaProcessor, security: Pick<IdentitySecurity, 'sessionDigest' | 'randomId'>) {
  const digest = (token: string) => { const value = security.sessionDigest(token); if (!value) throw new MediaError('session_required'); return value; };
  const target = (id: string) => { if (!uuid(id)) invalid(); };
  const url = (value: string | null) => {
    if (value === null) return null;
    if (typeof value !== 'string' || value.length > 2000) return invalid();
    let parsed: URL; try { parsed = new URL(value); } catch { return invalid(); }
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) return invalid();
    return parsed.href;
  };
  return {
    async reserve(token: string, id: string, evidence: MediaEvidence) {
      const d = digest(token); target(id);
      if (!evidence || typeof evidence.credit !== 'string' || !evidence.credit.trim() || evidence.credit.length > 200 ||
        typeof evidence.rightsEvidence !== 'string' || !evidence.rightsEvidence.trim() || evidence.rightsEvidence.length > 2000 ||
        /[\u0000-\u001f]/u.test(evidence.credit) || /[\u0000]/u.test(evidence.rightsEvidence)) return invalid();
      return store.reserve(d, id, { credit: evidence.credit.trim(), sourceUrl: url(evidence.sourceUrl), licenseUrl: url(evidence.licenseUrl), rightsEvidence: evidence.rightsEvidence.trim() }, security.randomId());
    },
    async read(token: string, id: string) { const d = digest(token); target(id); return store.read(d, id); },
    async list(token: string, query: string) {
      const d = digest(token); if (typeof query !== 'string' || query.length > 80) return invalid(); return store.list(d, query.trim());
    },
    async upload(token: string, id: string, mime: string, extension: string, readBody: () => Promise<Uint8Array>) {
      const d = digest(token); target(id);
      try { imageFormat(mime, extension); } catch { throw new MediaError('unsupported_media_type'); }
      const pending = await store.read(d, id);
      // A confirmed reservation is immutable. An uncertain retry recovers the
      // existing result without decoding/writing another object under this ID.
      if (pending.state === 'ready') return pending;
      const input = await readBody(); if (input.byteLength > MAX_UPLOAD_BYTES) throw new MediaError('body_too_large');
      let image;
      try { image = await processor.process(input, mime, extension); }
      catch (error) { if (error instanceof MediaPolicyError) throw new MediaError(error.code); throw error; }
      const file = await processor.write(pending.id, image.bytes);
      // SQL rechecks session/author/state/version after the external decoder/file
      // write. A failed commit leaves only a private, never-public orphan.
      return store.finish(d, pending.id, pending.version, file.key, image.width, image.height, file.hash, security.randomId());
    },
    async preview(token: string, id: string) {
      const d = digest(token); target(id); const row = await store.read(d, id);
      if (row.state !== 'ready' || !row.storageKey) throw new MediaError('not_found');
      return processor.read(row.storageKey);
    },
    async decide(token: string, id: string, version: string, outcome: 'approved' | 'rejected', confirmed: boolean, reason: string | null) {
      const d = digest(token); target(id);
      if (!/^[1-9][0-9]{0,18}$/.test(version) || BigInt(version) > 9223372036854775807n ||
        !['approved', 'rejected'].includes(outcome) || typeof confirmed !== 'boolean' ||
        (outcome === 'approved' ? !confirmed || reason !== null : !['rights_missing', 'wrong_place', 'other'].includes(reason ?? ''))) return invalid();
      return store.decide(d, id, version, outcome, confirmed, reason, security.randomId());
    }
  };
}
