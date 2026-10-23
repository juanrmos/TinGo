import type { IdentitySecurity } from '../../application/identity/contracts.ts';
export const identitySecurity: IdentitySecurity;
export const hashPassword: IdentitySecurity['hashPassword'];
export const verifyPassword: IdentitySecurity['verifyPassword'];
export const sessionDigest: IdentitySecurity['sessionDigest'];
export const createSessionToken: IdentitySecurity['createSessionToken'];
