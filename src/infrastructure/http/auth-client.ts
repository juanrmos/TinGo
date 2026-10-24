export interface PublicAccount {
  id: string;
  role: 'administrator' | 'operator' | 'business_owner';
  passwordChangeRequired: boolean;
}

export class AuthClientError extends Error {
  readonly code: string;
  constructor(code: string) { super(code); this.code = code; }
}

function account(value: unknown): PublicAccount {
  const item = value as Partial<PublicAccount> | null;
  if (!item || typeof item.id !== 'string' || !item.id ||
      !['administrator', 'operator', 'business_owner'].includes(item.role ?? '') ||
      typeof item.passwordChangeRequired !== 'boolean') throw new AuthClientError('temporarily_unavailable');
  return { id: item.id, role: item.role!, passwordChangeRequired: item.passwordChangeRequired };
}

export function createPrivateClient(send: typeof fetch = fetch) {
  async function request(operation: string, body?: Record<string, unknown>, csrf?: string, method = body ? 'POST' : 'GET') {
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 10000);
    try {
      const query = operation.indexOf('?');
      const target = query < 0 ? `/api/v1/${operation}/` : `/api/v1/${operation.slice(0, query)}/?${operation.slice(query + 1)}`;
      const response = await send(target, {
        method, credentials: 'same-origin', cache: 'no-store',
        redirect: 'error', signal: controller.signal,
        headers: body ? { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf! } : {},
        ...(body ? { body: JSON.stringify(body) } : {})
      });
      if (response.status === 204) return undefined;
      const data = await response.json() as { account?: unknown; request?: unknown; business?: unknown; items?: unknown; nextAfter?: unknown; csrfToken?: unknown; error?: { code?: unknown } } | null;
      if (!response.ok) throw new AuthClientError(typeof data?.error?.code === 'string' ? data.error.code : 'temporarily_unavailable');
      return data;
    } catch (error) {
      if (error instanceof AuthClientError) throw error;
      throw new AuthClientError('temporarily_unavailable');
    } finally { clearTimeout(deadline); }
  }
  async function mutate(operation: string, body: Record<string, unknown>, method: 'POST' | 'PATCH' | 'PUT' = 'POST') {
    const bootstrap = await request('auth/csrf');
    if (typeof bootstrap?.csrfToken !== 'string' || !bootstrap.csrfToken) throw new AuthClientError('temporarily_unavailable');
    return request(operation, body, bootstrap.csrfToken, method);
  }
  return { request: (path: string) => request(path), mutate };
}

export function createAuthClient(send: typeof fetch = fetch) {
  const { request, mutate } = createPrivateClient(send);
  async function session() { return account((await request('auth/session'))?.account); }
  async function rotate(operation: string, body: Record<string, string>) {
    const expected = account((await mutate('auth/' + operation, body))?.account);
    // A successful response alone does not prove the browser accepted Secure cookies.
    try {
      const saved = await session();
      if (saved.id !== expected.id || saved.role !== expected.role || saved.passwordChangeRequired !== expected.passwordChangeRequired) throw new AuthClientError('session_not_saved');
      return saved;
    }
    catch (error) {
      if (error instanceof AuthClientError && error.code === 'session_required') throw new AuthClientError('session_not_saved');
      throw error;
    }
  }
  return {
    session,
    login: (email: string, password: string) => rotate('login', { email, password }),
    changePassword: (currentPassword: string, newPassword: string) => rotate('password', { currentPassword, newPassword }),
    async reauthenticate(password: string) { await mutate('auth/reauthenticate', { password }); },
    async logout() { await mutate('auth/logout', {}); }
  };
}
