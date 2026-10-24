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
import { createContentService } from '../application/catalog/content-service.ts';
import { createPostgresContentStore } from '../infrastructure/postgres/content-store.ts';
import { createCatalogWorkspaceService } from '../application/catalog/workspace-service.ts';
import { createPostgresWorkspaceStore } from '../infrastructure/postgres/workspace-store.ts';
import { createMediaService } from '../application/catalog/media-service.ts';
import { createPostgresMediaStore } from '../infrastructure/postgres/media-store.ts';
import { createUploadImages } from '../infrastructure/media/upload-images.ts';
import { createOwnerBusinessService } from '../application/catalog/owner-business-service.ts';
import { createPostgresOwnerBusinessStore } from '../infrastructure/postgres/owner-business-store.ts';
import { createPriceReportService } from '../application/catalog/price-report-service.ts';
import { createPostgresPriceReportStore } from '../infrastructure/postgres/price-report-store.ts';

export function createRuntime(env: Record<string,string | undefined>) {
  const config=serverConfig(env);
  const { database,close }=createRuntimeDatabase(config);
  const ownership=createOwnershipService(createPostgresOwnershipStore(database),identitySecurity);
  const auth=config.auth?createAuthHttp({ origin:config.origin,secret:config.auth.secret,
    identity:createIdentityService(createPostgresIdentityStore(database),identitySecurity),throttle:createPostgresAuthThrottle(database),
    accounts:createAccountService(createPostgresAccountStore(database),identitySecurity),
    ownerBusinesses:createOwnerBusinessService(createPostgresOwnerBusinessStore(database),identitySecurity),
    priceReports:createPriceReportService(createPostgresPriceReportStore(database),identitySecurity),
    ownership,media:config.mediaRoot?createMediaService(createPostgresMediaStore(database),createUploadImages(config.mediaRoot),identitySecurity):undefined,
    content:{ requests:ownership,content:createContentService(createPostgresContentStore(database),identitySecurity),
      workspace:createCatalogWorkspaceService(createPostgresWorkspaceStore(database),identitySecurity) } }):undefined;
  return { config,store:createPublicStore(database),auth,close };
}

let runtime: ReturnType<typeof createRuntime> | undefined;
export function getRuntime() { return runtime??=createRuntime(process.env); }
