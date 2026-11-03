import type { Place } from '../../domain/catalog/places.ts';
import type { Category } from '../../domain/catalog/categories.ts';
import { parseContacts, type Contact } from '../../domain/catalog/contacts.ts';
import { provinceRegion } from '../../data/province-region.ts';

export interface PublicCategory extends Category { icon: string }
export interface PublicText {
  locale: 'es' | 'en'; name: string; description: string | null; visitNotes: string | null;
  access: string | null; hours: string | null; admission: string | null; stayNote: string | null;
}
export interface PublicImage {
  id: string; src: string; width: number; height: number; credit: string;
  sourceUrl: string | null; licenseUrl: string | null; primary: boolean; alt: Partial<Record<'es' | 'en',string>>;
}
export interface PublicQuote {
  id: string; kind: string; min: string | null; max: string | null; currency: string | null;
  unit: string; checkedOn: string | null; validFrom: string | null; validUntil: string | null;
  audience: Partial<Record<'es' | 'en',string>>;
}
export interface PublicItem {
  id: string; kind: string; sectionId: string | null; featured: boolean; guests: number | null;
  texts: { locale: 'es' | 'en'; name: string; features: string | null }[]; quotes: PublicQuote[];
}
export interface PublicDetail {
  id: string; version: string; categoryId: string; kind: string; latitude: number; longitude: number;
  arrivalLatitude: number | null; arrivalLongitude: number | null; address: string | null;
  admissionMode: string | null; sourceCheckedOn: string | null; verifiedAt: string | null;
  texts: PublicText[]; contacts: readonly Contact[]; images: PublicImage[];
  sources: { title: string; url: string }[]; bookingUrl: string | null;
  menuSections: { id: string; names: Partial<Record<'es' | 'en',string>> }[];
  items: PublicItem[]; features: Partial<Record<'es' | 'en',string>>[];
}
export interface PublicCatalog { revision: string; categories: PublicCategory[]; places: readonly Place[]; details: PublicDetail[] }

