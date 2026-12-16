export const roundCoordinate = (value: number) => Number(value.toFixed(6));

export const todayDate = (): string => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export const endOfTodayLocal = (): string => `${todayDate()}T23:59`;

export const nowLocalDateTime = (): string => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

// Safe HTTP/HTTPS pattern matching database tingo_review.safe_url().
export const SAFE_HTTP_URL_PATTERN = 'https?://[A-Za-z0-9][A-Za-z0-9.-]*(:[0-9]{1,5})?(/[^\\s]*)?';

// Strict E.164 pattern matching database place_contacts CHECK.
export const E164_PHONE_PATTERN = '^\\+[1-9][0-9]{6,14}$';

// Currency amount pattern matching database write_place CHECK.
export const CURRENCY_AMOUNT_PATTERN = '^[0-9]{1,10}(\\.[0-9]{1,2})?$';

export function normalizePhoneNumber(raw: string): string {
  const compact = raw.replace(/[\s().-]+/g, '').trim();
  if (!compact) return '';
  if (/^9[0-9]{8}$/.test(compact)) return `+51${compact}`;
  if (/^51[1-9][0-9]{7,8}$/.test(compact)) return `+${compact}`;
  return compact.startsWith('+') ? `+${compact.slice(1).replace(/\D/g, '')}` : compact;
}

export function normalizeHttpUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[A-Za-z0-9][A-Za-z0-9.-]*\.[A-Za-z]{2,}(?:[:/?#].*)?$/.test(trimmed)) return `https://${trimmed}`;
  return trimmed;
}

export function normalizeCurrencyAmount(raw: string): string {
  const cleaned = raw.trim().replace(/,/g, '.').replace(/[^0-9.]/g, '');
  if (!cleaned) return '';
  const dot = cleaned.indexOf('.');
  if (dot < 0) return cleaned.slice(0, 10);
  const whole = (cleaned.slice(0, dot) || '0').slice(0, 10);
  const frac = cleaned.slice(dot + 1).replace(/\./g, '').slice(0, 2);
  return frac.length ? `${whole}.${frac}` : whole;
}

export function normalizePositiveInteger(raw: string, min = 1, max = 50): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  const num = Math.max(min, Math.min(max, Math.trunc(Number(digits))));
  return Number.isFinite(num) ? String(num) : '';
}

export const COORD_KEY_RE = /^[0-9.,-]$/;
export const PHONE_KEY_RE = /^[0-9+\s().-]$/;
export const DIGIT_KEY_RE = /^[0-9]$/;
export const CURRENCY_KEY_RE = /^[0-9.,]$/;

export function isControlOrShortcutKey(event: KeyboardEvent): boolean {
  return event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1;
}

export function sanitizeCoordinateInput(raw: string): string {
  const normalized = raw.trim().replace(/,/g, '.');
  if (!normalized) return '';
  const negative = normalized.startsWith('-');
  const unsigned = normalized.replace(/[^0-9.]/g, '');
  if (!unsigned) return negative ? '-' : '';
  const dot = unsigned.indexOf('.');
  if (dot < 0) return `${negative ? '-' : ''}${unsigned.slice(0, 3)}`;
  const whole = (unsigned.slice(0, dot) || '0').slice(0, 3);
  const frac = unsigned.slice(dot + 1).replace(/\./g, '').slice(0, 6);
  return `${negative ? '-' : ''}${whole}.${frac}`;
}

export function sanitizePhoneInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '').slice(0, 15);
  return hasPlus ? `+${digits}` : digits;
}

export function sanitizeCurrencyAmountInput(raw: string): string {
  const normalized = raw.replace(/,/g, '.').replace(/[^0-9.]/g, '');
  if (!normalized) return '';
  const dot = normalized.indexOf('.');
  if (dot < 0) {
    const collapsed = normalized.replace(/^0+(?=\d)/, '');
    return collapsed.slice(0, 10);
  }
  const rawWhole = normalized.slice(0, dot).replace(/^0+(?=\d)/, '') || '0';
  const whole = rawWhole.slice(0, 10);
  const frac = normalized.slice(dot + 1).replace(/\./g, '').slice(0, 2);
  return `${whole}.${frac}`;
}

