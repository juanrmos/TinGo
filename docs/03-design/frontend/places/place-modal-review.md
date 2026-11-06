# Tourist place modal — local review

Owner request, 2026-10-19: keep the map visible behind a blurred/translucent backdrop;
open each place in a modal; prioritize tourist information; remove visible coordinate
records; show admission references, directions and Internet-sourced photographs.
This supersedes the standalone page presentation and the earlier exclusion of
admission prices for this local slice. Non-fixed services/booking remain outside scope.

## Implemented interaction and content

- Shared Astro discovery shell retains the actual map when opening details from its
  place card. Fetch the static public article, open one native dialog and push the
  stable place URL. No iframe, second map or duplicate map session.
- Direct public links render the same article in HTML before scripts run, with a map
  shell behind it. No automatic geolocation runs on this entry, even if map/catalog
  setup fails. Closing preserves selection and leaves explicit Locate available.
- Escape, close control and backdrop dismiss the dialog. Focus returns to View place;
  Tab/Shift+Tab remain in the dialog. Locale changes replace the current modal history
  entry so one close returns to the map. Browser back/forward and reload resolve URLs.
- Photo, name, description, admission references, hours and arrival guidance are the
  primary content. Sticky directions/share actions remain available while scrolling.
  Raw marker coordinates are removed from the visitor article. Source/credit/date
  information remains in a closed-by-default details section.
- Reference admission/hours come from the source review, not a live ticket system.
  Existing differing tariff references remain documented in place-content-research.md.
  The visitor copy asks users to confirm current prices/access. No arrival coordinate
  is newly verified, no Google Maps origin is substituted, and no route is calculated.
- Local images use intrinsic dimensions and no hotlinks. The backdrop is a light
  overlay with 6px blur of the existing map; reduced motion disables the short reveal.

## Image provenance and restrictions

Downloaded at the owner's explicit request and inspected locally on 2026-10-19.
Bytes are retained unchanged; CSS crops the display only. No generated/substitute
place images are used. Captions describe the selected actual-source photographs.

| Local asset | Source and provenance | Size / SHA-256 | Reuse status |
| --- | --- | --- | --- |
| public/images/places/cueva-lechuzas.jpg | [Commons file](https://commons.wikimedia.org/wiki/File:Cueva_de_las_Lechuzas.jpg), Iselakatharine; 1280px rendition from upload.wikimedia.org, photograph dated 2016-09-16 | 154707 bytes; 5bfe457a053fe1ffad379c664ae3928b2f8ff0f84ad1cdf63fe1857ce01b9c2c | CC BY-SA 4.0 stated by source; source/author and [license](https://creativecommons.org/licenses/by-sa/4.0/) linked in credits. |
| public/images/places/gloriapata.jpg | [Civitatis Gloriapata gallery](https://www.civitatis.com/es/tingo-maria/excursion-gloriapata/); image URL https://www.civitatis.com/f/peru/tingo-maria/galeria/catarata-gloriapata.jpg | 67648 bytes; b6c3a1173379f7beb390291096dba3b5a1d91781a9a860159575dbac1a6e99ab | Local evaluation reference only. No reusable license or photographer permission was established; Civitatis is credited as the source, not asserted to be the photographer. |
| public/images/places/honolulu.jpg | [Civitatis Honolulo gallery](https://www.civitatis.com/es/tingo-maria/excursion-catarata-honolulo/); image URL https://cdn2.civitatis.com/peru/tingo-maria/galeria/visitando-honolulo.jpg | 74718 bytes; f5dc1701413fd05c455bd19237f7943270854de20ec64272dc06a45b36a3454a | Local evaluation reference only; reuse permission/rights-holder confirmation remains unresolved. |

The two Civitatis photographs must be licensed or replaced with approved photographs
before publishing/distributing the site. No public deployment or push is authorized;
do not infer reuse rights from downloading or attribution. This is a concrete media
limitation of the local review, not an approval to release those photographs.

## Review findings and verification

| Finding | User impact | Acceptance evidence |
| --- | --- | --- |
| UX-ISSUE-001: coordinate-led page | Useful travel facts were less prominent | Article now has photo/description/admission/directions and no coordinate definition list |
| UX-ISSUE-002: details discarded map context | Returning interrupted browsing | Modal browser check retains document token, selected place and 1 km radius |
| UX-ISSUE-003: focus cycled through browser chrome | Keyboard orientation weakened | Explicit boundary cycling; 12 Tab presses remain inside modal; Escape restores focus |

No accessibility certification, current access guarantee, fresh performance acceptance
or production readiness is claimed. Safari, screen readers and actual native sharing
remain manual follow-ups. Product identity context is recorded in PRODUCT.md.

Executed: `npm.cmd run check`, 46 passing unit tests, `npm.cmd run build`,
`npm.cmd run test:public-content` and `npm.cmd run test:dev-build` (one integration
test each), generated public-output inspection, modal browser checks at two sizes,
four category cases, two provincial viewport cases and 21 mocked geolocation cases.
Browser suites reported zero external requests/page errors. Mobile and desktop
screenshots were inspected; the modal stays inside the viewport without horizontal
overflow. Numeric contrast calculation for text/button colors is recorded below.

WCAG luminance-formula spot checks: main ink `#18392d` on white = 12.64:1;
secondary ink `#47634f` on white = 6.63:1; white on the `#175e42` primary button =
7.73:1. These checks cover the identified text/color pairs, not full WCAG conformance.

The owner also requested the Impeccable update: `npx.cmd impeccable update` completed,
reporting two user-level skills updated to v4.7.0 and engine v0.1.16. The installed
session guidance was used for this change; no app dependency was added.
