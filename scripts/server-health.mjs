// Process liveness only. Readiness must traverse the checked ingress and database.
import { createConnection } from 'node:net';
const socket = createConnection({ host: '127.0.0.1', port: Number(process.env.PORT ?? '8080') });
socket.setTimeout(2000);
socket.once('connect', () => socket.end());
socket.once('timeout', () => { process.exitCode = 1; socket.destroy(); });
socket.once('error', () => { process.exitCode = 1; });
