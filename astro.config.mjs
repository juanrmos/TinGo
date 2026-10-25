import { defineConfig } from 'astro/config';
import { fileURLToPath } from 'node:url';
import { preparePublicAssets } from './scripts/public-assets.mjs';
import node from '@astrojs/node';
import { resolve } from 'node:path';
import { existsSync, realpathSync } from 'node:fs';
import { rm, writeFile } from 'node:fs/promises';

const connected = process.env.TINGO_BUILD_TARGET === 'server';
const nodeMode = process.env.TINGO_NODE_MODE ?? 'standalone';
if (!['standalone', 'middleware'].includes(nodeMode)) throw new Error('Invalid Node mode');
const transportOrigin = (() => {
  if (!connected || nodeMode !== 'middleware') return undefined;
  try {
    const origin = new URL(process.env.PUBLIC_SITE_URL ?? '');
    if (origin.origin !== process.env.PUBLIC_SITE_URL || origin.username || origin.password || origin.protocol !== 'https:' || origin.hostname.startsWith('[')) throw new Error();
    return origin;
  } catch { throw new Error('Middleware builds require a canonical HTTPS PUBLIC_SITE_URL'); }
})();
const privateMedia = process.env.TINGO_MEDIA_ROOT ? resolve(process.env.TINGO_MEDIA_ROOT) : undefined;
const privateMediaPaths = privateMedia ? [privateMedia, ...(existsSync(privateMedia) ? [realpathSync(privateMedia)] : [])] : [];

export default defineConfig({
  output: connected ? 'server' : 'static',
  ...(connected ? { adapter: node({ mode: nodeMode }), outDir: './.cache/connected-dist/' } : {}),
  ...(connected ? { image: { service: { entrypoint: 'astro/assets/services/noop' } } } : {}),
  vite: {
    server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.cache/local-development/**',
      '**/.cache/content-workspace-integration/**', ...privateMediaPaths.map((path) => path.replaceAll('\\', '/') + '/**')] } },
    define: { 'import.meta.env.TINGO_CONNECTED': JSON.stringify(connected) }, ssr: { external: ['pg'] },
    ...(connected ? { resolve: { alias: [{ find: /^.*\/data\/place-visitor-info(?:\.ts)?$/, replacement: fileURLToPath(new URL('./src/server/empty-visitor-info.ts', import.meta.url)).replaceAll('\\','/') }] } } : {})
  },
  site: process.env.PUBLIC_SITE_URL || undefined,
  trailingSlash: 'always',
  prefetch: false,
  ...(transportOrigin ? { security: { allowedDomains: [{ protocol: 'https', hostname: transportOrigin.hostname, port: transportOrigin.port }] } } : {}),
  devToolbar: { enabled: false },
  integrations: [{
    name: 'command-scoped-cache',
    hooks: {
      'astro:build:done': async () => {
        const metadata = new URL('./.cache/connected-dist/node-transport.json', import.meta.url);
        if (transportOrigin) await writeFile(metadata, JSON.stringify({ origin: transportOrigin.origin }) + '\n');
        else if (connected) await rm(metadata, { force: true });
      },
      'astro:config:setup': async ({ command, updateConfig, injectRoute }) => {
        if (connected) {
          injectRoute({ pattern: '/login', entrypoint: './src/server/routes/login.astro', prerender: false });
          injectRoute({ pattern: '/workspace', entrypoint: './src/server/routes/workspace.astro', prerender: false });
          injectRoute({ pattern: '/api/v1/[...path]', entrypoint: './src/server/routes/api.ts', prerender: false });
          injectRoute({ pattern: '/health', entrypoint: './src/server/routes/health.ts', prerender: false });
          injectRoute({ pattern: '/media/[id]', entrypoint: './src/server/routes/media.ts', prerender: false });
        }
        // Build's internal Vite server must not invalidate a running dev server.
        updateConfig({
          ...(command === 'build' || connected ? { publicDir: await preparePublicAssets(!connected) } : {}),
          cacheDir: new URL(`./.cache/astro/${connected ? 'server-' : ''}${command}/`, import.meta.url),
          vite: { cacheDir: fileURLToPath(new URL(`./.cache/vite/${connected ? 'server-' : ''}${command}/`, import.meta.url)) }
        });
      }
    }
  }],
  server: { host: '127.0.0.1', port: 4321 }
});