const object = (value: unknown): Record<string,unknown> => {
  if (!value || typeof value!=='object' || Array.isArray(value)) throw new TypeError('Invalid public projection');
  return value as Record<string,unknown>;
};
const array = (value: unknown): unknown[] => { if (!Array.isArray(value)) throw new TypeError('Invalid public collection'); return value; };
const text = (value: unknown): string => { if (typeof value!=='string' || !value.trim()) throw new TypeError('Invalid public text'); return value; };
const nullable = (value: unknown) => value == null ? null : text(value);
const number = (value: unknown): number => { if (typeof value!=='number' || !Number.isFinite(value)) throw new TypeError('Invalid public number'); return value; };
const flag = (value: unknown): boolean => { if (typeof value!=='boolean') throw new TypeError('Invalid public flag'); return value; };
const locale = (value: unknown): 'es' | 'en' => { if (value!=='es' && value!=='en') throw new TypeError('Invalid public locale'); return value; };
const translations = (value: unknown) => {
  const row=object(value);
  return { ...(row.es==null?{}:{ es:text(row.es) }),...(row.en==null?{}:{ en:text(row.en) }) };
};
const url = (value: unknown): string | null => {
  if (value==null) return null;
  const parsed=new URL(text(value));
  if (!['http:','https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new TypeError('Invalid public URL');
  return parsed.href;
};
const version = (value: unknown) => {
  const result=text(value); if (!/^(0|[1-9][0-9]*)$/.test(result)) throw new TypeError('Invalid public version'); return result;
};
const amount = (value: unknown) => {
  const result=nullable(value); if (result!==null && !/^[0-9]{1,10}(\.[0-9]{1,2})?$/.test(result)) throw new TypeError('Invalid public price'); return result;
};

// A second explicit allowlist at the server boundary prevents accidental SQL
// projection additions from becoming public. Never serialize driver rows.
export function parsePublicCatalog(value: unknown): PublicCatalog {
  const row=object(value);
  const categories=array(row.categories).map((value)=>{ const c=object(value);return { id:text(c.id),es:text(c.es),en:text(c.en),icon:text(c.icon) }; });
  const details=array(row.details).map((value): PublicDetail=>{
    const p=object(value);
    const detail: PublicDetail={
      id:text(p.id),version:version(p.version),categoryId:text(p.categoryId),kind:text(p.kind),
      latitude:number(p.latitude),longitude:number(p.longitude),arrivalLatitude:p.arrivalLatitude==null?null:number(p.arrivalLatitude),
      arrivalLongitude:p.arrivalLongitude==null?null:number(p.arrivalLongitude),address:nullable(p.address),
      admissionMode:nullable(p.admissionMode),sourceCheckedOn:nullable(p.sourceCheckedOn),verifiedAt:nullable(p.verifiedAt),
      texts:array(p.texts).map((value)=>{ const t=object(value);return { locale:locale(t.locale),name:text(t.name),
        description:nullable(t.description),visitNotes:nullable(t.visitNotes),access:nullable(t.access),hours:nullable(t.hours),admission:nullable(t.admission),stayNote:nullable(t.stayNote) }; }),
      contacts:parseContacts(p.contacts),
      images:array(p.images).map((value)=>{ const m=object(value),id=text(m.id);
        if (!/^[0-9a-f-]{36}$/i.test(id)) throw new TypeError('Invalid public media identity');
        return { id,src:`/media/${id}/`,width:number(m.width),height:number(m.height),credit:text(m.credit),
          sourceUrl:url(m.sourceUrl),licenseUrl:url(m.licenseUrl),primary:flag(m.primary),alt:translations(m.alt) }; }),
      sources:array(p.sources).map((value)=>{ const s=object(value);return { title:text(s.title),url:url(s.url)! }; }),
      bookingUrl:url(p.bookingUrl),
      menuSections:array(p.menuSections).map((value)=>{ const m=object(value);return { id:text(m.id),names:translations(m.names) }; }),
      items:array(p.items).map((value)=>{ const i=object(value);return { id:text(i.id),kind:text(i.kind),sectionId:nullable(i.sectionId),
        featured:flag(i.featured),guests:i.guests==null?null:number(i.guests),
        texts:array(i.texts).map((value)=>{ const t=object(value);return { locale:locale(t.locale),name:text(t.name),features:nullable(t.features) }; }),
        quotes:array(i.quotes).map((value)=>{ const q=object(value);return { id:text(q.id),kind:text(q.kind),min:amount(q.min),max:amount(q.max),currency:nullable(q.currency),
          unit:text(q.unit),checkedOn:nullable(q.checkedOn),validFrom:nullable(q.validFrom),validUntil:nullable(q.validUntil),audience:translations(q.audience) }; }) }; }),
      features:array(p.features).map(translations),
    };
    if (!provinceRegion.contains(detail) || !categories.some((c)=>c.id===detail.categoryId) || !detail.texts.some((t)=>t.locale==='es' && t.description)) throw new TypeError('Invalid published place');
    return detail;
  });
  if (new Set(details.map((p)=>p.id)).size!==details.length || new Set(categories.map((c)=>c.id)).size!==categories.length) throw new TypeError('Duplicate public identity');
  return { revision:version(row.revision),categories,details,places:details.map(publicPlace) };
}

export function publicPlace(detail: PublicDetail): Place {
  const spanish=detail.texts.find((t)=>t.locale==='es')!;
  const english=detail.texts.find((t)=>t.locale==='en');
  return { id:detail.id,name:spanish.name,latitude:detail.latitude,longitude:detail.longitude,categoryId:detail.categoryId,
    ...(detail.arrivalLatitude!==null&&detail.arrivalLongitude!==null?{ arrival:{ latitude:detail.arrivalLatitude,longitude:detail.arrivalLongitude } }:{}),
    status:'published',contacts:detail.contacts,...(spanish.description?{ description:spanish.description }:{}),
    ...(spanish.visitNotes?{ visitNotes:spanish.visitNotes }:{}),...(english?{ nameEn:english.name }:{}),
    ...(english?.description?{ descriptionEn:english.description }:{}),...(english?.visitNotes?{ visitNotesEn:english.visitNotes }:{}) };
}

export function publicText<T extends { locale: 'es' | 'en' }>(rows: readonly T[], field: keyof T, requested: 'es' | 'en') {
  const preferred=rows.find((row)=>row.locale===requested)?.[field];
  if (typeof preferred==='string' && preferred) return { text:preferred,lang:requested };
  const fallback=rows.find((row)=>row.locale==='es')?.[field];
  return typeof fallback==='string' && fallback ? { text:fallback,lang:'es' as const } : null;
}

export interface PlaceFacts {
  admission: 'free' | { min: string; currency: string } | null;
  hours: { text: string; lang: 'es' | 'en' } | null;
  nightlyFrom: { min: string; currency: string } | null;
  featuredDishes: { text: string; lang: 'es' | 'en' }[];
}
const lowest = (quotes: PublicQuote[], units: string[]) => {
  const priced = quotes.filter((q) => ['exact', 'from', 'range'].includes(q.kind) && q.min !== null && q.currency !== null && units.includes(q.unit));
  priced.sort((a, b) => Number(a.min) - Number(b.min));
  return priced[0] ? { min: priced[0].min!, currency: priced[0].currency! } : null;
};

// The few facts a visitor looks for first, chosen by the kind of place; each comes from data the place already publishes.
export function placeFacts(detail: PublicDetail, requested: 'es' | 'en'): PlaceFacts {
  const of = (kind: string) => detail.items.filter((item) => item.kind === kind);
  const quotes = (kind: string) => of(kind).flatMap((item) => item.quotes);
  return {
    admission: detail.kind !== 'attraction' ? null : detail.admissionMode === 'free' ? 'free' : lowest(quotes('admission'), ['person', 'visit']),
    hours: detail.kind === 'lodging' ? null : publicText(detail.texts, 'hours', requested),
    nightlyFrom: detail.kind === 'lodging' ? lowest(quotes('room'), ['night', 'room_night']) : null,
    featuredDishes: detail.kind !== 'restaurant' ? [] : of('dish').filter((dish) => dish.featured)
      .flatMap((dish) => { const label = publicText(dish.texts, 'name', requested); return label ? [label] : []; })
  };
}
