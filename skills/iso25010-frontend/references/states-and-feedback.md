# States, feedback, content

Contents: component states · data states · confirmation and undo · validation timing · copy · i18n and formats

## Component states (all interactive elements)
default · hover · `:focus-visible` · active/pressed · disabled · selected/current · loading · error · success.
- Hover must not be the only way to reveal an action (touch, keyboard).
- Disabled controls explain why (help text or tooltip reachable by keyboard) when the reason is not obvious.

## Data states (every data region)
| State | Requirement |
|---|---|
| Loading | Skeleton or spinner after 300 ms delay; keep layout stable (no CLS); `aria-busy` |
| Empty (first use) | Explain what goes here and provide the next action |
| No results | Say which filters/search caused it and offer "Clear filters" |
| Error | What failed, why if known, how to fix, Retry action; no raw stack traces |
| Partial/stale | Show "Updated {time}" and a Refresh action; state limitations (e.g. "first day is partial") |
| Success | Confirmation that names the object ("Proposal submitted for review") |
| Forbidden | Explain missing permission and who can grant it |
| Offline | Detect and show banner; queue or preserve input where possible |

## Confirmation and undo
- Reversible actions: execute and offer Undo (toast, 8 s).
- Irreversible/destructive: confirmation dialog naming object and consequence; require typing the name only for very high impact.
- Approval workflows (draft → review → approved): always show current status badge, who acts next, and what is published meanwhile ("Published information stays unchanged until approval").

## Validation timing
- Do not show errors while the user is typing the first time. Validate on blur, then live-revalidate once the field is invalid. On submit validate all and focus the first error.
- Error text pattern: "{Field} {problem}. {How to fix}." Example: "Price must be a number greater than 0. Enter 12.50."

## Copy
- Plain verbs, active voice, sentence case, no jargon from the system ("catalog change request" instead of "draft entity").
- Buttons: verb + object. Titles: noun phrase. Helper text: one short sentence.
- Errors do not apologize or blame; empty states invite action.
- Avoid duplicate meaning in stacked headings and subtitles.

## i18n and formats
- One UI language per locale. Externalize strings; avoid concatenated sentences; allow 30–40% text expansion; support RTL if relevant.
- Dates `YYYY-MM-DD` or locale format via `Intl`; always state the time zone when ambiguous (UTC/local). Numbers/currency via `Intl.NumberFormat`.
- User-generated data (e.g., place names in another language) is displayed as is; do not translate silently; mark language with `lang` attribute when different from the page.
