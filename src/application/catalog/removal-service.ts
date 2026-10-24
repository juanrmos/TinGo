import { IdentityError, type IdentitySecurity } from '../identity/contracts.ts';

export interface RemovalStatus {
  id: string; actorId: string; reasonCode: 'owner_request' | 'privacy' | 'rights' | 'editorial';
  state: 'processing' | 'complete' | 'failed'; version: string;
  createdAt: string; completedAt: string | null; manifestAcknowledgedAt: string | null;
  targetCount: string;
  cleanup: { pending: string; failed: string; complete: string };
}
export interface RemovalStore { status(digest: string, id: string): Promise<RemovalStatus> }

export function createRemovalService(store: RemovalStore, security: Pick<IdentitySecurity, 'sessionDigest'>) {
  return {
    async status(token: string, id: string) {
      const digest = security.sessionDigest(token);
      if (!digest) throw new IdentityError('session_required');
      if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw new IdentityError('invalid_input');
      return store.status(digest, id);
    }
  };
}
