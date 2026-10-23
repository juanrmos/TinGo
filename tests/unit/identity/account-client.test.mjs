import test from 'node:test';
import assert from 'node:assert/strict';
import { createAccountClient } from '../../../src/infrastructure/http/account-client.ts';

const id = '11111111-1111-4111-8111-111111111111';
const account = { id, email: 'synthetic@example.invalid', role: 'operator', status: 'active', version: '7',
  passwordChangeRequired: true, temporaryPasswordExpiresAt: '2030-01-01T00:00:00Z' };
const json = (value, status = 200) => new Response(JSON.stringify(value), { status });

test('account client preserves exact optimistic versions with CSRF for PATCH and reset', async () => {
  const calls = [];
  const client = createAccountClient(async (url, options) => {
    calls.push([url, options]);
    if (url.endsWith('/csrf/')) return json({ csrfToken: 'fresh-token' });
    return json({ account, temporaryPassword: 'Synthetic temporary password', privateHash: 'must not escape' });
  });
  assert.deepEqual(await client.changeAccess(account, 'business_owner', 'disabled'), account);
  const mutation = calls.find(([, options]) => options.method === 'PATCH');
  assert.equal(mutation[0], `/api/v1/admin/accounts/${id}/`);
  assert.deepEqual(JSON.parse(mutation[1].body), { version: '7', role: 'business_owner', status: 'disabled' });
  assert.equal(mutation[1].headers['X-CSRF-Token'], 'fresh-token');
  const reset = await client.reset(account);
  assert.equal(reset.temporaryPassword, 'Synthetic temporary password');
  assert.equal(JSON.parse(calls.at(-1)[1].body).version, '7');
  assert.equal('privateHash' in reset.account, false);
});

test('account transport refuses unsafe paths and malformed account/credential projections', async () => {
  let sent = 0;
  const client = createAccountClient(async () => { sent++; return json({ account }); });
  await assert.rejects(client.account('../auth/session'), { code: 'invalid_input' });
  assert.equal(sent, 0);
  for (const invalid of [null, { ...account, version: '0' }, { ...account, role: 'root' }]) {
    await assert.rejects(createAccountClient(async () => json({ account: invalid })).account(id), { code: 'temporarily_unavailable' });
  }
  const missingCredential = createAccountClient(async (url) => url.endsWith('/csrf/') ? json({ csrfToken: 'token' }) : json({ account }));
  await assert.rejects(missingCredential.create(account.email, 'operator'), { code: 'temporarily_unavailable' });
});

test('account conflict never replays a secret-producing reset', async () => {
  let writes = 0;
  const client = createAccountClient(async (url) => {
    if (url.endsWith('/csrf/')) return json({ csrfToken: 'token' });
    writes++;
    return json({ error: { code: 'conflict' } }, 409);
  });
  await assert.rejects(client.reset(account), { code: 'conflict' });
  assert.equal(writes, 1);
});
