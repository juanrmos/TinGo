import type { IdentitySecurity } from '../identity/contracts.ts';
import type { PublicQuote } from './public-catalog.ts';

export class PriceReportError extends Error {
  readonly code: 'invalid_input' | 'session_required' | 'password_change_required' | 'forbidden' |
    'not_found' | 'conflict' | 'stale_public_base' | 'quota_exceeded';
  constructor(code: PriceReportError['code']) { super(code); this.code = code; this.name = 'PriceReportError'; }
}
export interface PriceReportIntent {
  id: string; businessId: string; placeId: string; baseRevisionId: string; baseHeadVersion: string; status: 'changed' | 'unchanged';
}
export interface PriceReport extends PriceReportIntent {
  state: 'pending' | 'closed'; version: string; createdAt: string; followupRequestId: string | null;
  publicId: string | null; name: string | null; currentHeadVersion: string | null;
  staleReason: 'unavailable' | 'association_changed' | 'new_revision' | null;
}
export interface PriceContext {
  businessId: string; placeId: string; baseRevisionId: string; baseHeadVersion: string;
  publicId: string; name: string; items: { id: string; texts: { locale: 'es' | 'en'; name: string }[]; quotes: PublicQuote[] }[];
}
export interface PriceReportPage { items: PriceReport[]; nextCursor: string | null }
export interface PriceReviewIntent { id: string; version: string; outcome: 'acknowledged' | 'dismissed' | 'proposal_created'; followupRequestId: string | null }
export interface PriceReportResult { report: PriceReport; replayed: boolean }
export interface PriceReportStore {
  context(digest: string, publicId: string): Promise<PriceContext>;
  create(digest: string, intent: PriceReportIntent, auditId: string): Promise<PriceReportResult>;
  list(digest: string, staff: boolean, state: 'pending' | 'closed' | null, after: string | null): Promise<PriceReportPage>;
  review(digest: string, reportId: string, intent: PriceReviewIntent, auditId: string): Promise<PriceReportResult>;
}
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const version = (value: unknown): value is string => typeof value === 'string' && /^[1-9][0-9]{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n;
const invalid = (): never => { throw new PriceReportError('invalid_input'); };

export function createPriceReportService(store: PriceReportStore, security: Pick<IdentitySecurity, 'sessionDigest' | 'randomId'>) {
  const digest = (token: string) => { const value = security.sessionDigest(token); if (!value) throw new PriceReportError('session_required'); return value; };
  return {
    async context(token: string, publicId: string) {
      const value = digest(token);
      if (typeof publicId !== 'string' || !/^[a-z0-9][a-z0-9-]{0,127}$/.test(publicId)) invalid();
      return store.context(value, publicId);
    },
    async create(token: string, intent: PriceReportIntent) {
      const value = digest(token);
      if (!intent || ![intent.id, intent.businessId, intent.placeId, intent.baseRevisionId].every(uuid) ||
        !version(intent.baseHeadVersion) || !['changed', 'unchanged'].includes(intent.status)) invalid();
      return store.create(value, intent, security.randomId());
    },
    async list(token: string, staff: boolean, state: 'pending' | 'closed' | null, after: string | null = null) {
      const value = digest(token);
      if (typeof staff !== 'boolean' || (staff ? !['pending', 'closed'].includes(state!) : state !== null) || after !== null && !uuid(after)) invalid();
      return store.list(value, staff, state, after);
    },
    async review(token: string, reportId: string, intent: PriceReviewIntent) {
      const value = digest(token);
      if (!uuid(reportId) || !intent || !uuid(intent.id) || !version(intent.version) ||
        !['acknowledged', 'dismissed', 'proposal_created'].includes(intent.outcome) ||
        (intent.outcome === 'proposal_created' ? !uuid(intent.followupRequestId) : intent.followupRequestId !== null)) invalid();
      return store.review(value, reportId, intent, security.randomId());
    }
  };
}
