# Audit checklist and scoring

Score each area 0-3: 0 absent or broken, 1 weak, 2 adequate, 3 robust.
Record evidence (file, screen, viewport, observed behavior) for every score.
Mark each item observed or inferred. Separate functional failures from visual polish.
Do not label an aesthetic preference as an accessibility failure.

## Areas

| # | Area | Check |
| --- | --- | --- |
| 1 | Task clarity | Purpose, primary action and next step are obvious. |
| 2 | Information hierarchy | Headings, grouping and emphasis match priority. |
| 3 | Tables and lists | Headers, search/filter, pagination, row actions, overflow. |
| 4 | Forms | Labels, validation, error mapping, safe submission, unsaved changes. |
| 5 | States | Loading, empty, no-results, error, permission-denied, success. |
| 6 | Navigation and shell | Active state, labels, permission-aware display. |
| 7 | Consistency | Tokens, variants and terminology repeat across modules. |
| 8 | Accessibility | Semantics, keyboard, focus order and return, contrast, target size, names. |
| 9 | Responsive | 320/360/768/1440 px, 200% zoom, no hidden critical controls. |
| 10 | Internationalization | All text from dictionaries; both locales fit the layout. |
| 11 | Data honesty | Metrics, timestamps and states are shown as stored. |
| 12 | Safety | Destructive actions confirmed; authorization not UI-only. |

## Output table

| Screen | Finding | Evidence | Severity (P0-P3) | Suggested fix | Risk | Effort | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- |

Severity: P0 blocks a core task or loses data; P1 breaks a task for some users;
P2 degrades efficiency or clarity; P3 polish.

## Acceptance before marking done
- Typecheck, unit tests and relevant browser suites pass; failures that pre-existed are reported separately.
- Keyboard flow, focus return, mobile overflow and critical paths checked by hand or by test.
- Report what was tested, what was not, changed files and remaining risks.
