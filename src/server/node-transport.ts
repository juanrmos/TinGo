import { isIP } from 'node:net';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { resolve, relative, isAbsolute, extname } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { publicHeaders } from './http.ts';

type Handler = (request: IncomingMessage, response: ServerResponse, next: () => void,
  locals: { transportPeer: string }) => unknown;

function address(value: string) {
  if (!isIP(value) || value.includes('%')) throw new Error('Invalid transport address');
  if (isIP(value) === 4) return value;
  const normalized = new URL(`http://[${value}]/`).hostname.slice(1, -1);
  const mapped = /^::ffff:([0-9a-f]+):([0-9a-f]+)$/.exec(normalized);
  if (!mapped) return normalized;
  const high = parseInt(mapped[1], 16), low = parseInt(mapped[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join('.');
}

export function nodeTransportConfig(env: Record<string, string | undefined>) {
  const mode = env.TINGO_NODE_MODE ?? 'standalone';
  if (!['standalone', 'middleware'].includes(mode)) throw new Error('Invalid Node mode');
  if (env.TINGO_TRUSTED_PROXY_IP !== undefined && mode !== 'middleware') {
    throw new Error('Trusted ingress requires a middleware build and entry point');
  }
  const trustedProxy = env.TINGO_TRUSTED_PROXY_IP === undefined ? undefined : address(env.TINGO_TRUSTED_PROXY_IP);
  if (mode === 'standalone') return { mode, trustedProxy };
  let origin: URL;
  try { origin = new URL(env.TINGO_ORIGIN ?? ''); } catch { throw new Error('Invalid transport origin'); }
  if (origin.origin !== env.TINGO_ORIGIN || origin.username || origin.password ||
      origin.protocol !== 'https:' || origin.hostname.startsWith('[')) throw new Error('Invalid transport origin');
  if (Boolean(env.SERVER_CERT_PATH) !== Boolean(env.SERVER_KEY_PATH)) throw new Error('Both TLS files are required');
  if (env.SERVER_CERT_PATH && origin.protocol !== 'https:') throw new Error('TLS files require an HTTPS origin');
  if (!trustedProxy && origin.protocol === 'https:' && !env.SERVER_CERT_PATH) throw new Error('Direct HTTPS requires TLS files');
  return { mode, trustedProxy, origin: origin.origin };
}

function header(request: IncomingMessage, name: string) {
  let count = 0;
  for (let index = 0; index < request.rawHeaders.length; index += 2) {
    if (request.rawHeaders[index].toLowerCase() === name) count++;
  }
  const value = request.headers[name];
  if (count !== 1 || typeof value !== 'string') throw new Error('Invalid transport header');
  return value;
}

const files = new Map([
  ['/manifest.webmanifest', 'application/manifest+json; charset=utf-8'],
  ['/app-icons/icon.svg', 'image/svg+xml'],
  ...[180, 192, 512].map((size) => [`/app-icons/icon-${size}.png`, 'image/png'] as const)
]);
const assetTypes: Record<string, string> = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.woff': 'font/woff', '.woff2': 'font/woff2' };

// Runs before Astro constructs a Request or derives clientAddress from headers.
export function createNodeTransport(handler: Handler, clientDirectory: string,
  config: { origin: string; trustedProxy?: string }) {
  const origin = new URL(config.origin);
  const trustedProxy = config.trustedProxy === undefined ? undefined : address(config.trustedProxy);
  if (origin.origin !== config.origin || (trustedProxy && origin.protocol !== 'https:')) throw new Error('Invalid transport origin');
  return async (request: IncomingMessage, response: ServerResponse) => {
    const fail = (status: number) => {
      response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff', 'Connection': 'close' });
      response.end(request.method === 'HEAD' ? undefined : 'Access unavailable.');
    };
    let peer: string;
    try {
      peer = address(request.socket.remoteAddress ?? '');
      if (!request.url?.startsWith('/') || request.url.startsWith('//') || request.url.includes('\\') ||
          request.url.includes('#') || request.url.length > 8192) return fail(400);
      decodeURI(request.url);
      if (header(request, 'host') !== origin.host) return fail(421);
      const forwarded = Object.keys(request.headers).filter((name) =>
        name.startsWith('x-forwarded-') || ['forwarded', 'x-real-ip'].includes(name));
      if (trustedProxy) {
        if (peer !== trustedProxy) return fail(403);
        if (forwarded.some((name) => !['x-forwarded-for', 'x-forwarded-proto'].includes(name))) return fail(403);
        if (header(request, 'x-forwarded-proto') !== 'https') return fail(403);
        peer = address(header(request, 'x-forwarded-for'));
        delete request.headers['x-forwarded-for'];
        // Retain only the verified scheme for Astro's canonical Request URL.
      } else {
        if (forwarded.length) return fail(403);
        if (origin.protocol === 'https:' && !('encrypted' in request.socket && request.socket.encrypted)) return fail(403);
      }
    } catch { return fail(400); }

    const url = new URL(request.url!, origin), pathname = url.pathname;
    if (['GET', 'HEAD'].includes(request.method ?? '') &&
        /^\/(?:health|login|workspace|(?:es|en)\/places\/[a-z0-9][a-z0-9-]{0,127})$/.test(pathname)) {
      for (const [name, value] of publicHeaders()) response.setHeader(name, value);
      response.setHeader('Cache-Control', 'no-store');
      response.writeHead(308, { Location: pathname + '/' + url.search }); response.end(); return;
    }
    const hashed = /^\/_astro\/[A-Za-z0-9_.-]+\.(?:js|css|woff2?)$/.test(pathname);
    const type = files.get(pathname) ?? (hashed ? assetTypes[extname(pathname)] : undefined);
    if (type) {
      if (!['GET', 'HEAD'].includes(request.method ?? '')) { response.setHeader('Allow', 'GET, HEAD'); return fail(405); }
      try {
        const base = await realpath(clientDirectory), file = await realpath(resolve(base, '.' + pathname));
        const child = relative(base, file);
        if (!child || child.startsWith('..') || isAbsolute(child)) return fail(404);
        const info = await stat(file);
        if (!info.isFile()) return fail(404);
        for (const [name, value] of publicHeaders()) response.setHeader(name, value);
        const etag = `W/"${info.size.toString(16)}-${info.mtimeMs.toString(16)}"`;
        response.setHeader('Content-Type', type);
        response.setHeader('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate');
        response.setHeader('ETag', etag);
        if (request.headers['if-none-match']?.split(',').some((value) => value.trim() === '*' || value.trim().replace(/^W\//, '') === etag.slice(2))) {
          response.writeHead(304); response.end(); return;
        }
        response.setHeader('Content-Length', info.size);
        if (request.method === 'HEAD') { response.end(); return; }
        await pipeline(createReadStream(file), response);
      } catch {
        if (!response.headersSent) fail(404); else response.destroy();
      }
      return;
    }
    try {
      await handler(request, response, () => fail(404), { transportPeer: peer });
    } catch {
      if (!response.headersSent) fail(503); else response.destroy();
    }
  };
}
