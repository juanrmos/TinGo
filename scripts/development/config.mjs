import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

export const POSTGRES_IMAGE = 'postgres@sha256:83148c0bc09eac4d598b70a61e1404d0212b76c95c504bfd6c81a4c59ec91792';
export const DATABASE = 'tingo_development';
export const ADMIN_EMAIL = 'admin@example.invalid';
export function developmentOptions(args) {
  const options = { mode: 'managed', instance: 'default', port: 4321, host: '127.0.0.1' };
  for (let index = 0; index < args.length; index++) {
    const argument = args[index];
    if (['--public', '--configured', '--stop'].includes(argument)) {
      if (options.mode !== 'managed') throw new Error('Choose only one development mode.');
      options.mode = argument.slice(2);
    } else if (['--port', '--host', '--instance'].includes(argument) && args[index + 1]) {
      options[argument.slice(2)] = args[++index];
    } else throw new Error('Supported options: --public, --configured, --stop, --port NUMBER, --host 127.0.0.1, --instance NAME.');
  }
  if (!['127.0.0.1', 'localhost'].includes(options.host)) throw new Error('Local development must bind to loopback. Use the deployment runbook for hosting.');
  if (!/^\d+$/.test(String(options.port)) || Number(options.port) < 1 || Number(options.port) > 65535) throw new Error('Choose a valid development port.');
  if (!/^[a-z][a-z0-9-]{0,31}$/.test(options.instance)) throw new Error('Choose a lowercase development instance name, at most 32 characters.');
  options.port = Number(options.port);
  return options;
}
export function resourceNames(root, instance) {
  const normalized = process.platform === 'win32' ? resolve(root).toLowerCase() : resolve(root);
  const workspace = createHash('sha256').update(normalized).digest('hex').slice(0, 12);
  const name = `tingo-dev-${workspace}-${instance}`;
  return { workspace, container: name, volume: name + '-data' };
}
export function createDevelopmentState() {
  const secret = () => randomBytes(32).toString('base64url');
  return { format: 1, instanceId: randomUUID(), postgresPassword: secret(), migrationPassword: secret(), runtimePassword: secret(), authSecret: secret() };
}
export function validateDevelopmentState(state) {
  if (!state || state.format !== 1 || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(state.instanceId ?? '') ||
    ['postgresPassword', 'migrationPassword', 'runtimePassword', 'authSecret'].some((key) =>
      typeof state[key] !== 'string' || !/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(state[key]))) {
    throw new Error('Local development state is invalid. Restore its private state file; it will not be reset automatically.');
  }
  return state;
}
export function assertOwnedResource(resource, names, state) {
  const labels = resource.Config?.Labels ?? resource.Labels;
  if (labels?.['dev.tingo.purpose'] !== 'local-development' || labels?.['dev.tingo.workspace'] !== names.workspace ||
      labels?.['dev.tingo.instance'] !== state.instanceId) {
    throw new Error('An existing Docker resource does not belong to this development instance. Refusing to adopt or change it.');
  }
}
export function databaseUrl(user, password, port) {
  const url = new URL(`postgresql://127.0.0.1:${port}/${DATABASE}`);
  url.username = user; url.password = password;
  return url.href;
}
