import { AuthClientError, createPrivateClient } from './auth-client.ts';
import type { OwnerBusinesses } from '../../application/catalog/owner-business-service';

export function createOwnerBusinessClient(send: typeof fetch = fetch) {
  const client = createPrivateClient(send);
  return {
    async list(after: string | null = null): Promise<OwnerBusinesses> {
      const value: unknown = await client.request('owner/businesses' + (after ? '?after=' + encodeURIComponent(after) : ''));
      const row = value as Partial<OwnerBusinesses> | null;
      if (!row || !Array.isArray(row.items) || row.items.length > 20 ||
          !(row.nextCursor === null || typeof row.nextCursor === 'string') || row.items.some((item) =>
            !item || typeof item.id !== 'string' || typeof item.name !== 'string' || typeof item.placesTruncated !== 'boolean' ||
            !Array.isArray(item.places) || item.places.length > 100 || item.places.some((place) =>
              !place || typeof place.publicId !== 'string' || !place.publicId || typeof place.name !== 'string'))) {
        throw new AuthClientError('temporarily_unavailable');
      }
      return row as OwnerBusinesses;
    }
  };
}
