import { createRuntimeDatabase } from '../infrastructure/postgres/runtime-database.ts';
import { createPublicStore } from '../infrastructure/postgres/public-store.ts';
import { serverConfig } from '../config/server.ts';
import { createIdentityService } from '../application/identity/identity-service.ts';
import { createPostgresIdentityStore } from '../infrastructure/postgres/identity-store.ts';
import { createPostgresAuthThrottle } from '../infrastructure/postgres/auth-throttle.ts';
import { identitySecurity } from '../infrastructure/security/identity-security.mjs';
import { createAuthHttp } from './auth.ts';
import { createAccountService } from '../application/identity/account-service.ts';
import { createPostgresAccountStore } from '../infrastructure/postgres/account-store.ts';
import { createOwnershipService } from '../application/catalog/ownership-service.ts';
import { createPostgresOwnershipStore } from '../infrastructure/postgres/ownership-store.ts';

export function createRuntime(env: Record<string,string | undefined>) {
  const config=serverConfig(env);
  const { database,close }=createRuntimeDatabase(config);
  const auth=config.auth?createAuthHttp({ origin:config.origin,secret:config.auth.secret,
    identity:createIdentityService(createPostgresIdentityStore(database),identitySecurity),throttle:createPostgresAuthThrottle(database),
    accounts:createAccountService(createPostgresAccountStore(database),identitySecurity),
    ownership:createOwnershipService(createPostgresOwnershipStore(database),identitySecurity) }):undefined;
  return { config,store:createPublicStore(database),auth,close };
}

let runtime: ReturnType<typeof createRuntime> | undefined;
export function getRuntime() { return runtime??=createRuntime(process.env); }
