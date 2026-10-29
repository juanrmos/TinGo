# Acceptance checklist (ISO/IEC 25010 frontend)

Severity: **P0** blocks release (accessibility blocker, data loss, broken task) · **P1** must fix before done · **P2** improve next. Mark each item Pass / Fail / N/A with evidence (selector, screenshot, measurement).

## A. Appropriateness recognizability and learnability
- [P1] A1 One `h1`; headings do not repeat the same meaning.
- [P1] A2 One primary action per view/dialog; secondary actions visibly lower in hierarchy.
- [P2] A3 Purpose of the page understandable from header + description in 5 s.
- [P1] A4 Navigation shows current location (`aria-current`, active style) and groups ≤ 7 items.
- [P2] A5 Empty states explain and offer the next action.

## B. Operability
- [P0] B1 Everything works with keyboard only; no keyboard traps outside modals.
- [P1] B2 Targets ≥ 44×44 px on touch (≥ 24×24 hard minimum), ≥ 8 px spacing.
- [P1] B3 Correct elements: links navigate, buttons act, records are rows (not button stacks).
- [P1] B4 Row/secondary actions grouped (menu or trailing area); no per-row stacked buttons.
- [P1] B5 No nested scroll containers; sticky headers/pagination used instead.
- [P2] B6 Search input and submit aligned inline, equal height; results count announced.
- [P2] B7 Controls selected by option count (radio/checkbox/select/toggle) correctly.

## C. User error protection
- [P0] C1 Destructive/irreversible actions have confirmation or Undo.
- [P1] C2 Inline validation on blur/submit; errors say what and how to fix; input preserved.
- [P1] C3 Double submit prevented; loading state visible.
- [P2] C4 Unsaved-changes guard on long forms; drafts saved where relevant.
- [P1] C5 Destructive buttons not styled as primary.

## D. Self-descriptiveness and user assistance
- [P1] D1 Every field has a visible label; placeholder not used as label.
- [P1] D2 Status shown as badge with text (and icon), vocabulary consistent.
- [P1] D3 One UI language; dates/time zone/units explicit.
- [P1] D4 Button labels are verb + object; same action same name everywhere.
- [P2] D5 Contextual help for complex fields; helper text ≤ 1 sentence.
- [P1] D6 Loading, empty, no-results, error, partial and forbidden states present for each data region.

## E. Aesthetics and engagement (system coherence)
- [P1] E1 Tokens used for color, type, spacing, radii; no magic numbers.
- [P1] E2 Body ≥ 16 px (dense secondary ≥ 14, never < 12); line length ≤ 75 ch for prose.
- [P2] E3 Radii and elevation differ by component hierarchy; not one style everywhere.
- [P2] E4 Space used intentionally; no unexplained dead columns; consistent alignment grid.
- [P2] E5 Motion only for state changes; at most one ambient animation; reduced motion respected.
- [P2] E6 Cards not used as a default wrapper for everything.

## F. Accessibility / Inclusivity
- [P0] F1 Text contrast ≥ 4.5:1, large text/UI ≥ 3:1 (including disabled-looking but active text, muted text, placeholder).
- [P0] F2 `:focus-visible` indicator on all interactive elements, not hidden by sticky UI; no heavy focus ring on non-interactive headings.
- [P1] F3 Semantic landmarks and heading order; skip link.
- [P1] F4 Accessible names for icon buttons and repeated actions.
- [P1] F5 Color never the only signal.
- [P1] F6 Status messages announced (`role="status"`/`alert`).
- [P1] F7 Works at 200% zoom and 320 px reflow; respects `prefers-reduced-motion` and `prefers-color-scheme`.

## G. Responsive and portability
- [P1] G1 Usable at 360, 768, 1024, 1440 px; no horizontal page scroll.
- [P1] G2 Multi-column → single column < 768 px; tables scroll/transform.
- [P2] G3 Dialogs adapt (full-screen sheet on mobile).
- [P2] G4 Images responsive with dimensions to avoid CLS.

## H. Performance, reliability, security, maintainability
- [P1] H1 CLS ≤ 0.1, LCP ≤ 2.5 s, INP ≤ 200 ms on a mid-range device profile.
- [P1] H2 Network errors handled with retry; partial failures degrade gracefully.
- [P0] H3 No unsanitized HTML injection; CSRF/credentials handled; no secrets client-side.
- [P1] H4 Components reusable with documented props/states; no duplicated CSS; no `!important` wars.
- [P2] H5 Automated checks configured (axe/Lighthouse, lint, visual snapshots).

## Report format
```
Summary: pattern used, characteristics covered
Pass/Fail table by section (A–H) with severity
Open issues: ID | severity | evidence | fix | ISO subcharacteristic
```
