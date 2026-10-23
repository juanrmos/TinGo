import { defineConfig } from 'astro/config';
import { fileURLToPath } from 'node:url';
import node from '@astrojs/node';

const project = new URL('../../../../', import.meta.url);
export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  trailingSlash: 'always',
  cacheDir: fileURLToPath(new URL('.cache/access-ui/astro/', project)),
  devToolbar: { enabled: false },
  vite: {
    cacheDir: fileURLToPath(new URL('.cache/access-ui/vite/', project)),
    define: { 'import.meta.env.TINGO_CONNECTED': 'false' },
    resolve: { alias: { '@app': fileURLToPath(new URL('src/', project)) } },
    server: { fs: { allow: [fileURLToPath(project)] } }
  },
  server: { host: '127.0.0.1' }
});
