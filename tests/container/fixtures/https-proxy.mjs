// Owned test fixture only. The production proxy remains environment-specific.
import { createServer } from 'node:https';
import { request } from 'node:http';
import { readFileSync } from 'node:fs';

const server = createServer({ cert: readFileSync('/run/tingo-test/cert.pem'), key: readFileSync('/run/tingo-test/key.pem') }, (req, res) => {
  const headers = { ...req.headers };
  for (const name of Object.keys(headers)) if (name.startsWith('x-forwarded-') || ['forwarded', 'x-real-ip'].includes(name)) delete headers[name];
  headers['x-forwarded-for'] = req.socket.remoteAddress;
  headers['x-forwarded-proto'] = 'https';
  const upstream = request({ hostname: '127.0.0.1', port: 8080, path: req.url, method: req.method, headers }, (response) => {
    res.writeHead(response.statusCode, response.headers); response.pipe(res);
  });
  upstream.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
  req.pipe(upstream);
});
server.listen(8443, '0.0.0.0', () => console.log('TLS fixture ready'));
