import es from './es.json' with { type: 'json' };
import en from './en.json' with { type: 'json' };
import type { Locale } from './locale';

export type MessageKey = keyof typeof es;
type MessageParameters = Readonly<Record<string, string | number>>;
export type Translator = (key: MessageKey, parameters?: MessageParameters) => string;
const dictionaries: Record<Locale, Record<MessageKey, string>> = { es, en };

export function message(locale: Locale, key: MessageKey, parameters: MessageParameters = {}): string {
  return dictionaries[locale][key].replace(/\{(\w+)\}/g, (_, name: string) => {
    if (!Object.hasOwn(parameters, name)) throw new Error(`Missing message parameter: ${name}`);
    return String(parameters[name]);
  });
}
