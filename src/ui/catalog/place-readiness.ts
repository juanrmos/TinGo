import type { WorkspaceMessageKey } from '../../i18n/workspace-messages';

export type PlaceStep = 'basic' | 'visitor' | 'media' | 'details';
export interface ReadinessIssue { step: PlaceStep; key: WorkspaceMessageKey }
type Row = Record<string, unknown>;

const rows = (state: Row, key: string): Row[] => Array.isArray(state[key]) ? state[key] as Row[] : [];
const has = (value: unknown) => value !== null && value !== undefined && String(value).trim() !== '';
const priced = (quote: Row) => ['exact', 'from', 'range'].includes(String(quote.price_kind));

// Advisory mirror of the publication rules the database enforces on submit (validate_content in
// database/migrations/1792627200006_content_review.sql). The server remains authoritative; this only tells the
// editor what is still missing. Province-boundary checks need the server's geometry and are not repeated here.
// When a registered source can be added on the operator's behalf (autoSource), references are not listed as pending.
export function placeReadiness(state: Row, autoSource = false): ReadinessIssue[] {
  const issues: ReadinessIssue[] = [];
  const add = (step: PlaceStep, key: WorkspaceMessageKey) => issues.push({ step, key });
  const root = (state.root ?? {}) as Row, kind = String(root.kind ?? '');
  if (!has(root.arrival_latitude) || !has(root.arrival_longitude)) add('basic', 'workspaceReadyArrival');
  if (!has(root.verified_at) || !has(root.source_checked_on) || !has(root.arrival_verified_at)) add('basic', 'workspaceReadyDates');
  if (kind === 'attraction' && (!has(root.admission_mode) || root.admission_mode === 'unknown')) add('basic', 'workspaceReadyAdmission');

  const spanish = rows(state, 'place_translations').find((row) => row.locale === 'es') ?? {};
  if (!has(spanish.description)) add('visitor', 'workspaceReadyDescription');
  if (has(root.business_id) && !has(root.address) && !has(spanish.access_text)) add('visitor', 'workspaceReadyAddress');

  const media = rows(state, 'place_media'), alt = rows(state, 'place_media_translations');
  if (!media.some((row) => row.is_primary && has(row.media_id))) add('media', 'workspaceReadyPrimaryImage');
  if (media.some((row) => !alt.some((t) => t.media_id === row.media_id && t.locale === 'es' && has(t.alt_text)))) add('media', 'workspaceReadyImageAlt');
  const sources = rows(state, 'place_sources');
  if (!autoSource && (!sources.length || sources.some((row) => !has(row.source_id) || !has(row.checked_on)))) add('media', 'workspaceReadySource');

  const items = rows(state, 'price_items'), quotes = rows(state, 'price_quotes'), itemText = rows(state, 'price_item_translations');
  const itemQuotes = (item: Row, units: string[]) => quotes.some((q) => q.item_id === item.id && priced(q) && units.includes(String(q.charging_unit)));
  if (kind === 'lodging') {
    const rooms = items.filter((item) => item.kind === 'room');
    if (!rooms.length || rooms.some((room) => !itemQuotes(room, ['night', 'room_night']))) add('details', 'workspaceReadyLodgingRoom');
  }
  if (kind === 'restaurant') {
    const dishes = items.filter((item) => item.kind === 'dish');
    const complete = (dish: Row) => itemQuotes(dish, ['dish']) && itemText.some((t) => t.item_id === dish.id && t.locale === 'es' && has(t.features_text));
    if (!dishes.some((dish) => dish.is_featured) || !dishes.every(complete)) add('details', 'workspaceReadyDish');
  }
  if (kind === 'attraction' && root.admission_mode === 'paid' && !items.some((item) => item.kind === 'admission' && itemQuotes(item, ['person', 'visit']))) add('details', 'workspaceReadyAdmissionPrice');
  const listed = new Set(sources.map((row) => row.source_id));
  if (!autoSource && quotes.some((q) => priced(q) && (!has(q.checked_on) || !listed.has(q.source_id)))) add('details', 'workspaceReadyQuote');
  return issues;
}

// Optional advice shown beside the missing requirements; it never blocks sending and is not counted as pending.
export function placeRecommendations(state: Row): ReadinessIssue[] {
  const tips: ReadinessIssue[] = [];
  const root = (state.root ?? {}) as Row, kind = String(root.kind ?? '');
  const spanish = rows(state, 'place_translations').find((row) => row.locale === 'es') ?? {};
  if (['lodging', 'restaurant', 'attraction'].includes(kind) && !rows(state, 'place_features').length) tips.push({ step: 'details', key: 'workspaceTipFeatures' });
  if (['restaurant', 'attraction'].includes(kind) && !has(spanish.hours_text)) tips.push({ step: 'visitor', key: 'workspaceTipHours' });
  if (['lodging', 'restaurant'].includes(kind) && !rows(state, 'place_contacts').length) tips.push({ step: 'details', key: 'workspaceTipContact' });
  return tips;
}
