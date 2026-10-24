import { IdentityError, type IdentitySecurity } from '../identity/contracts.ts';

export interface CatalogSummary {
  published: { attraction: string; restaurant: string; hotel: string };
  draftRequests: string;
  pendingReviews: string;
  updatedAt: string;
}
export interface AvailableMetrics {
  status: 'available'; timezone: 'UTC'; from: string; to: string; updatedAt: string;
  collectionStartedAt: string | null;
  total: string | null;
  days: { date: string; views: string | null }[];
  topPlaces: { publicId: string; name: string; views: string }[];
}
export interface Dashboard { catalog: CatalogSummary; metrics: AvailableMetrics | { status: 'unavailable' } }
export interface DashboardStore {
  catalog(digest: string): Promise<CatalogSummary>;
  metrics(digest: string, from: string, to: string): Promise<AvailableMetrics>;
  record(routeKind: 'discovery' | 'place', placeId: string | null): Promise<void>;
}

export function metricRange(from: string, to: string, now = Date.now()) {
  const date = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
  if (!date(from) || !date(to) || from > to || to > new Date(now).toISOString().slice(0, 10) ||
      Date.parse(to) - Date.parse(from) > 89 * 86400000 ||
      Date.parse(from) < Date.parse(new Date(now).toISOString().slice(0, 10)) - 89 * 86400000) {
    throw new IdentityError('invalid_input');
  }
}

export function createDashboardService(store: DashboardStore, security: Pick<IdentitySecurity, 'sessionDigest'>, now = Date.now) {
  return {
    async read(token: string, from: string, to: string): Promise<Dashboard> {
      const digest = security.sessionDigest(token);
      if (!digest) throw new IdentityError('session_required');
      metricRange(from, to, now());
      const catalog = await store.catalog(digest);
      try { return { catalog, metrics: await store.metrics(digest, from, to) }; }
      catch (error) {
        if (error instanceof IdentityError) throw error;
        return { catalog, metrics: { status: 'unavailable' } };
      }
    },
    async record(value: unknown) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new IdentityError('invalid_input');
      const row = value as Record<string, unknown>;
      if (row.routeKind === 'discovery' && Object.keys(row).length === 1) return store.record('discovery', null);
      if (row.routeKind === 'place' && Object.keys(row).length === 2 && typeof row.placeId === 'string' &&
          /^[a-z0-9][a-z0-9-]{0,127}$/.test(row.placeId)) return store.record('place', row.placeId);
      throw new IdentityError('invalid_input');
    }
  };
}
