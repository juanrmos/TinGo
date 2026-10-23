import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthClient, AuthClientError } from '../../../src/infrastructure/http/auth-client.ts';

const account = { id: 'synthetic-id', role: 'operator', passwordChangeRequired: true };
const json = (value, status = 200) => new Response(JSON.stringify(value), { status });

test('browser login bootstraps CSRF and confirms the persisted session without exposing extra account fields', async () => {
  const calls = [];
  const client = createAuthClient(async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/csrf/')) return json({ csrfToken: 'fresh-token' });
    return json({ account: { ...account, passwordHash: 'must not escape' } });
  });
  assert.deepEqual(await client.login('person@example.invalid', ' exact password '), account);
  assert.deepEqual(calls.map(({ url }) => url), ['/api/v1/auth/csrf/', '/api/v1/auth/login/', '/api/v1/auth/session/']);
  assert.deepEqual(JSON.parse(calls[1].options.body), { email: 'person@example.invalid', password: ' exact password ' });
  assert.equal(calls[1].options.headers['X-CSRF-Token'], 'fresh-token');
  for (const { options } of calls) {
    assert.equal(options.credentials, 'same-origin');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal);
  }
});

test('rejected cookies cannot appear to establish a session after login', async () => {
  const client = createAuthClient(async (url) => url.endsWith('/csrf/') ? json({ csrfToken: 'token' }) :
    url.endsWith('/session/') ? json({ error: { code: 'session_required' } }, 401) : json({ account }));
  await assert.rejects(client.login('person@example.invalid', 'password'), { code: 'session_not_saved' });
});

test('mutations fetch new CSRF and never replay a failed credential request', async () => {
  let bootstrap = 0, submissions = 0;
  const client = createAuthClient(async (url) => {
    if (url.endsWith('/csrf/')) return json({ csrfToken: `token-${++bootstrap}` });
    submissions++;
    return json({ error: { code: 'csrf_failed' } }, 403);
  });
  await assert.rejects(client.changePassword('old', 'new'), { code: 'csrf_failed' });
  assert.equal(submissions, 1);
  await assert.rejects(client.logout(), { code: 'csrf_failed' });
  assert.equal(bootstrap, 2);
});

test('a previous account session cannot confirm a different login response', async () => {
  const client = createAuthClient(async (url) => url.endsWith('/csrf/') ? json({ csrfToken: 'token' }) :
    json({ account: url.endsWith('/session/') ? { ...account, id: 'previous-account' } : account }));
  await assert.rejects(client.login('person@example.invalid', 'password'), { code: 'session_not_saved' });
});

test('malformed accounts and transport failures fail closed with safe messages', async () => {
  for (const invalid of [null, {}, { ...account, role: 'root' }, { ...account, passwordChangeRequired: 'false' }]) {
    const client = createAuthClient(async () => json({ account: invalid }));
    await assert.rejects(client.session(), { code: 'temporarily_unavailable' });
  }
  const client = createAuthClient(async () => { throw new Error('private connection detail'); });
  await assert.rejects(client.session(), (error) => error instanceof AuthClientError && !error.message.includes('private'));
});

test('logout handles an empty 204 response and submits an empty JSON object', async () => {
  const client = createAuthClient(async (url, options) => {
    if (url.endsWith('/csrf/')) return json({ csrfToken: 'token' });
    assert.equal(options.body, '{}');
    return new Response(null, { status: 204 });
  });
  await client.logout();
});
