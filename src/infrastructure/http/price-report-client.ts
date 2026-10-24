import { AuthClientError, createPrivateClient } from './auth-client.ts';
import type { PriceContext, PriceReport, PriceReportIntent, PriceReviewIntent } from '../../application/catalog/price-report-service.ts';

const unavailable = (): never => { throw new AuthClientError('temporarily_unavailable'); };
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
function report(value: unknown): PriceReport {
  const r = value as PriceReport;
  if (!r || ![r.id,r.businessId,r.placeId,r.baseRevisionId].every(uuid) ||
    !['changed','unchanged'].includes(r.status) || !['pending','closed'].includes(r.state) ||
    !/^[1-9][0-9]{0,18}$/.test(r.version) || !/^[1-9][0-9]{0,18}$/.test(r.baseHeadVersion) ||
    !Number.isFinite(Date.parse(r.createdAt)) || !(r.name===null || typeof r.name==='string') ||
    !(r.publicId===null || typeof r.publicId==='string') || !(r.followupRequestId===null || uuid(r.followupRequestId)) ||
    ![null,'unavailable','association_changed','new_revision'].includes(r.staleReason)) return unavailable();
  return r;
}
export function createPriceReportClient(send: typeof fetch = fetch) {
  const client = createPrivateClient(send);
  async function mutate(path: string, intent: PriceReportIntent | PriceReviewIntent) {
    const value = await client.mutate(path,{...intent}) as unknown as { report?: unknown; replayed?: unknown } | null;
    if (!value || typeof value.replayed!=='boolean') return unavailable();
    return report(value.report);
  }
  return {
    async context(publicId: string) {
      const value = await client.request('owner/price-reports/context/'+encodeURIComponent(publicId)) as unknown as { context?: PriceContext } | null;
      const c = value?.context;
      if (!c || ![c.businessId,c.placeId,c.baseRevisionId].every(uuid) || !/^[1-9][0-9]{0,18}$/.test(c.baseHeadVersion) ||
        typeof c.name!=='string' || typeof c.publicId!=='string' || !Array.isArray(c.items) || c.items.some(i=>!i || !Array.isArray(i.texts) || !Array.isArray(i.quotes) ||
          i.texts.some(t=>!t || typeof t.name!=='string') || i.quotes.some(q=>!q || typeof q.kind!=='string' || typeof q.unit!=='string' ||
            ![q.min,q.max].every(v=>v===null || typeof v==='string' && /^[0-9]+(?:\.[0-9]{1,2})?$/.test(v))))) return unavailable();
      return c;
    },
    async list(staff: boolean, state: 'pending' | 'closed' = 'pending', after: string | null = null) {
      const query = new URLSearchParams(); if (staff) query.set('state',state); if (after) query.set('after',after);
      const value = await client.request((staff?'manage':'owner')+'/price-reports'+(query.size?'?'+query:'')) as unknown as {items?: unknown[]; nextCursor?: unknown} | null;
      if (!value || !Array.isArray(value.items) || value.items.length>20 || !(value.nextCursor===null || uuid(value.nextCursor))) return unavailable();
      return {items:value.items.map(report),nextCursor:value.nextCursor};
    },
    create: (intent: PriceReportIntent) => mutate('owner/price-reports',intent),
    review: (id: string, intent: PriceReviewIntent) => mutate('manage/price-reports/'+encodeURIComponent(id)+'/reviews',intent)
  };
}
