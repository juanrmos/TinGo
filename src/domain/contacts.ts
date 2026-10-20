export interface Contact {
  readonly id: string;
  readonly type: 'phone' | 'whatsapp';
  readonly number: string;
  readonly order: number;
}

// Canonical international form only. Syntax validation does not verify reachability.
const internationalNumber = /^\+[1-9]\d{6,14}$/;

export function parseContacts(value: unknown): readonly Contact[] {
  if (!Array.isArray(value)) throw new TypeError('Contacts must be an array.');
  const ids = new Set<string>();
  const contacts = value.map((record: unknown) => {
    if (!record || typeof record !== 'object') throw new TypeError('Invalid contact.');
    const contact = record as Contact;
    if (typeof contact.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(contact.id) || ids.has(contact.id) ||
        (contact.type !== 'phone' && contact.type !== 'whatsapp') ||
        typeof contact.number !== 'string' || !internationalNumber.test(contact.number) ||
        !Number.isSafeInteger(contact.order) || contact.order < 0) {
      throw new TypeError('Invalid or duplicate contact.');
    }
    ids.add(contact.id);
    return Object.freeze({ id: contact.id, type: contact.type, number: contact.number, order: contact.order });
  });
  // Compare stable ASCII identifiers, independently of the user's language.
  return Object.freeze(contacts.sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
}

export function contactUrl(contact: Pick<Contact, 'type' | 'number'>): string {
  if (typeof contact.number !== 'string' || !internationalNumber.test(contact.number)) {
    throw new TypeError('A canonical international contact number is required.');
  }
  if (contact.type === 'phone') return `tel:${contact.number}`;
  if (contact.type === 'whatsapp') return `https://wa.me/${contact.number.slice(1)}`;
  throw new TypeError('Unsupported contact type.');
}
