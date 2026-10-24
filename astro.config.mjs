import { defineConfig } from 'astro/config';
import { fileURLToPath } from 'node:url';
import { preparePublicAssets } from './scripts/public-assets.mjs';
import node from '@astrojs/node';
import { resolve } from 'node:path';
import { existsSync, realpathSync } from 'node:fs';

const connected = process.env.TINGO_BUILD_TARGET === 'server';
const privateMedia = process.env.TINGO_MEDIA_ROOT ? resolve(process.env.TINGO_MEDIA_ROOT) : undefined;
const privateMediaPaths = privateMedia ? [privateMedia, ...(existsSync(privateMedia) ? [realpathSync(privateMedia)] : [])] : [];

export default defineConfig({
  output: connected ? 'server' : 'static',
  ...(connected ? { adapter: node({ mode: 'standalone' }), outDir: './.cache/connected-dist/' } : {}),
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
  devToolbar: { enabled: false },
  integrations: [{
    name: 'command-scoped-cache',
    hooks: {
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
