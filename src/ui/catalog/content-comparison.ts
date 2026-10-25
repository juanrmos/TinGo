import type { ContentDifference } from '../../domain/catalog/content-comparison';
import type { CatalogWorkspace } from '../../application/catalog/workspace-service';

const labels: Record<string, string> = {
  root: 'Place and location', translations: 'Category names', place_translations: 'Name and visitor information',
  place_contacts: 'Contacts', place_media: 'Images', place_media_translations: 'Image descriptions', place_sources: 'Reference sources',
  menu_sections: 'Menu sections', menu_section_translations: 'Menu section names', price_items: 'Rooms, dishes and admission',
  price_item_translations: 'Item names and descriptions', price_quotes: 'Prices', price_quote_translations: 'Price labels and notes',
  lodging_details: 'Booking and stay information', lodging_translations: 'Stay notes', place_features: 'Features', place_feature_translations: 'Feature descriptions',
  category_id: 'Category', business_id: 'Business', media_id: 'Image', source_id: 'Source', kind: 'Type', icon_key: 'Icon',
  latitude: 'Map latitude', longitude: 'Map longitude', arrival_latitude: 'Entrance latitude', arrival_longitude: 'Entrance longitude',
  arrival_verified_at: 'Entrance verified on', verified_at: 'Information verified on', source_checked_on: 'Sources checked on',
  amount_min: 'Amount / from amount', amount_max: 'Maximum amount', currency_code: 'Currency', charging_unit: 'Price applies per',
  price_kind: 'Price format', checked_on: 'Checked on', valid_from: 'Valid from', valid_until: 'Valid until',
  display_order: 'Display order', is_primary: 'Primary image', is_featured: 'Highlighted dish', alt_text: 'Image description',
  admission_mode: 'Admission', features_text: 'Features or dish description', menu_section_id: 'Menu section',
  booking_url: 'Booking URL', stay_note: 'Stay notes', visit_notes: 'Visit notes', access_text: 'Access information',
  hours_text: 'Opening hours', admission_text: 'Admission notes', audience_code: 'Audience', audience_label: 'Who this price applies to',
  item_id: 'Item reference', quote_id: 'Price reference', section_id: 'Section reference', feature_id: 'Feature reference', id: 'Item reference'
};
function label(segment: string) {
  if (segment.startsWith('row:')) {
    const [, index, locale] = segment.split(':'); return locale === 'es' ? 'Spanish' : locale === 'en' ? 'English' : 'Item ' + index;
  }
  return labels[segment] ?? segment.replaceAll('_', ' ').replace(/^./, letter => letter.toUpperCase());
}
// Scalar text nodes retain exact decimal strings, line breaks and untrusted
// markup without interpreting any proposed content as HTML.
export function renderContentComparison(target: HTMLElement, differences: ContentDifference[], catalog: CatalogWorkspace) {
  target.replaceChildren();
  if (!differences.length) { const text = document.createElement('p'); text.textContent = 'No content values changed.'; target.append(text); return; }
  const list = document.createElement('dl'); list.className = 'content-comparison';
  for (const difference of differences) {
    const group = document.createElement('div'), title = document.createElement('dt'), values = document.createElement('dd');
    title.textContent = difference.path.map(label).join(' › ');
    const field = difference.path.at(-1);
    for (const [caption, value] of [['Before', difference.before], ['After', difference.after]] as const) {
      const row = document.createElement('p'), heading = document.createElement('strong'), text = document.createElement('span');
      heading.textContent = caption + ': ';
      const reference = field === 'category_id' ? catalog.categories.find(item => item.entityId === value)?.name :
        field === 'business_id' ? catalog.businesses.find(item => item.id === value)?.name :
          field === 'media_id' ? catalog.media.find(item => item.id === value)?.credit :
            field === 'source_id' ? catalog.sources.find(item => item.id === value)?.title : undefined;
      text.textContent = value === undefined ? 'Not present' : value === null ? 'Not set' : typeof value === 'boolean' ? value ? 'Yes' : 'No' : reference ? `${reference} (${value})` : String(value);
      row.append(heading, text); values.append(row);
    }
    group.append(title, values); list.append(group);
  }
  target.append(list);
}
