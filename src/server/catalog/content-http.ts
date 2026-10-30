import { ContentError, type ContentSet, type ContentRequest, type createContentService } from '../../application/catalog/content-service.ts';
import type { createCatalogWorkspaceService, CatalogWorkspace } from '../../application/catalog/workspace-service.ts';
import type { createOwnershipService } from '../../application/catalog/ownership-service.ts';
import type { RejectionReason } from '../../application/catalog/ownership-service.ts';

export type ContentServices = {
  content: ReturnType<typeof createContentService>;
  workspace: ReturnType<typeof createCatalogWorkspaceService>;
  requests: Pick<ReturnType<typeof createOwnershipService>, 'createRequest'>;
};
export function contentOperation(path: string) {
  if (path === 'manage/catalog') return { kind: 'catalog' as const, method: 'GET', fields: [], id: '' };
  if (path === 'manage/content-sources') return { kind: 'source' as const, method: 'POST', fields: ['url', 'title'], id: '' };
  if (path === 'manage/content-requests') return { kind: 'create' as const, method: 'POST', fields: [], id: '' };
  const live = /^manage\/catalog\/(category|place)\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.exec(path);
  if (live) return { kind: 'live' as const, entityKind: live[1] as 'category' | 'place', id: live[2], method: 'GET', fields: [] };
  const match = /^manage\/content-requests\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:\/(members|submission|decision|discard))?$/i.exec(path);
  if (!match) return undefined;
  if (match[2] === 'members') return { kind: 'members' as const, id: match[1], method: 'PUT', fields: ['version', 'categories', 'places', 'title'] };
  if (match[2] === 'discard') return { kind: 'discard' as const, id: match[1], method: 'POST', fields: ['version'] };
  if (match[2] === 'submission') return { kind: 'submission' as const, id: match[1], method: 'POST', fields: ['version'] };
  if (match[2] === 'decision') return { kind: 'decision' as const, id: match[1], method: 'POST', fields: ['version', 'submittedVersion', 'outcome', 'reasonCode', 'note'] };
  return { kind: 'read' as const, id: match[1], method: 'GET', fields: [] };
}

