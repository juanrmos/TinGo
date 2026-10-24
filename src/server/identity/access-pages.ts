import type { createAuthHttp } from '../auth.ts';
import type { AccountRole } from '../../application/identity/contracts.ts';
import { publicHeaders } from '../http.ts';

export interface PageAccount { id: string; role: AccountRole; passwordChangeRequired: boolean }
type PageAccess = { account: PageAccount | null; headers: Headers; response?: never } | { response: Response; account?: never; headers?: never };

// Reuse the exact cookie/origin/session boundary used by the private API. There
// is no client-supplied role, decoded browser token or separate session parser.
export async function accessPage(request: Request, auth: Pick<ReturnType<typeof createAuthHttp>, 'handle'> | undefined,
  page: 'login' | 'workspace', peer: string): Promise<PageAccess> {
  const headers = publicHeaders();
  headers.set('Content-Security-Policy', headers.get('Content-Security-Policy')!.replace("img-src 'self' data:", "img-src 'self' data: blob:"));
  headers.set('Cache-Control', 'no-store');
  headers.set('Pragma', 'no-cache');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  const fail = (status: number) => ({ response: new Response(status === 503 ? 'Account access is temporarily unavailable. Try again.' : 'Access unavailable.', { status, headers }) });
  const redirect = (path: string) => {
    const output = new Headers(headers); output.set('Location', path);
    return { response: new Response(null, { status: 303, headers: output }) };
  };
  if (!auth) return fail(404);
  if (!['GET', 'HEAD'].includes(request.method)) { headers.set('Allow', 'GET, HEAD'); return fail(405); }
  // Fixed destinations only: query parameters can never control a redirect.
  if (new URL(request.url).search) return fail(400);
  try {
    const sessionRequest = new Request(request.url, { method: 'GET', headers: request.headers });
    const result = await auth.handle(sessionRequest, 'auth/session', peer);
    if (result.status === 401) return page === 'workspace' ? redirect('/login/') : { account: null, headers };
    if (!result.ok) return fail([400, 403].includes(result.status) ? result.status : 503);
    const { account } = await result.json() as { account: PageAccount };
    if (!account || typeof account.id !== 'string' || !['administrator', 'operator', 'business_owner'].includes(account.role) || typeof account.passwordChangeRequired !== 'boolean') return fail(503);
    if (page === 'workspace' && account.passwordChangeRequired) return redirect('/login/');
    if (page === 'login' && !account.passwordChangeRequired) return redirect('/workspace/');
    return { account, headers };
  } catch { return fail(503); }
}
