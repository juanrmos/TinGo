export type AccountRole = 'administrator' | 'operator' | 'business_owner';

export interface Credential {
  accountId: string;
  passwordHash: string;
  accountVersion: string;
}

export interface Principal {
  accountId: string;
  role: AccountRole;
  accountVersion: string;
  restricted: boolean;
  reauthenticatedAt: string;
  expiresAt: string;
}

// Implemented by infrastructure. Neither SQL rows nor the driver reach callers.
export interface IdentityStore {
  loginCredential(email: string): Promise<Credential | null>;
  sessionCredential(digest: string): Promise<Credential | null>;
  openSession(credential: Credential, digest: string, previousDigest: string | null): Promise<Principal | null>;
  sessionPrincipal(digest: string, touch: boolean): Promise<Principal | null>;
  revokeSession(digest: string): Promise<void>;
  reauthenticate(digest: string, credential: Credential): Promise<Principal | null>;
  changePassword(digest: string, credential: Credential, hash: string, newDigest: string, auditId: string): Promise<Principal | null>;
  bootstrap(accountId: string, email: string, hash: string, auditId: string): Promise<void>;
}

export interface IdentitySecurity {
  hashPassword(password: string): Promise<string>;
  verifyPassword(password: string, hash: string): Promise<boolean>;
  generateTemporaryPassword(): string;
  createSessionToken(): { token: string; digest: string };
  sessionDigest(token: string): string | null;
  randomId(): string;
}

export interface AuthThrottle {
  canonicalEmail(email: string): Promise<string>;
  begin(accountKey: string, ipKey: string): Promise<{ id: string | null; retryAfter: number }>;
  finish(id: string, succeeded: boolean): Promise<void>;
}

export class IdentityError extends Error {
  readonly code: 'invalid_input' | 'invalid_credentials' | 'session_required' | 'password_change_required' | 'reauthentication_required' | 'forbidden' | 'not_found' | 'conflict' | 'last_administrator' | 'assignment_conflict' | 'email_in_use';

  constructor(code: IdentityError['code']) {
    super(code);
    this.name = 'IdentityError';
    this.code = code;
  }
}
