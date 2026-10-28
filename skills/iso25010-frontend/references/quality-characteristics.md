# ISO/IEC 25010 characteristics mapped to frontend work

Contents: usability / interaction capability · functional suitability · performance efficiency · compatibility · reliability · security · maintainability · portability/flexibility · safety

## Usability / Interaction capability (primary focus)
| Subcharacteristic | Frontend meaning |
|---|---|
| Appropriateness recognizability | Purpose and primary action clear in 5 seconds; honest titles; one primary CTA |
| Learnability | Conventions, consistent patterns, onboarding, empty states |
| Operability | Keyboard + pointer + touch, large targets, predictable controls |
| User error protection | Validation, confirmations, undo, safe defaults |
| User interface aesthetics / Engagement | Coherent system, hierarchy, feedback, restrained motion |
| Accessibility / Inclusivity | WCAG 2.2 AA, assistive tech, varied contexts and abilities |
| Self-descriptiveness (2023) | Labels, statuses, units, time zones, helper text |
| User assistance (2023) | Contextual help, actionable errors |

## Functional suitability
Each screen completes the whole user task (list, create, edit, review, withdraw). Acceptance criteria written per screen. Edge cases handled (empty, long names, large numbers, missing images).

## Performance efficiency
- Core Web Vitals targets: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1.
- Ship less JS; code-split routes; lazy-load below-the-fold images and heavy components; `loading="lazy"`, `decoding="async"`; explicit image dimensions.
- Fonts: ≤ 2 families, subset, preload critical, `font-display: swap`.
- Virtualize or paginate long lists; debounce search; avoid layout thrash; animate `transform`/`opacity`.
- Budget: set a page weight target (e.g. < 300 KB JS gzip for typical pages) and report if exceeded.

## Compatibility
Support evergreen browsers plus the last 2 major versions of Safari iOS; progressive enhancement; feature-detect; no reliance on a single OS/browser UI (e.g. native date picker styling) without a fallback; co-existence with extensions and zoom.

## Reliability
Handle network failure, timeouts, retries with backoff, idempotent submissions (disable double submit), preserve form data, error boundaries, graceful degradation when an API fails (partial dashboards still render).

## Security (frontend share)
Escape/sanitize rendered user content (no unsafe `innerHTML`), CSRF tokens on state-changing requests, secrets never in client code, `autocomplete` for credentials, `rel="noopener noreferrer"` on external links, CSP-friendly code, least-privilege UI (hide actions the user cannot perform, but enforce on server), file upload type/size checks with server verification, rights/licensing metadata for images where the product requires it.

## Maintainability
Design tokens, component library, naming conventions, single-responsibility components, typed props, co-located styles, no duplicated CSS, documented component contract (props, states, a11y notes), visual regression or screenshot tests for key components, lint for a11y (axe, eslint-plugin-jsx-a11y).

## Portability / Flexibility
Responsive and fluid, theme switching, locale switching, environment-agnostic URLs, no hard-coded hosts.

## Safety (2023)
Avoid accidental high-impact actions (publish, delete, payment). Distance destructive actions from primary ones, require confirmation, show clear risk states.

## Accessibility details (WCAG 2.2 AA)
- Structure: landmarks (`header`, `nav`, `main`, `aside`, `footer`), logical heading order, skip link.
- Names: every control has an accessible name; icon-only buttons have `aria-label`; repeated actions have unique names.
- Focus: visible, ≥ 2 px, not obscured by sticky bars (2.4.11), logical order, trap only in modals.
- Targets: ≥ 24×24 px minimum, aim 44×44.
- Forms: labels, instructions, error identification and suggestion, no redundant re-entry, accessible authentication (paste allowed).
- Motion/time: pause/stop for moving content, respect reduced motion, no seizure-inducing flashes.
- Status messages announced via `role="status"` / `aria-live`.
- Zoom: usable at 200% and with 320 px reflow width; text spacing overrides do not break layout.
- Test: keyboard-only pass, screen reader smoke test (NVDA/VoiceOver), axe/Lighthouse, contrast checker.
