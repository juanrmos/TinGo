import test from 'node:test';
import assert from 'node:assert/strict';
import { accessPage } from '../../../src/server/identity/access-pages.ts';
import { createAuthHttp } from '../../../src/server/auth.ts';
import { IdentityError } from '../../../src/application/identity/contracts.ts';

const token = 'B'.repeat(43), secret = 'A'.repeat(43), origin = 'https://tingo.example';
function fixture(role = 'administrator', restricted = false) {
  const reads = [];
  const auth = createAuthHttp({ origin, secret, identity: {
    async session(value, mode) {
      reads.push({ value, mode });
      if (value !== token) throw new IdentityError('session_required');
      return { accountId: 'account-1', role, restricted };
    }
  }, throttle: {} });
  const request = (path, headers = {}) => new Request(origin + path, { headers });
  return { auth, reads, request };
}

test('anonymous workspace requests redirect before private markup; login remains accessible and uncacheable', async () => {
  const { auth, request, reads } = fixture();
  const workspace = await accessPage(request('/workspace/'), auth, 'workspace', '127.0.0.1');
  assert.equal(workspace.response.status, 303);
  assert.equal(workspace.response.headers.get('Location'), '/login/');
  assert.equal(workspace.response.headers.get('Cache-Control'), 'no-store');
  const login = await accessPage(request('/login/'), auth, 'login', '127.0.0.1');
  assert.equal(login.account, null);
  assert.equal(login.headers.get('Cache-Control'), 'no-store');
  assert.equal(login.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  assert.deepEqual(reads, []);
});

test('each role enters the workspace through a passive server session check; restricted accounts must change password', async () => {
  for (const role of ['administrator', 'operator', 'business_owner']) for (const restricted of [false, true]) {
    const { auth, request, reads } = fixture(role, restricted);
    const headers = { Cookie: '__Host-tingo_session=' + token };
    const workspace = await accessPage(request('/workspace/', headers), auth, 'workspace', '127.0.0.1');
    const login = await accessPage(request('/login/', headers), auth, 'login', '127.0.0.1');
    if (restricted) {
      assert.equal(workspace.response.headers.get('Location'), '/login/');
      assert.equal(login.account.passwordChangeRequired, true);
    } else {
      assert.equal(workspace.account.role, role);
      assert.equal(login.response.headers.get('Location'), '/workspace/');
    }
    assert.ok(reads.every((read) => read.mode === 'passive'));
  }
});

test('page access shares duplicate-cookie, forwarded-peer and cross-site protections, and rejects redirect parameters', async () => {
  const { auth, request } = fixture();
  for (const headers of [
    { Cookie: `__Host-tingo_session=${token}; __Host-tingo_session=${token}` },
    { Cookie: '__Host-tingo_session=' + token, 'X-Forwarded-For': '127.0.0.1' },
    { Cookie: '__Host-tingo_session=' + token, 'Origin': 'https://other.example' },
    { Cookie: '__Host-tingo_session=' + token, 'Sec-Fetch-Site': 'cross-site' }
  ]) {
    const result = await accessPage(request('/workspace/', headers), auth, 'workspace', '127.0.0.1');
    assert.ok([400, 403].includes(result.response.status));
    assert.equal(result.response.headers.get('Cache-Control'), 'no-store');
    assert.equal(result.response.headers.get('Location'), null);
  }
  const query = await accessPage(request('/login/?next=https://other.example'), auth, 'login', '127.0.0.1');
  assert.equal(query.response.status, 400);
  assert.equal(query.response.headers.get('Location'), null);
});

test('revoked sessions cannot render a workspace and service failures stay closed', async () => {
  const { auth, request } = fixture();
  const expired = await accessPage(request('/workspace/', { Cookie: '__Host-tingo_session=' + 'C'.repeat(43) }), auth, 'workspace', '127.0.0.1');
  assert.equal(expired.response.headers.get('Location'), '/login/');
  const unavailable = await accessPage(request('/workspace/'), { async handle() { throw new Error('Private storage detail'); } }, 'workspace', '127.0.0.1');
  assert.equal(unavailable.response.status, 503);
  assert.equal((await unavailable.response.text()).includes('Private storage'), false);
  const disabled = await accessPage(request('/workspace/'), undefined, 'workspace', '127.0.0.1');
  assert.equal(disabled.response.status, 404);
});
