# UX flows and wireframe brief — draft

Status: proposed structural design; no visual prototype or usability validation has been performed. The UX-flow and wireframe skills guide this brief. It does not authorize UI implementation. Requirement references are in [requirements.md](requirements.md).

## Information architecture and journeys

Confirmed contexts (F-13): on-site mobile tourism with weak rural connectivity and remote planning on desktop or mobile with good connectivity. Desktop is a first-class context within the mobile-first product. Confirmed D-10 requests explained one-shot location on eligible mobile entry; desktop, denied and unknown permission states use explicit Locate. Proposed journeys let a visitor browse without supplying location, select markers or categories, inspect cards, then obtain directions, contact, or share a place. Locale and radius are floating controls. No traditional navbar/sidebar. Admin login/catalog management are separate from public browsing. All layout details below remain proposed.

| Journey | Entry -> outcome | Recovery | Requirements |
| --- | --- | --- | --- |
| J-01 Nearby discovery | Open Tingo Maria -> explained mobile request under D-10, or explicit Locate on other entries -> default-radius map -> place card | Explicit retry after denial/failure; neutral outside-region view; expand radius or use all places | FR-001–006 |
| J-02 Explore elsewhere | Pan -> radius follows map center -> select a place | Recenter, widen radius, all places | FR-003–005 |
| J-03 Whole-province discovery | Floating discovery action -> all-places map or category grid -> list -> card | Below-minimum categories hidden; if none qualify, offer All places; return to previous map | FR-009 |
| J-04 Directions/contact | Card -> named external action -> provider/navigation app | Preserve TinGO context; explain external dependency when offline | FR-006–008, FR-014 |
| J-05 Change language | Language control -> Spanish/English -> same browsing context | In-memory selection if storage fails | FR-010 |
| J-06 Publish content | Admin login -> draft -> validate -> preview -> publish | Field errors, preserved form, reauthentication, retry | FR-011–013 |
| J-07 Plan before traveling | Open without location -> explore Tingo Maria -> Discover/categories -> compare places -> copy contact or share link | Neutral outside-region state, empty-category reset, keyboard/list alternative, selectable contact/link when clipboard or external handler fails; unavailable shared place returns to discovery | FR-009, FR-016, FR-017; FR-002, FR-008, FR-010, FR-014 |

J-07 describes desktop/no-location planning; remote mobile entry follows D-10 and never requires permission to continue. J-07 comparison interaction is open for review: visiting cards in turn versus saved/side-by-side comparison. No comparison screen, favorites, or itinerary feature is approved. The prototype task must expose the need before expanding scope.

```mermaid
flowchart TD
  A[Open TinGO - show usable Tingo Maria fallback] --> B{Published place link?}
  B -->|Yes| L[Select place and link locale - preserve selection]
  B -->|No| C{Primary pointer coarse AND width below 768 CSS px?}
  L --> C
  C -->|No - desktop including tablets and touch laptops| E[Locate button only]
  C -->|Yes - mobile| P{Session denial or browser permission state?}
  P -->|Session denial or denied| E
  P -->|Unknown or Permissions API unavailable| E
  P -->|Prompt or granted and no session denial| X[Short explanation then one location request]
  E -->|Explicit Locate| X2[One location request]
  X --> R{Location result}
  X2 --> R
  R -->|In region| I[Center unless manual browsing or place selection supersedes]
  R -->|Outside region - normal planner state| N[Neutral Showing Tingo Maria - preserve selected link]
  R -->|Denied| D[Remember denial only in session memory - no automatic retry]
  R -->|Unavailable or timeout| U[Usable fallback and explicit Locate]
  D --> U
  I --> G[Continue map or list discovery]
  N --> G
  U --> G
  E --> G
  G -->|Pan or radius| H[Radius follows map center]
  G -->|Discover categories or marker| K[Selected-place card or panel]
  K --> V[Directions or contact or share link]
```

No location-related visitor data is persisted or sent to the TinGO server. Across visits, browser permission state is consulted where available; unknown state uses Locate only. Resize/pointer changes never trigger another automatic request within the same entry. This last interaction detail is proposed for review under ADR-005.


```mermaid
flowchart TD
  A[Load or refresh catalog] --> B{Usable data available?}
  B -->|Yes| C[Keep discovery usable]
  B -->|No| D[Unavailable message and retry]
  C --> E{Basemap available?}
  E -->|No| F[Keep list and card available; report map issue]
  E -->|Yes| G[Map discovery]
  D -->|Retry| A
  F -->|Retry map| E
```

