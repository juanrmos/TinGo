import { MediaError, type MediaUpload, type createMediaService } from '../../application/catalog/media-service.ts';
import { MAX_UPLOAD_BYTES } from '../../domain/catalog/media-policy.ts';
import { publicHeaders } from '../http.ts';

export type MediaService = ReturnType<typeof createMediaService>;
export function mediaOperation(path: string) {
  if (path === 'manage/media-uploads') return { kind: 'collection' as const, method: 'GET, POST', fields: ['id', 'credit', 'sourceUrl', 'licenseUrl', 'rightsEvidence'], id: '' };
  const match = /^manage\/media-uploads\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:\/(bytes|preview|decision))?$/i.exec(path);
  if (!match) return undefined;
  const kind = (match[2] ?? 'read') as 'bytes' | 'preview' | 'decision' | 'read';
  return { kind, id: match[1], method: kind === 'read' || kind === 'preview' ? 'GET' : 'POST',
    fields: kind === 'decision' ? ['version', 'outcome', 'rightsConfirmed', 'reasonCode'] : [] };
}
export function mediaProjection(row: MediaUpload): MediaUpload {
  return { id: row.id, version: row.version, state: row.state, rightsStatus: row.rightsStatus,
    credit: row.credit, sourceUrl: row.sourceUrl, licenseUrl: row.licenseUrl, rightsEvidence: row.rightsEvidence,
    width: row.width, height: row.height, createdAt: row.createdAt, reasonCode: row.reasonCode };
}
export async function readImageBody(request: Request) {
  if (request.headers.has('Content-Encoding') && request.headers.get('Content-Encoding') !== 'identity') throw new MediaError('unsupported_media_type');
  const size = request.headers.get('Content-Length');
  if (size !== null && (!/^[0-9]+$/.test(size) || Number(size) > MAX_UPLOAD_BYTES)) throw new MediaError('body_too_large');
  if (!request.body) throw new MediaError('invalid_image');
  const reader = request.body.getReader(), chunks: Uint8Array[] = []; let length = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new MediaError('request_timeout')), 30000); });
  try {
    while (true) {
      const chunk = await Promise.race([reader.read(), expired]); if (chunk.done) break;
      length += chunk.value.length; if (length > MAX_UPLOAD_BYTES) throw new MediaError('body_too_large'); chunks.push(chunk.value);
    }
    return Buffer.concat(chunks);
  } finally { clearTimeout(timer); void reader.cancel().catch(() => {}); }
}
const string = (value: unknown): string => { if (typeof value !== 'string') throw new MediaError('invalid_input'); return value; };
const nullable = (value: unknown) => value === null ? null : string(value);
export async function handleMediaOperation(service: MediaService, route: NonNullable<ReturnType<typeof mediaOperation>>, token: string, request: Request, body: Record<string, unknown>) {
  if (route.kind === 'collection' && request.method === 'GET') {
    const result = await service.list(token, new URL(request.url).searchParams.get('q') ?? '');
    return { status: 200, value: { uploads: result.uploads.map(mediaProjection), truncated: result.truncated } };
  }
  if (route.kind === 'collection') {
    const upload = await service.reserve(token, string(body.id), { credit: string(body.credit), sourceUrl: nullable(body.sourceUrl), licenseUrl: nullable(body.licenseUrl), rightsEvidence: string(body.rightsEvidence) });
    return { status: 201, location: `/api/v1/manage/media-uploads/${upload.id}/`, value: { upload: mediaProjection(upload) } };
  }
  if (route.kind === 'preview') {
    const image = await service.preview(token, route.id), headers = publicHeaders();
    headers.set('Cache-Control', 'no-store'); headers.set('Pragma', 'no-cache'); headers.set('Content-Type', image.type);
    headers.set('Content-Security-Policy', "sandbox; default-src 'none'");
    return { response: new Response(new Uint8Array(image.bytes), { status: 200, headers }) };
  }
  const upload = route.kind === 'read' ? await service.read(token, route.id) : route.kind === 'bytes'
    ? await service.upload(token, route.id, request.headers.get('Content-Type') ?? '', request.headers.get('X-Image-Extension') ?? '', () => readImageBody(request))
    : await service.decide(token, route.id, string(body.version), string(body.outcome) as 'approved' | 'rejected', body.rightsConfirmed as boolean, nullable(body.reasonCode));
  return { status: 200, value: { upload: mediaProjection(upload) } };
}
