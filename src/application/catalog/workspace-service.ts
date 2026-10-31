import { ContentError, type ContentMember, type PlaceSnapshot, type CategorySnapshot } from './content-service.ts';
import type { IdentitySecurity } from '../identity/contracts.ts';

export type PlaceKind = 'attraction' | 'lodging' | 'restaurant' | 'other';
export interface CatalogEntry {
  entityId: string; publicId: string; version: string; status: string; name: string;
  kind?: PlaceKind; categoryName?: string | null; updatedAt?: string | null;
}
export interface CatalogWorkspace {
  categories: CatalogEntry[]; places: CatalogEntry[];
  businesses: { id: string; name: string; version: string }[];
  media: { id: string; credit: string; width: number; height: number; awaitingRights?: boolean }[];
  sources: CatalogSource[];
  // A proposal has no stored name: it is titled, else named by its first place or category, else the name is null.
  requests: { id: string; name: string | null; title: string | null; state: string; version: string; updatedAt: string; authorEmail: string;
    submittedAt: string | null; decidedAt: string | null; rejectionReason: string | null; memberCount: number }[];
  truncated: boolean;
}
export interface CatalogSource { id: string; title: string; url: string }
export type EditableContent = ContentMember<CategorySnapshot> | ContentMember<PlaceSnapshot>;
export interface CatalogWorkspaceStore {
  catalog(digest: string, query: string): Promise<CatalogWorkspace>;
  live(digest: string, kind: 'category' | 'place', id: string): Promise<EditableContent>;
  source(digest: string, id: string, url: string, title: string, audit: string): Promise<CatalogSource>;
}
export function createCatalogWorkspaceService(store: CatalogWorkspaceStore, security: Pick<IdentitySecurity, 'sessionDigest' | 'randomId'>) {
  const digest = (token: string) => {
    const value = security.sessionDigest(token); if (!value) throw new ContentError('session_required'); return value;
  };
  return {
    async catalog(token: string, query: string) {
      const d = digest(token);
      if (typeof query !== 'string' || query.length > 80 || /[\u0000-\u001f]/u.test(query)) throw new ContentError('invalid_input');
      return store.catalog(d, query.trim());
    },
    async live(token: string, kind: 'category' | 'place', id: string) {
      const d = digest(token);
      if (!['category', 'place'].includes(kind) || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw new ContentError('invalid_input');
      return store.live(d, kind, id);
    },
    async source(token: string, url: string, title: string) {
      const d = digest(token);
      if (typeof url !== 'string') throw new ContentError('invalid_input');
      let parsed: URL;
      try { parsed = new URL(url); } catch { throw new ContentError('invalid_input'); }
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || url.length > 2000 ||
        typeof title !== 'string' || !title.trim() || title.length > 200 || /[\u0000-\u001f]/u.test(title)) throw new ContentError('invalid_input');
      return store.source(d, security.randomId(), parsed.href, title.trim(), security.randomId());
    }
  };
}