## Wireframe inventory and annotations

| ID | Screen/component | Structure and primary action | Required states |
| --- | --- | --- | --- |
| W-01 | Main discovery | Edge-to-edge map; floating language/radius, Locate and Discover controls; attribution visible. Desktop variant supports a selection-only floating side panel; proposed focus order: locale -> radius -> Locate -> Discover -> accessible place list/selection -> active panel controls, with no persistent sidebar. Hover and focus expose equivalent feedback. | Loading, populated, few/zero nearby matches with Widen radius and All places, no location requested, neutral outside-region planning, geolocation denied/unavailable, catalog error, tile error; mouse/keyboard focus |
| W-02 | Selected-place card | Mobile bottom card; at >=1024 CSS px a floating side panel only while selected. Readable name over photo; Get directions primary; mobile contact icons; desktop visible/selectable/copyable phone text and WhatsApp destination; close and share/copy link. Proposed panel order: heading -> directions -> ordered contacts -> share -> close; visible focus mirrors hover feedback. | Normal, long name, missing/multiple contacts, failed image, unavailable handler, copy failure, keyboard focus/close/return; no persistent sidebar |
| W-03 | Discovery modal | Explicitly labeled All places / Categories views; category grid leads to scrollable place list; map option fits launch catalog | Populated, category counts below/at/above configured minimum (proposed default 3), all categories hidden with All places recovery, changed category count, load error, map failure with usable list |
| W-04 | Small control panels | Labeled radius value with unit and bounds; Spanish/English language names; close/return | Minimum/maximum radius, invalid input, selected language, storage failure |
| W-05 | Network feedback | Nonblocking status strip when existing data survives; distinct unavailable panel on a cold failure; Retry | Disconnected, request failure despite apparent connection, reconnecting, recovered |
| W-06 | Admin login | Credentials, submit, clear authentication error | Submitting, invalid login, expired session, service unavailable |
| W-07 | Admin catalog/form | Status filter/list, create/edit, coordinates and destination, category, image, contacts, translations, validation, preview, publish/unpublish | Draft, published, incomplete, saving, failed save, expired session |
| W-08 | Share/copy link | In the selected-place card/panel, provide a labeled action for the stable place/locale URL (FR-017); native sharing is optional, and selectable URL is the fallback | Copied confirmation, clipboard unavailable/denied, share cancelled, direct link/reload, unknown or unpublished destination recovery; no draft exposure |
| W-09 | Public place page | Proposed FR-018: localized name, category, optional description and structured basic public information delivered without running the map; canonical URL per locale. Directions, available contacts, share/copy URL and an Open in discovery action remain usable without map execution; no business View modal. | Direct search/shared entry, no JavaScript, map failure, missing translation/description/contact, unknown/unpublished recovery, canonical/locale metadata; keyboard and readable core content |

Minimal mobile structure (schematic only):

```text
+--------------------------------+
| [Spanish / English]  [1 km v]   |
|                                |
|            MAP                 |
|       selectable markers       |
|                                |
|                     [Locate]   |
|                     [Discover] |
| +----------------------------+ |
| | Photo + readable place name| |
| | [Get directions] [tel] [WA]| |
| +----------------------------+ |
| map attribution               |
+--------------------------------+
```

The card/panel is absent until marker, list, or shared-link selection. Loading/error feedback must not masquerade as an empty map. Do not render a nonfunctional View button. Mobile phone/WhatsApp actions remain visually icon-only with accessible names and optional tooltips; proposed desktop phone actions expose copyable text under FR-016, and WhatsApp uses its validated destination. Multiple same-type contacts follow proposed INV-14 display order. Discover may later use a local animal illustration, but its purpose needs a label; the illustration is not an MVP dependency.

## Sparse nearby and category recovery

Confirmed 2026-10-18: province-wide places may produce few or zero results at the 1 km Tingo Maria starting radius. With usable catalog data, show a neutral nearby count/message (for example, "No places nearby at this radius") and clearly offer Widen radius plus All places (Discover). Do not use an error alert for this state. Keep these actions reachable even with some results, so sparse recovery does not require inventing a numeric definition of "few". At the configured Rmax, show the widening limit and keep All places available. Catalog unavailable/network failure instead uses W-05 unavailable/retry; it is never reported as zero nearby matches (FR-004/014, QR-008, R-15/R-19).

