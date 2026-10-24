import { IdentityError, type IdentitySecurity } from '../identity/contracts.ts';

export interface AssignedBusiness {
  id: string;
  name: string;
  places: { publicId: string; name: string }[];
  placesTruncated: boolean;
}
export interface OwnerBusinesses { items: AssignedBusiness[]; nextCursor: string | null }
export interface OwnerBusinessStore {
  list(digest: string, after: string | null): Promise<OwnerBusinesses>;
}

export function createOwnerBusinessService(store: OwnerBusinessStore, security: Pick<IdentitySecurity, 'sessionDigest'>) {
  return {
    async list(token: string, after: string | null = null) {
      const digest = security.sessionDigest(token);
      if (!digest) throw new IdentityError('session_required');
      if (after !== null && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(after)) throw new IdentityError('invalid_input');
      return store.list(digest, after);
    }
  };
}
