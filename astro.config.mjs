import { defineConfig } from 'astro/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  output: 'static',
  site: process.env.PUBLIC_SITE_URL || undefined,
  trailingSlash: 'always',
  prefetch: false,
  devToolbar: { enabled: false },
  integrations: [{
    name: 'command-scoped-cache',
    hooks: {
      'astro:config:setup': ({ command, updateConfig }) => {
        // Build's internal Vite server must not invalidate a running dev server.
        updateConfig({
          cacheDir: new URL(`./.cache/astro/${command}/`, import.meta.url),
          vite: { cacheDir: fileURLToPath(new URL(`./.cache/vite/${command}/`, import.meta.url)) }
        });
      }
    }
  }],
  server: { host: '127.0.0.1', port: 4321 }
});
