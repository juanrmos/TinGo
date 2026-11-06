import { randomBytes } from 'node:crypto';
import { createAuthHttp } from '@app/server/auth';
import { IdentityError } from '@app/application/identity/contracts';
import { createAccountService } from '@app/application/identity/account-service';
import { requireIdentityCapability } from '@app/application/identity/identity-service';
import { identitySecurity } from '@app/infrastructure/security/identity-security.mjs';
import { ownershipFixture } from '../../../../ownership-store';
export const prerender = false;

// Synthetic stores only. This route is outside the application source tree.
const sessions = new Map();
const managed = new Map();
let password = 'Temporary access password';
const principal = (email: string, restricted: boolean) => ({
  accountId: email.startsWith('owner') ? '33333333-3333-4333-8333-333333333333' : email.startsWith('operator')
    ? '22222222-2222-4222-8222-222222222222' : email.startsWith('temporary')
    ? '44444444-4444-4444-8444-444444444444' : '11111111-1111-4111-8111-111111111111',
  role: email.startsWith('owner') ? 'business_owner' : email.startsWith('operator') ? 'operator' : 'administrator',
  accountVersion: '1', restricted, reauthenticatedAt: new Date().toISOString(), expiresAt: '2030-01-01T00:00:00Z'
});
function session(token: string) {
  const found = sessions.get(token);
  if (!found) throw new IdentityError('session_required');
  return found;
}
function issue(value: ReturnType<typeof principal>) {
  const token = randomBytes(32).toString('base64url');
  sessions.set(token, value);
  return { principal: value, token };
}
const identity = {
  async login(email: string, supplied: string) {
    const found = [...managed.values()].find((row) => row.email === email);
    if (found) {
      if (found.status !== 'active' || !await identitySecurity.verifyPassword(supplied, found.hash)) throw new IdentityError('invalid_credentials');
      return issue({ ...principal(email, found.passwordChangeRequired), accountId: found.accountId, role: found.role });
    }
    if (!['admin', 'operator', 'owner', 'temporary'].some((name) => email === name + '@example.invalid') || supplied !== password) throw new IdentityError('invalid_credentials');
    return issue(principal(email, email.startsWith('temporary')));
  },
  async session(token: string) { return session(token); },
  async logout(token: string) { sessions.delete(token); },
  async changeOwnPassword(token: string, current: string, next: string) {
    const value = session(token);
    if (current !== password) throw new IdentityError('invalid_credentials');
    if (next === current) throw new IdentityError('invalid_input');
    password = next;
    sessions.clear();
    return issue({ ...value, restricted: false });
  },
  async reauthenticate(token: string, supplied: string) {
    const value = session(token);
    const row = managed.get(value.accountId);
    if (row ? !await identitySecurity.verifyPassword(supplied, row.hash) : supplied !== password) throw new IdentityError('invalid_credentials');
    value.reauthenticatedAt = new Date().toISOString();
    return value;
  }
};
function context(digest: string) {
  const token = [...sessions.keys()].find((value) => identitySecurity.sessionDigest(value) === digest);
  if (!token) throw new IdentityError('session_required');
  return session(token);
}
function guard(digest: string) { requireIdentityCapability(context(digest), 'accounts', Date.now()); }
function target(id: string, version?: string) {
  const found = managed.get(id);
  if (!found) throw new IdentityError('not_found');
  if (version !== undefined && found.version !== version) throw new IdentityError('conflict');
  return found;
}
function revoke(id: string) {
  for (const [token, value] of sessions) if (value.accountId === id) sessions.delete(token);
}
const accounts = createAccountService({
  // A single page ordered by email; the PostgreSQL harness owns pagination and keyset behavior.
  async list(digest, query) {
    guard(digest);
    const items = [...managed.values()]
      .filter((row) => row.email.toLowerCase().includes(query.q.toLowerCase()) && (!query.role || row.role === query.role) && (!query.status || row.status === query.status))
      .sort((left, right) => left.email.localeCompare(right.email))
      .slice(0, 25);
    return { items, nextAfter: null };
  },
  async account(digest, id) { guard(digest); return target(id); },
  async create(digest, id, email, role, hash) {
    guard(digest);
    if ([...managed.values()].some((row) => row.email.toLowerCase() === email.toLowerCase())) throw new IdentityError('email_in_use');
    const row = { accountId: id, email, role, hash, status: 'active', version: '1', passwordChangeRequired: true,
      temporaryPasswordExpiresAt: new Date(Date.now() + 86400000).toISOString() };
    managed.set(id, row); return row;
  },
  async resetPassword(digest, id, version, hash) {
    guard(digest); const row = target(id, version);
    Object.assign(row, { hash, version: String(BigInt(row.version) + 1n), passwordChangeRequired: true,
      temporaryPasswordExpiresAt: new Date(Date.now() + 86400000).toISOString() });
    revoke(id); return row;
  },
  async changeAccess(digest, id, version, role, status) {
    guard(digest); const row = target(id, version);
    Object.assign(row, { role, status, version: String(BigInt(row.version) + 1n) });
    revoke(id); return row;
  }
}, identitySecurity);
const ownership = ownershipFixture(context, (id) => id === '33333333-3333-4333-8333-333333333333' ||
  (managed.get(id)?.role === 'business_owner' && managed.get(id)?.status === 'active'));
const throttle = { async canonicalEmail(email: string) { return email.toLowerCase(); }, async begin() { return { id: 'synthetic-attempt', retryAfter: 0 }; }, async finish() {} };
let handler: ReturnType<typeof createAuthHttp>;
export function fixtureAuth(request: Request) {
  return handler ??= createAuthHttp({ origin: new URL(request.url).origin, secret: 'A'.repeat(43), identity, throttle, accounts, ownership: ownership.service });
}
export const ALL = async ({ request, params }) => {
  if (params.path === 'test/reset' && request.method === 'POST') {
    sessions.clear(); managed.clear(); ownership.reset(); password = 'Temporary access password';
    return new Response(null, { status: 204 });
  }
  if (params.path === 'test/expire' && request.method === 'POST') {
    sessions.clear(); return new Response(null, { status: 204 });
  }
  if (params.path === 'test/conflict' && request.method === 'POST') {
    for (const row of managed.values()) row.version = String(BigInt(row.version) + 1n);
    ownership.conflict();
    return new Response(null, { status: 204 });
  }
  if (params.path === 'test/stale' && request.method === 'POST') {
    for (const row of sessions.values()) row.reauthenticatedAt = '2020-01-01T00:00:00Z';
    return new Response(null, { status: 204 });
  }
  return fixtureAuth(request).handle(request, params.path?.replace(/\/$/, '') ?? '', '127.0.0.1');
};
