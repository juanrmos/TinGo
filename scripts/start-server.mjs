import { createServer as httpServer } from 'node:http';
import { createServer as httpsServer } from 'node:https';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createNodeTransport, nodeTransportConfig } from '../src/server/node-transport.ts';
import { serverConfig } from '../src/config/server.ts';
import { resolveRuntimeFiles } from './runtime-files.mjs';
import { verifyRuntimeStorage } from '../src/infrastructure/removal/runtime-storage.ts';

async function start() {
  // Disable adapter autostart until transport and build mode have been checked.
  const config = nodeTransportConfig(process.env);
  try {
    const environment = resolveRuntimeFiles(process.env);
    await verifyRuntimeStorage(serverConfig(environment));
    Object.assign(process.env, environment);
  }
  catch { console.error('Invalid connected runtime configuration'); process.exitCode = 1; return; }
  process.env.ASTRO_NODE_AUTOSTART = 'disabled';
  process.env.HOST??='127.0.0.1';
  process.env.PORT??='4322';
  const entry = await import('../.cache/connected-dist/server/entry.mjs');
  if (entry.options.mode !== config.mode) throw new Error('Build and runtime Node modes must match');
  if (config.mode === 'standalone') entry.startServer();
  else {
    const metadata = JSON.parse(readFileSync(new URL('../.cache/connected-dist/node-transport.json', import.meta.url), 'utf8'));
    if (metadata.origin !== config.origin) throw new Error('Build and runtime transport origins must match');
    const listener = createNodeTransport(entry.handler,
      fileURLToPath(new URL('../.cache/connected-dist/client/', import.meta.url)), config);
    const options = { maxHeaderSize: 16384, requestTimeout: 20000, headersTimeout: 10000, keepAliveTimeout: 5000 };
    const server = process.env.SERVER_CERT_PATH
      ? httpsServer({ ...options, cert: readFileSync(process.env.SERVER_CERT_PATH), key: readFileSync(process.env.SERVER_KEY_PATH) }, listener)
      : httpServer(options, listener);
    server.listen(Number(process.env.PORT), process.env.HOST, () => {
      console.log(`TinGO transport listening on port ${server.address().port}`);
    });
    const stop = () => { server.close(); server.closeIdleConnections(); };
    process.once('SIGTERM', stop);
    process.once('SIGINT', stop);
  }
}
await start();