export function sanitizePositiveIntegerInput(raw: string, _min = 1, max = 50): string {
  const digits = raw.replace(/\D/g, '').replace(/^0+/, '');
  if (!digits) return '';
  const parsed = Number(digits);
  if (!Number.isFinite(parsed) || parsed < 1) return '';
  return parsed > max ? String(max) : String(Math.trunc(parsed));
}

export function sanitizeHttpUrlInput(raw: string): string {
  return raw.replace(/[\u0000-\u0020\u007F]+/g, '');
}

export function sanitizeSingleLineText(raw: string, maxLength = 10000): string {
  return raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[\u0000-\u001F\u007F]+/g, '')
    .slice(0, maxLength);
}

const TRANSLATION_PLACEHOLDERS: Record<string, { es: string; en: string }> = {
  'translations.name': {
    es: 'Texto (máx. 160) · Ej. Atractivos naturales',
    en: 'Text (max 160) · e.g. Natural attractions'
  },
  'place_translations.name': {
    es: 'Ej. Cueva de las Lechuzas (máx. 160)',
    en: 'e.g. Cave of the Owls (max 160)'
  },
  'place_translations.hours_text': {
    es: 'Ej. Lun a dom, 8:00–17:00',
    en: 'e.g. Daily, 8:00 AM–5:00 PM'
  },
  'place_translations.description': {
    es: 'Descripción · Ej. Caverna de piedra caliza en el Parque Nacional Tingo María...',
    en: 'Description · e.g. Limestone cavern in Tingo Maria National Park...'
  },
  'place_translations.visit_notes': {
    es: 'Notas · Ej. Llevar calzado antideslizante y linterna.',
    en: 'Notes · e.g. Bring non-slip footwear and a flashlight.'
  },
  'place_translations.access_text': {
    es: 'Acceso · Ej. A 6 km de Tingo María por la vía a Monzón.',
    en: 'Access · e.g. 6 km from Tingo Maria along the Monzon road.'
  },
  'place_translations.admission_text': {
    es: 'Detalle · Ej. Boletería SERNANP en el ingreso; menores de 5 años gratis.',
    en: 'Details · e.g. SERNANP ticket booth at entry; children under 5 free.'
  },
  'place_media_translations.alt_text': {
    es: 'Texto alternativo · Ej. Vista frontal del atractivo rodeado de vegetación.',
    en: 'Alt text · e.g. Front view of the attraction surrounded by forest.'
  },
  'menu_section_translations.name': {
    es: 'Ej. Platos de fondo (máx. 160)',
    en: 'e.g. Main courses (max 160)'
  },
  'price_item_translations.name': {
    es: 'Ej. Habitación doble / Juane',
    en: 'e.g. Double room / Juane'
  },
  'price_item_translations.features_text': {
    es: 'Descripción · Ej. Incluye desayuno regional, baño privado y ventilador.',
    en: 'Description · e.g. Includes regional breakfast, private bathroom, and fan.'
  },
  'price_quote_translations.audience_label': {
    es: 'Ej. Adultos nacionales / Niños',
    en: 'e.g. Domestic adults / Children'
  },
  'price_quote_translations.note': {
    es: 'Nota opcional · Ej. Tarifa sujeta a presentación de DNI o carné.',
    en: 'Optional note · e.g. Rate requires valid ID or student card.'
  },
  'lodging_translations.stay_note': {
    es: 'Condiciones · Ej. Check-in 14:00, check-out 12:00.',
    en: 'Conditions · e.g. Check-in 2:00 PM, check-out 12:00 PM.'
  },
  'place_feature_translations.description': {
    es: 'Servicio o facilidad · Ej. Estacionamiento privado para visitantes',
    en: 'Service or amenity · e.g. Private visitor parking'
  }
};

export function getTranslationPlaceholder(table: string, key: string, locale: 'es' | 'en'): string {
  const entry = TRANSLATION_PLACEHOLDERS[`${table}.${key}`] ?? TRANSLATION_PLACEHOLDERS[key];
  if (entry) return entry[locale];
  return locale === 'es' ? 'Texto en español' : 'Text in English';
}
