import type { createOwnerBusinessService } from '../../application/catalog/owner-business-service.ts';

export type OwnerBusinessService = ReturnType<typeof createOwnerBusinessService>;
export async function ownerBusinessProjection(service: OwnerBusinessService, token: string, after: string | null) {
  const result = await service.list(token, after);
  return { items: result.items.map((item) => ({ id: item.id, name: item.name,
    places: item.places.map((place) => ({ publicId: place.publicId, name: place.name })),
    placesTruncated: item.placesTruncated })), nextCursor: result.nextCursor };
}
