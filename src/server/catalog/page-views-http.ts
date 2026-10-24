import { IdentityError } from '../../application/identity/contracts.ts';
import type { createDashboardService } from '../../application/catalog/dashboard-service.ts';
import { publicHeaders } from '../http.ts';

export function createPageViewsHttp(origin: string, service: Pick<ReturnType<typeof createDashboardService>, 'record'>) {
  let active = 0;
  return async (request: Request) => {
    const headers = publicHeaders(); headers.set('Cache-Control', 'no-store');
    const reply = (status: number, code?: string) => {
      if (code) headers.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(code ? JSON.stringify({ error: { code } }) : null, { status, headers });
    };
    if (request.method !== 'POST') { headers.set('Allow', 'POST'); return reply(405, 'method_not_allowed'); }
    if (new URL(request.url).search) return reply(400, 'invalid_input');
    if (request.headers.get('Origin') !== origin ||
        !['same-origin', null].includes(request.headers.get('Sec-Fetch-Site')) ||
        ['X-Forwarded-For', 'Forwarded', 'X-Real-IP'].some((name) => request.headers.has(name))) return reply(403, 'invalid_origin');
    if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get('Content-Type') ?? '') ||
        (request.headers.has('Content-Encoding') && request.headers.get('Content-Encoding') !== 'identity')) return reply(415, 'unsupported_media_type');
    const length = request.headers.get('Content-Length');
    if (length !== null && (!/^\d+$/.test(length) || Number(length) > 512)) return reply(413, 'body_too_large');
    if (active >= 4) return reply(429, 'rate_limited');
    active++;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reader = request.body?.getReader();
    try {
      if (!reader) return reply(400, 'invalid_input');
      const deadline = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('request_timeout')), 3000); });
      const chunks: Uint8Array[] = []; let size = 0;
      while (true) {
        const part = await Promise.race([reader.read(), deadline]); if (part.done) break;
        size += part.value.byteLength; if (size > 512) return reply(413, 'body_too_large'); chunks.push(part.value);
      }
      let value: unknown;
      try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))); }
      catch { return reply(400, 'invalid_input'); }
      await service.record(value);
      return reply(204);
    } catch (error) {
      if (error instanceof IdentityError) return reply(error.code === 'not_found' ? 404 : 422, error.code);
      if ((error as { code?: string; message?: string }).code === 'P0001' && (error as Error).message === 'rate_limited') return reply(429, 'rate_limited');
      return reply(503, 'temporarily_unavailable');
    } finally { active--; clearTimeout(timer); void reader?.cancel().catch(() => {}); }
  };
}
