type TextRow = Record<string, string | number | boolean | null | undefined>;

// Phrase substitutions cover recurring tourism labels (days, hours, admission cues); narrative prose falls back cleanly to the Spanish draft.
const PHRASE_REPLACEMENTS: readonly [RegExp, string][] = [
  [/\btodos los d[ií]as\b/gi, 'Every day'],
  [/\blunes a domingo\b/gi, 'Monday to Sunday'],
  [/\blunes a s[aá]bado\b/gi, 'Monday to Saturday'],
  [/\blunes a viernes\b/gi, 'Monday to Friday'],
  [/\bs[aá]bados y domingos\b/gi, 'Saturdays and Sundays'],
  [/\bfines de semana\b/gi, 'Weekends'],
  [/\bferiados\b/gi, 'holidays'],
  [/\b24 horas\b/gi, '24 hours'],
  [/\babierto\b/gi, 'Open'],
  [/\bcerrado\b/gi, 'Closed'],
  [/\bentrada gratuita\b/gi, 'Free admission'],
  [/\bentrada libre\b/gi, 'Free entry'],
  [/\bingreso libre\b/gi, 'Free entry'],
  [/\bprevia reserva\b/gi, 'by prior reservation'],
  [/\bcon reserva\b/gi, 'with reservation'],
  [/\badultos\b/gi, 'Adults'],
  [/\bni[ñn]os\b/gi, 'Children'],
  [/\bestudiantes\b/gi, 'Students'],
  [/\bextranjeros\b/gi, 'Foreign visitors'],
  [/\bnacionales\b/gi, 'Domestic visitors'],
  [/\bdesayuno incluido\b/gi, 'Breakfast included'],
  [/\bestacionamiento\b/gi, 'Parking'],
  [/\bservicios higi[eé]nicos\b/gi, 'Toilets'],
  [/\bgu[ií]a disponible\b/gi, 'Guide available']
];

export function adaptSpanishToEnglishBase(value: string): string {
  let result = value.trim();
  if (!result) return '';
  for (const [pattern, replacement] of PHRASE_REPLACEMENTS) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

export function copySpanishToEnglishFields(
  spanish: TextRow,
  english: TextRow,
  keys: readonly string[],
  skipKeys: readonly string[] = []
): string[] {
  const updated: string[] = [];
  for (const key of keys) {
    if (skipKeys.includes(key)) continue;
    const existing = String(english[key] ?? '').trim();
    const source = String(spanish[key] ?? '').trim();
    if (existing || !source) continue;
    // Keep proper place/dish/section names unchanged; translate common structured phrases for descriptive/schedule fields.
    english[key] = key === 'name' ? source : adaptSpanishToEnglishBase(source);
    updated.push(key);
  }
  return updated;
}
