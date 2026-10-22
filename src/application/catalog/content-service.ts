import type { IdentitySecurity } from '../identity/contracts.ts';
import type { OwnershipRequest, RejectionReason } from './ownership-service.ts';

type Locale = 'es' | 'en';
type Ordered = { display_order?: number };
export interface PlaceSnapshot {
  root: {
    business_id?: string | null; category_id: string; kind: 'attraction' | 'lodging' | 'restaurant' | 'other';
    admission_mode?: 'free' | 'paid' | 'unknown' | null; latitude: number; longitude: number;
    arrival_latitude?: number | null; arrival_longitude?: number | null; arrival_verified_at?: string | null;
    address?: string | null; source_checked_on?: string | null; verified_at?: string | null;
  };
  place_translations?: { locale: Locale; name: string; description?: string | null; visit_notes?: string | null; access_text?: string | null; hours_text?: string | null; admission_text?: string | null }[];
  place_contacts?: (Ordered & { id: string; channel: 'phone' | 'whatsapp'; number: string })[];
  place_media?: (Ordered & { media_id: string; is_primary?: boolean })[];
  place_media_translations?: { media_id: string; locale: Locale; alt_text: string }[];
  place_sources?: (Ordered & { source_id: string; checked_on?: string | null })[];
  menu_sections?: (Ordered & { id: string })[];
  menu_section_translations?: { section_id: string; locale: Locale; name: string }[];
  price_items?: (Ordered & { id: string; kind: 'admission' | 'room' | 'dish' | 'other'; menu_section_id?: string | null; is_featured?: boolean; guests?: number | null })[];
  price_item_translations?: { item_id: string; locale: Locale; name: string; features_text?: string | null }[];
  price_quotes?: (Ordered & { id: string; item_id: string; audience_code: string; price_kind: 'exact' | 'from' | 'range' | 'on_request' | 'unknown';
    amount_min?: string | null; amount_max?: string | null; currency_code?: 'PEN' | 'USD' | null;
    charging_unit: 'person' | 'night' | 'room_night' | 'visit' | 'dish' | 'other'; valid_from?: string | null; valid_until?: string | null;
    checked_on?: string | null; source_id?: string | null })[];
  price_quote_translations?: { quote_id: string; locale: Locale; audience_label: string; note?: string | null }[];
  lodging_details?: { booking_url?: string | null }[];
  lodging_translations?: { locale: Locale; stay_note: string }[];
  place_features?: (Ordered & { id: string })[];
  place_feature_translations?: { feature_id: string; locale: Locale; description: string }[];
}
export interface CategorySnapshot { icon_key: string; translations: { locale: Locale; name: string }[] }
export interface ContentMember<T> {
  entityId: string; publicId: string; baseHeadVersion: string; action: 'upsert' | 'withdraw';
  // Withdrawals copy the live snapshot in SQL, never accept a changed payload.
  snapshot: T | null;
}
export interface ContentSet { categories: ContentMember<CategorySnapshot>[]; places: ContentMember<PlaceSnapshot>[] }
export interface ContentRequest extends OwnershipRequest {
  categories: (Omit<ContentMember<CategorySnapshot>, 'publicId'> & { publicId: string | null; revisionId: string; currentHeadVersion: string; redacted: boolean })[];
  places: (Omit<ContentMember<PlaceSnapshot>, 'publicId'> & { publicId: string | null; revisionId: string; currentHeadVersion: string; redacted: boolean })[];
}
export type ContentFailure = 'invalid_input' | 'session_required' | 'password_change_required' | 'reauthentication_required' |
  'forbidden' | 'not_found' | 'conflict' | 'stale_public_base' | 'invalid_owner' | 'empty_request' | 'blocked_request' |
  'invalid_publication' | 'category_in_use' | 'logical_id_conflict' | 'public_id_conflict';
