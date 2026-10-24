import { IdentityError, type IdentitySecurity, type IdentityStore, type Principal } from './contracts.ts';
import { isAcceptablePassword } from '../../domain/identity/identity.ts';

const emailIdentity = (email: string): string => {
  if (typeof email !== 'string' || email !== email.trim() || email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)) throw new IdentityError('invalid_input');
  // Case comparison belongs to PostgreSQL's unique lower(email) identity rule.
  // Preserve dots, plus tags and the original address.
  return email;
};

// No Astro, HTTP, SQL or cryptographic implementation dependency.
export function createIdentityService(store: IdentityStore, security: IdentitySecurity) {
  let dummyHash: Promise<string> | undefined;
  const verify = async (password: string, hash?: string): Promise<boolean> => {
    if (hash !== undefined) return security.verifyPassword(password, hash);
    dummyHash ??= security.hashPassword('TinGO dummy verification only').catch((error) => {
      dummyHash = undefined;
      throw error;
    });
    return security.verifyPassword(password, await dummyHash);
  };
  const digest = (token: string) => security.sessionDigest(token);
  const sessionResult = (principal: Principal | null, token: string) => {
    if (!principal) throw new IdentityError('invalid_credentials');
    return { principal, token };
  };

  return {
    async bootstrapAdministrator(email: string) {
      const address = emailIdentity(email);
      const temporaryPassword = security.generateTemporaryPassword();
      const hash = await security.hashPassword(temporaryPassword);
      const accountId = security.randomId();
      await store.bootstrap(accountId, address, hash, security.randomId());
      // Offline caller shows the generated secret once. Never log this result.
      return { accountId, temporaryPassword };
    },

    async login(email: string, password: string, previousToken?: string) {
      let address: string;
      try { address = emailIdentity(email); }
      catch { await verify(password); throw new IdentityError('invalid_credentials'); }
      const credential = await store.loginCredential(address);
      const matches = await verify(password, credential?.passwordHash);
      if (!credential || !matches) throw new IdentityError('invalid_credentials');
      const session = security.createSessionToken();
      return sessionResult(await store.openSession(credential, session.digest,
        previousToken ? digest(previousToken) : null), session.token);
    },

    async session(token: string, activity: 'passive' | 'interaction' = 'passive') {
      const value = digest(token);
      if (!value) throw new IdentityError('session_required');
      const principal = await store.sessionPrincipal(value, activity === 'interaction');
      if (!principal) throw new IdentityError('session_required');
      return principal;
    },

    async logout(token: string) {
      const value = digest(token);
      if (value) await store.revokeSession(value);
    },

    async reauthenticate(token: string, password: string) {
      const value = digest(token);
      const credential = value ? await store.sessionCredential(value) : null;
      const matches = await verify(password, credential?.passwordHash);
      if (!value || !credential || !matches) throw new IdentityError('invalid_credentials');
      const principal = await store.reauthenticate(value, credential);
      if (!principal) throw new IdentityError('invalid_credentials');
      return principal;
    },

    async changeOwnPassword(token: string, currentPassword: string, newPassword: string) {
      const value = digest(token);
      const credential = value ? await store.sessionCredential(value) : null;
      const matches = await verify(currentPassword, credential?.passwordHash);
      if (!value || !credential || !matches) throw new IdentityError('invalid_credentials');
      if (!isAcceptablePassword(newPassword) || currentPassword === newPassword) throw new IdentityError('invalid_input');
      const hash = await security.hashPassword(newPassword);
      const session = security.createSessionToken();
      return sessionResult(await store.changePassword(value, credential, hash, session.digest, security.randomId()), session.token);
    },
  };
}

// Call only with a freshly resolved server principal. Mutating database entry
// points must repeat role/session checks inside their own locked transaction.
export function requireIdentityCapability(principal: Principal, capability: 'catalog' | 'accounts' | 'owner_pages' | 'owner_reports' | 'approval' | 'ownership_transfer' | 'dashboard' | 'removals', now: number) {
  if (!Number.isFinite(now) || !Number.isFinite(Date.parse(principal.expiresAt)) || Date.parse(principal.expiresAt) <= now) {
    throw new IdentityError('session_required');
  }
  if (principal.restricted) throw new IdentityError('password_change_required');
  const allowed = capability === 'catalog' ? ['administrator', 'operator'] :
    capability === 'owner_pages' ? ['administrator', 'business_owner'] : capability === 'owner_reports' ? ['business_owner'] : ['administrator'];
  if (!allowed.includes(principal.role)) throw new IdentityError('forbidden');
  if (['accounts', 'approval', 'ownership_transfer'].includes(capability)) {
    const age = now - Date.parse(principal.reauthenticatedAt);
    if (!Number.isFinite(age) || age < 0 || age >= 15 * 60_000) throw new IdentityError('reauthentication_required');
  }
}
