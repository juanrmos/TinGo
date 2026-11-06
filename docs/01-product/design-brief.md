# Design brief — descriptive snapshot, 2026-10-29

Status: descriptive. This brief records the visual and interaction decisions that
exist today in [product context](../../PRODUCT.md), the [UX brief](../03-design/ux.md), the
[frontend reviews](../README.md#documentation-areas) and the stylesheets in
`src/styles/`. It does not authorize a redesign, token consolidation or code
change. Where sources disagree, the disagreement is listed in
[Known inconsistencies](#known-inconsistencies) and left unresolved.

## Purpose and audience

Users, positioning, brand personality ("clear, welcoming and practical"),
anti-references and design principles are owned by [PRODUCT.md](../../PRODUCT.md);
they are not repeated here. In short: mobile tourists and remote planners browse a
map without an account, while administrators, operators and business owners use a
separate workspace.

## Voice and content

- Informal second person (tú), short sentences and recovery-oriented messages, for
  example "Sin permiso de ubicación. Puedes explorar el mapa o habilitar el permiso
  en tu navegador." Source: `src/i18n/es.json`.
- Spanish and English are both supported. A missing English translation falls back
  to Spanish with a visible indication and a correct `lang` attribute.
- Absent text is omitted, never fabricated. See [content collection](content.md)
  and the evidence rules in PRODUCT.md.

## Color

Values below are implemented in `src/styles/`. Names are descriptive, not tokens.

| Role | Value | Used in |
| --- | --- | --- |
| Ink (primary text) | `#18392d` | public, access, workspace |
| Page background | `#e5ece5` | discovery, place page |
| Primary green | `#175e42` (hover `#124b35`) | all areas; PWA `theme-color` |
| Muted green text | `#47634f` | all areas |
| Tint surface | `#edf4ef`; selected tint `#e2eee5`; PWA `background_color` `#edf4ef` | all areas |
| Hairline | `#dce6dd` | discovery, place page |
| Control border, public | `#879d8c` (2.904:1 on white) | discovery, place page, contacts (workspace uses it only for a scrollbar) |
| Control border, access and content management | `#708675` (3.921:1 on white) | access, content management |
| Accent orange | `#cc652f` (wordmark "GO" on the map, place modal focus) or `#a7470c` (selected marker, discovery and access focus, access wordmark) | discovery, place page, access |
| Hotel blue | `#334f86` on `#eef2fa` | discovery |
| Visitor location | `#1769c2`; last known `#657281` | discovery |
| Error | `#922c15` | discovery, access, content management |
| Warning | `#705016` (discovery); `#704112` on `#fff4e5` (content management) | discovery, content management |

Only the workspace and content-management CSS declare custom properties
(`--workspace-*`, `--content-*`, `--access-control-border`). Public discovery,
place-page and contacts CSS hardcode their values. There is no dark mode and no
`prefers-color-scheme` rule.

## Typography

- Family: `system-ui, sans-serif` everywhere; no web fonts are imported.
- Wordmark "TinGO": weight 800, letter-spacing `-.08em` at 1.8rem (`-.04em` at
  1.5rem in the panel).
- Scale in use: place H1 2rem (1.65rem at 600px and below), card H2 1.1rem, body
  1rem at line-height 1.65 with a 65ch measure, small text .75–.9rem, weights
  600/650/750/800.

## Layout and responsive behavior

- Public browsing is an edge-to-edge map with floating controls (language and
  distance in a native `<details>` Settings, Locate, Discover). There is no
  traditional navbar or sidebar on public pages. Attribution stays visible.
- The administrator and operator workspace is a different surface: it has a sticky
  workspace navbar and a sticky sidebar (`workspace.css`).
- Breakpoints in use: discovery 1024/1023, 640/639, 380 and 340; place modal 600;
  access 640; workspace 800/801, 1000, 1025, 1200 and 380.
- Test widths from the UX brief: 320, 360 (360×800), 768, 1440×900 and the
  1023/1024 boundary.
- Touch targets are at least 44px (workspace navigation and detail actions 48px).

## Shape and elevation

- Radii: 7px controls, 8px workspace, 12px card, 14px panel and dialog, 16px place
  modal, 50% round pin, 10px hotel pin.
- Elevation uses soft green-tinted shadows (for example `0 5px 25px #12352115`).
  The place modal backdrop is `#112e2461` over a map blurred 6px at .72 opacity.
- Layering: workspace navbar 20, skip link 30, panel 500, filters 501, bottom stack
  600, card 650, attribution 700.

## Components and patterns

- **Panel:** top-left TinGO panel with Explore, Locate me, count and a collapsed
  list. Escape closes only Settings. See [map panel review](../../features/FEAT-008-discovery/records/map-panel-review.md).
- **Context place card:** anchored to the marker with an arrow and a compact
  fallback; the camera does not move on selection; actions are at least 44px. See
  [context card review](../../features/FEAT-009-places/records/context-place-card-review.md).
- **Place modal:** native dialog over a blurred map, sticky Directions and Share
  actions, 280px photo (210px on mobile), sources closed by default, no raw
  coordinates, focus returns to the opener. See [modal review](../../features/FEAT-009-places/records/place-modal-review.md).
- **Category cues:** attractions use a green round pin and a nature icon; hotels
  use a blue rounded-square pin and a bed icon. Shape, icon and text carry
  meaning, not color alone. Selected state is an outline plus a raised marker. See
  [category presentation](../03-design/frontend/discovery/category-presentation-review.md).
- **Contacts:** each contact is a labeled action with the number as text and a
  copy button (`src/components/places/PlaceContacts.astro`, `contacts.css`).

## Motion and focus

- One animation, `details-enter` (160ms ease-out, opacity .3 to 1, translateY 6px
  to 0).
- `:focus-visible` is a 3px solid outline with a 3–4px offset.
- The only `prefers-reduced-motion` rule is in `place-page.css:75`, where it
  disables the place modal animation.

## Accessibility

- Target: WCAG 2.2 AA for TinGO-owned controls (QR-014 in
  [quality and risks](../04-engineering/quality-and-risks.md)). No certification is
  claimed.
- Modals need a named heading, a visible close, focus containment, Escape and
  focus return. Category cues are not color-only. Content stays readable without
  the map.
- Content management raised its control border from `#879d8c` to `#708675` for
  contrast; see [content HTTP UI](../../features/FEAT-002-content-review/records/content-http-ui.md).
- Open gates: exhaustive contrast, screen-reader, 200% zoom and physical-device
  acceptance. See [application readiness](../05-delivery/application-readiness.md).

## Imagery

- Lead with real place photography and visitor information (PRODUCT.md).
- Photo rights for the Civitatis-sourced images are unresolved; they must be
  licensed or replaced before publication. See the
  [modal review](../../features/FEAT-009-places/records/place-modal-review.md).
- A local animal illustration for Discover is optional and not an MVP dependency
  ([UX brief](../03-design/ux.md)).

## Known inconsistencies

These are recorded, not resolved.

| Topic | Source A | Source B |
| --- | --- | --- |
| Control border color | `#879d8c` in discovery, place page and contacts | `#708675` in access and content management |
| Accent orange | `#cc652f` (map wordmark, place modal) | `#a7470c` (access wordmark, selected marker) |
| Focus color | `#a7470c` in discovery and access | `#cc652f` in the place modal |
| Reduced motion | Rule exists in `place-page.css` | No equivalent rule in other stylesheets |
| Place card on mobile | `ux.md` W-02: bottom card, side panel at 1024px and above | Shipped: marker-anchored card with compact fallback |
| Place details | `ux.md` W-09: standalone public page, no View modal | PRODUCT.md and modal review: modal supersedes the page presentation |
| Category minimum | `ux.md`: proposed default of 3 | `content.md`: owner-approved minimum of 1 (2026-10-19) |
| Navigation | `ux.md` and QR-014: no persistent sidebar | Workspace has a navbar and sidebar (scoped to staff areas) |
| Mobile contacts | `ux.md`: icon-only with accessible names | Code shows labeled actions with number text; mobile CSS not verified |
| Location copy | `ux.md` D-10: explained one-shot request | [Live location review](../../features/FEAT-007-location/records/live-location-review.md): owned `watchPosition` with camera following, which is the later accepted behavior |

## Open owner decisions

- Creative North Star and visual voice beyond "clear, welcoming and practical".
- Whether a brand typeface replaces `system-ui`.
- The canonical accent orange, focus color and public control border.
- Whether to consolidate hardcoded values into shared custom properties.
- Whether dark mode is out of scope or planned.
- Photo licensing or replacement for the unresolved images.
- Whether the staff workspace shares the tourist identity (it reuses the same green).
- A formal contrast, screen-reader, 200% zoom and physical-device audit.
