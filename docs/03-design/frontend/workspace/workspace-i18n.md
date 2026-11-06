# Workspace translations (Spanish / English)

Status: implemented 2026-10-29. The private workspace (login, password change, session
recovery and every role's tasks) is translated through key/value dictionaries. Spanish is the
default; English is selected in Settings → General.

## Where things live

| Piece | Location |
| --- | --- |
| Dictionaries (identical keys and parameters) | `src/i18n/workspace-es.json`, `src/i18n/workspace-en.json` |
| Typed translator, plural/date/number formatting | `src/i18n/workspace-messages.ts` |
| Preference controller (`tingo.workspace.locale`, default `es`) | `src/i18n/workspace-locale.ts` (reuses `createLocaleController`) |
| Presentation labels for roles, states, price vocabulary | `src/i18n/workspace-labels.ts` |
| Astro helper rendering Spanish plus re-render attributes | `src/i18n/workspace-markup.ts` |
| Browser binding (`createWorkspaceLanguage`) | `src/ui/settings/workspace-language.ts` |

The preference is independent of the public map key `tingo.locale`. Browser languages never
select the workspace language; an invalid stored value falls back to Spanish and blocked storage
still allows switching for the session.

## How it works

- Astro renders Spanish and marks translated elements with `data-i18n` (+ `data-i18n-params`)
  or `data-i18n-attrs` (aria-label, placeholder, alt, title).
- Controllers never assign user-facing literals. They call `language.set(element, key, params)`,
  `language.attribute(...)`, `language.clear(element)` or `language.text(key)` (confirmations).
  The key and parameters stay on the element, so a language change rewrites only presentation:
  values, drafts, focus, open sections and in-flight requests are untouched, and messages already
  visible or arriving later use the active language. Nothing is refetched.
- Everything is inserted as text or attributes; the unit suite rejects `innerHTML`-style APIs.
- Parameters may be strings, numbers (`Intl.NumberFormat`), `{ utc }` / `{ utcDay }` dates
  (`Intl.DateTimeFormat`, UTC, unparseable values kept as received) or `{ message: key }` for
  nested labels such as roles and states.
- Plurals use `{count, plural, one {# item} other {# items}}`.
- API error codes map to keys in each controller; unknown codes use that area's localized
  "unavailable" key.
- Where a control shows a stored name next to a message (for example "Withdraw: {name}"),
  only the message is translated.

## Adding or changing text

1. Add the key with the `workspace<Area><Meaning>` prefix to **both** JSON files, with the same
   parameters (full sentences; never concatenate translated fragments).
2. Use it from the component (`{...i('key')}` + `{t('key')}`) or controller (`language.set`).
3. Run `node --test "tests/unit/i18n/*.test.mjs"`. It checks key/parameter parity, non-empty
   values, that every key referenced in `src/components`, `src/ui` and `src/i18n` exists and is used,
   plural/date/number output, preference rules and the no-HTML rule.
4. Browser suite `tests/browser/workspace-language-browser.py` (isolated access fixture)
   covers Spanish default, persistence, all roles, preserved form/focus/dirty state, an in-flight
   request and 320–1440px fit. Other workspace browser scripts pin English through
   `use_english_workspace` in `tests/browser/browser_controls.py`.

## Text that is deliberately not translated

- Data entered by users or stored in the catalog: place, business, category and source names,
  emails, IDs, notes, photo credits, evidence and price item/audience text (the Spanish or English
  translation matching the active language is chosen when available, never machine-translated).
- Native browser UI, such as the "leave page" prompt, date-picker and file-chooser text.
- Plain-text HTTP fallbacks produced by the server before any page exists
  (`src/server/identity/access-pages.ts`, `login.astro`, `workspace.astro` 503 responses): the
  server cannot read the browser preference.
- Language names in the selector (Español, English), shown in their own language.
- Technical field names with no mapping in the comparison view appear as "Other field ({name})".
