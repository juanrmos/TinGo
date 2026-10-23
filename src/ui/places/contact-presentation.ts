import type { Contact } from '../../domain/catalog/contacts';
import type { Translator } from '../../i18n/messages';

export const contactIconPaths = {
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2Z',
  whatsapp: 'M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6A8.4 8.4 0 0 1 12.5 3h.5a8.5 8.5 0 0 1 8 8v.5Z',
  copy: 'M9 9h12v12H9z M5 15H3V3h12v2'
};

export function contactLabels(contact: Contact, name: string, text: Translator) {
  return {
    action: text(contact.type === 'phone' ? 'contactCall' : 'contactWhatsApp'),
    label: text(contact.type === 'phone' ? 'contactCallLabel' : 'contactWhatsAppLabel', { name, number: contact.number }),
    copy: text('contactCopyLabel', { channel: text(contact.type === 'phone' ? 'contactPhone' : 'contactWhatsApp'), number: contact.number }),
    number: text('contactNumberLabel', { channel: text(contact.type === 'phone' ? 'contactPhone' : 'contactWhatsApp'), number: contact.number })
  };
}

