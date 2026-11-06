# Public contact actions — INC-24

Implemented locally on 2026-10-19 from `develop` at `db1cfbd`, following the
owner's request to continue with the recommended contacts increment. Changes
are saved by the owner's subsequent local commit request; no push, deployment,
new package or message/call was performed.

## Objective and scope

Complete the public reader side of FR-008/016 and INV-14: configured phone and
WhatsApp actions, stable channel identity/order, visible selectable numbers,
copy/manual-copy recovery, and matching map-card/public-detail presentation.
Contact administration, ownership verification, persistence, withdrawal/cache
propagation and actual native-app availability remain separate work.

The implementation followed three steps: validate the optional catalog contract
and destinations; render the same configured contacts in map cards and static
articles; verify malformed data, order, clipboard races and responsive behavior.
The existing five-place catalog, place identities, coordinates and hotel rates
are unchanged. No channel is inferred from the existence of a mobile number.

## Public data contract

Optional `contacts` is an array of `{ id, type, number, order }`:

- `id`: stable within its place, unique, 1–64 lowercase ASCII letters/digits or
  hyphens, starting with a letter/digit. IDs are not display names.
- `type`: `phone` or `whatsapp` only.
- `number`: canonical `+` followed by 7–15 digits, first digit nonzero. This
  implementation accepts ordinary international public telephone numbers;
  extensions, local-only numbers, spaces and supplied URLs are rejected.
- `order`: nonnegative safe integer. Ascending order, then ascending ASCII ID,
  gives deterministic ordering, including multiple channels of the same type.

Missing/empty contacts omit the contact section. Malformed supplied contacts fail
catalog validation explicitly; they do not silently become invented or empty
channels. Parsing freezes the public array/records and strips extra metadata,
including private evidence and arbitrary destination URLs. Syntax validation
does not prove ownership, reachability or an active WhatsApp account.

`contactUrl` generates only `tel:+NUMBER` or `https://wa.me/NUMBER`, without
query parameters, prefilled messages or automatic sends. External WhatsApp links
open a new tab with `noopener noreferrer`. Numeric configuration is the single
source for both static and interactive content; the duplicate hotel phone field
and hotel-only contact renderer were removed.

## Real content and provenance

Official contact pages reviewed 2026-10-19:

| Place | Configured public channels | Evidence |
| --- | --- | --- |
| Shushupe Hotel | Phone `+51987604849` | [Official contact page](https://shushupehotel.pe/contactanos/) publishes that phone. No explicit WhatsApp destination was found in this reviewed page, so none is configured. |
| Grand Hotel Villa Rosa | Phone `+51941656297`; WhatsApp `https://wa.me/51941656297` | [Official contact page](https://grandhotelvillarosa.com/contacto) publishes the number and explicitly links to that WhatsApp destination. |
| Three attractions | None | No public contact was added without reviewed channel evidence. |

The existing hotel phone numbers were retained. Other landline numbers shown on
the sources were not added in this increment. The web fetch of the WhatsApp link
exposed its destination but could not follow the external redirect; this is not
proof of account/service availability. No message or phone call was made.

## Interaction and accessibility

Both views show a named phone/chat action, the actual selectable number as plain
text, and a 44x44 copy button when JavaScript is available. Desktop does not need
a `tel:` handler to read/select/copy a number. Without JavaScript, static public
pages retain their numbers and direct links; inactive copy controls stay hidden.

Missing or denied Clipboard API reveals a labelled read-only input and selects
the number for manual copying, with localized feedback. Selection, closing,
language changes and destruction invalidate earlier clipboard callbacks so old
failures cannot steal focus or change the replacement content. Phone/chat icons
are accompanied by text; localized accessible names include the place/number.
No contact action sends a message automatically.

## Verification

| Requirement / risk | Evidence |
| --- | --- |
| Safe shape/destinations, multiple same-type channels, tied order, absent contacts | Five new unit tests; test-only reserved fictional numbers, never public content |
| No private evidence/drafts in public output | Catalog/load tests and expanded isolated static-build scan, including a private-contact sentinel |
| Same real contacts in both languages without JavaScript | Contact browser checks for both hotels and absent attraction contacts |
| Keyboard, copy success/denial/missing API, stale callback suppression | Contact browser checks in both modal and map card |
| Responsive presentation and copyable desktop text | 320x568, 360x800, 1023x800, 1024x800 and 1440x900; screenshots visually inspected |
| Existing map/modal/location behavior | Context-card/public-place regressions and 18 mocked live-location scenarios |

Executed checks:

- `npm.cmd run check`: passed.
- `npm.cmd test`: 57 unit tests passed.
- `npm.cmd run test:dev-build`: passed, including the final production build and
  development dependency URL preservation.
- `npm.cmd run test:public-content`: isolated content build passed.
- `python tests/contacts-browser.py`: all no-JavaScript, five-viewport and
  multiple-channel scenarios passed.
- `python tests/place-card-browser.py`, `python tests/public-places-browser.py`
  and `python tests/geolocation-browser.py`: passed.

All browser checks used loopback traffic, disabled tiles and mocked geolocation;
actions were intercepted before invoking external phone/WhatsApp handlers.
Zero external requests and page errors. Evidence is ignored under
`.cache/contact-review/`; a Chromium GPU diagnostic log is preserved there and
is not application content.

The first unit run identified the earlier catalog-key whitelist; it now admits
optional contacts while retaining unchanged-coordinate/name assertions. Visual
review found a general dialog style stretching copy controls; an explicit 44px
width fixed it, and the browser suite now checks that dimension.

Native phone/WhatsApp handoff, real service availability and screen-reader review
remain manual checks. This is not WCAG certification. No persisted contact data
or database migration is involved; rollback is a focused revert of this increment.
Next first-increment work is the complete image/network/reconnect recovery and
integrated acceptance matrix (INC-25/30), before production readiness claims.
