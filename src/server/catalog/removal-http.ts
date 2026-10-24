import type { createRemovalService } from '../../application/catalog/removal-service.ts';

export type RemovalService = ReturnType<typeof createRemovalService>;
export function removalOperation(path: string) {
  return path.match(/^admin\/removals\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i)?.[1];
}
export async function removalProjection(service: RemovalService, token: string, id: string) {
  const value = await service.status(token, id);
  return { removal: {
    id: value.id, actorId: value.actorId, reasonCode: value.reasonCode, state: value.state, version: value.version,
    createdAt: value.createdAt, completedAt: value.completedAt, manifestAcknowledgedAt: value.manifestAcknowledgedAt,
    targetCount: value.targetCount,
    cleanup: { pending: value.cleanup.pending, failed: value.cleanup.failed, complete: value.cleanup.complete }
  } };
}
