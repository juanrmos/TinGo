import es from './workspace-es.json' with { type: 'json' };
import en from './workspace-en.json' with { type: 'json' };
import type { Locale } from './locale.ts';

export type WorkspaceMessageKey = keyof typeof es;
// Dates, timestamps and nested messages are described, not formatted, so a locale change can re-render them.
export type WorkspaceMessageParameter = string | number | { readonly utc: string } | { readonly utcDay: string } | { readonly message: WorkspaceMessageKey };
export type WorkspaceMessageParameters = Readonly<Record<string, WorkspaceMessageParameter>>;
export type WorkspaceTranslator = (key: WorkspaceMessageKey, parameters?: WorkspaceMessageParameters) => string;
const dictionaries: Record<Locale, Record<WorkspaceMessageKey, string>> = { es, en };

function closingBrace(template: string, open: number): number {
  for (let depth = 0, index = open; index < template.length; index++) {
    if (template[index] === '{') depth++;
    else if (template[index] === '}' && --depth === 0) return index;
  }
  throw new Error(`Unbalanced message template: ${template}`);
}

// Plural syntax: {count, plural, one {# account} other {# accounts}}; "=0" matches exactly zero.
function pluralChoices(body: string): Map<string, string> {
  const choices = new Map<string, string>();
  for (let index = 0; index < body.length;) {
    const open = body.indexOf('{', index);
    if (open < 0) break;
    const close = closingBrace(body, open);
    choices.set(body.slice(index, open).trim(), body.slice(open + 1, close));
    index = close + 1;
  }
  return choices;
}

function formatParameter(locale: Locale, value: WorkspaceMessageParameter): string {
  if (typeof value === 'number') return new Intl.NumberFormat(locale).format(value);
  if (typeof value === 'string') return value;
  if ('message' in value) return workspaceMessage(locale, value.message);
  // Instants are shown in Lima time (UTC-5, no daylight saving); UTC days are calendar buckets and stay UTC.
  // Unparseable values stay as received instead of failing the whole message.
  const [raw, date, options] = 'utc' in value
    ? [value.utc, new Date(value.utc), { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Lima' } as const]
    : [value.utcDay, new Date(`${value.utcDay}T00:00:00Z`), { dateStyle: 'medium', timeZone: 'UTC' } as const];
  return Number.isNaN(date.getTime()) ? raw : new Intl.DateTimeFormat(locale, options).format(date);
}

function render(locale: Locale, template: string, parameters: WorkspaceMessageParameters): string {
  let output = '';
  for (let index = 0; index < template.length;) {
    const open = template.indexOf('{', index);
    if (open < 0) { output += template.slice(index); break; }
    output += template.slice(index, open);
    const close = closingBrace(template, open);
    const inner = template.slice(open + 1, close);
    const plural = /^(\w+),\s*plural,/.exec(inner);
    const name = plural ? plural[1] : inner;
    if (!Object.hasOwn(parameters, name)) throw new Error(`Missing message parameter: ${name}`);
    const value = parameters[name];
    if (!plural) output += formatParameter(locale, value);
    else {
      if (typeof value !== 'number') throw new TypeError(`Plural parameter must be a number: ${name}`);
      const choices = pluralChoices(inner.slice(plural[0].length));
      const chosen = choices.get(`=${value}`) ?? choices.get(new Intl.PluralRules(locale).select(value)) ?? choices.get('other');
      if (chosen === undefined) throw new Error(`Missing plural choice for ${name}`);
      output += render(locale, chosen.replaceAll('#', formatParameter(locale, value)), parameters);
    }
    index = close + 1;
  }
  return output;
}

export function workspaceMessage(locale: Locale, key: WorkspaceMessageKey, parameters: WorkspaceMessageParameters = {}): string {
  return render(locale, dictionaries[locale][key], parameters);
}

export function createWorkspaceTranslator(locale: Locale): WorkspaceTranslator {
  return (key, parameters) => workspaceMessage(locale, key, parameters);
}

// Names of every parameter a template needs, including plural selectors and nested choices.
export function workspaceMessageParameters(template: string): string[] {
  const names = new Set<string>();
  for (let index = 0; index < template.length;) {
    const open = template.indexOf('{', index);
    if (open < 0) break;
    const close = closingBrace(template, open);
    const inner = template.slice(open + 1, close);
    const plural = /^(\w+),\s*plural,/.exec(inner);
    if (!plural) names.add(inner);
    else {
      names.add(plural[1]);
      for (const choice of pluralChoices(inner.slice(plural[0].length)).values()) workspaceMessageParameters(choice).forEach((name) => names.add(name));
    }
    index = close + 1;
  }
  return [...names].sort();
}