export class ContentError extends Error {
  readonly code: ContentFailure;
  constructor(code: ContentFailure) { super(code); this.name = 'ContentError'; this.code = code; }
}
export interface ContentStore {
  request(digest: string, id: string): Promise<ContentRequest>;
  save(digest: string, id: string, version: string, set: ContentSet & { categories: (ContentMember<CategorySnapshot> & { revisionId: string })[]; places: (ContentMember<PlaceSnapshot> & { revisionId: string })[] }, audit: string): Promise<ContentRequest>;
  submit(digest: string, id: string, version: string, audit: string): Promise<ContentRequest>;
  decide(digest: string, id: string, version: string, decision: 'approved' | 'rejected', reason: RejectionReason | null, audit: string): Promise<ContentRequest>;
}

const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const version = (value: unknown) => typeof value === 'string' && /^(0|[1-9][0-9]{0,18})$/.test(value) && BigInt(value) <= 9223372036854775807n;
const invalid = () => { throw new ContentError('invalid_input'); };
// Transport bounds only. PostgreSQL checks associations and publication facts
// against the current locked relational state, not a client-supplied principal.
function bounded(value: unknown, depth = 0): void {
  if (depth > 8) invalid();
  if (typeof value === 'string') {
    if (value.length > 10000 || /[\u0000\ud800-\udfff]/u.test(value)) invalid();
  } else if (typeof value === 'number') { if (!Number.isFinite(value)) invalid(); }
  else if (Array.isArray(value)) { if (value.length > 200) invalid(); value.forEach((item) => bounded(item,depth+1)); }
  else if (value && typeof value === 'object') Object.values(value).forEach((item) => bounded(item,depth+1));
  else if (value !== null && typeof value !== 'boolean') invalid();
}
export function createContentService(store: ContentStore, security: Pick<IdentitySecurity,'sessionDigest' | 'randomId'>) {
  const digest = (token: string) => {
    const result = security.sessionDigest(token); if (!result) throw new ContentError('session_required'); return result;
  };
  const target = (id: string, expected?: string) => {
    if (!uuid(id) || (expected !== undefined && (!version(expected) || expected==='0'))) invalid();
  };
  return {
    async request(token: string, id: string) { const d=digest(token); target(id); return store.request(d,id); },
    async save(token: string, id: string, expected: string, set: ContentSet) {
      const d=digest(token); target(id,expected);
      if (!version(expected) || expected==='0' || !set || !Array.isArray(set.categories) || !Array.isArray(set.places) || set.categories.length+set.places.length>100) invalid();
      bounded(set);
      const prepare = <T>(members: ContentMember<T>[]) => {
        const seen=new Set<string>();
        return members.map((m) => {
          if (!m || !uuid(m.entityId) || seen.has(m.entityId.toLowerCase()) || typeof m.publicId!=='string' ||
              !/^[a-z0-9][a-z0-9-]{0,127}$/.test(m.publicId) || !version(m.baseHeadVersion) ||
              !['upsert','withdraw'].includes(m.action) ||
              (m.action==='withdraw' ? m.baseHeadVersion==='0' || m.snapshot!==null : !m.snapshot || typeof m.snapshot!=='object')) invalid();
          seen.add(m.entityId.toLowerCase());
          return { entityId:m.entityId,publicId:m.publicId,baseHeadVersion:m.baseHeadVersion,
            action:m.action,snapshot:m.snapshot,revisionId:security.randomId() };
        });
      };
      const prepared={ categories:prepare(set.categories),places:prepare(set.places) };
      if (JSON.stringify(prepared).length>1_000_000) invalid();
      return store.save(d,id,expected,prepared,security.randomId());
    },
    async submit(token: string,id: string,expected: string) {
      const d=digest(token); target(id,expected); if (!version(expected) || expected==='0') invalid();
      return store.submit(d,id,expected,security.randomId());
    },
    async decide(token: string,id: string,expected: string,decision: 'approved'|'rejected',reason: RejectionReason|null=null) {
      const d=digest(token); target(id,expected);
      if (!version(expected) || expected==='0' || !['approved','rejected'].includes(decision) ||
          (decision==='approved' ? reason!==null : !['content_invalid','source_missing','conflict','other'].includes(reason as string))) invalid();
      return store.decide(d,id,expected,decision,reason,security.randomId());
    },
  };
}