const fields = {
  root: 'business_id category_id kind admission_mode latitude longitude arrival_latitude arrival_longitude arrival_verified_at address source_checked_on verified_at',
  place_translations: 'locale name description visit_notes access_text hours_text admission_text',
  place_contacts: 'id channel number display_order', place_media: 'media_id is_primary display_order',
  place_media_translations: 'media_id locale alt_text', place_sources: 'source_id checked_on display_order',
  menu_sections: 'id display_order', menu_section_translations: 'section_id locale name',
  price_items: 'id kind menu_section_id is_featured guests display_order', price_item_translations: 'item_id locale name features_text',
  price_quotes: 'id item_id audience_code price_kind amount_min amount_max currency_code charging_unit valid_from valid_until checked_on source_id display_order',
  price_quote_translations: 'quote_id locale audience_label note', lodging_details: 'booking_url', lodging_translations: 'locale stay_note',
  place_features: 'id display_order', place_feature_translations: 'feature_id locale description'
};
const invalid = (): never => { throw new ContentError('invalid_input'); };
const object = (value: unknown): Record<string, unknown> => !value || typeof value !== 'object' || Array.isArray(value) ? invalid() : value as Record<string, unknown>;
const string = (value: unknown): string => typeof value === 'string' && value.length > 0 ? value : invalid();
function pick(value: unknown, names: string, strict: boolean) {
  const row = object(value), allowed = names.split(' ');
  if (strict && Object.keys(row).some((key) => !allowed.includes(key))) invalid();
  return Object.fromEntries(allowed.filter((key) => Object.hasOwn(row, key)).map((key) => [key, row[key]]));
}
export function contentSnapshot(value: unknown, category: boolean, strict = true): unknown {
  if (value === null) return null;
  const row = object(value), keys = category ? ['icon_key', 'translations'] : Object.keys(fields);
  if (strict && Object.keys(row).some((key) => !keys.includes(key))) invalid();
  if (category) return { icon_key: row.icon_key, translations: Array.isArray(row.translations) ? row.translations.map((t) => pick(t, 'locale name', strict)) : invalid() };
  const result: Record<string, unknown> = { root: pick(row.root, fields.root, strict) };
  for (const key of keys.filter((key) => key !== 'root')) {
    if (!Object.hasOwn(row, key)) continue;
    const rows = row[key];
    if (!Array.isArray(rows) || rows.length > 200) return invalid();
    result[key] = rows.map((item) => pick(item, fields[key as keyof typeof fields], strict));
  }
  return result;
}
function members(value: unknown, category: boolean) {
  if (!Array.isArray(value) || value.length > 100) return invalid();
  return value.map((item) => {
    const row = pick(item, 'entityId publicId baseHeadVersion action snapshot', true);
    if (Object.keys(row).length !== 5) invalid();
    return { entityId: string(row.entityId), publicId: string(row.publicId), baseHeadVersion: string(row.baseHeadVersion),
      action: string(row.action), snapshot: contentSnapshot(row.snapshot, category) };
  });
}
function project(request: ContentRequest) {
  // Explicit DTOs never include newly added driver properties or registry payloads.
  return { ...pick(request, 'id authorId state version submittedVersion submittedBy decidedBy rejectionReason blockedByRemovalId decisionCatalogRevision createdAt updatedAt submittedAt decidedAt title reviewNote authorEmail submittedByEmail decidedByEmail', false),
    members: request.members.map((m) => pick(m, 'revisionId businessId baseBusinessVersion ownerAccountId businessName currentBusinessVersion currentOwnerAccountId', false)),
    categories: request.categories.map((m) => ({ ...pick(m, 'entityId publicId baseHeadVersion action revisionId currentHeadVersion redacted', false), snapshot: contentSnapshot(m.snapshot, true, false) })),
    places: request.places.map((m) => ({ ...pick(m, 'entityId publicId baseHeadVersion action revisionId currentHeadVersion redacted', false), snapshot: contentSnapshot(m.snapshot, false, false) })) };
}
function catalogProjection(catalog: CatalogWorkspace) {
  return { truncated: catalog.truncated,
    categories: catalog.categories.map((r) => pick(r, 'entityId publicId name version status updatedAt', false)),
    places: catalog.places.map((r) => pick(r, 'entityId publicId name version status kind categoryName updatedAt', false)),
    businesses: catalog.businesses.map((r) => pick(r, 'id name version', false)),
    media: catalog.media.map((r) => pick(r, 'id credit width height', false)),
    sources: catalog.sources.map((r) => pick(r, 'id title url', false)),
    requests: catalog.requests.map((r) => pick(r, 'id name title state version updatedAt authorEmail submittedAt decidedAt rejectionReason memberCount', false)) };
}
export async function handleContentOperation(services: ContentServices, route: NonNullable<ReturnType<typeof contentOperation>>, token: string, body: Record<string, unknown>, query = '') {
  if (route.kind === 'catalog') return { status: 200, value: { catalog: catalogProjection(await services.workspace.catalog(token, query)) } };
  if (route.kind === 'live') {
    const member = await services.workspace.live(token, route.entityKind, route.id);
    return { status: 200, value: { member: { ...pick(member, 'entityId publicId baseHeadVersion action', false), snapshot: contentSnapshot(member.snapshot, route.entityKind === 'category', false) } } };
  }
  if (route.kind === 'source') return { status: 201, value: { source: pick(await services.workspace.source(token, string(body.url), string(body.title)), 'id title url', false) } };
  if (route.kind === 'create') {
    const created = await services.requests.createRequest(token);
    return { status: 201, location: `/api/v1/manage/content-requests/${created.id}/`, value: { request: project(await services.content.request(token, created.id)) } };
  }
  let request: ContentRequest;
  if (route.kind === 'read') request = await services.content.request(token, route.id);
  else if (route.kind === 'members') {
    const set = { categories: members(body.categories, true), places: members(body.places, false) } as ContentSet;
    // The client always sends the title: a string sets it and null clears it.
    request = await services.content.save(token, route.id, string(body.version), set, body.title === null ? null : string(body.title));
  } else if (route.kind === 'submission') request = await services.content.submit(token, route.id, string(body.version));
  else if (route.kind === 'discard') request = await services.content.discard(token, route.id, string(body.version));
  else {
    const current = await services.content.request(token, route.id), version = string(body.version), submitted = string(body.submittedVersion);
    if (current.version !== version || current.submittedVersion !== submitted) throw new ContentError('conflict');
    if (!['approved', 'rejected'].includes(body.outcome as string) ||
      (body.outcome === 'approved' ? body.reasonCode !== null : !['content_invalid', 'source_missing', 'conflict', 'other'].includes(body.reasonCode as string))) invalid();
    request = await services.content.decide(token, route.id, submitted, body.outcome as 'approved' | 'rejected', body.reasonCode as RejectionReason | null,
      body.note === null ? null : string(body.note));
  }
  return { status: 200, value: { request: project(request) } };
}