Category counts use all published launch places, not just nearby matches. Hide categories below the configured minimum (proposed default 3, not hardcoded); a hidden category does not hide its places from All places, map selection or direct public links. If no categories qualify, offer All places. If counts change while a category is open, provide a neutral return to All places (FR-009, INV-15). No minimum catalog size or fixed category mix is a launch gate; no artificial record cap.

## Responsive and accessible behavior

- Proposed verification fixtures: 320-pixel and 360-pixel mobile widths (360 x 800 for mobile performance), 768-pixel tablet width, and 1440 x 900 desktop. Check the FR-016 boundary at 1023/1024 CSS pixels too. These are test fixtures, not fixed layouts. Account for orientation, browser chrome, safe areas, keyboard, zoom, and long translations; see QR-011 and QR-014.
- Mobile card fits above attribution and bottom safe area and can scroll. Tablet must remain usable without assuming mouse input. At >=1024 CSS pixels the proposed selected-place panel floats over the map and is dismissed on close; it is not a persistent sidebar. Essential map controls and attribution remain reachable.
- Modals have a named heading, a visible close control, focus containment, Escape dismissal, and focus return to the opener. Selecting a modal list item closes the modal, centers the place, and focuses the card heading; closing the card returns focus to its selection source.
- All controls and list equivalents are keyboard operable. Map drag is not the only way to discover a place. Category symbols, errors, and selection do not rely solely on color.
- Images need meaningful alternatives where content-bearing; decorative card backgrounds must not duplicate the spoken place name. Avoid unreadable text over photos by providing a contrast layer.
- Confirmed D-10: primary pointer coarse AND width <768 CSS px qualifies for an explained one-shot request on entry only with browser permission prompt/granted and no session denial. All other devices, denied/unknown states and unavailable Permissions API use Locate only. Denial is remembered only in session memory; no automatic re-prompt or continuous tracking. Discovery stays usable while permission is pending; late results never undo manual browsing or a selected shared place. Outside-region planning is neutral (FR-002, A-07/A-08).
- Proposed locale selection follows A-03: remembered explicit choice, otherwise supported browser language, otherwise Spanish. An explicit shared-link locale takes precedence under FR-017, subject to review; locale changes preserve selection and map context.

## Prototype review tasks

1. On coarse-pointer mobile below 768 CSS px, read the explanation and decline the single entry request; verify no automatic re-prompt, then find a place and open directions. Repeat with browser permission denied/unknown and with tablet/touch-laptop fixtures: entry uses Locate only. Check session-only denial memory, no location persistence and explicit retry (FR-002, QR-008).
2. With the real D-05 sample, inspect few/zero nearby results around Tingo Maria and each place at candidate radii; distinguish these from missing catalog/network failures. Use Widen radius and All places by mouse/touch and keyboard; test the Rmax limit without choosing its value. Explain map-centered radius behavior (FR-004, D-01, R-15/R-19). Synthetic geographic count analysis is restricted to the documented D-01 evidence plan; no synthetic place enters a user-facing prototype.
3. Find a place by category without dragging; repeat with keyboard. Test counts below/at/above an explicitly configured minimum and a changed minimum; verify hidden-category places remain in All places and no qualifying categories offers All places (FR-009, INV-15).
4. Switch language with a selected place; confirm the selection survives and labels remain understandable.
5. Lose connectivity with a card open, then start a fresh session without usable content; distinguish the two messages and recover.
6. As admin, publish an incomplete draft, correct errors, preview it, publish it, then unpublish it.
7. As a remote planner on a 1440 x 900 desktop fixture with broadband and no location request, use Discover/categories, compare place information (interaction to be reviewed), select and copy a phone number, and share a place link. Open the link in a fresh browser session and verify place/locale selection. Repeat the discovery, panel, close/focus-return, and share tasks with keyboard only; test unavailable WhatsApp and clipboard fallback (FR-009/016/017, QR-007/014, R-16/R-17).

8. Arrive from a search result and a shared link in each locale: read place name/category/basic information with JavaScript disabled, copy a contact/link, then enter discovery with that place selected. Repeat with map failure, an unavailable place and a changed slug/hosting redirect; inspect canonical locale URLs (FR-017/018, QR-015, R-16).

First-increment review covers tasks 1–5, 7 and 8. Task 6 is later admin work; installation/PWA checks (FR-015) are deferred from this increment.

Record completion, errors, time, and observations separately from design assumptions. Proposed task targets are in [quality-and-risks.md](../quality/quality-and-risks.md). Before UI implementation, review these screens and states against the accepted requirements; a text schematic is not a validated visual prototype.
