export function tilesEnabledForHost(hosts: readonly string[], hostname: string,
  development: boolean, disabled: boolean): boolean {
  if (disabled) return false;
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  return hosts.includes(hostname) || (development && loopback);
}
