import type { ContentDifference } from '../../domain/catalog/content-comparison';
import type { CatalogWorkspace } from '../../application/catalog/workspace-service';
import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { WorkspaceMessageKey } from '../../i18n/workspace-messages';

// Internal column and table names, shown to reviewers as field labels.
const labels: Record<string, WorkspaceMessageKey> = {
  root: 'workspaceComparisonRoot', translations: 'workspaceComparisonTranslations', place_translations: 'workspaceComparisonPlaceTranslations',
  place_contacts: 'workspaceComparisonContacts', place_media: 'workspaceComparisonMedia', place_media_translations: 'workspaceComparisonMediaTranslations',
  place_sources: 'workspaceComparisonSources', menu_sections: 'workspaceComparisonMenuSections', menu_section_translations: 'workspaceComparisonMenuSectionTranslations',
  price_items: 'workspaceComparisonPriceItems', price_item_translations: 'workspaceComparisonPriceItemTranslations', price_quotes: 'workspaceComparisonPriceQuotes',
  price_quote_translations: 'workspaceComparisonPriceQuoteTranslations', lodging_details: 'workspaceComparisonLodging', lodging_translations: 'workspaceComparisonLodgingTranslations',
  place_features: 'workspaceComparisonFeatures', place_feature_translations: 'workspaceComparisonFeatureTranslations',
  category_id: 'workspaceComparisonCategory', business_id: 'workspaceComparisonBusiness', media_id: 'workspaceComparisonImage', source_id: 'workspaceComparisonSource',
  kind: 'workspaceComparisonKind', icon_key: 'workspaceComparisonIcon', latitude: 'workspaceComparisonLatitude', longitude: 'workspaceComparisonLongitude',
  arrival_latitude: 'workspaceComparisonArrivalLatitude', arrival_longitude: 'workspaceComparisonArrivalLongitude', arrival_verified_at: 'workspaceComparisonArrivalVerified',
  verified_at: 'workspaceComparisonVerified', source_checked_on: 'workspaceComparisonSourcesChecked', amount_min: 'workspaceComparisonAmountMin',
  amount_max: 'workspaceComparisonAmountMax', currency_code: 'workspaceComparisonCurrency', charging_unit: 'workspaceComparisonChargingUnit',
  price_kind: 'workspaceComparisonPriceKind', checked_on: 'workspaceComparisonCheckedOn', valid_from: 'workspaceComparisonValidFrom', valid_until: 'workspaceComparisonValidUntil',
  display_order: 'workspaceComparisonDisplayOrder', is_primary: 'workspaceComparisonPrimary', is_featured: 'workspaceComparisonFeatured', alt_text: 'workspaceComparisonAltText',
  admission_mode: 'workspaceComparisonAdmission', features_text: 'workspaceComparisonFeaturesText', menu_section_id: 'workspaceComparisonMenuSection',
  booking_url: 'workspaceComparisonBookingUrl', stay_note: 'workspaceComparisonStayNote', visit_notes: 'workspaceComparisonVisitNotes', access_text: 'workspaceComparisonAccess',
  hours_text: 'workspaceComparisonHours', admission_text: 'workspaceComparisonAdmissionText', audience_code: 'workspaceComparisonAudience', audience_label: 'workspaceComparisonAudienceLabel',
  item_id: 'workspaceComparisonItemReference', quote_id: 'workspaceComparisonQuoteReference', section_id: 'workspaceComparisonSectionReference', feature_id: 'workspaceComparisonFeatureReference',
  id: 'workspaceComparisonItemReference'
};
function describe(language: WorkspaceLanguage, segment: string): HTMLElement {
  const node = document.createElement('span');
  if (segment.startsWith('row:')) {
    const [, index, locale] = segment.split(':');
    if (locale === 'es') language.set(node, 'workspaceEditorLocaleSpanish');
    else if (locale === 'en') language.set(node, 'workspaceEditorLocaleEnglish');
    else language.set(node, 'workspaceComparisonItem', { number: Number(index) });
  } else if (labels[segment]) language.set(node, labels[segment]);
  else language.set(node, 'workspaceComparisonUnknownField', { name: segment });
  return node;
}
// Scalar text nodes retain exact decimal strings, line breaks and untrusted
// markup without interpreting any proposed content as HTML.
export function renderContentComparison(target: HTMLElement, language: WorkspaceLanguage, differences: ContentDifference[], catalog: CatalogWorkspace) {
  target.replaceChildren();
  if (!differences.length) { const text = document.createElement('p'); language.set(text, 'workspaceComparisonNoChanges'); target.append(text); return; }
  const list = document.createElement('dl'); list.className = 'content-comparison';
  for (const difference of differences) {
    const group = document.createElement('div'), title = document.createElement('dt'), values = document.createElement('dd');
    difference.path.forEach((segment, index) => { if (index) title.append(' › '); title.append(describe(language, segment)); });
    const field = difference.path.at(-1);
    for (const [caption, value] of [['workspaceComparisonBefore', difference.before], ['workspaceComparisonAfter', difference.after]] as const) {
      const row = document.createElement('p'), heading = document.createElement('strong'), text = document.createElement('span');
      row.dataset.side = caption === 'workspaceComparisonBefore' ? 'before' : 'after';
      language.set(heading, caption);
      const reference = field === 'category_id' ? catalog.categories.find(item => item.entityId === value)?.name :
        field === 'business_id' ? catalog.businesses.find(item => item.id === value)?.name :
          field === 'media_id' ? catalog.media.find(item => item.id === value)?.credit :
            field === 'source_id' ? catalog.sources.find(item => item.id === value)?.title : undefined;
      if (value === undefined) language.set(text, 'workspaceComparisonNotPresent');
      else if (value === null) language.set(text, 'workspaceComparisonNotSet');
      else if (typeof value === 'boolean') language.set(text, value ? 'workspaceCommonYes' : 'workspaceCommonNo');
      else text.textContent = reference ? `${reference} (${value})` : String(value);
      row.append(heading, ' ', text); values.append(row);
    }
    group.append(title, values); list.append(group);
  }
  target.append(list);
}
