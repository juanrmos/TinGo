import type { createPriceReportService, PriceReport, PriceReportIntent, PriceReviewIntent } from '../../application/catalog/price-report-service.ts';
export type PriceReportService = ReturnType<typeof createPriceReportService>;
export function priceReportOperation(path: string) {
  if (path === 'owner/price-reports') return { kind: 'owner' as const, method: 'GET, POST', fields: ['id','businessId','placeId','baseRevisionId','baseHeadVersion','status'], id: '' };
  if (path === 'manage/price-reports') return { kind: 'staff' as const, method: 'GET', fields: [], id: '' };
  const context = /^owner\/price-reports\/context\/([a-z0-9][a-z0-9-]{0,127})$/.exec(path);
  if (context) return { kind: 'context' as const, method: 'GET', fields: [], id: context[1] };
  const review = /^manage\/price-reports\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/reviews$/i.exec(path);
  if (review) return { kind: 'review' as const, method: 'POST', fields: ['id','version','outcome','followupRequestId'], id: review[1] };
}
export function priceReportProjection(r: PriceReport) {
  return { id:r.id,businessId:r.businessId,placeId:r.placeId,baseRevisionId:r.baseRevisionId,baseHeadVersion:r.baseHeadVersion,
    status:r.status,state:r.state,version:r.version,createdAt:r.createdAt,followupRequestId:r.followupRequestId,
    publicId:r.publicId,name:r.name,currentHeadVersion:r.currentHeadVersion,staleReason:r.staleReason };
}
export async function handlePriceReportOperation(service: PriceReportService, route: NonNullable<ReturnType<typeof priceReportOperation>>,
  token: string, method: string, body: Record<string,unknown>, query: URLSearchParams) {
  if (route.kind === 'context') {
    const c = await service.context(token,route.id);
    return { status:200,value:{ context:{ businessId:c.businessId,placeId:c.placeId,baseRevisionId:c.baseRevisionId,baseHeadVersion:c.baseHeadVersion,
      publicId:c.publicId,name:c.name,items:c.items.map((i) => ({ id:i.id,texts:i.texts.map((t) => ({locale:t.locale,name:t.name})),
        quotes:i.quotes.map((q) => ({id:q.id,kind:q.kind,min:q.min,max:q.max,currency:q.currency,unit:q.unit,checkedOn:q.checkedOn,
          validFrom:q.validFrom,validUntil:q.validUntil,audience:{es:q.audience.es,en:q.audience.en}})) })) } } };
  }
  if (route.kind === 'review' || method === 'POST') {
    const result = route.kind === 'review' ? await service.review(token,route.id,body as unknown as PriceReviewIntent) : await service.create(token,body as unknown as PriceReportIntent);
    return { status:result.replayed?200:201,value:{report:priceReportProjection(result.report),replayed:result.replayed} };
  }
  const page = await service.list(token,route.kind==='staff',route.kind==='staff'?(query.get('state')??'pending') as 'pending'|'closed':null,query.get('after'));
  return {status:200,value:{items:page.items.map(priceReportProjection),nextCursor:page.nextCursor}};
}
